#!/bin/sh
# Trạng thái server + link hiện tại.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${SERVER_PORT:-8090}"
echo "== Dịch vụ launchd =="
if launchctl print "gui/$(id -u)/com.hengap.server" >/dev/null 2>&1; then
  launchctl print "gui/$(id -u)/com.hengap.server" 2>/dev/null | awk '/state = running|pid = |last exit code/{print "  "$0}' | head -4
else
  echo "  (chưa cài)"
fi
echo "== App Java (cổng $PORT) =="
lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | tail -n +2 | awk '{print "  pid",$2,$9}' || true
echo "== Tunnel =="
pgrep -fl cloudflared 2>/dev/null | sed 's/^/  /' || echo "  (không chạy)"
echo "== MySQL =="
(nc -z 127.0.0.1 3306 && echo "  đang chạy") || echo "  ĐANG TẮT"
echo "== Link =="
[ -f "$ROOT/logs/current-link.txt" ] && sed 's/^/  /' "$ROOT/logs/current-link.txt" || echo "  (chưa có)"
