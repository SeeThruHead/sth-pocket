#!/usr/bin/env bash
name=$1
shift
root=$(cd "$(dirname "$0")/.." && pwd)
label=$(basename "$(dirname "$root")")
log=$root/results/$name.log
mkdir -p "$root/results"
echo "waiting for lock $(date +%T)" > "$log"
until shlock -f /tmp/sth-pocket-build.lock -p $$; do sleep 5; done
trap 'rm -f /tmp/sth-pocket-build.lock' EXIT
echo "lock taken $(date +%T)" >> "$log"
"$HOME/.local/bin/heavy" "$root/scripts/mac-run.sh" "$@" >> "$log" 2>&1
echo "DONE $(date +%T) exit $?" >> "$log"
launchctl remove "$label-$name"
