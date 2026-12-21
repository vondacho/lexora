#!/bin/bash
# Nightly dump of the lexora database: /backups/lexora-YYYY-MM-DD-HHMM.sql.gz, the last BACKUP_KEEP_DAYS days kept.
# Runs in the mysql:8.4 image of mysql.yaml (mysqldump, gzip, GNU date). The password comes from MYSQL_PWD.
#   backup.sh       wait for BACKUP_AT (02:30 by default) every day
#   backup.sh now   one backup, then exit
set -euo pipefail

at="${BACKUP_AT:-02:30}"
keep="${BACKUP_KEEP_DAYS:-30}"

backup() {
  local file="/backups/lexora-$(date +%F-%H%M).sql.gz"
  # InnoDB: a consistent snapshot without locking the application
  mysqldump -h mysql -u root --single-transaction --routines --triggers --no-tablespaces lexora | gzip > "$file.part"
  mv "$file.part" "$file"
  find /backups -name 'lexora-*.sql.gz' -mtime +"$keep" -delete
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
  backup || echo "$(date '+%F %T') backup FAILED" >&2
done
