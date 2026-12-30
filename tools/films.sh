#!/bin/bash
# The five example films: from tools/films (big recordings) to films/, and their shot files, with the small samples, into the skill.   tools/films.sh [number]
set -euo pipefail
cd "$(dirname "$0")/.."
for shot in tools/films/${1:-}*.json; do
  name=$(basename "$shot" .json)
  sed -e 's#../footage/landing#../samples/website#; s#../footage/phone#../samples/phone-app#; s#../footage/tablet#../samples/tablet-app#; s#../footage/rider#../samples/rider-app#; s#../footage/#../samples/#' "$shot" > "skills/device-frames/examples/$name.json"
  [ "${DRY:-}" ] || nice -n 10 node skills/device-frames/scripts/frames.mjs render "$shot" -o "films/$name.mp4" | tail -1
done
