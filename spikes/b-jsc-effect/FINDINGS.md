# Spike B: Effect on the phone (JavaScriptCore + Effect UI)

## What I built

- **A downloadable view bundle.** `bundle/` is real Effect v4 (`effect@4.2.0`) and Effect UI
  (`@effect/ui@9a74c82`, the pkg.pr.new pin), built with `bun build --target browser --format iife` into one
  file per version (`dist/v1.js`, `dist/v2.js`). It contains:
  - `Pocket.ts`, an Effect UI vocabulary for native components: `vstack`, `hstack`, `text`, `markdown`, `chip`,
    `button`, `keyvalue`, `image`, `field`. Built the same way as the `Tiny` test vocabulary and `ui-opentui`.
  - `NativeHost.ts`, a `Renderer.Host` (about 130 lines). It keeps an in-JS node tree, and on every `commit`
    serialises it to a JSON tree (`{id, tag, props, text, children}`) and hands it to Swift. Swift sends events
    back as `dispatch(nodeId, event, payload)`; the host walks up to the nearest handler and calls the
    renderer's `dispatch`, so a tap becomes an ordinary Effect UI message.
  - `Bridge.ts`, a `Bridge` service provided as a Layer (`Bridge.native`). The component's
    `SendReply` Command (`Command.Service` + `toLayer`) goes through it. The JS never touches the network:
    a reply becomes a `__native.request` call and Swift does the HTTP POST.
  - `Deploy.ts` / `DeployV1.ts` / `DeployV2.ts`, the scenario component: Schema'd props (the message), Model,
    messages, pure `update`, `view`. The idempotency key is derived in the pure update from the message id and
    a sequence number in the Model (`msg-…:reply:N`), so a retry can never mint a new key.
  - `Platform.ts` / `Polyfills.ts`, what a bare JSContext lacks: `setTimeout`/`setInterval` (backed by
    Swift `DispatchQueue`), `queueMicrotask`, `console`, `performance.now`, `crypto.randomUUID`,
    `TextEncoder`/`TextDecoder` (Effect touches them at module load) and `AbortController` (Effect's
    `tryPromise` needs it).
  - `Boot.ts` publishes `__pocket = { start, dispatch, snapshot, stop, fire, resolve }`.
- **The SwiftUI app** (`app/`, xcodegen). `PocketRuntime.swift` owns the JSContext, installs `__native`
  (`render`, `schedule`, `cancel`, `request`, `log`, `now`, `uuid`), evaluates the bundle and maps frames into
  state. `NodeView.swift` draws the tree with native SwiftUI views. App state is a pure `reduce`.
  It polls `/bundle/current` every 250 ms and hot-swaps when the version changes.
- **Hot swap with state kept.** Swift calls `__pocket.snapshot()` (the root Model, Schema-encoded), stops
  the old runtime, evaluates the new bundle in a fresh JSContext and starts it with the snapshot as a prop.
  The v2 Model adds `askingReason` with `Schema.withDecodingDefaultKey`, so a v1 snapshot decodes into v2.
- **Stub server** (`server/`, Bun + Effect v4 `HttpRouter`): message, image, bundle versions, `POST
  /admin/bundle` to switch, `POST /reply` that logs the raw body and flags duplicate idempotency keys, and a
  small driver queue (`/debug/command`, `/debug/next`) the app polls so a headless run can "tap" through the
  same dispatch path as a finger.
- **Notification extensions**: a service extension that runs the same bundle headless and appends its
  timings and memory to the body, and a content extension that renders the bundle's view.

## What worked

- Effect v4 and Effect UI run unmodified in JavaScriptCore once the few platform globals above exist. The
  same bundle also runs in a bare `node:vm` context; `bun test bundle/test` drives v1 and the v1→v2 swap there
  (2 tests, both pass), which is a fast loop with no simulator.
- The whole scenario end to end in the simulator: header with chip, markdown, key/value list, image, Approve,
  Hold, text field and Send. Replies reach the server byte for byte with message id and idempotency key:

  ```
  reply {"action":"approve","idempotencyKey":"msg-deploy-encode-23:reply:0","messageId":"msg-deploy-encode-23"}
  reply {"idempotencyKey":"msg-deploy-encode-23:reply:1","messageId":"msg-deploy-encode-23","text":"Ship it after the backup"}
  reply {"action":"hold","idempotencyKey":"msg-deploy-encode-23:reply:2","messageId":"msg-deploy-encode-23","text":"wait for the nightly backup"}
  ```

  The third line was sent by v2 after the swap; the sequence continued at 2 because the Model came across.
- Hot swap in the running app, no rebuild: buttons moved above the list, a third button "Approve and watch",
  chip colour changed (amber → purple, decided in the bundle), and new behaviour: Hold now shows "Why hold?"
  with its own Hold and Cancel, and only sends once a reason is given. A half-typed draft and the reply
  history survived the swap.

## Numbers

| What | Measured |
| --- | --- |
| Bundle v1 / v2, minified | 211,906 / 213,362 bytes; 73,495 / 73,900 gzipped |
| Bundle evaluate (JSC, simulator) | 242 ms first launch after a simulator boot; 70, 74, 52, 41, 13, 12 ms on later launches |
| `start` → first frame | 5.4 to 19.4 ms (Effect UI mount + first commit + JSON to Swift) |
| App launch → first frame (bundle already fetched from localhost) | 140 to 651 ms; 198 ms typical warm |
| Footprint before → after loading the runtime and first frame | about 19 → 31 MB (+12 MB) every run |
| After hot swap, before GC of the old context | 32.7 → 38.4 MB |
| Swap: server change → new frame on screen | 45.6 ms in the run shown (polling every 250 ms, so 0 to ~300 ms) |
| Swap itself: v2 evaluate + first frame | 20.7 ms + 7.2 ms |
| App binary (Debug, simulator) | 1.9 MB .app; main binary 845 KB, content extension 675 KB, service extension 434 KB |
| Incremental xcodebuild | 2 to 8 s (clean build not timed separately) |
| Content extension: evaluate / first frame / footprint | 12.3 ms / 7.5 ms / 29.6 → 41.7 MB |

Simulator numbers on an M-series Mac mini; a phone will be slower, and JIT is restricted in extensions (see
risks), so treat evaluate time as a lower bound.

## How malleable it is

Everything the component decides can change without a build: layout, which components appear, styling
expressed as props (tone, role, font, spacing), copy, and behaviour, because `update` is code. Multi-step
flows (ask for a reason, confirm, validate) and new effects routed through existing bridge services (reply,
fetch) are all bundle changes. State can be carried across versions when the new Model decodes the old one
(new fields get decoding defaults).

What still needs a build: a new native primitive (a chart, a map, a date picker) means new Swift in
`NodeView` and a new tag in the vocabulary; a new bridge capability (camera, location, haptics) means a new
native function. The vocabulary is the contract; keep it rich enough (stack, text, markdown, chip,
key/value, image, button, field, plus a few layout props) and most agent views never need a build.

## Fit with notifications

- **Content extension: works.** Long-pressing the push (XCUITest, `tools/notification-test.sh`) opens the
  content extension, which fetches the message and the current bundle from the server, runs the same Effect
  bundle in its own JSContext and draws the same native view (v2 at the time). Measured inside the extension:
  evaluate 12.3 ms, start → first frame 7.5 ms, footprint 29.6 → 41.7 MB. That is about a third of the
  ~120 MB cap, with the full Effect + Effect UI runtime loaded. Tapping "Approve and watch" inside the
  expanded notification ran the component's update and its `SendReply` Command through the bridge, and the
  reply reached the server.
- **That reply exposed a real bug in my idempotency keys.** The extension starts its own Model, so its first
  reply got key `msg-deploy-encode-23:reply:0`, the same key the app had already used for "approve", and the
  server flagged it `DUPLICATE`. A server that drops duplicates would have silently lost a different
  decision. Keys derived from a per-runtime counter are not unique across the app, the extension and
  reinstalls. Fix for the real build: the key comes from an outbox entry created on the device (a UUID minted
  by the native side and persisted with the pending reply), and the Model carries that id, not a counter.
- **Service extension: not shown working.** With the extensions ad-hoc signed and notifications authorised,
  `simctl push` with `mutable-content: 1` showed the banner with the original body, and the service
  extension never launched (no process, no requests, no crash report), although `pluginkit` lists it. I ran
  out of timebox before finding why; spike A's notes may have the missing piece. The content-extension
  measurement answers the memory question either way, since the service extension would run the same code
  without SwiftUI.
- **Expanded notification content needs the whole app-side stack in the extension.** It worked because the
  content extension compiles the same `Shared/` Swift (runtime, node views) and downloads the same bundle.
  With an App Group the extension could read the app's cached bundle and the outbox instead of refetching.
- **Gotchas found on the way**: unsigned extensions (`CODE_SIGNING_ALLOWED=NO`) crash on launch in
  `+[EXConcreteExtensionContextVendor _extensionContextClass]`; build with ad-hoc signing and link
  `UserNotificationsUI.framework` explicitly in the content extension. Provisional authorisation delivers
  quietly and never runs the extensions; the UI test taps "Allow" on the real prompt.

## Risks

- **JIT.** JavaScriptCore inside app extensions runs without JIT on device (interpreter only). The bundle
  evaluate cost will be several times the simulator numbers in the content and service extensions. Worth a
  device measurement before committing; mitigations are a smaller bundle (tree-shake Schema, drop unused
  Effect modules) and caching the parsed bundle (JSC bytecode cache is not public API on iOS).
- **Bundle size.** 207 KB per view is mostly Effect + Effect UI runtime, shipped again with every view
  version. Better: ship the runtime (Effect, Effect UI, host, bridge) once with the app or as a separately
  versioned "runtime bundle", and have agent views be small modules evaluated into the same context.
- **The host is imperative.** `Renderer.Host` is a mutable-node interface by design; `NativeHost` hides that
  behind a pure "commit gives you a whole JSON tree" output. Sending the whole tree each commit is fine at
  this size (dozens of nodes); a large view would want patches.
- **Security.** A downloaded bundle is arbitrary code in the app. It can only reach what `__native`
  exposes, but bundles must be signed or come only from the trusted server.
- **Effect UI is pre-release** (pkg.pr.new pins, `@stability experimental`). The host seam was enough here,
  but its contract can move.
- **Debuggability.** JS exceptions show up only through `exceptionHandler` logging. Safari Web Inspector
  can attach to JSContexts in debug builds (`isInspectable`), not wired up here.

## Screenshots

All in `~/tmp/investigations/sth-pocket/shots/`:

- `b-jsc-effect-app-v1.png`: the view in the app, from the v1 bundle, with timings.
- `b-jsc-effect-replies.png`: after Approve and a typed reply (both ✓, server log above).
- `b-jsc-effect-swapped-v2.png`: right after the server switched to v2; draft and history kept.
- `b-jsc-effect-hold-asks.png`: v2's Hold asks for a reason first.
- `b-jsc-effect-hold-sent.png`: the hold with its reason sent.
- `b-jsc-effect-notification-banner.png`: the push banner (original body; the service extension didn't run).
- `b-jsc-effect-notification-expanded.png`: the content extension running the bundle and drawing the view.
- `b-jsc-effect-notification-after-approve.png`: after tapping "Approve and watch" inside the notification.

## Running it

```
bun install && bun run bundle/build.ts && bun test bundle/test   # bundles + bare-runtime tests
tools/build.sh                     # copy to the Mac mini and xcodebuild under the shared lock
tools/server.sh                    # (re)start the stub server on the Mac mini, detached
tools/relaunch.sh app-v1 8         # install, launch, screenshot
tools/drive.sh '{"kind":"press","value":"Approve"}'   # tap through the driver queue
tools/notification-test.sh         # (on the Mac) XCUITest: allow, push, long-press, screenshots
```

Tooling notes: `scripts/mac.sh sync` hung for me (stdin tar through `sth-seat run`), so `tools/push.sh`
copies a tarball with `sth-seat cp`. A server started with `nohup … &` through `sth-seat run` dies when the
session ends; `perl -MPOSIX -e 'POSIX::setsid(); exec @ARGV'` keeps it alive. `xcrun simctl openurl` shows an
"Open in …?" confirm that can't be tapped headlessly, hence the driver queue. Extensions must be ad-hoc signed
(`CODE_SIGN_IDENTITY=-`), not built with `CODE_SIGNING_ALLOWED=NO`.
