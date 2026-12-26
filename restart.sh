#!/bin/sh
# Runs on the Pi — called by deploy.sh and labwc autostart
# The loop first, or it would start the server again
pkill -f "piclock-app/serve.sh" 2>/dev/null || true
pkill -f "tsx server" 2>/dev/null || true
sleep 1
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nohup sh /home/florence/piclock-app/serve.sh > /tmp/piclock.log 2>&1 &
echo "server started"
