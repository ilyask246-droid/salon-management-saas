#!/usr/bin/env bash
# Daily Postgres backup with 14-day rotation. Cron example (2:30 AM daily):
#   30 2 * * * /opt/salon-saas/scripts/backup-db.sh >> /var/log/salon-backup.log 2>&1
set -euo pipefail
BACKUP_DIR="${BACKUP_DIR:-/opt/salon-saas/backups}"
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%F-%H%M)
# Dump from the running db container (works for docker-compose.prod.yml).
docker compose -f "$(dirname "$0")/../docker-compose.prod.yml" exec -T db \
  pg_dump -U "${POSTGRES_USER:-salondesk}" "${POSTGRES_DB:-salondesk}" | gzip > "$BACKUP_DIR/salondesk-$STAMP.sql.gz"
# Rotate: delete backups older than 14 days.
find "$BACKUP_DIR" -name "salondesk-*.sql.gz" -mtime +14 -delete
echo "Backup written: $BACKUP_DIR/salondesk-$STAMP.sql.gz"
# Restore test:  gunzip -c backups/salondesk-YYYY-MM-DD-HHMM.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -U salondesk salondesk
