#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
mac="$repo/scripts/mac.sh"
remote=/Users/sth/code/sth-pocket-app

usage() {
  echo "usage: ios/scripts/remote.sh sync | build | unit | ui <test> [push-after-seconds] | device | server start|stop|log | clean"
  exit 2
}

sync() {
  "$mac" sync "$repo/ios" "$remote/ios"
  "$mac" sync "$repo/packages/protocol" "$remote/packages/protocol"
}

detached() {
  local name=$1
  shift
  "$mac" run "rm -f $remote/ios/results/$name.log; mkdir -p $remote/ios/results; launchctl remove pocket-app-$name 2>/dev/null; launchctl submit -l pocket-app-$name -- /bin/bash $remote/ios/scripts/detached.sh $name $*"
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
  ui) sync; detached "ui-$1" ui "$@" ;;
  device) sync; detached device device ;;
  server)
    case "${1:-}" in
      start)
        sync
        "$mac" run "cd $remote/ios/DevServer && /opt/homebrew/bin/bun install >/dev/null && launchctl remove pocket-app-server 2>/dev/null; launchctl submit -l pocket-app-server -- /bin/bash -c 'cd $remote/ios/DevServer && exec /opt/homebrew/bin/bun run src/main.ts >> $remote/ios/DevServer/server.log 2>&1'; sleep 2; curl -s localhost:8795/admin/received"
        ;;
      stop) "$mac" run "launchctl remove pocket-app-server" ;;
      log) "$mac" run "tail -40 $remote/ios/DevServer/server.log" ;;
      *) usage ;;
    esac
    ;;
  clean) "$mac" run "launchctl remove pocket-app-server 2>/dev/null; rm -rf $remote/ios/build $remote/ios/results; xcrun simctl delete pocket-app 2>/dev/null; du -sh $remote 2>/dev/null; true" ;;
  *) usage ;;
esac
