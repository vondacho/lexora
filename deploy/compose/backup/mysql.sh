#!/bin/bash
# Nightly dump of the lexora database: /backups/lexora-YYYY-MM-DD-HHMM.sql.gz, the last BACKUP_KEEP_DAYS days kept.
# Runs in the mysql:8.4 image of mysql.yaml (mysqldump, gzip, GNU date). The password comes from MYSQL_PWD.
#   backup.sh       wait for BACKUP_AT (02:30 by default) every day
#   backup.sh now   one backup, then exit
set -euo pipefail

at="${BACKUP_AT:-02:30}"
keep="${BACKUP_KEEP_DAYS:-30}"

# encrypts with the office's public key when there is one (docs, "Encrypted backups"): only its private key, kept
# elsewhere, reads the dump again
cert=/etc/lexora/backup.crt
encrypt() {
  if [ -f "$cert" ]; then openssl cms -encrypt -binary -stream -aes-256-gcm -outform DER -recip "$cert"; else cat; fi
}
suffix=""
if [ -f "$cert" ]; then suffix=.cms; else echo "WARNING: no $cert, the backups are NOT encrypted" >&2; fi

backup() {
  local file="/backups/lexora-$(date +%F-%H%M).sql.gz$suffix"
  # InnoDB: a consistent snapshot without locking the application
  mysqldump -h mysql -u root --single-transaction --routines --triggers --no-tablespaces lexora | gzip | encrypt > "$file.part"
  mv "$file.part" "$file"
  find /backups -name 'lexora-*.sql.gz*' -mtime +"$keep" -delete
  echo "$(date '+%F %T') backup written: $file ($(du -h "$file" | cut -f1))"
}

if [ "${1:-}" = "now" ]; then
  backup
  exit 0
fi

echo "$(date '+%F %T') backups every day at $at, kept $keep days"
while true; do
  now=$(date +%s)
  next=$(date -d "today $at" +%s)
  [ "$next" -le "$now" ] && next=$(date -d "tomorrow $at" +%s)
  sleep $((next - now))
  # a process of its own: in "backup || …" bash would go on after a failed dump
  /bin/bash "$0" now || echo "$(date '+%F %T') backup FAILED" >&2
done
