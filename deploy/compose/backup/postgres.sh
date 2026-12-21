#!/bin/bash
# Nightly dump of the lexora database: /backups/lexora-YYYY-MM-DD-HHMM.dump (pg_dump custom format, restored with
# pg_restore), the last BACKUP_KEEP_DAYS days kept. Runs in the postgres:17 image (pg_dump, GNU date). The connection
# comes from PGHOST, PGUSER, PGDATABASE and PGPASSWORD.
#   backup.sh       wait for BACKUP_AT (02:30 by default) every day
#   backup.sh now   one backup, then exit
set -euo pipefail

at="${BACKUP_AT:-02:30}"
keep="${BACKUP_KEEP_DAYS:-30}"

backup() {
  local file="/backups/lexora-$(date +%F-%H%M).dump"
  # a consistent snapshot without stopping the application
  pg_dump --format=custom --no-owner --file="$file.part"
  mv "$file.part" "$file"
  find /backups -name 'lexora-*.dump' -mtime +"$keep" -delete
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
