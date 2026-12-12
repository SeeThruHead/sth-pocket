#!/usr/bin/env bash
set -euo pipefail

verb=${1:-}
shift || true

case "$verb" in
  run|heavy) timeout 600 bash -lc "$*" ;;
  *) echo "usage: scripts/mac-local.sh run|heavy <command...>   the same verbs as scripts/mac.sh, run on this Mac" >&2; exit 2 ;;
esac
