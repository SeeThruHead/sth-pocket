#!/usr/bin/env bash
set -euo pipefail
"$(dirname "$0")/../../../scripts/mac.sh" run "curl -s -X POST localhost:8787/debug/command -H 'content-type: application/json' -d '$1'"
