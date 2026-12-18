#!/bin/sh
# Dumps the jafar_management database from the running `mysql` Compose
# service and keeps the last N daily backups. Intended to run on the VPS
# host via cron, e.g.:
#   0 2 * * * cd /path/to/jafar-management-website && ./deploy/backup-mysql.sh
#
# Restore with:
#   gunzip -c deploy/backups/jafar_management-YYYY-MM-DD.sql.gz | \
#     docker compose exec -T mysql mysql -u root -p"$MYSQL_ROOT_PASSWORD" jafar_management
#
# Requires MYSQL_ROOT_PASSWORD in the environment (the same .env Compose
# uses — run this script with `env $(cat .env | xargs) ./deploy/backup-mysql.sh`
# or source .env first).

set -eu

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_DIR="$(cd "$(dirname "$0")" && pwd)/backups"
DATE="$(date +%Y-%m-%d)"
OUT_FILE="$BACKUP_DIR/jafar_management-$DATE.sql.gz"

if [ -z "${MYSQL_ROOT_PASSWORD:-}" ]; then
    echo "MYSQL_ROOT_PASSWORD is not set; refusing to run." >&2
    exit 1
fi

mkdir -p "$BACKUP_DIR"

docker compose exec -T mysql \
    mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction jafar_management \
    | gzip > "$OUT_FILE"

find "$BACKUP_DIR" -name 'jafar_management-*.sql.gz' -mtime +"$RETENTION_DAYS" -delete

echo "Backup written to $OUT_FILE"
