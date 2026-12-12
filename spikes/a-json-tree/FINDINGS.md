# Spike A: JSON view protocol

## What was built

- **Component set, defined once** in `server/src/ViewTree.ts` as an Effect Schema tagged union, `schemaVersion = 1`. The components:
  - stack, text, markdown, chip, keyvalue, image, button, textfield, spacer, divider;
  - a `web` island (WKWebView);
  - for places/chat: placeCard, map, placeList, followUps.
  - Every node can carry `id` and `visibleWhen {key, equals}`.
  - Actions are data: `reply {value, field?}`, `openUrl`, `setLocal`, and `say` (a follow-up chip sends its text as the next chat message).
  - `bun run src/emitSchema.ts` writes the JSON Schema to `server/view-tree.schema.json`.
- **Swift Codable mirror** in `ios/Shared/ViewTree.swift`, written by hand. An unknown tag decodes to `.unknown(tag)` and renders "Needs a newer app", so one bad node never breaks a whole tree.
- **Server tree builder: Effect UI**, using a custom vocabulary of pocket elements (`server/src/Pocket.ts`, about 90 lines).
  - `server/src/JsonHost.ts` (about 30 lines) runs `Renderer.prerender` and turns the server nodes into JSON, then decodes the result through the Schema. The Schema decode is the guarantee that the server only ever sends valid trees.
  - A full `Renderer.Host` was not needed. The host was not too big.
  - Limits: rendering is one-shot (no live diffing), and Effect UI event handlers go unused because actions are data.
  - The view files read like UI code: `server/src/DeployApproval.ts` (v1 and v2 of the deploy view) and `server/src/PlacesAnswer.ts`.
- **Stub server:** Bun + Effect v4 HTTP (`server/src/main.ts`).
  - Endpoints: view, push payload, sizes, replies, admin version switch and reset, chat thread and ask, place photos, telemetry.
  - Replies are deduped on the idempotency key and logged byte for byte to `replies.log`.
- **iOS app** (xcodegen, iOS 26):
  - An "Agent" tab renders the deploy tree. A pure reducer store polls every 1 s.
  - An "Ask" tab holds the chat thread.
  - The app has a notification service extension (NSE) and a notification content extension.
  - XCUITest drives everything headless, including SpringBoard: banner, long-press, actions, text reply.

## Measured

| What | Number |
| --- | --- |
| v1 full tree / inline subset / APNs payload | 1286 B / 643 B / 1015 B |
| v2 full tree / inline subset / APNs payload | 2400 B / 896 B / 1176 B |
| APNs limit | 4096 B; above it, `payloadFor` drops the inline subset and the extension fetches the full tree (tested) |
| Server change to screen (app open, 1 s polling) | 1048 ms |
| Content extension fetching the full tree | 43 to 58 ms on localhost |
| Content extension memory (Debug build) | about 49.5 MB phys_footprint; the cap is about 120 MB |
| Clean Release build | 12 s |
| Incremental build-for-testing | about 9 s |
| App bundle size | 4576 KB: app binary 2152 KB, content appex 1648 KB, service appex 764 KB |
| Chat thread JSON (2 answers) | 2373 B: one answer 1723 B, the other 624 B |

## Scenario results (all passed in XCUITest)

- **App:**
  - Approve, a typed reply with Send, and Hold with a reason all reached the server.
  - Each reply carried the message id, an idempotency key and its source.
  - The log is at `~/tmp/investigations/sth-pocket/shots/a-json-tree-replies.log`.
- **Malleability, same installed build:** one `POST /admin/version 2` changed four things:
  - the buttons moved above the list;
  - "Approve and watch" was added;
  - the chip turned blue;
  - Hold now runs `setLocal askReason=yes`, which reveals a "Why hold?" field (`visibleWhen`). That field then sends `reply hold` with the reason.

  It also added a web island chart. Nothing was rebuilt.
- **Notifications:**
  - `simctl push` shows the banner, and a long-press expands the content extension.
  - The extension first renders the inline subset from the payload, then swaps in the full tree it fetches (with the image and the web island).
  - The notification action menu is built from the tree's reply buttons, both by the content extension (`extensionContext.notificationActions`) and by category re-registration:
    - v1 shows Approve / Hold / Reply;
    - v2 shows Approve / Approve and watch / Reply.
  - These all reached the server:
    - the Approve action, from the app delegate (`source: notification-action`);
    - a text-input reply;
    - v2 "Approve and watch".
  - An in-view setLocal Hold revealed the reason field inside the expanded notification.
- **Places/chat:**
  - The header reads "Rome, day 2 · near the Pantheon".
  - The answer holds a map with pins and "You", and a list of three places sorted by distance from the simulated location with open-now worked out in Rome time: Armando 98 m, Sostegno 175 m, Ciambella 195 m and open.
  - The place card shows an MKDirections walking route ("3 min walk").
  - The follow-up chip "somewhere cheaper" sent a new message and got back the Supplizio card (713 m, 14 min walk).
  - Directions use `comgooglemaps://` when canOpenURL allows. The simulator has no Google Maps app, so it opened the google.com web fallback in Safari.

## Notification findings (the important part)

- **The NSE never runs under `xcrun simctl push` on the iOS 26.5 simulator.**
  - No logs and no telemetry came from it, although pluginkit lists it as registered.
  - So fetch-on-receipt in the NSE is built (fetch, attach the image, re-register the category, store the full tree in userInfo, fall back in `serviceExtensionTimeWillExpire`) but **unverified**. It needs a real device with an APNs key.
  - Workaround that does run: the content extension fetches the full tree itself when userInfo has none. This makes the inline subset matter: it is what shows until the fetch lands, and what shows offline.
- **The content extension crashed (EXC_BREAKPOINT in `_extensionContextClass`) until the target linked `UserNotificationsUI.framework` explicitly.** Swift autolink dropped it. The fix is in `ios/project.yml`. Signing and the debug dylib were ruled out first.
- `log show` gives "compose failure" for the extension processes on the simulator, so the extensions report to the stub server over HTTP (`POST /telemetry`). That is the only way I could see what they did.
- Text fields are hidden in the compact (notification) rendering. Typed replies go through the system text-input action, which works better than a field inside the card.
- Layout flaw: when the full tree is taller than the expanded card, its top row (header and chip) is cropped. The extension needs a height cap or a trimmed "notification" layout.
- Memory is about 49.5 MB in Debug with SwiftUI, WKWebView for the island and MapKit linked. That leaves headroom under the cap, but a web island inside a notification is the costly part.

## How malleable

- **No build needed for:**
  - layout, order, copy, colours (from the tint set) and which buttons exist;
  - small client-side behaviour through `setLocal` + `visibleWhen`;
  - which actions the notification offers.
- **A build is needed for:** a new component, a new action kind or a new tint. Old apps show "Needs a newer app" for unknown nodes. The `web` island is the escape hatch for anything one-off.
- **Client-side rules:** a few rules live in the client, not the tree. Tapping a place row or a map pin sends "Tell me about X". Those should become explicit `say` actions in the schema.

## Risks

- The Swift types are written by hand against the Schema. There is drift risk until Swift is generated from `view-tree.schema.json`.
- No real APNs. The NSE path, delivery latency and the device memory cap are untested.
- The app polls. Push or a stream would replace polling in a real build.
- UI tests need ad-hoc signing (`CODE_SIGN_IDENTITY=-`). The extensions were only exercised signed.
- `setLocal`/`visibleWhen` is a tiny state language. It will grow pressure toward a real expression language; keep it small on purpose.
- Effect UI is pinned to a pkg.pr.new build (`9a74c82`). effect 4.2 also ships `effect/ui`, and `@effect/ui-native` (React Native via Fabric) exists, which is worth weighing against hand-built SwiftUI renderers.

## Rerun

- Server: `cd server && bun install && bun run start` (port 8791); `bun run typecheck`; `bun test` (4 tests).
- From STHDEV: `scripts/remote-ui-test.sh <testName> <pushAfterSeconds> <viewVersion>`. It syncs to the Mac mini and runs `scripts/ui-test.sh` under the shared build lock as a detached launchd job.
  - Tests: `testAppView`, `testRepliesAndMalleability`, `testNotificationExpanded`, `testNotificationV2`, `testChatPlaces`.
- Sizes and build time: `scripts/measure.sh`.

## Screenshots

All in `~/tmp/investigations/sth-pocket/shots/`:

- **App:** `a-json-tree-app-v1.png`, `-app-v2.png`, `-after-replies.png`, `-v2-hold-asks-reason.png`, `-v2-held.png`
- **Notifications:** `a-json-tree-notification-banner.png`, `-notification-inline-subset.png`, `-notification-expanded.png`, `-notification-reply-typing.png`, `-notification-expanded-v2.png`, `-notification-v2-hold-tapped.png`
- **Chat:** `a-json-tree-chat-answer.png`, `-chat-card.png`, `-chat-followup.png`, `-directions-opened.png`
- **Reply log:** `a-json-tree-replies.log`
