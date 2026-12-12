#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
D=FD260D3A-A06B-4DAB-8271-697B05E04869
APP=/Users/sth/code/sth-pocket-spikes/c-live-server/app/build/Build/Products/Debug-iphonesimulator/PocketLive.app
case "$1" in
  install) timeout 300 scripts/mac.sh heavy "xcrun simctl install $D $APP && echo installed" ;;
  launch) shift; timeout 60 scripts/mac.sh run "xcrun simctl terminate $D com.shanekeulen.pocket.clive 2>/dev/null; xcrun simctl launch $D com.shanekeulen.pocket.clive $*" ;;
  shot) timeout 60 scripts/mac.sh run "mkdir -p ~/code/sth-pocket-spikes/c-live-server/shots && xcrun simctl io $D screenshot ~/code/sth-pocket-spikes/c-live-server/shots/$2.png >/dev/null 2>&1" && mkdir -p ~/tmp/investigations/sth-pocket/shots && timeout 120 scripts/mac.sh pull "/Users/sth/code/sth-pocket-spikes/c-live-server/shots/$2.png" ~/tmp/investigations/sth-pocket/shots/c-live-server-$2.png && echo ~/tmp/investigations/sth-pocket/shots/c-live-server-$2.png ;;
  *) echo "usage: run.sh install|launch <args>|shot <name>"; exit 2 ;;
esac
