#!/usr/bin/env bash
set -euo pipefail
D=AD36CD1A-9620-4122-800E-AE1E9468B035
cd /Users/sth/code/sth-pocket-spikes/b-jsc-effect/app
until shlock -f /tmp/sth-pocket-build.lock -p $$; do sleep 5; done
trap "rm -f /tmp/sth-pocket-build.lock" EXIT
xcodegen generate -q
rm -rf build/notif.xcresult build/test.log
true
xcodebuild -project PocketB.xcodeproj -scheme PocketB -destination "platform=iOS Simulator,id=$D" -derivedDataPath build CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= CODE_SIGNING_REQUIRED=YES ENABLE_DEBUG_DYLIB=NO build-for-testing 2>&1 | grep -E "error:|TEST BUILD" || true
xcodebuild -project PocketB.xcodeproj -scheme PocketB -destination "platform=iOS Simulator,id=$D" -derivedDataPath build -resultBundlePath build/notif.xcresult CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= CODE_SIGNING_REQUIRED=YES ENABLE_DEBUG_DYLIB=NO test-without-building > build/test.log 2>&1 &
test_pid=$!
for _ in $(seq 1 180); do grep -q POCKET-READY-FOR-PUSH build/test.log && break; sleep 1; done
sleep 2
xcrun simctl push $D com.shanekeulen.pocket.bjsceffect payload.json
wait $test_pid || true
grep -E "Test Case|error|POCKET|TEST (SUCCEEDED|FAILED)" build/test.log | tail -15
rm -rf build/attachments && mkdir -p build/attachments
xcrun xcresulttool export attachments --path build/notif.xcresult --output-path build/attachments >/dev/null 2>&1 || true
ls build/attachments
