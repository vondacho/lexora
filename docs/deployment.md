# Deployment

Lexora deploys with Docker Compose on one server or with Kubernetes on a cluster. Each works with MySQL or PostgreSQL:

| | MySQL 8.4 | PostgreSQL 17 |
|---|---|---|
| **Docker Compose** (this page), `deploy/compose/` | `COMPOSE_FILE=compose.yaml:mysql.yaml` | `COMPOSE_FILE=compose.yaml:postgres.yaml` |
| **Kubernetes** ([Kubernetes](kubernetes.md)), `deploy/k8s/` | `kubectl apply -k deploy/k8s/mysql`: MySQL in the namespace | `kubectl apply -k deploy/k8s/postgresql`: the cluster's PostgreSQL |

MySQL is the database of the PHP application: its dump loads as it is. PostgreSQL receives the same data through the
import built into the jar ([database migrations](database-migrations.md#postgresql)). Two differences on PostgreSQL:
searches by name pay attention to accents (« Muller » does not find « Müller »), and its database is created with the
ICU `fr-CH` collation so that lists sort as in French ([legacy behaviour](legacy-behaviour.md)).

## Docker Compose

`deploy/compose/compose.yaml` holds what both databases share. A second file adds the database, chosen with
`COMPOSE_FILE` in `.env`:

| Service | Image | Role |
|---|---|---|
| `lexora` | built from the repository's `Dockerfile` | API and web application on port 8080, inside the network only |
| `caddy` | `caddy:2.10` | HTTPS on ports 80 and 443, certificate obtained and renewed automatically (Let's Encrypt) |
| `mysql` (`mysql.yaml`) | `mysql:8.4` | The database `lexora`, in the volume `mysql-data`; not reachable from outside |
| `postgres` (`postgres.yaml`) | `postgres:17` | The database `lexora`, in the volume `postgres-data`; not reachable from outside |
| `backup` | the database's image | A dump of the database every night, kept 30 days (`backup/mysql.sh` or `backup/postgres.sh`) |

The server needs Docker with Compose (or Podman with `podman-compose`), ports 80 and 443 open, and a DNS name
pointing to it. 2 GB of memory are enough.

## Install

```bash
git clone https://github.com/vondacho/lexora.git && cd lexora/deploy/compose
cp .env.example .env && chmod 600 .env
# fill in .env: COMPOSE_FILE (the database), LEXORA_DOMAIN, the database passwords and the token secret
# (openssl rand -hex 24 / 32), the QR-bill account; put the logo or the document font in config/ if any
docker compose up -d --build
docker compose ps          # the database and lexora "healthy"
```

Every `docker compose` command of this page runs in `deploy/compose`, where `.env` says which database is used.
`MYSQL_ROOT_PASSWORD` is needed with MySQL only.

On first start, Liquibase creates the schema in the empty database. To move the data of the PHP application, follow
[the switch-over checklist](go-live.md), which links to the [switch-over](#switch-over) below.

A database started empty has no user. Create the first one, then give the other rights from « Utilisateurs ». Its
password is changed into a bcrypt hash at its first login.

```bash
# MySQL
docker compose exec mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" lexora' <<'SQL'
INSERT INTO all_users (user_name, user_pswd, user_first_name, user_last_name, user_shortcut)
VALUES ('admin', MD5('<a temporary password of your own>'), 'Admin', 'Lexora', 'adm');
INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('admin', 'admin', 'users');
SQL
# PostgreSQL: the same two statements, with md5(...)
docker compose exec -T postgres psql -U lexora -d lexora <<'SQL'
INSERT INTO all_users (user_name, user_pswd, user_first_name, user_last_name, user_shortcut)
VALUES ('admin', md5('<a temporary password of your own>'), 'Admin', 'Lexora', 'adm');
INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('admin', 'admin', 'users');
SQL
```

## Settings

Everything is in `deploy/compose/.env`. The compose files pass it to the application, whose variables are listed in
the README. Fixed by the deployment:

- **HTTP Basic is off** (`LEXORA_SECURITY_BASIC_AUTH=false`): only the web application's token login is accepted.
- **Passwords are stored as bcrypt** (`LEXORA_SECURITY_LEGACY_PASSWORD_HASHING=false`): the PHP application is retired, so the MD5 hashes it wrote are replaced at each user's next login.
- **Session tokens survive restarts**, signed with `LEXORA_SECURITY_TOKEN_SECRET`. Changing the secret logs everyone out.
- **The application trusts Caddy's forwarded headers** (`SERVER_FORWARD_HEADERS_STRATEGY=native`), so it knows it is served over HTTPS and from which address each user comes.
- **No other site may call the API** (`LEXORA_SECURITY_ALLOWED_ORIGINS` empty).
- **Logins are logged:** `docker compose logs lexora | grep -E 'Login|Password'` shows each login, failure and pause with the user and the address.
- **Responses carry security headers:** Caddy sends HSTS, `nosniff` and `same-origin` with every response; the application sends `nosniff` and `same-origin` itself too, and a Content-Security-Policy that lets the pages run their own scripts only.

## Switch-over

The day of the switch-over, the [checklist](go-live.md) freezes the PHP application and dumps its database into
`mabecoju-golive.sql`. The dump then goes into Lexora's database. Lexora is stopped meanwhile, and its database must
be empty: drop the volume of a rehearsal first, e.g. `docker compose down && docker volume rm lexora_postgres-data`.

**MySQL:** the dump loads as it is. Liquibase brings it up to date at the next start.

```bash
docker compose stop lexora
docker compose exec mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE lexora; CREATE DATABASE lexora; GRANT ALL ON lexora.* TO lexora"'
docker compose exec -T mysql sh -c 'mysql --default-character-set=utf8mb4 -u root -p"$MYSQL_ROOT_PASSWORD" lexora' < mabecoju-golive.sql
docker compose start lexora
docker compose logs -f lexora
```

The log shows the migrations, from `0001 … MARK_RAN` to `0012-legacy-tables-innodb`, then `Started LexoraApplication`.
They:
- recognise the legacy schema;
- link the payment slips to their documents;
- add the VAT payments and bank entries;
- correct the data gaps found in the check of 2026-11-01;
- convert the tables to InnoDB.

This took under a minute with the dump of July 2023.

**PostgreSQL:** the profile `switch-over` of `postgres.yaml` adds a temporary MySQL, `legacy-mysql`, and the import.

```bash
docker compose stop lexora
docker compose --profile switch-over up -d --wait legacy-mysql
docker compose exec -T legacy-mysql sh -c 'mysql --default-character-set=utf8mb4 -u root -p"$MYSQL_ROOT_PASSWORD" legacy' < mabecoju-golive.sql
docker compose --profile switch-over run --rm import
```

The import does three things:
- it creates the tables in PostgreSQL if they are not there yet;
- it applies the changelog to the MySQL copy (the same corrections as above);
- it copies every table in one transaction, then exits.

Its log lists the rows per table and ends with `Import done: … rows in 26 tables`. On any error, nothing is written to
PostgreSQL. Afterwards:

```bash
docker compose start lexora
docker compose --profile switch-over rm -sf legacy-mysql && docker volume rm lexora_legacy-mysql-data
```

## Backups

Every night at `BACKUP_AT` (02:30), `backup` writes a dump into `LEXORA_BACKUP_DIR` (`deploy/compose/backups`) and
deletes those older than `BACKUP_KEEP_DAYS` (30). Neither dump stops the application.

- **MySQL** writes `lexora-YYYY-MM-DD-HHMM.sql.gz`. `mysqldump --single-transaction` is a consistent snapshot of the InnoDB tables.
- **PostgreSQL** writes `lexora-YYYY-MM-DD-HHMM.dump`, in `pg_dump`'s custom format.

- **Backup now:** `docker compose exec backup /bin/bash /backup.sh now`.
- **Off-site:** copy the backup folder off the server every day, to a NAS or a cloud storage (rclone, rsync…). A backup on the same disk does not survive the disk.
- **Restore** an encrypted dump by decrypting it on the way (it asks for the passphrase). For a dump in clear, use
  `cat <file>` instead of the `openssl` command:

  ```bash
  decrypt() { openssl cms -decrypt -binary -inform DER -inkey lexora-backup.key -in "$1"; }
  docker compose stop lexora
  # MySQL
  decrypt backups/<file>.sql.gz.cms | gunzip | docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" lexora'
  # PostgreSQL
  decrypt backups/<file>.dump.cms | docker compose exec -T backup pg_restore --dbname=lexora --clean --if-exists --no-owner --single-transaction
  docker compose start lexora
  ```

  The private key only comes to the server for a restore, or decrypt on the workstation and pipe through `ssh`.

- **Test a restore** once a month into a scratch database, compare a few counts with `lexora`, then drop it:

  ```bash
  # MySQL
  docker compose exec mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE restore_test"'
  decrypt backups/<file> | gunzip | docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" restore_test'
  # PostgreSQL
  docker compose exec postgres createdb -U lexora restore_test
  decrypt backups/<file> | docker compose exec -T backup pg_restore --dbname=restore_test --no-owner
  ```

### Encrypted backups

The dumps hold everything the office knows about its clients. With a public key, each one is encrypted as it is
written (`.cms` is added to its name), and only the private key reads it again. Without one, the backups are written in
clear and their log says so.

1. **Create the key pair** on a workstation, with OpenSSL 3 (`openssl version`; not the LibreSSL of macOS). It asks for
   a passphrase:

   ```bash
   openssl req -x509 -newkey rsa:4096 -days 36500 -subj "/CN=Lexora backups" -keyout lexora-backup.key -out backup.crt
   ```

2. **Keep `lexora-backup.key` and its passphrase off the server**, in two places, e.g. a password manager and a safe.
   **Without them the encrypted backups are lost for good.**
3. Put `backup.crt` in `deploy/compose/config/`. The next backup uses it.
4. **Back up now, then decrypt and restore that dump** (below) before relying on it.

Dumps written before stay in clear until they are `BACKUP_KEEP_DAYS` old; delete them once an encrypted one is verified.

## Update

```bash
git pull
docker compose up -d --build lexora     # Liquibase applies the new migrations at start
docker compose logs -f lexora           # "Started LexoraApplication"
```

Take a backup first (`backup.sh now`). Going back to an older version needs the backup taken before the update,
since migrations are not undone.

## Checked

On 2026-11-01 the MySQL setup was rehearsed with Podman on a workstation, with the production dump of July 2023:
- the stack starts and Caddy serves HTTPS;
- HTTP Basic is refused;
- the switch-over checklist works;
- the figures match the PHP application;
- a nightly dump restores into an identical database.

The PostgreSQL setup has the same services. Its switch-over, backup and restore steps were run on 2026-12-21 with
Docker (Rancher Desktop) and a sample MySQL dump. The production dump has not been run through it.
