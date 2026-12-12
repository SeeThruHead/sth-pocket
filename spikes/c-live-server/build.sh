#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
timeout 130 scripts/mac.sh sync spikes/c-live-server /Users/sth/code/sth-pocket-spikes/c-live-server
timeout 900 scripts/mac.sh heavy 'cd ~/code/sth-pocket-spikes/c-live-server/app && xcodegen generate >/dev/null && start=$(date +%s); xcodebuild -project PocketLive.xcodeproj -scheme PocketLive -destination "platform=iOS Simulator,id=FD260D3A-A06B-4DAB-8271-697B05E04869" -derivedDataPath build CODE_SIGNING_ALLOWED=NO build 2>&1 | grep -E "error:|BUILD (SUCCEEDED|FAILED)" | head -40; echo "build seconds $(( $(date +%s) - start ))"'
