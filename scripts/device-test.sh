#!/usr/bin/env bash
# Runs the tour in .maestro/ on one simulator or emulator, against a temporary Grafana.
# Usage: scripts/device-test.sh <device id> <address of this computer as the device sees it> <output folder>
set -euo pipefail

device=$1
host=$2
output=$3
version=13.3.0
# Not Grafana's usual port, so that this never touches a Grafana already running on this computer.
port=38211
case "$(uname -s)" in
  Darwin) system=darwin-arm64 ;;
  *) system=linux-amd64 ;;
esac

work=$(mktemp -d)
grafana=
cleanup() {
  if [ -n "$grafana" ]; then kill "$grafana" 2>/dev/null || true; wait "$grafana" 2>/dev/null || true; fi
  rm -rf "$work"
}
trap cleanup EXIT

curl -fsSL "https://dl.grafana.com/oss/release/grafana-$version.$system.tar.gz" | tar xz -C "$work"
home=$(echo "$work"/grafana-*)
GF_SERVER_ROUTER_LOGGING=true GF_SERVER_HTTP_PORT=$port "$home/bin/grafana" server --homepath "$home" >"$work/log" 2>&1 &
grafana=$!
curl -fs --retry 60 --retry-delay 2 --retry-all-errors -o /dev/null "http://localhost:$port/api/health"
kill -0 "$grafana" || { echo "Port $port is taken" >&2; exit 1; }
token=$(node scripts/seed-grafana.mjs "http://localhost:$port" admin admin | tail -1)

mkdir -p "$output"
seeded=$(wc -l <"$work/log")
maestro --device "$device" test --test-output-dir "$output" -e HOST="$host:$port" -e TOKEN="$token" .maestro/tour.yaml || { tail -n +"$((seeded + 1))" "$work/log" | grep "Request Completed" | cut -c1-240 | tail -30; exit 1; }
