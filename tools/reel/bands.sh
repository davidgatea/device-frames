#!/bin/bash
# Loudness of a sound by pitch range, in dB: tools/reel/bands.sh file start length
for b in 30:60 60:150 150:500 500:2000 2000:6000 6000:16000; do l=${b%:*}; h=${b#*:}
  v=$(ffmpeg -hide_banner -ss "$2" -t "$3" -i "$1" -af "highpass=f=$l,highpass=f=$l,lowpass=f=$h,lowpass=f=$h,volumedetect" -f null - 2>&1 | grep mean_volume | awk '{print $5}')
  printf "%s-%s: %s   " "$l" "$h" "$v"
done; echo
