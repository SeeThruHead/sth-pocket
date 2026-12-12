# Spike C: server-driven Effect UI over a live connection

Phoenix LiveView style. Each open view is an Effect UI component running on the server. The phone is a thin
SwiftUI renderer. The server streams the tree, then patches; the phone sends events back; `update` runs on
the server.

## What I built

- `server/` (Bun, Effect 4.2.0, `@effect/ui@9a74c82` from pkg.pr.new)
  - `src/JsonHost.ts`: a `Renderer.Host` for Effect UI whose nodes are plain objects. On every `commit` it
    snapshots the tree into a JSON `UiNode` (`id`, `type`, `props`, `events`, `children`). Text children are
    folded into `props.text`. An element can carry an `nid` attr, which becomes its stable id (used for
    buttons and the field). `fire` finds a node by id and calls the renderer's `dispatch`. About 170 lines.
  - `src/UiTree.ts`: Schemas for the tree, ops and frames, and a pure `diff(before, after)` keyed by node id:
    `Set` (props or events changed), `Place` (child list changed; known children by `{ref}`, new ones inline)
    and `Root`.
  - `src/DeployApproval.ts`: the scenario as an ordinary `Component.define(...).make({ init, update, view })`
    using generic tags (`h.el("chip")`, `h.el("button")`, ...). Layout 1 and layout 2 live in the same
    component, selected by the Model's `layout`.
  - `src/Sessions.ts`: one mounted component per `(sessionId, messageId)` in an `RcMap` with a 10 minute idle
    TTL. Commits become `Patch` frames on a `PubSub`; `OpenView` subscribes, then sends the current `Tree`.
    `SendEvent` claims the idempotency key once (a `HashSet` in a `Ref`) and only then dispatches.
  - `src/main.ts`: Effect RPC over WebSocket at `/rpc`, plus `POST /admin/layout/:n` (the "server change"),
    `POST /admin/drop` (closes every socket), `GET /tree/:messageId` (one-shot render for notifications) and
    `GET /deploy.png`. Every `SendEvent` request is logged as it arrived to `replies.log`.
- `app/` (SwiftUI, xcodegen, bundle `com.shanekeulen.pocket.clive`)
  - `Shared/Tree.swift`, `Shared/NodeView.swift`: the flat tree, patch application and the renderer for
    stack, text, markdown, chip, keyvalue, image, button, field. Unknown types render as "unsupported".
  - `Shared/RpcSocket.swift`: speaks Effect RPC's JSON frames by hand over `URLSessionWebSocketTask`.
  - `Pocket/Reducer.swift`: pure `reduce(state, action) -> (state, effects)`. Holds the durable outbox
    (UserDefaults), unsettled events, optimistic drafts and pending buttons, link state and samples.
  - `Pocket/AutoTest.swift`: scripted runs (`-autotest rtt|reconnect|holdReason|drop`) that call the same
    closures the buttons and field call. The simulator is headless and can't be tapped.
  - `NotificationService/`: fetches `/tree/:messageId` and puts it in `userInfo`.
  - `NotificationContent/`: renders the pushed tree with the same `NodeView`, then opens a socket and goes live
    while expanded.
- `build.sh`, `run.sh`: sync, xcodegen, build under the shared lock, install, launch and screenshot on the Mac
  mini. `server/probe/`: a raw-WebSocket client, a stats script and a load script.

## Transport: what I used

`effect/rpc` as is. `RpcServer.makeProtocolWithHttpEffectWebsocket` with `RpcSerialization.layerJson`, mounted
on an `HttpRouter` route. Three RPCs: `OpenView` (stream of `Frame`), `SendEvent` (returns
`accepted | duplicate | unhandled`), `ReportSamples`. The Swift side writes the frames itself:

```text
-> {"_tag":"Request","id":"open","tag":"OpenView","payload":{"sessionId":"…","messageId":"msg-deploy-23"},"headers":[]}
<- {"_tag":"Chunk","requestId":"open","values":[{"_tag":"Tree","rev":0,"root":{…}}]}
-> {"_tag":"Ack","requestId":"open"}
-> {"_tag":"Request","id":"<key>","tag":"SendEvent","payload":{…,"key":"<key>","nodeId":"approve","event":"tap"},"headers":[]}
<- {"_tag":"Chunk","requestId":"open","values":[{"_tag":"Patch","rev":1,"causes":["<key>"],"ops":[…]}]}
<- {"_tag":"Exit","requestId":"<key>","exit":{"_tag":"Success","value":{"status":"accepted"}}}
```

It fits well. The client must `Ack` every chunk (the server waits for it before sending the next), and `Ping`
gets a `Pong`. Two things I had to work around: the socket protocol's `end(clientId)` is a no-op, so the
server can't close one client's socket through it (I race the upgrade handler against a drop signal instead),
and the protocol hides raw bytes, so the reply log re-serializes the parsed frame rather than copying bytes.

## Measured

Tap to redrawn screen is from the action in the app to the second display-link tick after the patch is
applied (roughly the frame that shows it). Server and phone are on the same Mac for "localhost". For
"tailnet" the server ran on STHDEV and the simulator connected to `sthdev.chestnut-tegus.ts.net`; that path is
direct on the LAN (ping 0.7 to 1.2 ms), so it says nothing about cellular.

| What | Result |
| --- | --- |
| Tap → redrawn, localhost (n=21) | p50 44 ms, p90 50 ms, max 58 ms |
| Keystroke → redrawn, localhost (n=20) | p50 51 ms, p90 58 ms, max 81 ms |
| Tap → redrawn, tailnet (n=21) | p50 48 ms, p90 54 ms, max 59 ms |
| Keystroke → redrawn, tailnet (n=20) | p50 40 ms, p90 57 ms, max 58 ms |
| First tap after a cold launch | 446 ms (once) |
| Server, event in → patch out (raw probe) | 1 to 3 ms |
| Server change (`POST /admin/layout/2`) → patch sent | 3 to 4 ms after the POST |
| Patch arrival → drawn | 23 to 25 ms |
| First tree | 1,889 to 2,135 B (grows with replies) |
| Patch for a tap or keystroke | 161 to 204 B, 1 op |
| Patch that appends a reply | 341 to 358 B |
| Layout change (buttons moved, third button, chip colour) | 501 to 548 B, 3 ops |
| Server drops the socket → tree back on screen | 582 ms (500 ms of it is the reconnect backoff) |
| Client drops → back | 567 ms localhost, 572 ms tailnet |
| Server memory per open view | about 190 KB (500 views added 95 MB RSS; all 500 mounted in 125 ms) |
| App size, Release device build | 1.4 MB: app binary 804 KB, content extension 520 KB, service extension 136 KB |
| App size, Debug simulator build | 2.5 MB |
| Clean build on the Mac mini | 8 s Debug simulator, 10 s Release device |

Most of the 40 to 50 ms round trip is frame pacing (two display-link ticks is up to 33 ms at 60 Hz); the
server and the network take a few ms of it here.

## Reconnection and "nothing doubled"

- While the socket is down the last tree stays on screen with an orange "offline" bar. Taps and typing go to
  the durable outbox and show optimistically: the pressed button shows its `pendingLabel` ("Approving…",
  "Sending…"), the field keeps what was typed. See the offline screenshot: 3 queued.
- On reconnect the server sends a fresh `Tree` and the app re-sends every outbox entry with its original key.
  In the 6 s offline run all 3 queued events arrived with `queuedMs` about 6,400 and were applied once.
- Lost acknowledgement: the app tapped Hold and closed the socket in the same moment. The tap reached the
  server and was applied (one patch, rev 11); after reconnect the app re-sent the same key and the server
  answered `duplicate` with no patch. In the tailnet run the server logged 46 `SendEvent` requests: 45
  `accepted`, 1 `duplicate`.
- An event stays "unsettled" until a patch names its key as a cause (or 1 s after `accepted` if the view
  didn't change), which stops the field flashing the old server value between the `Exit` and the `Patch`.
- A patch whose `rev` doesn't follow the last one closes the socket, and the reconnect resyncs with a tree.

## How malleable it is

Everything in `view` and `update` is server code, so all of this changed in the same installed build, pushed
to the open screen as one patch:

- layout: buttons moved above the facts;
- a new control: the "Approve and watch" button;
- styling: the waiting chip went from amber to purple, held from gray to red;
- behaviour: in layout 2, Hold asks for a reason first (placeholder "Why hold?", button "Hold with reason"),
  then sends `Held: <reason>`.

The limit is the renderer's vocabulary. A new primitive (a chart, a picker) or a new styling prop needs an app
build; until then it shows "unsupported". Anything that must work without the server (validation,
offline behaviour beyond "queue and show pending") is out of reach, because there is no logic on the phone.

The demo switches layout by sending `DeployedLayout` to every live instance, so drafts and decisions survive.
A real server deploy restarts the process: phones reconnect in about 0.6 s and get the new tree, but
in-memory state (drafts, decisions, idempotency keys) is lost unless it is kept somewhere durable.

## Notifications

A notification extension can't hold a socket while the notification sits on the lock screen, so:

1. The push carries `messageId` and the server URL. The tree itself (about 1.9 KB) fits in APNs' 4 KB payload
   for this view, but not with much room.
2. The service extension (`mutable-content`) fetches `GET /tree/:messageId`, a one-shot server render of
   about 1.9 KB, and puts it in `userInfo`.
3. The content extension draws that snapshot at once with the same `NodeView`. While it is expanded it opens a
   socket (`OpenView` on session `notification-<messageId>`) and goes live; taps are `SendEvent`s with keys,
   like the app's. Because the buttons have stable `nid`s, an event can address a freshly mounted instance even
   after the app's session has expired.

What I could verify in the simulator: `simctl push` was accepted. With provisional authorization (the only
kind that doesn't put up a prompt nobody can tap on a headless simulator) no banner showed, and the service
extension never fetched `/tree` (the server saw no request), so I could not prove either extension runs under
`simctl push` here. The content extension's view is checked by hosting it in the app (`-preview
notification`): snapshot first, then live. Its memory is the tree plus one socket, far under the 120 MB cap,
but I did not measure it.

## Risks

- The server is stateful per open view: about 190 KB each, a 10 minute idle TTL, and every instance on one
  process. Scaling out needs sticky routing to the instance or state kept outside the process.
- Idempotency keys and Model state are in memory, so a restart or TTL expiry loses them; a re-sent key after
  that would apply twice. A durable key store is needed before this is real.
- Node ids come from a per-mount counter. Only controls with an explicit `nid` keep the same id across
  mounts, and events from notifications and queued outboxes depend on that.
- Every keystroke is a round trip. Fine on this LAN; on cellular it wants debouncing or sending the field only
  on Send.
- The host is imperative by contract (`insertBefore`, `setProp`); the mutation is kept inside `JsonHost`.
  Mounting the component needed a cast to `Component.Members<…>`. `@effect/ui` is experimental and pinned
  from pkg.pr.new.
- Snapshot-and-diff walks the whole tree on every commit. Cheap at 30 nodes; a long feed would want the host
  to emit ops directly.
- The numbers are simulator numbers with scripted input, not touches on a phone, and the tailnet path here is
  effectively LAN.

## Screenshots

In `~/tmp/investigations/sth-pocket/shots/` on STHDEV:

- `c-live-server-view-v1.png`: the view in the app, live, rev 0, 1,948 B first frame.
- `c-live-server-rtt-end.png`: after the 20-round scripted run (rev 41, chip "held", last reply shown).
- `c-live-server-view-v2.png`: the same build after `POST /admin/layout/2`: buttons on top, third button,
  purple chip, 561 B patch.
- `c-live-server-v2-hold-asks-reason.png`, `c-live-server-v2-held-with-reason.png`: the behaviour change.
- `c-live-server-offline-queued.png`: offline, last tree kept, 3 queued, optimistic "Approving…" and
  "Sending…".
- `c-live-server-reconnected.png`, `c-live-server-after-drop.png`, `c-live-server-tailnet-after-reconnect.png`:
  back live after drops.
- `c-live-server-notification-snapshot.png`, `c-live-server-notification-live.png`: the content extension's
  view hosted in the app, before and after its socket connects (the snapshot's image is blank because that run
  pointed the socket base URL at a dead port).
- `c-live-server-push-home.png`, `c-live-server-push-in-app.png`: after `simctl push`; no banner shows.

Replies as the server received them: `runs/mac-replies-hold-reason.log`, `runs/sthdev-tailnet-replies.log`.
Raw samples and patch sizes: `runs/`. Server logs with every patch and event outcome: `runs/mac-server.log`.

## Running it

```bash
cd spikes/c-live-server/server && bun install && bun run start           # port 8793, PORT to change
bun run probe/probe.ts ws://localhost:8793/rpc                           # raw protocol check
curl -XPOST localhost:8793/admin/layout/2                                # the server-side change
spikes/c-live-server/build.sh && spikes/c-live-server/run.sh install
spikes/c-live-server/run.sh launch -autotest rtt -network localhost      # or -server ws://host:8793/rpc
```
