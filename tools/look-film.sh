#!/bin/bash
# Full-size frames of a finished film on one sheet:  tools/look-film.sh film.mp4 out.jpg 60 230 360 620   (frame numbers)
in=$1; out=$2; shift 2; pick=$(printf "+eq(n\\,%s)" "$@"); n=$#
ffmpeg -loglevel error -y -i "$in" -vf "select='${pick:1}',scale=1200:-2,tile=2x$(( (n + 1) / 2 )):padding=6" -fps_mode passthrough -frames:v 1 -q:v 2 -update 1 "$out"
