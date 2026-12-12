#!/usr/bin/env bash
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
spike=$HOME/code/sth-pocket-spikes/a-json-tree
log=$spike/ios/results/measure.log
mkdir -p "$(dirname "$log")"
echo "waiting for lock $(date +%T)" > "$log"
until shlock -f /tmp/sth-pocket-build.lock -p $$; do sleep 5; done
trap 'rm -f /tmp/sth-pocket-build.lock' EXIT
cd "$spike/ios"
rm -rf build-measure
start=$(date +%s)
xcodebuild -project PocketA.xcodeproj -scheme PocketA -configuration Release -destination "generic/platform=iOS Simulator" \
  -derivedDataPath build-measure CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= build -quiet >> "$log" 2>&1
echo "clean release build seconds: $(( $(date +%s) - start ))" >> "$log"
app=build-measure/Build/Products/Release-iphonesimulator/PocketA.app
du -sk "$app" "$app/PocketA" "$app/PlugIns/"* >> "$log"
rm -rf build-measure
echo "DONE $(date +%T)" >> "$log"
launchctl remove pocket-a-measure
