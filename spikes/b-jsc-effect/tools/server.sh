#!/usr/bin/env bash
set -euo pipefail
"$(dirname "$0")/../../../scripts/mac.sh" run 'cd /Users/sth/code/sth-pocket-spikes/b-jsc-effect && pkill -f "bun run server/src/main.ts" || true; sleep 0.5; perl -MPOSIX -e "POSIX::setsid(); exec @ARGV" -- nohup /opt/homebrew/bin/bun run server/src/main.ts </dev/null >server/server.log 2>&1 & disown; sleep 2; curl -s localhost:8787/bundle/current'
