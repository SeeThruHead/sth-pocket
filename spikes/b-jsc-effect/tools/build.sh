#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
"$here/tools/push.sh"
"$here/../../scripts/mac.sh" heavy 'cd /Users/sth/code/sth-pocket-spikes/b-jsc-effect/app && xcodegen generate -q && start=$(date +%s) && xcodebuild -project PocketB.xcodeproj -scheme PocketB -destination "platform=iOS Simulator,id=AD36CD1A-9620-4122-800E-AE1E9468B035" -derivedDataPath build CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= CODE_SIGNING_REQUIRED=YES ENABLE_DEBUG_DYLIB=NO build 2>&1 | rg "error:|BUILD" | head -40; echo "build seconds $(( $(date +%s) - start ))"'
