#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/../../.." && pwd)
mac="$repo/scripts/mac.sh"
remote=/Users/sth/code/sth-pocket-spikes/a-json-tree
test_name=$1
push_after=${2:-}
view_version=${3:-1}

"$mac" sync "$repo/spikes/a-json-tree" "$remote"
"$mac" run "rm -f $remote/ios/results/$test_name.log; launchctl submit -l pocket-a-$test_name -- /bin/bash $remote/scripts/detached.sh $test_name $push_after $view_version"
until "$mac" run "grep -q DONE $remote/ios/results/$test_name.log" 2>/dev/null; do sleep 15; done
"$mac" run "grep -v -E 'Check for|Synthesize|to idle|Find the|Snapshot|matching|Checking|Debug description' $remote/ios/results/$test_name.log | tail -40"
