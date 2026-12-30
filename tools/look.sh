#!/bin/bash
# tools/look.sh OUT.jpg COLUMNS "device:finish[:camera[:set]]" …   stills of several devices on one sheet (SCREEN=picture)
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"; out="$1"; cols="$2"; shift 2
tmp=$(mktemp -d); i=0
for one in "$@"; do
  IFS=: read -r device finish camera set <<<"$one"
  nice -n 10 node "$here/skills/device-frames/scripts/frames.mjs" still "${SCREEN:-$here/tools/out/dummy/landing-y0.png}" --device "$device" ${finish:+--finish $finish} --camera "${camera:-left}" --set "${set:-studio}" --duration 2 --size "${SIZE:-960x640}" -o "$tmp/$(printf %03d $i).png" >/dev/null
  i=$((i+1))
done
ffmpeg -loglevel error -y -framerate 1 -pattern_type glob -i "$tmp/*.png" -vf "tile=${cols}x$(( (i + cols - 1) / cols )):padding=4" -frames:v 1 -update 1 -q:v 2 "$out"; rm -rf "$tmp"; echo "$out"
