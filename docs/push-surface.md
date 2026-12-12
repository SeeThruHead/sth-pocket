# sth-pocket as a push surface

Shane, 12 Dec 2026: sth-pocket is one small Unix-like tool in his network of tools. Any agent or tool (chief-of-staff,
the assistant, homelab alerts, a deploy script) puts something on his phone with it, for when he isn't going to open
an app. Chat stays in T3 Code. The assistant's chat UI and agent move to their own project; their code here keeps
running until that project takes it.

The product is three things on the phone, all fed by push:

1. **Notifications** with a rich expanded view (the protocol view tree), actions and text reply. Built.
2. **Live Activities** on the lock screen and Dynamic Island for anything long-running: directions with a live map,
   ETA and progress; a deploy, build or encode; a delivery. They update through push and end themselves.
3. **Replies** go back to whoever pushed, through the existing outbox.

## The push API (one call, three verbs)

`POST /v1/push` with a bearer sender token (`bun run token:new agent <name>`), JSON body, idempotency key required:

```json
{ "key": "uuid", "notify": { "title": "...", "body": "...", "view": { }, "priority": "active", "replyable": true } }
{ "key": "uuid", "activity": { "id": "trip-colosseum", "start": { "title": "To the Colosseum", "state": { "_tag": "route" } } } }
{ "key": "uuid", "activity": { "id": "trip-colosseum", "update": { "state": { "_tag": "route" } } } }
{ "key": "uuid", "activity": { "id": "trip-colosseum", "end": { "state": { "_tag": "route" }, "dismiss": "after-4h" } } }
```

The kind is the state's `_tag`, so a start can't name one kind and carry another's state. `start` and `update` take
an optional `staleAt` (epoch ms); `dismiss` is `immediate`, `default` (the same as leaving it out) or `after-<n>m` /
`after-<n>h`, at most four hours. The schemas are `PushApi.Body` and `Activity.*` in packages/protocol.

Activity ids are chosen by the sender, so an update or end needs no server lookup. The server keeps the activity's
last state, its stale date, and the device's push-to-start and per-activity update tokens.

The same three verbs are a CLI (`pocket push "title" --body ...`, `pocket activity start|update|end <id> ...`, one
binary built with `bun build --compile`) and an MCP server (tools `push_notify`, `activity_start`,
`activity_update`, `activity_end`) the router can mount.

## Activity kinds (versioned, in packages/protocol)

Activities are templates, not free-form views: a Live Activity's layout is compiled into the widget extension, and
its state is limited to 4 KB. Each kind has a Schema'd state:

- `route`: destination name and coordinates, mode (walk, transit, drive), remaining metres, ETA, progress 0..1, a
  next-step line, and a map snapshot reference. Ends itself when remaining distance is under an arrival radius.
- `progress`: title, subtitle, progress 0..1 or indeterminate, step label, status (running, done, failed), optional
  ETA. For deploys, builds, encodes.
- `countdown`: title and a target time (a delivery window, a train, a timer), shown with the system timer text.

A newer kind than the app knows shows as `progress` with its title. New kinds ship with app builds; their state and
every update stays server-driven.

## Route activities

The phone owns the live part: when a `route` activity starts, the app (with location permission, while the activity
is active) tracks position, updates remaining distance, ETA and progress locally, and renders map snapshots with
`MKMapSnapshotter` into the app group container for the widget to show. The server can still push updates (a
changed destination, a cancel). Arrival ends the activity locally and tells the server, which tells the sender.

## Limits to design around

- ActivityKit push (push-to-start, update, end) needs the paid Apple team's APNs key. Until then: start activities
  locally from the app when a `notify` push or the socket asks for one, and update them through the socket while the
  app runs. Test in the simulator; `xcrun simctl push` can deliver Live Activity payloads where supported.
- Widget extensions can't fetch from the network or show live MapKit; maps are snapshots written by the app.
- Live Activities last at most 8 hours active, then up to 4 more on the lock screen.
