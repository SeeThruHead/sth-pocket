#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
mac="$repo/scripts/mac.sh"
remote=${POCKET_REMOTE:-/Users/sth/code/sth-pocket-app}
label=$(basename "$remote")
device=${POCKET_DEVICE:-pocket-app}

usage() {
  echo "usage: ios/scripts/remote.sh sync | build | unit | ui <test> [push-after-seconds] | e2e <harness-url> | device | server start|stop|log | clean"
  echo "       POCKET_REMOTE (default /Users/sth/code/sth-pocket-app) and POCKET_DEVICE (default pocket-app) pick the Mac folder and simulator"
  exit 2
}

sync() {
  "$mac" sync "$repo/ios" "$remote/ios"
  "$mac" sync "$repo/packages/protocol" "$remote/packages/protocol"
}

detached() {
  local name=$1
  shift
  "$mac" run "rm -f $remote/ios/results/$name.log; mkdir -p $remote/ios/results; launchctl remove $label-$name 2>/dev/null; launchctl submit -l $label-$name -- /usr/bin/env POCKET_DEVICE=$device /bin/bash $remote/ios/scripts/detached.sh $name $*"
  until "$mac" run "grep -q '^DONE' $remote/ios/results/$name.log" 2>/dev/null; do sleep 10; done
  "$mac" run "grep -v -E 'Check for|Synthesize|to idle|Find the|Snapshot|matching|Checking|Debug description|Requesting snapshot|Get all elements' $remote/ios/results/$name.log | tail -60"
}

[ $# -ge 1 ] || usage
verb=$1
shift

case "$verb" in
  sync) sync ;;
  build) sync; detached build build ;;
  unit) sync; detached unit unit ;;
  ui) sync; detached "ui-${1##*/}" ui "$@" ;;
  e2e) sync; detached e2e e2e "$1" ;;
  device) sync; detached device device ;;
  server)
    case "${1:-}" in
      start)
        sync
        "$mac" run "cd $remote/ios/DevServer && /opt/homebrew/bin/bun install >/dev/null && launchctl remove $label-server 2>/dev/null; launchctl submit -l $label-server -- /bin/bash -c 'cd $remote/ios/DevServer && exec /opt/homebrew/bin/bun run src/main.ts >> $remote/ios/DevServer/server.log 2>&1'; sleep 2; curl -s localhost:8795/admin/received"
        ;;
      stop) "$mac" run "launchctl remove $label-server" ;;
      log) "$mac" run "tail -40 $remote/ios/DevServer/server.log" ;;
      *) usage ;;
    esac
    ;;
  clean) "$mac" run "launchctl remove $label-server 2>/dev/null; rm -rf $remote/ios/build $remote/ios/results; xcrun simctl delete $device 2>/dev/null; du -sh $remote 2>/dev/null; true" ;;
  *) usage ;;
esac
