#!/usr/bin/env bash
set -euo pipefail
name=$1
"$(dirname "$0")/../../../scripts/mac.sh" run "xcrun simctl io AD36CD1A-9620-4122-800E-AE1E9468B035 screenshot /Users/sth/code/sth-pocket-spikes/b-jsc-effect/$name.png >/dev/null 2>&1"
"$(dirname "$0")/../../../scripts/mac.sh" pull "/Users/sth/code/sth-pocket-spikes/b-jsc-effect/$name.png" "$HOME/tmp/investigations/sth-pocket/shots/b-jsc-effect-$name.png"
