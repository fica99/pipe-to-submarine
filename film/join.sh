#!/bin/sh
# Joins the picture and the sound: sh film/join.sh <picture.mp4> <sound.wav> <out.mp4>
ffmpeg -v error -y -i "$1" -i "$2" -map 0:v -map 1:a -c:v libx264 -preset slow -crf 18 -maxrate 16M -bufsize 32M -profile:v high -pix_fmt yuv420p -r 60 -g 120 -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 320k -ar 48000 -movflags +faststart "$3"
