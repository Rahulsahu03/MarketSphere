#!/usr/bin/env bash
set -euo pipefail
BACKUP_FILE="marketsphere_backup_$(date +%Y%m%d_%H%M%S).sql"
pg_dump "$DATABASE_URL" > "$BACKUP_FILE"
echo "Backup created: $BACKUP_FILE"
# Restore command:
# psql "$DATABASE_URL" < "$BACKUP_FILE"
