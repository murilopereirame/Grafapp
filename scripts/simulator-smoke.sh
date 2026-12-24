#!/usr/bin/env bash
# Starts the app on an iPhone and an iPad simulator, checks that it stays open, and takes screenshots.
# Usage: scripts/simulator-smoke.sh <path to simulator .app> <screenshot folder>
set -euo pipefail

app=$1
folder=$2
id=com.grafapp.app
mkdir -p "$folder"

for kind in iPhone iPad; do
  device=$(xcrun simctl list devices available --json | KIND=$kind python3 -c '
import json, os, sys
runtimes = json.load(sys.stdin)["devices"]
ios = sorted((r for r in runtimes if ".iOS-" in r), key=lambda r: [int(n) for n in r.split("iOS-")[1].split("-")], reverse=True)
print(next(d["udid"] for r in ios for d in runtimes[r] if d["name"].startswith(os.environ["KIND"])))')
  xcrun simctl bootstatus "$device" -b >/dev/null
  xcrun simctl install "$device" "$app"
  xcrun simctl launch "$device" "$id"
  sleep 20
  xcrun simctl io "$device" screenshot "$folder/$kind.png"
  xcrun simctl spawn "$device" launchctl list | grep -q "$id" || { echo "The app closed on $kind" >&2; exit 1; }
  xcrun simctl shutdown "$device"
done
