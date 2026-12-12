#!/usr/bin/env bash
set -euo pipefail
name=${1:-shot}
wait=${2:-6}
"$(dirname "$0")/../../../scripts/mac.sh" heavy "D=AD36CD1A-9620-4122-800E-AE1E9468B035; cd /Users/sth/code/sth-pocket-spikes/b-jsc-effect/app && xcrun simctl terminate \$D com.shanekeulen.pocket.bjsceffect 2>/dev/null; xcrun simctl install \$D build/Build/Products/Debug-iphonesimulator/PocketB.app && xcrun simctl launch \$D com.shanekeulen.pocket.bjsceffect && sleep $wait && xcrun simctl io \$D screenshot /Users/sth/code/sth-pocket-spikes/b-jsc-effect/$name.png >/dev/null 2>&1"
