#!/bin/sh
# Dừng dịch vụ, app Java VÀ tunnel (link sẽ hết hiệu lực).
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.hengap.server"
PORT="${SERVER_PORT:-8090}"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
if [ -f "$PLIST" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || launchctl unload "$PLIST" 2>/dev/null || true
  echo "Đã dừng dịch vụ $LABEL"
fi
pkill -f "serve-forever.py" 2>/dev/null && echo "Đã dừng bộ giám sát"
for pid in $(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null); do kill "$pid" 2>/dev/null && echo "Đã dừng app (pid $pid)"; done
pkill -f "cloudflared.*--url http://127.0.0.1:$PORT" 2>/dev/null && echo "Đã dừng tunnel"
pkill -x caffeinate 2>/dev/null && echo "Đã tắt chống ngủ"
rm -f "$ROOT/logs/current-link.txt"
echo "Xong. MySQL/XAMPP vẫn chạy."
