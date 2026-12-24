#!/usr/bin/env bash
# Makes the rest of a CI job use the newest installed Xcode with the given major version.
# Usage: scripts/use-xcode.sh 27
# It sets DEVELOPER_DIR for the job instead of running `sudo xcode-select`, so a self-hosted Mac keeps its own setting.
set -euo pipefail

major=$1
newest=
for app in /Applications/Xcode*.app; do
  version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/version.plist" 2>/dev/null) || continue
  [ "${version%%.*}" = "$major" ] || continue
  if [ -z "$newest" ] || [ "$(printf '%s\n' "$newest" "$version" | sort -t. -k1,1n -k2,2n -k3,3n | tail -1)" != "$newest" ]; then
    newest=$version
    path=$app
  fi
done
[ -n "$newest" ] || { echo "::error::Xcode $major isn't in /Applications on this Mac."; exit 1; }

echo "Xcode $newest at $path"
echo "DEVELOPER_DIR=$path/Contents/Developer" >> "$GITHUB_ENV"
# A self-hosted runner that starts as a service doesn't have Homebrew's folder in its path.
echo /opt/homebrew/bin >> "$GITHUB_PATH"
