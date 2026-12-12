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

## The push surface

Any agent or tool with an agent token (`bun run token:new agent <name>`) can put things on the phone. The contract
is docs/push-surface.md.

- `POST /v1/push` with `Authorization: Bearer <agent token>` and a `PushApi.Body`: `{ key, notify }` or
  `{ key, activity: { id, start | update | end } }`. The key is a UUID kept durably: a repeat answers with the
  first result (`status: "duplicate"`) and pushes nothing. It answers 200 with `PushApi.Accepted`, 400 for a body
  that does not decode, 401 without a valid agent token and 404 with `{ "_tag": "ActivityNotFound", "id" }` for an
  update or end of an activity that is unknown, already ended or started by another sender.
- `notify.replyTo` is a webhook. Each reply to that message is POSTed there as `Conversation.Reply` JSON with an
  `Idempotency-Key` header (the reply's key), retried with the outbox's backoff until a 2xx. Replies still go to
  the sender's agent socket as well.
- Live Activities: each change is pushed with `LiveActivityPush.build`. With `POCKET_PUSHER=apns` it goes to the
  phone's push-to-start token (start) or the activity's update tokens (update, end), push type `liveactivity`,
  topic `<POCKET_APNS_TOPIC>.push-type.liveactivity`. With `simulator` it goes through
  `xcrun simctl push <device> <bundle>.push-type.liveactivity` on the Mac mini (12 Dec 2026, iOS 26.5
  simulator, Xcode 26.6: simctl accepts the payload and says "Notification sent"; whether an activity appears
  depends on the installed build having the widget extension). Every change also goes to the phone's
  `SubscribeActivities` stream, which opens with one snapshot of every live activity (the complete list, so the
  app ends any it still shows that is missing from it) and then carries each change, so the app can start and
  update activities itself while there is no paid team. When the phone reports an activity ended (arrived or
  dismissed), the sender gets an `activityEnded` delivery on its agent stream.

### The pocket CLI

`apps/cli`, built with `bun run build` into `apps/cli/dist/pocket`:

```sh
pocket push "Plex is down" --body "Exited 3 minutes ago" --priority time-sensitive
pocket push "Ship it?" --reply-to https://example.test/hook
pocket activity start deploy-42 --kind progress --title "Deploy sth-encode" --progress 0.1 --step build --eta +10m
pocket activity update deploy-42 --progress 0.6 --step test
pocket activity end deploy-42 --dismiss after-15m
pocket activity start pizza --kind countdown --title "Pizza" --target +25m
pocket activity start trip --state route.json
```

It reads `POCKET_URL` and `POCKET_TOKEN` (or `POCKET_AGENT_TOKEN`), else `~/.config/sth-pocket/cli.json`
(`{ "url": "http://sthdev:8795", "token": "pocket_agent_..." }`, mode 600 or it refuses). Each call mints its own
key unless `--key` is given. An update or end starts from the last state the CLI sent for that id (kept in
`~/.local/state/sth-pocket/activities`), so only the changed flags are needed.

### MCP server (for the homelab MCP router)

What the router needs to mount it:

- Name: `pocket`
- URL: `http://<STHDEV address>:8795/mcp` (Streamable HTTP; protocols 2026-07-28 stateless, and 2025-11-25,
  2025-06-18 and 2025-03-26 with sessions)
- Auth: `Authorization: Bearer <agent token>`. Mint one for the router on STHDEV with
  `cd apps/server && bun run token:new agent mcp-router` and store it in OpenBao; without it `/mcp` answers 401.
- Tools: `push_notify`, `activity_start`, `activity_update`, `activity_end`. Their inputs are the protocol's
  `PushApi.Notify` and `Activity.StartFields`, `UpdateFields`, `EndFields` with an `id`, plus an optional `key`
  that makes a retry safe. Activities started through the router belong to the `mcp-router` sender, so only
  router calls can update or end them.
