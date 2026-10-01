#!/bin/sh
set -eu
umask 077

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${BACKUP_ENV_FILE:-$ROOT/config/backup.env}"
if [ ! -f "$ENV_FILE" ]; then
  echo "Thiếu $ENV_FILE; hãy tạo từ config/backup.env.example trước." >&2
  exit 2
fi
. "$ENV_FILE"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/logs/backups/automatic}"
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-dating_app_public}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:-}"
UPLOAD_DIR="${APP_UPLOAD_DIR:-$ROOT/uploads}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
TMP="$BACKUP_DIR/.${STAMP}.sql.tmp"
trap 'rm -f "$TMP"' EXIT HUP INT TERM

if [ -n "$DB_PASSWORD" ]; then
  MYSQL_PWD="$DB_PASSWORD" mysqldump --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --single-transaction --routines --triggers --events "$DB_NAME" > "$TMP"
else
  mysqldump --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" --single-transaction --routines --triggers --events "$DB_NAME" > "$TMP"
fi
mv "$TMP" "$BACKUP_DIR/${DB_NAME}-${STAMP}.sql"
if [ -d "$UPLOAD_DIR" ]; then
  tar -czf "$BACKUP_DIR/uploads-${STAMP}.tgz" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
fi
find "$BACKUP_DIR" -type f -mtime +14 -delete
printf 'Đã sao lưu %s và uploads vào %s\n' "$DB_NAME" "$BACKUP_DIR"
