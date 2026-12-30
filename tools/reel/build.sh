#!/bin/bash
# The showreel from nothing: bash tools/reel/build.sh [draft|best|sound]   (best: films/showreel.mp4, draft: tools/out/reel/draft.mp4, sound: only new music under the finished film)
set -e
cd "$(dirname "$0")/../.."
q=${1:-best}; out=films/showreel.mp4; [ "$q" = draft ] && out=tools/out/reel/draft.mp4
mkdir -p tools/out/reel films
[ -f tools/footage/landing-hero.mp4 ] || node skills/device-frames/scripts/record.mjs tools/dummy/recipes/landing-hero.json -o tools/footage/landing-hero.mp4
if [ "$q" = sound ]; then ffmpeg -loglevel error -y -i "$out" -map 0:v -c copy tools/out/reel/silent.mp4
else nice -n 10 node tools/reel/render.mjs "$q"; nice -n 10 node tools/reel/compose.mjs "$q" tools/out/reel/silent.mp4; fi
nice -n 10 node tools/reel/sound.mjs tools/out/reel/sound.wav
seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 tools/out/reel/silent.mp4)
ffmpeg -loglevel error -y -i tools/out/reel/silent.mp4 -i tools/out/reel/sound.wav -map 0:v -map 1:a -c:v copy -af "volume=-3dB,afade=t=out:st=$(echo "$seconds - 0.4" | bc):d=0.4" -c:a aac -b:a 256k -t "$seconds" -movflags +faststart "$out"
echo "✓ $out"
