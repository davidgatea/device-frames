#!/bin/bash
# Makes the small sample clips inside the skill from tools/footage (recorded with tools/dummy/recipes).
cd "$(dirname "$0")/.."
enc() { nice -n 10 ffmpeg -loglevel error -y -i "tools/footage/$1.mp4" -t "$3" -vf "scale=${2}:flags=lanczos" -c:v libx264 -preset slow -crf "$4" -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -an -movflags +faststart "skills/device-frames/samples/$5.mp4"; }
enc landing 1920:-2 11.2 24 website; enc phone 786:-2 10.4 24 phone-app; enc tablet 1592:-2 11.2 25 tablet-app; enc dashboard 1920:-2 17 24 dashboard; enc rider 786:-2 11.6 24 rider-app; enc retro 1024:768 12.2 24 retro
