#!/usr/bin/env bash
# TEMPORARY: prints small screenshots into the log.
for f in $(find "$1" -name '*.png' | sort); do
  if command -v sips >/dev/null; then sips -s format jpeg -s formatOptions 60 -Z 1000 "$f" --out /tmp/s.jpg >/dev/null; else convert "$f" -resize 1000x1000 -quality 60 /tmp/s.jpg; fi
  echo "@@SHOT $2-$(basename "$f" .png | tr ' ' '_')"
  base64 < /tmp/s.jpg | tr -d '\n' | fold -w 4000 | sed 's/^/@@D /'; echo
done
find "$1" -type f | head -40
find "$1" -path "*iPhone*" -name maestro.log -exec grep -iE "tapp|tap at|Refreshing|Something|element.*Connect|bounds" {} + | grep -v TOKEN | cut -c1-400 | tail -60
for f in $(find "$1" -path "*screen-hierarchy*" -name "*.json"); do
  python3 - "$f" <<'P'
import json,sys
def walk(n):
    if isinstance(n,dict):
        a=n.get("attributes")
        if isinstance(a,dict):
            t=a.get("text") or a.get("accessibilityText") or a.get("title")
            if t: print("@N",str(t)[:90].replace("\n","|"),a.get("bounds"),a.get("enabled"))
        for k,v in n.items():
            if k!="attributes": walk(v)
    elif isinstance(n,list):
        for v in n: walk(v)
walk(json.load(open(sys.argv[1])))
P
done
