#!/usr/bin/env bash
# TEMPORARY: prints small screenshots into the log.
for f in $(find "$1" -name '*.png' | sort); do
  if command -v sips >/dev/null; then sips -s format jpeg -s formatOptions 60 -Z 1000 "$f" --out /tmp/s.jpg >/dev/null; else convert "$f" -resize 1000x1000 -quality 60 /tmp/s.jpg; fi
  echo "@@SHOT $2-$(basename "$f" .png | tr ' ' '_')"
  base64 < /tmp/s.jpg | tr -d '\n' | fold -w 4000 | sed 's/^/@@D /'; echo
done
