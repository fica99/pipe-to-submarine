#!/bin/sh
# tools/look.sh <name> <times> [cols] [width] [scale] [samples]: a contact sheet of film stills
rm -rf shots/$1; node film/make.mjs still shots/$1 ${6:-6} $2 ${5:-0.5} && node tools/sheet.mjs shots/$1 ${3:-8} ${4:-360}
