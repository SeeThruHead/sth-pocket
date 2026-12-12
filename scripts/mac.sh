#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "usage: scripts/mac.sh sync <local-dir> <remote-dir>   copy a folder to the Mac mini (rsync-like, via tar)"
  echo "       scripts/mac.sh run <command...>                run a command on the Mac mini, no lock"
  echo "       scripts/mac.sh heavy <command...>              run a command holding the Mac mini build lock"
  echo "       scripts/mac.sh pull <remote-path> <local-path> copy a file back from the Mac mini"
  exit 2
}

[ $# -ge 1 ] || usage
verb=$1
shift

case "$verb" in
  sync)
    [ $# -eq 2 ] || usage
    tar -C "$1" --exclude=node_modules --exclude=build --exclude=.git -czf - . \
      | timeout 120 sth-seat run mac-mini -- bash -lc "mkdir -p $2 && tar -C $2 -xzf -"
    ;;
  run)
    timeout 600 sth-seat run mac-mini -n -- bash -lc "$*"
    ;;
  heavy)
    timeout 1800 sth-seat run mac-mini -n -- bash -lc "until shlock -f /tmp/sth-pocket-build.lock -p \$\$; do sleep 5; done; trap 'rm -f /tmp/sth-pocket-build.lock' EXIT; $*"
    ;;
  pull)
    [ $# -eq 2 ] || usage
    timeout 120 sth-seat cp "mac-mini:$1" "$2"
    ;;
  *)
    usage
    ;;
esac
