#!/usr/bin/env bash
set -uo pipefail
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd "$(dirname "$0")/.."

device=${POCKET_DEVICE:-pocket-app}
bundle=com.shanekeulen.pocket
server=http://localhost:8795
destination="platform=iOS Simulator,name=$device"
adhoc="CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= CODE_SIGNING_REQUIRED=YES ENABLE_DEBUG_DYLIB=NO"
filter='error:|warning: unre|\*\* |Test Case|Test run|Suite|✔|✘|passed|failed|POCKET'

xcrun simctl list devices | grep -q " $device (" || xcrun simctl create "$device" "iPhone 17 Pro"
xcodegen generate >/dev/null

case "$1" in
  build)
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "generic/platform=iOS Simulator" \
      -derivedDataPath build CODE_SIGNING_ALLOWED=NO build 2>&1 | grep -E "$filter" | head -80
    ;;
  unit)
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "$destination" -derivedDataPath build \
      CODE_SIGNING_ALLOWED=NO -only-testing:PocketTests test 2>&1 | grep -E "$filter" | head -150
    ;;
  device)
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "generic/platform=iOS" -derivedDataPath build \
      -allowProvisioningUpdates build 2>&1 | grep -E "$filter|signing|Signing|provision" | head -40
    ;;
  e2e)
    harness=$2
    result=results/e2e.xcresult
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "$destination" -derivedDataPath build \
      $adhoc build-for-testing 2>&1 | grep -E "error:|\*\* " | head -40
    xcrun simctl boot "$device" 2>/dev/null
    xcrun simctl bootstatus "$device" -b >/dev/null
    rm -rf "$result" results/shots-e2e
    TEST_RUNNER_POCKET_HARNESS="$harness" xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "$destination" \
      -derivedDataPath build $adhoc test-without-building -only-testing:PocketUITests/PocketE2ETests -resultBundlePath "$result" 2>&1 \
      | grep --line-buffered -E "Test Case|error:|TEST|POCKET|XCTAssert|\*\* " | tail -60
    xcrun xcresulttool export attachments --path "$result" --output-path results/shots-e2e >/dev/null 2>&1
    python3 - results/shots-e2e <<'PY'
import json, os, shutil, sys
folder = sys.argv[1]
for test in json.load(open(os.path.join(folder, "manifest.json"))):
  for attachment in test["attachments"]:
    stem = attachment.get("suggestedHumanReadableName", "").split("_")[0]
    if stem.startswith("e2e-"):
      shutil.copy(os.path.join(folder, attachment["exportedFileName"]), os.path.join(folder, stem + os.path.splitext(attachment["exportedFileName"])[1]))
      print("shot", stem)
PY
    ;;
  ui)
    test_name=$2
    push_after=${3:-}
    case "$test_name" in
      */*) only="PocketUITests/$test_name"; test_name=${test_name##*/} ;;
      *) only="PocketUITests/PocketUITests/$test_name" ;;
    esac
    result=results/$test_name.xcresult
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "$destination" -derivedDataPath build \
      $adhoc build-for-testing 2>&1 | grep -E "error:|\*\* " | head -40
    xcrun simctl boot "$device" 2>/dev/null
    xcrun simctl location "$device" set 41.8986,12.4769
    xcrun simctl privacy "$device" grant location "$bundle" 2>/dev/null
    if [ -n "$push_after" ]; then
      (sleep "$push_after"; curl -s -XPOST "$server/admin/agent-message" > results/push.json; echo "push bytes $(wc -c < results/push.json)"; xcrun simctl push "$device" "$bundle" results/push.json; echo "pushed at $(date +%T)") &
    fi
    rm -rf "$result"
    xcodebuild -project Pocket.xcodeproj -scheme Pocket -destination "$destination" -derivedDataPath build \
      $adhoc test-without-building -only-testing:"$only" -resultBundlePath "$result" 2>&1 \
      | grep --line-buffered -E "^    t =|Test Case|error:|TEST|POCKET|XCTAssert" | grep -v -E 'Checking|Requesting|Get all|Find the|Snapshot' | tail -60
    wait
    xcrun xcresulttool get test-results tests --path "$result" 2>/dev/null | python3 -c "
import json, sys
def walk(node):
  if node.get(\"nodeType\") == \"Failure Message\": print(\"FAILURE\", node[\"name\"][:600])
  [walk(child) for child in node.get(\"children\", [])]
[walk(node) for node in json.load(sys.stdin)[\"testNodes\"]]
"
    rm -rf "results/shots-$test_name"
    xcrun xcresulttool export attachments --path "$result" --output-path "results/shots-$test_name" >/dev/null 2>&1
    python3 - "results/shots-$test_name" <<'PY'
import json, os, shutil, sys
folder = sys.argv[1]
for test in json.load(open(os.path.join(folder, "manifest.json"))):
  for attachment in test["attachments"]:
    name = attachment.get("suggestedHumanReadableName", "")
    stem = name.split("_")[0]
    if stem.startswith("app-") or stem.startswith("live-"):
      shutil.copy(os.path.join(folder, attachment["exportedFileName"]), os.path.join(folder, stem + os.path.splitext(attachment["exportedFileName"])[1]))
      print("shot", stem)
PY
    ;;
esac
