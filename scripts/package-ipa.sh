#!/usr/bin/env bash
# Packs an unsigned device build into an .ipa for sideloading.
# Usage: scripts/package-ipa.sh <path to .app> <output .ipa>
set -euo pipefail

app=$1
output=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir "$work/Payload"
ditto "$app" "$work/Payload/$(basename "$app")"
app="$work/Payload/$(basename "$app")"

# An unsigned build doesn't say which entitlements it needs, so sideloading tools would leave out the
# app group that widgets read from. An ad-hoc signature carries them, and the tools replace it with yours.
find "$app" \( -name '*.dylib' -o -name '*.framework' \) -print0 | while IFS= read -r -d '' code; do
  codesign --force --sign - "$code"
done
codesign --force --sign - --entitlements ios/ExpoWidgetsTarget/ExpoWidgetsTarget.entitlements "$app/PlugIns/ExpoWidgetsTarget.appex"
codesign --force --sign - --entitlements ios/Grafapp/Grafapp.entitlements "$app"

for code in "$app" "$app/PlugIns/ExpoWidgetsTarget.appex"; do
  codesign --verify --strict "$code"
  codesign --display --entitlements - --xml "$code" 2>/dev/null | grep -q 'group.com.grafapp.app' || { echo "No app group in $code" >&2; exit 1; }
done

rm -f "$output"
(cd "$work" && zip -qry "$output" Payload)
