#!/bin/sh
# Build here, copy to the Pi, install Node and packages if they changed, restart its services (systemd/).
set -e

if [ -z "$1" ]; then
  echo "usage: deploy.sh <user>@<pi-ip>" >&2
  exit 1
fi
PI=$1

npm run build
# Before anything is copied: the new piclock.service runs only on this Node, and without it there is no
# alarm. The older Node stays, and the server runs on it until the restart.
if ! ssh "$PI" 'NODE_VERSION=24 ~/.nvm/nvm-exec node --version > /dev/null 2>&1 || bash -c ". ~/.nvm/nvm.sh && nvm install 24"'; then
  echo "nothing copied: Node 24 did not install on the Pi. The clock is as it was" >&2
  exit 1
fi
# --delete: a file dropped here would stay there, and break the build that install.sh runs. What is
# excluded is never deleted: the Pi's own settings and alarms are among it.
rsync -a --delete --exclude='node_modules' --exclude='.git' --exclude='.claude' --exclude='.env' --exclude='alarms.json*' --exclude='alarm-state.json*' --exclude='settings.json*' ./ "$PI:piclock-app/"

if ! ssh "$PI" 'systemctl --user is-enabled --quiet piclock'; then
  echo "copied, but not restarted: the Pi has no piclock service yet (README, step 2)" >&2
  exit 1
fi

# Installed to one side and swapped in whole, so a failed or interrupted install leaves the old ones.
# The lock file they came from is kept with them, to tell when they are out of date.
if ! ssh "$PI" 'set -e
  cd piclock-app
  if cmp -s package-lock.json node_modules/.deployed-lock.json; then exit 0; fi
  echo "installing packages: leave the Pi switched on"
  rm -rf .install
  mkdir .install
  cp package.json package-lock.json .install/
  (cd .install && NODE_VERSION=24 ~/.nvm/nvm-exec npm ci)
  cp package-lock.json .install/node_modules/.deployed-lock.json
  sync
  if [ -e node_modules ]; then mv node_modules .install/old; fi
  mv .install/node_modules node_modules
  rm -rf .install'; then
  echo "copied, but not restarted: the packages did not install. Deploy again before the Pi restarts" >&2
  exit 1
fi
ssh "$PI" 'systemctl --user daemon-reload && systemctl --user restart piclock && systemctl --user try-restart piclock-kiosk'
if ! ssh "$PI" 'curl -sf -o /dev/null --retry 30 --retry-delay 1 --retry-connrefused http://localhost:3000/api/alarms'; then
  echo "the server did not start: on the Pi, run journalctl --user-unit piclock -e" >&2
  exit 1
fi
echo "✓ deployed"
