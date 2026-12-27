#!/bin/sh
# Run on the Pi, from its desktop user: sets up everything the clock needs. Safe to run again.
set -e
APP="$HOME/piclock-app"
VOICE_DIR="$HOME/piclock-voice"
VOICE=vits-piper-en_GB-alba-medium
MODEL=en_GB-alba-medium.onnx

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

sudo apt-get install -y mpv kanshi swayidle
cd "$APP"
npm install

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

systemctl --user enable --now "$APP/systemd/piclock.service"
systemctl --user link "$APP/systemd/piclock-kiosk.service" "$APP/systemd/piclock-desktop.service"

# Last, and allowed to fail: the alarm rings without it.
if voice_works || { install_voice && voice_works; }; then
  echo "✓ installed"
else
  echo "✓ installed, but without the alarm's voice: run this again to retry" >&2
fi
