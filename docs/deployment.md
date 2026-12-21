# Deployment

On a Kubernetes cluster with PostgreSQL, see [Kubernetes](kubernetes.md) instead. On a single server, Lexora runs as
four containers described by `deploy/compose.yaml`:

| Service | Image | Role |
|---|---|---|
| `mysql` | `mysql:8.4` | The database `lexora`, in the volume `mysql-data`; not reachable from outside |
| `lexora` | built from the repository's `Dockerfile` | API and web application on port 8080, inside the network only |
| `caddy` | `caddy:2.10` | HTTPS on ports 80 and 443, certificate obtained and renewed automatically (Let's Encrypt) |
| `backup` | `mysql:8.4` | A dump of the database every night, kept 30 days |

The server needs Docker with Compose (or Podman with `podman-compose`), ports 80 and 443 open, and a DNS name
pointing to it. 2 GB of memory are enough.

## Install

```bash
git clone https://github.com/vondacho/lexora.git && cd lexora/deploy
cp .env.example .env && chmod 600 .env
# fill in .env: LEXORA_DOMAIN, the two database passwords and the token secret (openssl rand -hex 24 / 32),
# the QR-bill account; put the logo or the document font in deploy/config/ if any
docker compose up -d --build
docker compose ps          # mysql and lexora "healthy"
```

On first start, Liquibase creates the schema in the empty database. To move the data of the PHP application, follow
[the switch-over checklist](go-live.md) instead.

A database started empty has no user. Create the first one (the password is changed into a bcrypt hash at its first
login), then give the other rights from « Utilisateurs »:

```bash
docker compose exec mysql mysql -u root -p lexora -e "
  INSERT INTO all_users (user_name, user_pswd, user_first_name, user_last_name, user_shortcut)
  VALUES ('admin', MD5('a long temporary password'), 'Admin', 'Lexora', 'adm');
  INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('admin', 'admin', 'users');"
```

## Settings

Everything is in `deploy/.env`; `compose.yaml` passes it to the application, whose variables are listed in the
README. Fixed by the deployment:

- **HTTP Basic is off** (`LEXORA_SECURITY_BASIC_AUTH=false`): only the web application's token login is accepted.
- **Passwords are stored as bcrypt** (`LEXORA_SECURITY_LEGACY_PASSWORD_HASHING=false`): the PHP application is retired, so the MD5 hashes it wrote are replaced at each user's next login.
- **Session tokens survive restarts**, signed with `LEXORA_SECURITY_TOKEN_SECRET`. Changing the secret logs everyone out.
- **The application trusts Caddy's forwarded headers** (`SERVER_FORWARD_HEADERS_STRATEGY=framework`), so it knows it is served over HTTPS.
- **Responses carry security headers:** Caddy sends HSTS, `nosniff` and `same-origin` with every response.

## Backups

Every night at `BACKUP_AT` (02:30), `backup` writes `lexora-YYYY-MM-DD-HHMM.sql.gz` into `LEXORA_BACKUP_DIR`
(`deploy/backups`) and deletes those older than `BACKUP_KEEP_DAYS` (30). The tables are InnoDB, so the dump is
consistent without stopping the application.

- **Backup now:** `docker compose exec backup /bin/bash /backup.sh now`.
- **Off-site:** copy the backup folder off the server every day, to a NAS or a cloud storage (rclone, rsync…). A backup on the same disk does not survive the disk.
- **Restore:**

  ```bash
  docker compose stop lexora
  gunzip -c backups/lexora-2026-11-01-0230.sql.gz | docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" lexora'
  docker compose start lexora
  ```

- **Test a restore** once a month into a scratch database:

  ```bash
  docker compose exec mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE restore_test"'
  gunzip -c backups/<file> | docker compose exec -T mysql sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" restore_test'
  # compare a few counts with lexora, then DROP DATABASE restore_test
  ```

## Update

```bash
git pull
docker compose up -d --build lexora     # Liquibase applies the new migrations at start
docker compose logs -f lexora           # "Started LexoraApplication"
```

Take a backup first (`backup.sh now`). Going back to an older version needs the backup taken before the update,
since migrations are not undone.

## Checked

On 2026-11-01 this deployment was rehearsed with Podman on a workstation, with the production dump of July 2023:
- the stack starts and Caddy serves HTTPS;
- HTTP Basic is refused;
- the switch-over checklist works;
- the figures match the PHP application;
- a nightly dump restores into an identical database.
