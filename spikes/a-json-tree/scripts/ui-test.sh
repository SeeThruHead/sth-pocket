#!/usr/bin/env bash
set -euo pipefail

test_name=$1
push_after=${2:-}
view_version=${3:-1}
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd "$(dirname "$0")/../ios"

device=pocket-a-json-tree
bundle=com.shanekeulen.pocket.ajsontree
server=http://localhost:8791
result=results/$test_name.xcresult
signing="CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= CODE_SIGNING_REQUIRED=YES ENABLE_DEBUG_DYLIB=NO"

xcodegen generate >/dev/null
xcodebuild -project PocketA.xcodeproj -scheme PocketA -destination "platform=iOS Simulator,name=$device" \
  -derivedDataPath build $signing build-for-testing -quiet 2>&1 | grep --line-buffered -E "error" || true

curl -s -XPOST "$server/admin/reset" -d '{}' >/dev/null
curl -s -XPOST "$server/admin/version" -d "{\"version\":$view_version}" >/dev/null
curl -s "$server/messages/deploy-sth-encode-2.3/push" > ../push.json
echo "push payload bytes: $(wc -c < ../push.json)"

if [ -n "$push_after" ]; then
  (sleep "$push_after"; xcrun simctl push "$device" "$bundle" ../push.json; echo "pushed at $(date +%T)") &
fi

xcrun simctl location "$device" set 41.8986,12.4769
rm -rf "$result"
xcodebuild -project PocketA.xcodeproj -scheme PocketA -destination "platform=iOS Simulator,name=$device" \
  -derivedDataPath build $signing test-without-building \
  -only-testing:"PocketAUITests/NotificationTests/$test_name" -resultBundlePath "$result" 2>&1 \
  | grep --line-buffered -E "^    t =|Test Case|error:|TEST|POCKET" || true
wait

rm -rf "shots/$test_name"
xcrun xcresulttool export attachments --path "$result" --output-path "shots/$test_name" >/dev/null 2>&1 || true
python3 -c "
import json,sys
for t in json.load(open('shots/$test_name/manifest.json')):
  for a in t['attachments']: print('attachment', a['exportedFileName'], a.get('suggestedHumanReadableName'))
" || true
xcrun simctl spawn "$device" log show --last 5m --style compact --predicate "subsystem == \"$bundle\"" 2>&1 | tail -20
