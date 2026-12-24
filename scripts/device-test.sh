#!/usr/bin/env bash
# Runs the tour in .maestro/ on the booted simulator or emulator, against a temporary Grafana.
# Usage: scripts/device-test.sh <address of this computer as the device sees it> <output folder>
set -euo pipefail

host=$1
output=$2
version=13.3.0
case "$(uname -s)" in
  Darwin) system=darwin-arm64 ;;
  *) system=linux-amd64 ;;
esac

if ! curl -fs http://localhost:3000/api/health >/dev/null; then
  work=$(mktemp -d)
  curl -fsSL "https://dl.grafana.com/oss/release/grafana-$version.$system.tar.gz" | tar xz -C "$work"
  (cd "$work"/grafana-* && nohup ./bin/grafana server >"$work/log" 2>&1 &)
  curl -fs --retry 60 --retry-delay 2 --retry-all-errors http://localhost:3000/api/health >/dev/null
fi
token=$(node scripts/seed-grafana.mjs http://localhost:3000 admin admin | tail -1)

mkdir -p "$output"
maestro test --test-output-dir "$output" -e HOST="$host:3000" -e TOKEN="$token" .maestro/tour.yaml
