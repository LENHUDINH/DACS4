#!/bin/sh
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.hengap.backup"
AGENTS="$HOME/Library/LaunchAgents"
PLIST="$AGENTS/$LABEL.plist"
[ -f "$ROOT/config/backup.env" ] || { echo "Thiếu config/backup.env; hãy cấu hình backup trước." >&2; exit 2; }
chmod 600 "$ROOT/config/backup.env"
mkdir -p "$AGENTS"
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$ROOT/scripts/backup.sh</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>BACKUP_ENV_FILE</key><string>$ROOT/config/backup.env</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>86400</integer>
  <key>StandardOutPath</key><string>$ROOT/logs/backup.log</string>
  <key>StandardErrorPath</key><string>$ROOT/logs/backup-error.log</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
chmod 600 "$PLIST"
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Đã cài backup mỗi ngày: $PLIST"
