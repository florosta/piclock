#!/bin/sh
# Build here, copy to the Pi, restart its services (systemd/).
set -e

if [ -z "$1" ]; then
  echo "usage: deploy.sh <pi-ip>" >&2
  exit 1
fi
PI=florence@$1

npm run build
rsync -a --exclude='node_modules' --exclude='.git' --exclude='.claude' --exclude='.env' --exclude='alarms.json*' --exclude='alarm-state.json*' ./ "$PI:piclock-app/"

if ! ssh "$PI" 'systemctl --user is-enabled --quiet piclock'; then
  echo "copied, but not restarted: the Pi has no piclock service yet (README, step 3)" >&2
  exit 1
fi
ssh "$PI" 'systemctl --user daemon-reload && systemctl --user restart piclock && systemctl --user try-restart piclock-kiosk'
if ! ssh "$PI" 'curl -sf -o /dev/null --retry 30 --retry-delay 1 --retry-connrefused http://localhost:3000/api/alarms'; then
  echo "the server did not start: on the Pi, run journalctl --user-unit piclock -e" >&2
  exit 1
fi
echo "✓ deployed"
