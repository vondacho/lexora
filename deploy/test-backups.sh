#!/bin/bash
# Checks the nightly backups of Compose and Kubernetes, for PostgreSQL and MySQL: each script runs in its own image
# with a public key, its dump must not be readable, then is decrypted with the private key and restored; and a dump
# that fails must not be reported as written. Needs docker, kubectl, yq and OpenSSL 3. Run by CI; only its own
# containers and a temporary folder are touched.
set -euo pipefail
cd "$(dirname "$0")"
id="lexora-backup-test-$$"
work=$(mktemp -d)
cleanup() {
  docker rm -fv "$id-postgres" "$id-postgres18" "$id-mysql" > /dev/null 2>&1 || true
  docker network rm "$id" > /dev/null 2>&1 || true
  # the dumps belong to the users of the images
  docker run --rm -v "$work:/work" postgres:17 rm -rf /work/out > /dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

openssl req -x509 -newkey rsa:4096 -days 2 -nodes -subj "/CN=test" -keyout "$work/key" -out "$work/backup.crt" 2> /dev/null
chmod 644 "$work/backup.crt"
decrypt() { openssl cms -decrypt -binary -inform DER -inkey "$work/key" -in "$1"; }

docker network create "$id" > /dev/null
docker run -d --name "$id-postgres" --network "$id" --network-alias postgres \
  -e POSTGRES_USER=lexora -e POSTGRES_DB=lexora -e POSTGRES_PASSWORD=test postgres:17 > /dev/null
# the cluster's PostgreSQL, newer than the one of Compose: pg_dump refuses a server newer than itself
docker run -d --name "$id-postgres18" --network "$id" --network-alias postgres18 \
  -e POSTGRES_USER=lexora -e POSTGRES_DB=lexora -e POSTGRES_PASSWORD=test postgres:18 > /dev/null
docker run -d --name "$id-mysql" --network "$id" --network-alias mysql --network-alias lexora-mysql \
  -e MYSQL_DATABASE=lexora -e MYSQL_ROOT_PASSWORD=test mysql:8.4 > /dev/null
pg=postgres # the server psql and check talk to
psql() { docker exec -i "$id-$pg" psql -h 127.0.0.1 -qtA -v ON_ERROR_STOP=1 -U lexora "$@"; }
mysql() { docker exec -i -e MYSQL_PWD=test "$id-mysql" mysql -h 127.0.0.1 -N -u root "$@"; }
wait_for() { for _ in $(seq 90); do "$@" < /dev/null > /dev/null 2>&1 && return; sleep 1; done; echo "no answer: $*"; exit 1; }
wait_for mysql -e 'SELECT 1' lexora
rows="CREATE TABLE clients (name varchar(40)); INSERT INTO clients VALUES ('Élise Clientsecret'), ('Emile'), ('Zoé');"
for pg in postgres18 postgres; do
  wait_for psql -d lexora -c 'SELECT 1'
  psql -d lexora <<< "$rows"
done
mysql --default-character-set=utf8mb4 lexora <<< "$rows"

# run <name> <image> <script> <docker options...>: one backup into $work/out/<name>
run() {
  local name=$1 image=$2 script=$3
  shift 3
  mkdir -p "$work/out/$name"
  chmod 777 "$work/out/$name"
  docker run --rm --network "$id" -v "$work/out/$name:/backups" -v "$script:/backup.sh:ro" "$@" \
    --entrypoint /bin/bash "$image" -e /backup.sh now
}

# check <name>: one encrypted dump, which restores the three rows
check() {
  local name=$1 file restored
  file=$(ls "$work/out/$name"/*)
  [[ "$file" == *.cms ]] || { echo "$name: not encrypted: $file"; exit 1; }
  if { cat "$file"; gunzip -c "$file" 2> /dev/null || true; } | grep -aqE 'Clientsecret|PGDMP|CREATE TABLE'; then
    echo "$name: readable without the key"; exit 1
  fi
  if [[ "$name" == *postgres* ]]; then
    psql -d postgres -c "DROP DATABASE IF EXISTS restored" -c "CREATE DATABASE restored" 2> /dev/null
    decrypt "$file" | docker exec -i "$id-$pg" pg_restore -U lexora --dbname=restored --clean --if-exists --no-owner --single-transaction
    restored=$(psql -d restored -c "SELECT count(*) FROM clients")
  else
    mysql -e "DROP DATABASE IF EXISTS restored; CREATE DATABASE restored"
    decrypt "$file" | gunzip | mysql restored
    restored=$(mysql restored -e "SELECT count(*) FROM clients")
  fi
  [ "$restored" = 3 ] || { echo "$name: $restored rows restored instead of 3"; exit 1; }
  echo "$name: encrypted and restored"
}

compose_key=(-v "$work/backup.crt:/etc/lexora/backup.crt:ro")
pg_env=(-e PGHOST=postgres -e PGUSER=lexora -e PGDATABASE=lexora)
run compose-postgres postgres:17 "$PWD/compose/backup/postgres.sh" "${compose_key[@]}" "${pg_env[@]}" -e PGPASSWORD=test
check compose-postgres
run compose-mysql mysql:8.4 "$PWD/compose/backup/mysql.sh" "${compose_key[@]}" -e MYSQL_PWD=test
check compose-mysql

# the scripts and images of the CronJobs, as Kubernetes runs them: another user, a read-only root
for overlay in postgresql mysql; do
  kubectl kustomize "k8s/$overlay" | yq 'select(.kind == "CronJob") | .spec.jobTemplate.spec.template.spec.containers[0]' > "$work/$overlay.yaml"
  yq '.command[2]' "$work/$overlay.yaml" > "$work/$overlay.sh"
done
k8s_key=(-v "$work/backup.crt:/etc/lexora-backup/backup.crt:ro" --read-only --cap-drop ALL)
pg=postgres18
run k8s-postgres "$(yq .image "$work/postgresql.yaml")" "$work/postgresql.sh" "${k8s_key[@]}" --user 70:70 \
  -e LEXORA_DB_URL=jdbc:postgresql://postgres18:5432/lexora -e LEXORA_DB_USER=lexora -e PGPASSWORD=test
check k8s-postgres
run k8s-mysql "$(yq .image "$work/mysql.yaml")" "$work/mysql.sh" "${k8s_key[@]}" --user 999:999 -e MYSQL_PWD=test
check k8s-mysql

# a dump that fails
if run failing-postgres postgres:17 "$PWD/compose/backup/postgres.sh" "${compose_key[@]}" "${pg_env[@]}" -e PGPASSWORD=wrong 2> /dev/null; then
  echo "a failed dump was reported as a success"; exit 1
fi
if ls "$work/out/failing-postgres" | grep -v '\.part$'; then
  echo "a failed dump was kept as a backup"; exit 1
fi
echo "failing-postgres: reported as failed"
