#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
units="$HOME/.config/systemd/user"
assistant_token="$HOME/.config/sth-pocket/assistant-token"

mkdir -p "$units" "$HOME/.local/share/sth-pocket/server" "$(dirname "$assistant_token")"

sed "s|@REPO@|$repo|g" "$repo/deploy/systemd/sth-pocket-server.service" > "$units/sth-pocket-server.service"

if [ ! -s "$assistant_token" ]; then
  minted=$(cd "$repo/apps/server" && POCKET_DB="$HOME/.local/share/sth-pocket/server/pocket.sqlite" bun run token:new agent assistant 2>/dev/null)
  (umask 077 && printf '%s\n' "${minted%%$'\n'*}" > "$assistant_token")
fi

systemctl --user daemon-reload
systemctl --user enable --now sth-pocket-server.service
systemctl --user restart sth-pocket-server.service
systemctl --user --no-pager status sth-pocket-server.service | head -15
