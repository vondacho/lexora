# Kubernetes

Lexora runs in the namespace `lexora` of a Kubernetes cluster, at **https://lexora.example.ch**, on the
cluster's PostgreSQL. The manifests are in `deploy/k8s/` (Kustomize, applied with `kubectl apply -k`):

| File | What |
|---|---|
| `namespace.yaml` | The namespace `lexora`, with the `restricted` pod security standard |
| `settings.env` | Settings of the application (database URL, QR-bill account...), as the ConfigMap `lexora-settings` |
| `files/` | Logo, favicon and document font, seen by the application under `/etc/lexora` (ConfigMap `lexora-files`) |
| `deployment.yaml` | The application: one replica, replaced and not rolled, probes on Spring Boot's liveness and readiness |
| `service.yaml`, `ingress.yaml` | Port 8080, published by ingress-nginx with a Let's Encrypt certificate (`letsencrypt-prod`) |
| `networkpolicy.yaml` | Only ingress-nginx reaches the application |
| `backup.yaml` | `pg_dump` every night at 02:30, kept 30 days on the volume `lexora-backups` |
| `secret.example.yaml` | What the Secret `lexora-secrets` holds. It is created with kubectl, never committed |
| `switch-over/` | For the switch-over day only: a temporary MySQL for the PHP data, and the import Job |
| `tools/backup-shell.yaml` | A pod next to the backups, to list, copy and restore them |

The image is `ghcr.io/vondacho/lexora`, pushed by CI for every commit of `main` whose tests pass (`image` job),
tagged with the commit SHA and `latest`. Deploy a SHA, so that every rollout says which commit runs.

Every command below runs on a workstation whose `kubectl` points to the cluster (`kubectl config use-context …`).

## Install

### 1. Database

Lexora gets its own role and database on the cluster's PostgreSQL (15 or newer). The database uses the ICU `fr-CH`
collation, so names sort as in French (« Élise » before « Emile » and « Zurich »): the default `C` collation sorts accented
letters after « z ».

```bash
kubectl get svc -A | grep -i postgres          # the service and namespace of PostgreSQL, e.g. postgresql / postgresql
openssl rand -hex 24                           # the password of the role lexora
kubectl -n <pg-namespace> exec -it <pg-pod> -- psql -U postgres
```

```sql
CREATE ROLE lexora LOGIN PASSWORD '<password>';
CREATE DATABASE lexora OWNER lexora TEMPLATE template0 ENCODING 'UTF8'
  LOCALE_PROVIDER icu ICU_LOCALE 'fr-CH' LOCALE 'C';
```

Liquibase creates the tables at the application's first start: the role needs nothing more than owning its database.
Then set the service in `deploy/k8s/settings.env`:

```
LEXORA_DB_URL=jdbc:postgresql://<service>.<pg-namespace>.svc.cluster.local:5432/lexora
```

If the PostgreSQL namespace restricts incoming traffic with NetworkPolicies, allow the namespace `lexora` on port 5432.

### 2. Settings and Secret

- In `deploy/k8s/ingress.yaml`, replace `lexora.example.ch` with the real host name. This page uses it as the example.
- In `deploy/k8s/settings.env`, fill in the QR-bill account (`LEXORA_QR_BILL_…`). Branding and documents take the variables of the README.
- Files: put the logo or font in `deploy/k8s/files/`, list them under `lexora-files` in `kustomization.yaml`, and refer to them as `file:/etc/lexora/<name>`.
- The image: in `deploy/k8s/kustomization.yaml` and `deploy/k8s/switch-over/kustomization.yaml`, set `newTag` to the SHA of the commit to deploy. Use a commit of `main` whose CI run is green (`gh run list --branch main`).
- The package `ghcr.io/vondacho/lexora` is public (GitHub, Packages, Package settings): the cluster pulls it without credentials.

```bash
kubectl apply -f deploy/k8s/namespace.yaml
kubectl -n lexora create secret generic lexora-secrets \
  --from-literal=LEXORA_DB_PASSWORD='<password of step 1>' \
  --from-literal=LEXORA_SECURITY_TOKEN_SECRET="$(openssl rand -hex 32)"
```

The token secret signs the sessions: keep it as long as you want them to survive restarts. Changing it logs everyone out.

### 3. Apply

```bash
kubectl kustomize deploy/k8s | less           # what will be applied
kubectl apply -k deploy/k8s
kubectl -n lexora rollout status deployment/lexora --timeout=5m
kubectl -n lexora logs deployment/lexora | grep -E 'ChangeSet|Started LexoraApplication'
```

At its first start, the application creates the 26 tables in the empty database: the change sets run, then
`Started LexoraApplication`.

### 4. DNS and certificate

```bash
kubectl -n ingress-nginx get svc ingress-nginx-controller    # EXTERNAL-IP (or the load balancer's host name)
```

At the DNS provider of your domain, add the host name as an `A` record pointing to that IP (or a `CNAME` to the host
name). Once it resolves, cert-manager obtains the certificate over HTTP-01, so port 80 of the ingress must be reachable
from the internet:

```bash
dig +short lexora.example.ch
kubectl -n lexora get certificate lexora-tls                 # READY True after a minute or two
kubectl -n lexora describe certificate lexora-tls            # if not: the challenge's events
```

### 5. Check

```bash
curl -sS https://lexora.example.ch/actuator/health      # {"status":"UP",...}
curl -sSI https://lexora.example.ch/ | grep -iE 'strict-transport|referrer|nosniff'
```

Then open https://lexora.example.ch in a browser and log in.

### 6. First user, or the PHP data

There are two ways to fill the new database:

- **Move the data of the PHP application:** follow [the switch-over](#switch-over). Its users keep their user names and passwords.
- **Start empty:** the database has no user. Create the first one. Its MD5 password becomes a bcrypt hash at its first login. Then give the other rights from « Utilisateurs »:

  ```bash
  kubectl -n <pg-namespace> exec -it <pg-pod> -- psql -U lexora -d lexora -c "
    INSERT INTO all_users (user_name, user_pswd, user_first_name, user_last_name, user_shortcut)
    VALUES ('admin', md5('a long temporary password'), 'Admin', 'Lexora', 'adm');
    INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('admin', 'admin', 'users');"
  ```

## Switch-over

The day the office leaves the PHP application, its MySQL data moves into PostgreSQL. The steps around it (freeze,
checks, telling the users) are those of [the switch-over checklist](go-live.md). This replaces its steps 2 and 3:

1. **Freeze and dump** the PHP application as in go-live.md, steps 1 and 2: `mabecoju-golive.sql`.
2. **Stop Lexora** and make sure its database is empty. A test import or a first user would make the import refuse it.
   To empty it, drop and recreate the database as in step 1 of the install. Lexora creates the tables again at its next start.

   ```bash
   kubectl -n lexora scale deployment/lexora --replicas=0
   ```

3. **Start the temporary MySQL** and load the dump into it:

   ```bash
   kubectl -n lexora create secret generic lexora-import --from-literal=MYSQL_ROOT_PASSWORD="$(openssl rand -hex 24)"
   kubectl apply -k deploy/k8s/switch-over
   kubectl -n lexora wait --for=condition=Ready pod/lexora-mysql --timeout=5m
   kubectl -n lexora exec -i lexora-mysql -- \
     sh -c 'mysql --default-character-set=utf8mb4 -u root -p"$MYSQL_ROOT_PASSWORD" legacy' < mabecoju-golive.sql
   ```

   The character set matters: the client of the pod defaults to latin1, which would garble « Müller » into « MÃ¼ller » if the
   dump did not set it itself (mysqldump writes `SET NAMES utf8mb4` at its top).

4. **Import.** The Job was created suspended. Starting it runs Lexora once in import mode:

   ```bash
   kubectl -n lexora patch job lexora-import -p '{"spec":{"suspend":false}}'
   kubectl -n lexora logs -f job/lexora-import
   ```

   What the import does, in order:
   - It creates the tables in PostgreSQL, if they are not there yet.
   - It applies the changelog to the MySQL copy: the slip links and the data corrections of 2026-11-01, as Lexora did on MySQL.
   - It copies every table in one transaction. The log lists the rows per table and ends with `Import done: … rows in 26 tables`.

   On any error nothing is written to PostgreSQL. Fix the cause, then `kubectl delete -k deploy/k8s/switch-over` and start again at step 3.

   ```bash
   kubectl -n lexora wait --for=condition=complete job/lexora-import --timeout=15m
   ```

5. **Start Lexora** and run the checks of go-live.md, step 4 (debtor totals, VAT, three busy folders):

   ```bash
   kubectl -n lexora scale deployment/lexora --replicas=1
   kubectl -n lexora rollout status deployment/lexora
   ```

6. **Clean up:** the temporary MySQL keeps the data only as long as its pod lives.

   ```bash
   kubectl delete -k deploy/k8s/switch-over
   kubectl -n lexora delete secret lexora-import
   ```

7. **Back up** right away (see below, "Backup now"), and keep `mabecoju-golive.sql` with the backups.

**Going back:** the PHP application and its MySQL database are untouched. Until users have worked in Lexora,
unfreezing the PHP application is the way back.

**Differences on PostgreSQL:** case is still ignored when searching by name, but accents count: « Muller » does not find
« Müller » (see [legacy behaviour](legacy-behaviour.md)).

## Update

```bash
# newTag: the SHA of the new commit of main (green CI), in both kustomization.yaml files
kubectl apply -k deploy/k8s
kubectl -n lexora rollout status deployment/lexora
```

The old pod stops before the new one starts (a few seconds without service). Liquibase applies new migrations at
startup, and they only go forward. Going back to an older image after a migration may require restoring the backup
taken before it. Take one before an update that brings migrations (see "Backup now").

After a change of `settings.env` alone: `kubectl apply -k deploy/k8s && kubectl -n lexora rollout restart deployment/lexora`.

## Backups

Every night at 02:30, `lexora-backup` writes `lexora-YYYY-MM-DD-HHMM.dump` to the volume `lexora-backups` and deletes
those older than 30 days. It uses `pg_dump --format=custom`, which takes a consistent snapshot without stopping the
application. These dumps don't replace the cluster's own PostgreSQL backups, if any. They hold Lexora alone, ready to restore.

- **Backup now:** `kubectl -n lexora create job --from=cronjob/lexora-backup backup-$(date +%Y%m%d%H%M)`.
- **Last runs:** `kubectl -n lexora get jobs`, and `kubectl -n lexora logs job/<name>`.
- **Off-site:** a volume of the cluster does not survive the cluster. Copy the dumps elsewhere regularly:

  ```bash
  kubectl -n lexora apply -f deploy/k8s/tools/backup-shell.yaml
  kubectl -n lexora wait --for=condition=Ready pod/lexora-backup-shell
  kubectl -n lexora exec lexora-backup-shell -- ls -lh /backups
  kubectl -n lexora cp lexora-backup-shell:/backups/lexora-2027-01-15-0230.dump ./lexora-2027-01-15-0230.dump
  ```

- **Restore** (with the backup shell running):

  ```bash
  kubectl -n lexora scale deployment/lexora --replicas=0
  kubectl -n lexora exec lexora-backup-shell -- sh -c \
    'pg_restore --dbname="${LEXORA_DB_URL#jdbc:}" --clean --if-exists --no-owner --single-transaction /backups/<file>.dump'
  kubectl -n lexora scale deployment/lexora --replicas=1
  ```

- **Test a restore** once a month into a scratch database (`CREATE DATABASE restore_test OWNER lexora …` as in step 1). Run
  `pg_restore --dbname=…/restore_test`, check a few counts, then drop it.
- When done: `kubectl -n lexora delete pod lexora-backup-shell`.

## Operate

| | |
|---|---|
| Logs | `kubectl -n lexora logs deployment/lexora --since=1h` |
| State | `kubectl -n lexora get pods,ingress,certificate` |
| Restart | `kubectl -n lexora rollout restart deployment/lexora` (logs everyone out only if the token secret changed) |
| Health | `https://lexora.example.ch/actuator/health` |
| Running version | `kubectl -n lexora get deployment lexora -o jsonpath='{.spec.template.spec.containers[0].image}'` |

One replica, on purpose: ended sessions and login throttling are kept in the application's memory, and migrations run
at startup. Requests are 250m CPU and 768 MiB, with a limit of 1 GiB. The JVM takes 75 % of it.
