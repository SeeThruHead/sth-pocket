#!/usr/bin/env bash
spike=$HOME/code/sth-pocket-spikes/a-json-tree
log=$spike/ios/results/$1.log
mkdir -p "$(dirname "$log")"
echo "waiting for lock $(date +%T)" > "$log"
until shlock -f /tmp/sth-pocket-build.lock -p $$; do sleep 5; done
trap 'rm -f /tmp/sth-pocket-build.lock' EXIT
echo "lock taken $(date +%T)" >> "$log"
"$spike/scripts/ui-test.sh" "$@" >> "$log" 2>&1
echo "DONE $(date +%T)" >> "$log"
launchctl remove "pocket-a-$1"
