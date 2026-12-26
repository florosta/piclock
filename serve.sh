#!/bin/sh
# Runs the server, and starts it again whenever it stops: no server, no alarm.
# Started by restart.sh, which also stops it.
cd "$(dirname "$0")"
while true; do
  NODE_ENV=production ./node_modules/.bin/tsx server/index.ts
  echo "server stopped ($?), starting again"
  sleep 2
done
