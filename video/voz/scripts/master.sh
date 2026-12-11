#!/usr/bin/env bash
# Paso 5 · Masteriza vocos/*.wav → final/*.wav: EQ y compresión suaves, cada línea a −18,5 LUFS y limitador.
# Correr desde video/voz/trabajo/:  sh ../scripts/master.sh     (necesita ffmpeg)
set -e
mkdir -p final tmp
MASTER="highpass=f=70,equalizer=f=120:t=q:w=1:g=1.5,equalizer=f=280:t=q:w=1:g=-2,equalizer=f=3200:t=q:w=1.2:g=1,highshelf=f=6000:g=-3,lowpass=f=9500:p=2,acompressor=threshold=-22dB:ratio=2.5:attack=15:release=150:makeup=2"
for f in vocos/*.wav; do n=$(basename "$f")
  ffmpeg -nostdin -loglevel error -y -i "$f" -af "$MASTER" -ar 24000 -ac 1 tmp/m.wav
  I=$(ffmpeg -nostdin -i tmp/m.wav -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
  g=$(python3 -c "print(-18.5-($I))")
  ffmpeg -nostdin -loglevel error -y -i tmp/m.wav -af "volume=${g}dB,alimiter=limit=0.84:attack=2:release=50:level=false" \
    -ar 24000 -ac 1 -c:a pcm_s16le "final/$n"
  echo "$n  $I → -18.5 LUFS"
done
