#!/bin/sh
# Run on the Pi, from its desktop user: sets up everything the clock needs. Safe to run again.
set -e
APP="$HOME/piclock-app"
VOICE_DIR="$HOME/piclock-voice"
VOICE=vits-piper-en_GB-alba-medium
MODEL=en_GB-alba-medium.onnx
ABS_DIR="$HOME/audiobookshelf"
ABS_IMAGE=ghcr.io/advplyr/audiobookshelf:3.0.1
ABS_URL=http://localhost:13378
NVM_VERSION=v0.42.0

# Your own version of a file is never overwritten.
write_if_missing() {
  if [ -e "$1" ]; then
    cat > /dev/null
    echo "kept your $1: compare it with install.sh"
  else
    mkdir -p "$(dirname "$1")"
    cat > "$1"
  fi
}

voice_works() {
  echo "It's ready." | "$VOICE_DIR/venv/bin/piper" -m "$VOICE_DIR/$MODEL" -f "$VOICE_DIR/test.wav" > /dev/null 2>&1
}

# Piper and Alba's voice, about 260 MB. Chained with &&, as set -e is off inside an if.
install_voice() {
  mkdir -p "$VOICE_DIR" &&
  python3 -m venv "$VOICE_DIR/venv" &&
  "$VOICE_DIR/venv/bin/pip" install -q piper-tts==1.9.2 &&
  curl -fsSL -o "$VOICE_DIR/voice.tar.bz2" "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$VOICE.tar.bz2" &&
  tar xjf "$VOICE_DIR/voice.tar.bz2" -C "$VOICE_DIR" &&
  mv "$VOICE_DIR/$VOICE/$MODEL" "$VOICE_DIR/$VOICE/$MODEL.json" "$VOICE_DIR/" &&
  rm -r "$VOICE_DIR/voice.tar.bz2" "${VOICE_DIR:?}/$VOICE"
}

# The app's Node, the one systemd/piclock.service runs.
with_node() {
  NODE_VERSION=22 "$HOME/.nvm/nvm-exec" "$@"
}

install_node() {
  if [ ! -x "$HOME/.nvm/nvm-exec" ]; then
    mkdir -p "$HOME/.nvm"
    curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/$NVM_VERSION/install.sh" | PROFILE=/dev/null NVM_DIR="$HOME/.nvm" bash
  fi
  with_node node --version > /dev/null 2>&1 || bash -c '. "$HOME/.nvm/nvm.sh" && nvm install 22'
}

has_token() {
  grep -q '^ABS_TOKEN=.' "$APP/.env"
}

abs_answers() {
  curl -s -o /dev/null "$ABS_URL"
}

# The label marks it as ours, to be updated here. The desktop user owns the data.
run_audiobookshelf() {
  mkdir -p "$ABS_DIR/config" "$ABS_DIR/metadata" "$ABS_DIR/podcasts" &&
  sudo docker run -d --name audiobookshelf --label piclock --restart unless-stopped \
    --user "$(id -u):$(id -g)" -p 13378:80 \
    -v "$ABS_DIR/config:/config" -v "$ABS_DIR/metadata:/metadata" -v "$ABS_DIR/podcasts:/podcasts" \
    "$ABS_IMAGE" > /dev/null
}

wait_for_audiobookshelf() {
  curl -sf -o /dev/null --retry 60 --retry-delay 1 --retry-all-errors "$ABS_URL/status"
}

# Only one that install.sh made, and only when ABS_IMAGE has changed. A new version may change the
# database for good, so the old one is kept in config-backup.
update_audiobookshelf() {
  ours=$(sudo docker ps -aq --filter name='^audiobookshelf$' --filter label=piclock 2> /dev/null)
  if [ -z "$ours" ]; then return 0; fi
  if [ "$(sudo docker inspect -f '{{.Config.Image}}' audiobookshelf)" = "$ABS_IMAGE" ]; then return 0; fi
  echo "updating Audiobookshelf"
  sudo docker pull -q "$ABS_IMAGE" > /dev/null &&
  sudo docker stop audiobookshelf > /dev/null &&
  rm -rf "$ABS_DIR/config-backup" &&
  cp -a "$ABS_DIR/config" "$ABS_DIR/config-backup" &&
  sudo docker rm audiobookshelf > /dev/null &&
  run_audiobookshelf &&
  wait_for_audiobookshelf
}

# Audiobookshelf's own packages for Debian are Intel only, so it runs in Docker.
# Without the recommended extras, one of which asks about restarting services on every later apt install.
start_audiobookshelf() {
  { command -v docker > /dev/null || sudo apt-get install -y --no-install-recommends docker.io docker-cli; } &&
  if sudo docker container inspect audiobookshelf > /dev/null 2>&1; then
    sudo docker start audiobookshelf > /dev/null
  else
    run_audiobookshelf
  fi &&
  wait_for_audiobookshelf
}

ask_password() {
  trap 'stty echo; exit 1' INT TERM
  stty -echo
  while
    printf 'Password: '; read -r ABS_PASSWORD; echo
    printf 'Again: '; read -r again; echo
    [ -z "$ABS_PASSWORD" ] || [ "$ABS_PASSWORD" != "$again" ]
  do echo "Empty, or not the same twice. Once more."; done
  stty echo
  trap - INT TERM
}

save_token() {
  { grep -v '^ABS_TOKEN=' "$APP/.env"; echo "ABS_TOKEN=$1"; } > "$APP/.env.new" &&
  chmod 600 "$APP/.env.new" &&
  mv "$APP/.env.new" "$APP/.env"
}

# An Audiobookshelf you already have is never touched: one that install.sh did not make, or anything on
# its port.
install_audiobookshelf() {
  if has_token; then update_audiobookshelf; return; fi
  abs_answers || start_audiobookshelf || return 1
  if ! curl -s "$ABS_URL/status" | grep -q '"isInit":false'; then
    echo "Audiobookshelf already has an account: give it a podcast library, make an API key" >&2
    echo "(Settings → Users → API Keys), and put it in $APP/.env as ABS_TOKEN" >&2
    return 1
  fi
  if [ ! -t 0 ]; then echo "run this in a terminal, to choose an Audiobookshelf account" >&2; return 1; fi
  echo "Choose the account for Audiobookshelf, where you add podcasts."
  printf 'Username [%s]: ' "$(id -un)"; read -r ABS_USER
  ask_password
  token=$(ABS_USER="${ABS_USER:-$(id -un)}" ABS_PASSWORD="$ABS_PASSWORD" \
    with_node node --import tsx server/setupAudiobookshelf.ts) &&
  save_token "$token"
}

# A source that no longer answers is no reason to stop: a package that is really missing stops the next step.
sudo apt-get update || echo "some package sources did not answer: carrying on" >&2
# What is there already is left as it is: Chromium may be showing the clock.
sudo apt-get install -y --no-upgrade mpv kanshi swayidle chromium curl bzip2 python3-venv
cd "$APP"
install_node
# --no-save: npm would otherwise rewrite package-lock.json, and the next git pull would refuse.
with_node npm install --no-save
# deploy.sh compares this with its own lock file, to tell when the packages are out of date.
cp package-lock.json node_modules/.deployed-lock.json

if [ ! -e .env ]; then cp .env.example .env; fi
chmod 600 .env
# Allowed to fail, like the voice: the clock and its alarms work without podcasts.
install_audiobookshelf || no_podcasts=1

with_node npm run build

# The scale is for the desktop, which is too small to touch without it. The clock looks the same at
# any scale, but not every one fills the screen: 1.6 leaves a row of pixels empty.
write_if_missing "$HOME/.config/kanshi/config" <<'END'
profile {
  output DSI-2 transform 270 scale 1.5
}
END
write_if_missing "$HOME/.config/labwc/autostart" <<'END'
kanshi &
systemctl --user import-environment WAYLAND_DISPLAY
systemctl --user restart piclock-kiosk
END

# The way back from the desktop: a button in the taskbar, and an icon. The file manager asks before
# running a program, except through a link to one in /usr/share or /usr/local/share.
sudo mkdir -p /usr/local/share/applications
sudo tee /usr/local/share/applications/piclock.desktop > /dev/null <<END
[Desktop Entry]
Type=Application
Name=Clock
Icon=$APP/dist/clock.svg
Exec=systemctl --user start piclock-kiosk
END
write_if_missing "$HOME/.config/wf-panel-pi/wf-panel-pi.ini" <<'END'
[panel]
launchers=piclock x-www-browser pcmanfm x-terminal-emulator
END
write_if_missing "$HOME/Desktop/piclock.desktop" <<END
[Desktop Entry]
Type=Link
Name=Clock
Icon=$APP/dist/clock.svg
URL=/usr/local/share/applications/piclock.desktop
END

# Power off, in Settings.
echo "$(id -un) ALL=(ALL) NOPASSWD: /sbin/shutdown" | sudo tee /etc/sudoers.d/piclock > /dev/null
sudo chmod 440 /etc/sudoers.d/piclock

systemctl --user enable "$APP/systemd/piclock.service"
systemctl --user link "$APP/systemd/piclock-kiosk.service" "$APP/systemd/piclock-desktop.service"
systemctl --user daemon-reload
systemctl --user restart piclock
systemctl --user try-restart piclock-kiosk

# Last, and allowed to fail: the alarm rings without it.
voice_works || { install_voice && voice_works; } || no_voice=1

echo "✓ installed"
if [ -n "$no_podcasts" ]; then echo "but without podcasts, for the reason above: run this again to retry" >&2; fi
if [ -n "$no_voice" ]; then echo "but without the alarm's voice: run this again to retry" >&2; fi
