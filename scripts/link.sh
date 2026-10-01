#!/bin/sh
# In link chia sẻ hiện tại (không tạo tunnel mới).
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/logs/current-link.txt" ]; then
  cat "$ROOT/logs/current-link.txt"
else
  echo "Chưa có link. Chạy: sh $ROOT/scripts/install-service.sh" >&2
  exit 1
fi
