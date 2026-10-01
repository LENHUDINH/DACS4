#!/bin/sh
# Cài server thành dịch vụ chạy nền: tự bật khi đăng nhập Mac, tự chạy lại khi crash.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.hengap.server"
PORT="${SERVER_PORT:-8090}"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PYTHON="$(command -v python3 || true)"
[ -n "$PYTHON" ] || { echo "Cần python3 trong PATH." >&2; exit 1; }
mkdir -p "$HOME/Library/LaunchAgents" "$ROOT/logs"

cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$PYTHON</string>
        <string>$ROOT/scripts/serve-forever.py</string>
    </array>
    <key>WorkingDirectory</key><string>$ROOT</string>
    <key>EnvironmentVariables</key>
    <dict><key>SERVER_PORT</key><string>$PORT</string></dict>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>StandardOutPath</key><string>$ROOT/logs/launchd.out.log</string>
    <key>StandardErrorPath</key><string>$ROOT/logs/launchd.err.log</string>
</dict>
</plist>
PLISTEOF

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null || launchctl load -w "$PLIST"
echo "Đã cài dịch vụ '$LABEL' (cổng $PORT)."
echo "Chờ ~30 giây rồi lấy link:  sh $ROOT/scripts/link.sh"
echo "Xem trạng thái:            sh $ROOT/scripts/status-server.sh"
