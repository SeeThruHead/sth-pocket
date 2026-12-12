#!/usr/bin/env bash
set -euo pipefail

package=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$package/../.." && pwd)
work="$package/build/swift-check"
remote=/tmp/sth-pocket-swift-check

mkdir -p "$work"
bun run "$package/scripts/swiftFixtures.ts" "$work/fixtures.json"
cp "$root/ios/Shared/Protocol.generated.swift" "$package/swift-check/main.swift" "$work/"
"$root/scripts/mac.sh" sync "$work" "$remote"
"$root/scripts/mac.sh" heavy "cd $remote && swiftc -typecheck Protocol.generated.swift && swiftc main.swift Protocol.generated.swift -o check && ./check fixtures.json > decoded.json"
"$root/scripts/mac.sh" pull "$remote/decoded.json" "$work/decoded.json"
bun run "$package/scripts/swiftCompare.ts" "$work/fixtures.json" "$work/decoded.json"
