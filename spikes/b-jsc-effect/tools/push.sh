#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
archive=$HOME/tmp/investigations/sth-pocket/b-sync.tgz
remote=/Users/sth/code/sth-pocket-spikes
tar -C "$here" --exclude=node_modules --exclude=build --exclude=.git -czf "$archive" .
timeout 60 sth-seat cp "$archive" "mac-mini:$remote/b-sync.tgz"
timeout 60 sth-seat run mac-mini -n -- bash -lc "mkdir -p $remote/b-jsc-effect && tar -C $remote/b-jsc-effect -xzf $remote/b-sync.tgz"
