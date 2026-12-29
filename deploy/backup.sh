#!/usr/bin/env bash
# Saves the database on the server. Started every night by deck-tracker-backup.timer.
set -euo pipefail

KEEP=14
MIN_FREE_MB=1000

mkdir -p /var/lib/deck-tracker/backups
cd /var/lib/deck-tracker/backups
rm -f night-*.part
if [ "$(df -Pm . | awk 'NR == 2 { print $4 }')" -lt "$MIN_FREE_MB" ]; then
  echo "Less than $MIN_FREE_MB MB are free, so there is no backup tonight." >&2
  exit 1
fi
file=night-$(date +%Y-%m-%d).dump
pg_dump --format=custom --file="$file.part" deck-tracker
mv "$file.part" "$file"
# Only now, so that the old backups stay when the new one fails.
find . -name 'night-*.dump' | sort -r | tail -n "+$((KEEP + 1))" | xargs -r rm
