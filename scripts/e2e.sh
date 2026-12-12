#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
host=${POCKET_E2E_HOST:-sthdev.chestnut-tegus.ts.net}
port=${POCKET_E2E_PORT:-8796}
shots=${POCKET_E2E_SHOTS:-$HOME/tmp/investigations/sth-pocket/shots}
log=${POCKET_E2E_LOG:-$HOME/tmp/investigations/sth-pocket/harness.log}
export POCKET_REMOTE=${POCKET_REMOTE:-/Users/sth/code/sth-pocket-e2e}
export POCKET_DEVICE=${POCKET_DEVICE:-pocket-e2e}

mkdir -p "$shots" "$(dirname "$log")"

cd "$repo/apps/server"
POCKET_E2E_PUBLIC_URL="http://$host:$port" POCKET_E2E_PORT=$port POCKET_SIMULATOR_DEVICE=$POCKET_DEVICE \
  bun run e2e:harness > "$log" 2>&1 &
harness=$!
trap 'kill $harness 2>/dev/null || true' EXIT

until timeout 2 curl -sf "http://127.0.0.1:$port/health" > /dev/null; do sleep 1; done

output=$("$repo/ios/scripts/remote.sh" e2e "http://$host:$port")
echo "$output"

"$repo/scripts/mac.sh" run "cd $POCKET_REMOTE/ios/results/shots-e2e 2>/dev/null && COPYFILE_DISABLE=1 tar -cf - e2e-*.png" | tar -C "$shots" -xf - 2>/dev/null || true

echo "$output" | grep -q '\*\* TEST EXECUTE SUCCEEDED \*\*\|\*\* TEST SUCCEEDED \*\*'
