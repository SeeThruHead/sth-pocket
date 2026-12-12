# sth-pocket server

The pocket server (port 8795): Effect RPC over a WebSocket for the phone and for agents, conversations and
topic threads in SQLite, and an outbox for everything that leaves (pushes, answers to agents).
docs/architecture.md has how it fits with the app and the assistant.

## Run it

```sh
bun run start                            # the server
bun run token:new agent assistant        # mint an agent token
bun run test
bun run typecheck && bun run lint
```

The main settings, all optional: `POCKET_PORT` (8795), `POCKET_HOST` (0.0.0.0), `POCKET_DB` (default
`~/.local/share/sth-pocket/server/pocket.sqlite`), `POCKET_MAIN_AGENT` (`assistant`) and `POCKET_PUSHER`
(`simulator`, `apns` or `pushover`, each with its own settings in `src/config/ServerConfig.ts`).

## Ring voice notes

The server can follow sth-fold's voice app and turn ring voice notes into Shane's turns to the assistant. It
is off unless `POCKET_VOICE_NOTES=router`. Then it needs `POCKET_VOICE_ROUTE`, the sth-fold voice route
whose notes are for the assistant: only notes whose `route` (in the voice app's `list`) equals it become
turns, and notes on every other route, chief-of-staff's included, are left alone. There is no default; with
`POCKET_VOICE_NOTES=router` and no `POCKET_VOICE_ROUTE` the server refuses to start and says so. The router
is `POCKET_ROUTER_URL` (default `https://mcp.sthloc.vip`), its token read with
`sth-bao get shared/mcp-router/password value`.

The STHDEV unit (`deploy/systemd/sth-pocket-server.service`) runs with `POCKET_VOICE_NOTES=off`. Once
sth-fold has a route for the assistant, turn it on by setting in that unit:

```ini
Environment=POCKET_VOICE_NOTES=router
Environment=POCKET_VOICE_ROUTE=<the route's name in sth-fold>
```

then `systemctl --user daemon-reload && systemctl --user restart sth-pocket-server`.
