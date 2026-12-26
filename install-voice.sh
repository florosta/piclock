#!/bin/sh
# Run once on the Pi: puts Piper and Alba's voice (about 260 MB) in ~/piclock-voice
set -e
DIR="$HOME/piclock-voice"
VOICE=vits-piper-en_GB-alba-medium

mkdir -p "$DIR"
cd "$DIR"
python3 -m venv venv
venv/bin/pip install -q piper-tts==1.9.2
curl -fsSL -o voice.tar.bz2 "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/$VOICE.tar.bz2"
tar xjf voice.tar.bz2
mv "$VOICE"/en_GB-alba-medium.onnx "$VOICE"/en_GB-alba-medium.onnx.json .
rm -r voice.tar.bz2 "$VOICE"
echo "It's ready." | venv/bin/piper -m en_GB-alba-medium.onnx -f test.wav
echo "✓ voice installed in $DIR"
