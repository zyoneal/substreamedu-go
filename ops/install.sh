#!/usr/bin/env bash
# Installs or updates the release and backup units. Run as root on the VPS after changing ops/.
# The backup timer starts at once. The release timer keeps its state: turning it on is a separate decision.
set -euo pipefail
cd "$(dirname "$0")"
lib=/usr/local/lib/substreamedu
install -d -m 755 "$lib"
install -m 755 release.sh backup.sh "$lib/"
install -m 644 eligible.jq "$lib/"

unit() { # name, description, command, timer lines
  cat >"/etc/systemd/system/$1.service" <<EOF
[Unit]
Description=$2
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=HOME=/root
ExecStart=$3
TimeoutStartSec=1h
Nice=10
EOF
  cat >"/etc/systemd/system/$1.timer" <<EOF
[Unit]
Description=$2

[Timer]
$4

[Install]
WantedBy=timers.target
EOF
}
unit substreamedu-release "SubStreamEdu release of the approved main commit" "$lib/release.sh" $'OnBootSec=2min\nOnUnitInactiveSec=2min'
unit substreamedu-backup "SubStreamEdu daily backup" "$lib/backup.sh daily" $'OnCalendar=*-*-* 03:30:00\nPersistent=true'
systemctl daemon-reload
systemctl enable --now substreamedu-backup.timer
systemctl is-enabled --quiet substreamedu-release.timer ||
  echo "Automatic releases are off. To turn them on: systemctl enable --now substreamedu-release.timer"
