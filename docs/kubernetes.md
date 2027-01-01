# Kubernetes

Lexora runs in the namespace `lexora` of a Kubernetes cluster, behind ingress-nginx and cert-manager, at the host name
of `deploy/k8s/base/ingress.yaml` (`lexora.example.ch` on this page). The manifests are in `deploy/k8s/`
(Kustomize, applied with `kubectl apply -k`). Pick the overlay of the database:

| Overlay | Database | Backup |
|---|---|---|
| `deploy/k8s/postgresql` | The cluster's PostgreSQL (15 or newer), a database `lexora` created for it | `pg_dump`, `lexora-….dump` |
| `deploy/k8s/mysql` | MySQL 8.4 run in the namespace (StatefulSet `lexora-mysql`, 10 Gi volume) | `mysqldump`, `lexora-….sql.gz` |

| File | What |
|---|---|
| `base/namespace.yaml` | The namespace `lexora`, with the `restricted` pod security standard |
| `base/settings.env` | Settings of the application (QR-bill account...), as the ConfigMap `lexora-settings` |
| `base/files/` | Logo, favicon and document font, seen by the application under `/etc/lexora` (ConfigMap `lexora-files`) |
| `base/deployment.yaml` | The application: one replica, replaced and not rolled, probes on Spring Boot's liveness and readiness |
| `base/service.yaml`, `base/ingress.yaml` | Port 8080, published by ingress-nginx with a Let's Encrypt certificate (`letsencrypt-prod`) |
| `base/networkpolicy.yaml` | Only ingress-nginx reaches the application |
| `<overlay>/kustomization.yaml` | The base, the image to deploy (`newTag`), and the database |
| `<overlay>/database.env` | The database settings, merged into `lexora-settings` |
| `<overlay>/backup.yaml` | A dump every night at 02:30, kept 30 days on the volume `lexora-backups` |
| `<overlay>/secret.example.yaml` | What the Secret `lexora-secrets` holds. It is created with kubectl, never committed |
| `<overlay>/tools/backup-shell.yaml` | A pod next to the backups, to list, copy and restore them |
| `ci-deployer.yaml` | The identity GitHub Actions deploys with (see [Deploying from GitHub](#deploying-from-github)) |
| `mysql/mysql.yaml` | MySQL: StatefulSet, Service, and a NetworkPolicy that lets only Lexora and its backups in |
| `postgresql/switch-over/` | For the switch-over day only: a temporary MySQL for the PHP data, and the import Job |

The image is `ghcr.io/vondacho/lexora`, pushed by CI for every commit of `main` whose tests pass (`image` job),
tagged with the commit SHA and `latest`. Deploy a SHA, so that every rollout says which commit runs.

Every command below runs on a workstation whose `kubectl` points to the cluster (`kubectl config use-context …`).
`<overlay>` is `postgresql` or `mysql`.

## Install

### 1. Database

**PostgreSQL:** Lexora gets its own role and database on the cluster's PostgreSQL. The database uses the ICU `fr-CH`
collation, so names sort as in French (« Élise » before « Emile » and « Zurich »). The default `C` collation would sort
accented letters after « z ».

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

Then set the service in `deploy/k8s/postgresql/database.env`:

```
LEXORA_DB_URL=jdbc:postgresql://<service>.<pg-namespace>.svc.cluster.local:5432/lexora
```

If the PostgreSQL namespace restricts incoming traffic with NetworkPolicies, allow the namespace `lexora` on port 5432.

**MySQL:** nothing to do. At its first start, the StatefulSet creates the database `lexora` and its user, with the
passwords of the Secret (step 2). Its volume uses the cluster's default StorageClass (`kubectl get storageclass`).

In both cases Liquibase creates the tables at the application's first start.

### 2. Settings and Secret

- In `deploy/k8s/base/ingress.yaml`, replace `lexora.example.ch` with the real host name (three times).
- In `deploy/k8s/base/settings.env`, fill in the QR-bill account (`LEXORA_QR_BILL_…`). Branding and documents take the variables of the README.
- Files: put the logo or font in `deploy/k8s/base/files/`, list them under `lexora-files` in `base/kustomization.yaml`, and refer to them as `file:/etc/lexora/<name>`.
- The image: in `deploy/k8s/<overlay>/kustomization.yaml` (and `postgresql/switch-over/kustomization.yaml`), set `newTag` to the SHA of the commit to deploy. Use a commit of `main` whose CI run is green (`gh run list --branch main`).
- The package `ghcr.io/vondacho/lexora` is public (GitHub, Packages, Package settings): the cluster pulls it without credentials.

```bash
kubectl apply -f deploy/k8s/base/namespace.yaml
# PostgreSQL
kubectl -n lexora create secret generic lexora-secrets \
  --from-literal=LEXORA_DB_PASSWORD='<password of step 1>' \
  --from-literal=LEXORA_SECURITY_TOKEN_SECRET="$(openssl rand -hex 32)"
# MySQL: the two passwords are set in MySQL at its first start
kubectl -n lexora create secret generic lexora-secrets \
  --from-literal=LEXORA_DB_PASSWORD="$(openssl rand -hex 24)" \
  --from-literal=MYSQL_ROOT_PASSWORD="$(openssl rand -hex 24)" \
  --from-literal=LEXORA_SECURITY_TOKEN_SECRET="$(openssl rand -hex 32)"
```

The token secret signs the sessions: keep it as long as you want them to survive restarts. Changing it logs everyone
out. The MySQL passwords are only read when MySQL creates its database: changing them in the Secret afterwards
breaks the connection.

### 3. Apply

```bash
kubectl kustomize deploy/k8s/<overlay> | less          # what will be applied
kubectl apply -k deploy/k8s/<overlay>
kubectl -n lexora rollout status deployment/lexora --timeout=5m
kubectl -n lexora logs deployment/lexora | grep -E 'ChangeSet|Started LexoraApplication'
```

At its first start, the application creates the 28 tables in the empty database: the change sets run, then
`Started LexoraApplication`. With MySQL it waits for `lexora-mysql-0` first, restarting meanwhile.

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
  cat > first-user.sql <<'SQL'
  INSERT INTO all_users (user_name, user_pswd, user_first_name, user_last_name, user_shortcut)
  VALUES ('admin', md5('<a temporary password of your own>'), 'Admin', 'Lexora', 'adm');
  INSERT INTO all_grants (gran_user_name, gran_module_name, gran_page_name) VALUES ('admin', 'admin', 'users');
  SQL
  # PostgreSQL
  kubectl -n <pg-namespace> exec -i <pg-pod> -- psql -U lexora -d lexora < first-user.sql
  # MySQL
  kubectl -n lexora exec -i lexora-mysql-0 -- sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" lexora' < first-user.sql
  ```

## Switch-over

The day the office leaves the PHP application, its MySQL data moves into Lexora's database. The steps around it
(freeze, checks, telling the users) are those of [the switch-over checklist](go-live.md). This replaces its step 3.
Steps 1 and 2 of the checklist freeze the PHP application and dump it: `mabecoju-golive.sql`.

### With MySQL

The dump loads as it is, and Liquibase brings it up to date at the next start, as described in
[deployment, switch-over](deployment.md#switch-over).

```bash
kubectl -n lexora scale deployment/lexora --replicas=0
kubectl -n lexora exec lexora-mysql-0 -- sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE lexora; CREATE DATABASE lexora; GRANT ALL ON lexora.* TO lexora"'
kubectl -n lexora exec -i lexora-mysql-0 -- \
  sh -c 'mysql --default-character-set=utf8mb4 -u root -p"$MYSQL_ROOT_PASSWORD" lexora' < mabecoju-golive.sql
kubectl -n lexora scale deployment/lexora --replicas=1
kubectl -n lexora logs -f deployment/lexora           # from "0001 … MARK_RAN" to "Started LexoraApplication"
```

### With PostgreSQL

1. **Stop Lexora** and make sure its database is empty. A test import or a first user would make the import refuse it.

   ```bash
   kubectl -n lexora scale deployment/lexora --replicas=0
   ```

   If it holds anything, back it up ("Backup now", below), start the backup shell, then empty every table. **This deletes
   all the data in Lexora:**

   ```bash
   kubectl -n lexora apply -f deploy/k8s/postgresql/tools/backup-shell.yaml
   kubectl -n lexora wait --for=condition=Ready pod/lexora-backup-shell
   kubectl -n lexora exec -i lexora-backup-shell -- sh -c 'psql -v ON_ERROR_STOP=1 "${LEXORA_DB_URL#jdbc:}"' <<'SQL'
   DO $$
   BEGIN
     EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('%I', tablename), ', ') || ' RESTART IDENTITY'
              FROM pg_tables WHERE schemaname = current_schema() AND tablename NOT LIKE 'databasechangelog%');
   END $$;
   SQL
   ```

2. **Start the temporary MySQL** and load the dump into it:

   ```bash
   kubectl -n lexora create secret generic lexora-import --from-literal=MYSQL_ROOT_PASSWORD="$(openssl rand -hex 24)"
   kubectl apply -k deploy/k8s/postgresql/switch-over
   kubectl -n lexora wait --for=condition=Ready pod/lexora-mysql --timeout=5m
   kubectl -n lexora exec -i lexora-mysql -- \
     sh -c 'mysql --default-character-set=utf8mb4 -u root -p"$MYSQL_ROOT_PASSWORD" legacy' < mabecoju-golive.sql
   ```

   The character set matters: the client of the pod defaults to latin1, which would garble « Müller » into « MÃ¼ller » if the
   dump did not set it itself (mysqldump writes `SET NAMES utf8mb4` at its top).

3. **Import.** The Job was created suspended. Starting it runs Lexora once in import mode:

   ```bash
   kubectl -n lexora patch job lexora-import -p '{"spec":{"suspend":false}}'
   kubectl -n lexora logs -f job/lexora-import
   ```

   What the import does, in order:
   - It creates the tables in PostgreSQL, if they are not there yet.
   - It applies the changelog to the MySQL copy: the slip links and the data corrections of 2026-11-01, as Lexora does on MySQL.
   - It copies every table in one transaction. The log lists the rows per table and ends with `Import done: … rows in 28 tables`.

   On any error nothing is written to PostgreSQL. Fix the cause, then `kubectl delete -k deploy/k8s/postgresql/switch-over` and start again at step 2.

   ```bash
   kubectl -n lexora wait --for=condition=complete job/lexora-import --timeout=15m
   ```

4. **Start Lexora:**

   ```bash
   kubectl -n lexora scale deployment/lexora --replicas=1
   kubectl -n lexora rollout status deployment/lexora
   ```

5. **Clean up:** the temporary MySQL keeps the data only as long as its pod lives.

   ```bash
   kubectl delete -k deploy/k8s/postgresql/switch-over
   kubectl -n lexora delete secret lexora-import
   ```

Then continue with the checks of go-live.md (step 4) and **back up** right away (see below, "Backup now"). Keep
`mabecoju-golive.sql` with the backups.

**Going back:** the PHP application and its MySQL database are untouched. Until users have worked in Lexora,
unfreezing the PHP application is the way back.

## Update

```bash
# newTag: the SHA of the new commit of main (green CI), in deploy/k8s/<overlay>/kustomization.yaml
kubectl apply -k deploy/k8s/<overlay>
kubectl -n lexora rollout status deployment/lexora
```

The old pod stops before the new one starts (a few seconds without service). Liquibase applies new migrations at
startup, and they only go forward. Going back to an older image after a migration may require restoring the backup
taken before it. Take one before an update that brings migrations (see "Backup now").

After a change of the settings alone: `kubectl apply -k deploy/k8s/<overlay> && kubectl -n lexora rollout restart deployment/lexora`.

## Deploying from GitHub

`.github/workflows/cd.yml` does the update above for the PostgreSQL overlay, without a workstation. It backs up the
database, applies the manifests and the image of the same commit, and waits for the application to be ready. If the
backup fails, nothing is deployed.

- **By itself:** after each successful CI run of a push to `main`, when the repository variable `LEXORA_DEPLOY_MODE` is `continuous`. Otherwise nothing deploys by itself. It never replaces a commit by an older one.
- **By hand:** Actions → CD → Run workflow, with a commit of `main`, or none for the last one whose CI passed. Going back is the same with an earlier commit, unless a migration came in between (see "Update").

| Mode | `LEXORA_DEPLOY_MODE` | Required reviewer on `jcloud` |
|---|---|---|
| By hand only | `manual` (or not set) | no |
| Every merge, after one tap on Approve | `continuous` | yes |
| Every merge | `continuous` | no |

Each deployment interrupts the service until the new pod is ready. When a deployment fails after the backup, the application may be down: look at its
logs from a workstation. The repository is public and so are the logs of its workflows, so they show no application log.

Once:

1. **The deployer**, admin of the namespace `lexora` only: `kubectl apply -f deploy/k8s/ci-deployer.yaml`, with the cluster's own kubeconfig.
2. **Its kubeconfig**, in a temporary file, without showing the token. If the cluster's kubeconfig has a
   certificate authority, add it with `--certificate-authority=<ca.crt> --embed-certs` to `set-cluster`:

   ```bash
   K=$(mktemp)
   KUBECONFIG=$K kubectl config set-cluster lexora --server="$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')"
   KUBECONFIG=$K kubectl config set-credentials lexora-deployer \
     --token="$(kubectl -n lexora get secret lexora-deployer-token -o jsonpath='{.data.token}' | base64 -d)"
   KUBECONFIG=$K kubectl config set-context lexora-deployer --cluster=lexora --user=lexora-deployer --namespace=lexora
   KUBECONFIG=$K kubectl config use-context lexora-deployer
   KUBECONFIG=$K kubectl auth can-i create deployments -n lexora   # yes
   KUBECONFIG=$K kubectl auth can-i get nodes                      # no
   ```

3. **The environment** `jcloud` (Settings → Environments), limited to the branch `main`, with a required reviewer if wanted, and its secrets:

   ```bash
   gh secret set LEXORA_KUBECONFIG --env jcloud < "$K" && rm "$K"
   gh secret set LEXORA_KUSTOMIZATION --env jcloud < .env/deploy/kustomization.yaml
   ```

   The second is the overlay of the instance (host name, database address), kept out of the repository. It lies in `.env/deploy/`, and refers to `../../deploy/k8s/postgresql`. Set the secret again after each change of it.
4. **The mode:** `gh variable set LEXORA_DEPLOY_MODE --body continuous` (or `manual`).

The workflow sets `newTag` itself, so the one in `.env/deploy/kustomization.yaml` grows old: before applying that file
from a workstation, set it to the running version (see "Operate"), or the application goes back to an older one.
Changes of `base/namespace.yaml` and of `ci-deployer.yaml` are applied by hand: the deployer may not make them.

If the token leaks: `kubectl -n lexora delete secret lexora-deployer-token`, then steps 1 to 3 again.

## Backups

Every night at 02:30, `lexora-backup` writes a dump to the volume `lexora-backups` and deletes those older than 30 days.
Neither dump stops the application.

- **PostgreSQL:** `lexora-YYYY-MM-DD-HHMM.dump`, in `pg_dump`'s custom format. It doesn't replace the cluster's own PostgreSQL backups, if any. It holds Lexora alone, ready to restore. `pg_dump` refuses a server newer than itself: after an upgrade of the cluster's PostgreSQL, raise the image in `backup.yaml` and `tools/backup-shell.yaml`.
- **MySQL:** `lexora-YYYY-MM-DD-HHMM.sql.gz`, from `mysqldump --single-transaction`.

- **Backup now:** `kubectl -n lexora create job --from=cronjob/lexora-backup backup-$(date +%Y%m%d%H%M)`.
- **Last success:** `kubectl -n lexora get cronjob lexora-backup -o jsonpath='{.status.lastSuccessfulTime}'`. Empty: no nightly backup has ever succeeded.
- **Last runs:** `kubectl -n lexora get jobs`, and `kubectl -n lexora logs job/<name>`.
- **Off-site:** a volume of the cluster does not survive the cluster. Copy the dumps elsewhere regularly:

  ```bash
  kubectl -n lexora apply -f deploy/k8s/<overlay>/tools/backup-shell.yaml
  kubectl -n lexora wait --for=condition=Ready pod/lexora-backup-shell
  kubectl -n lexora exec lexora-backup-shell -- ls -lh /backups
  kubectl -n lexora cp lexora-backup-shell:/backups/<file> ./<file>
  ```

- **Restore** (with the backup shell running). Copy the dump to the workstation as above, and decrypt it on the way (it
  asks for the passphrase). For a dump in clear, use `cat <file>` instead of the `openssl` command:

  ```bash
  decrypt() { openssl cms -decrypt -binary -inform DER -inkey lexora-backup.key -in "$1"; }
  kubectl -n lexora scale deployment/lexora --replicas=0
  # PostgreSQL
  decrypt <file>.dump.cms | kubectl -n lexora exec -i lexora-backup-shell -- sh -c \
    'pg_restore --dbname="${LEXORA_DB_URL#jdbc:}" --clean --if-exists --no-owner --single-transaction'
  # MySQL
  decrypt <file>.sql.gz.cms | gunzip | kubectl -n lexora exec -i lexora-backup-shell -- mysql -h lexora-mysql -u root lexora
  kubectl -n lexora scale deployment/lexora --replicas=1
  ```

- **Test a restore** once a month into a scratch database, check a few counts, then drop it. With PostgreSQL, create it with `CREATE DATABASE restore_test OWNER lexora …` as in step 1, then restore as above with `restore_test` in the URL. With MySQL, `CREATE DATABASE restore_test` from the backup shell, then restore as above into `restore_test`.
- When done: `kubectl -n lexora delete pod lexora-backup-shell`.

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
3. Give the public key to the cluster:

   ```bash
   kubectl -n lexora create configmap lexora-backup-key --from-file=backup.crt
   ```

4. **Back up now, then decrypt and restore that dump** (below) before relying on it.

Dumps written before stay in clear until they are 30 days old; delete them once an encrypted one is verified.

### Encrypted connection to PostgreSQL

The driver encrypts the connection when the server offers it, and goes on in clear when it does not. See which:

```bash
kubectl -n lexora exec lexora-backup-shell -- sh -c \
  'psql "${LEXORA_DB_URL#jdbc:}" -c "SELECT ssl, version, cipher FROM pg_stat_ssl WHERE pid = pg_backend_pid()"'
```

When `ssl` is `t`, refuse to go on without it: add `?sslmode=require` to `LEXORA_DB_URL` (the application and the
backups both read it), apply, and restart the application. When it is `f`, turn TLS on in PostgreSQL first
(`ssl = on`, with a certificate). `require` encrypts without checking who answers; `verify-full` checks it too, and needs
the server's CA certificate.

## Operate

| | |
|---|---|
| Logs | `kubectl -n lexora logs deployment/lexora --since=1h` (MySQL: `kubectl -n lexora logs lexora-mysql-0`) |
| Logins | `kubectl -n lexora logs deployment/lexora \| grep -E 'Login\|Password'`: each login, failure and pause, with the user and the address. If everyone has the same internal address, the load balancer hides them: set `LEXORA_SECURITY_MAX_FAILURES_PER_ADDRESS=0`, or one attacker could pause the logins of all |
| State | `kubectl -n lexora get pods,ingress,certificate` |
| Restart | `kubectl -n lexora rollout restart deployment/lexora` (logs everyone out only if the token secret changed) |
| Health | `https://lexora.example.ch/actuator/health` |
| Running version | `kubectl -n lexora get deployment lexora -o jsonpath='{.spec.template.spec.containers[0].image}'` |

One replica, on purpose: ended sessions and login throttling are kept in the application's memory, and migrations run
at startup. Requests are 250m CPU and 768 MiB, with a limit of 1 GiB. The JVM takes 75 % of it. MySQL asks for 250m and
512 MiB, with a limit of 1 GiB.
