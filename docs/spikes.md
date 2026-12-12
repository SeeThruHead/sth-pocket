# sth-pocket spikes

sth-pocket is Shane's iOS app for agent messages: agents send him views (not just text), he sees them as rich
push notifications and in the app, and he replies from either. The core requirement is malleability: how
things look and behave changes without shipping a new build to the phone. The server side is Effect v4
(Effect RPC, Schema at every boundary); the UI side should use Effect UI (`~/code/reference/effect-ui`, a
host-agnostic Elm-architecture UI library; `packages/ui/src/Renderer.ts` is the host seam, `ui-opentui` is a
second host to copy from). Consumers pin it from pkg.pr.new, e.g.
`"@effect/ui": "https://pkg.pr.new/Effect-TS/ui/@effect/ui@9a74c82"` with `"effect": "4.2.0"` (see
`~/code/mantine-kit/packages/effect-ui/package.json`).

Prior art to read and reuse: `~/code/sth-agent-push` (a working SwiftUI app with a notification service
extension, a content extension, a pure reducer store, xcodegen `project.yml`, build commands in its AGENTS.md).

## The shared scenario every spike shows

An agent asks: "Deploy sth-encode 2.3 to STHBAZZ?" The view has:
- a header with the agent's name (`homelab`) and a status chip ("waiting on you", amber);
- a short markdown paragraph explaining the change;
- a key/value list (version 2.2 -> 2.3, 3 commits, tests green);
- an image (any PNG served by your stub server);
- two buttons, Approve and Hold, and a free-text reply field with Send.

Tapping a button or sending text must reach the stub server as a reply addressed to the message, carrying the
message id and an idempotency key, and the server logs it byte for byte. Then prove malleability: change the
view on the server (move the buttons above the list, add a third button "Approve and watch", change the chip
colour, and for spikes that can, change behaviour such as "Hold asks for a reason first") and show the new
version in the same installed build, no rebuild.

## Second scenario: a chat answer with places (added 12 Dec)

Shane also uses the ring for everyday questions ("where should I eat near the Pantheon?") and wants the answers
the way ChatGPT shows them: a chat thread whose answers are rich views. See docs/places.md. The spike carried
forward must have a chat thread view and these components: `placeCard` (photo, rating, distance, open-now,
embedded walking directions that open Google Maps on tap), `map` (MapKit pins), `placeList`, and `followUps`
(chips that send their text as the next message in the thread). The chat knows Shane's itinerary and current
location, so answers show distance and open-now against where he is. Use canned place data and a canned
itinerary for the spike.

## Rules for every spike

- Work only in your own folder `spikes/<your-spike>/` in this repo. Commit there when done (no AI attribution,
  no Co-Authored-By lines). Don't push.
- The Mac mini builds. Drive it with `scripts/mac.sh` from STHDEV: `sync` copies your folder to
  `/Users/sth/code/sth-pocket-spikes/<your-spike>`, `heavy` runs xcodebuild under a shared lock (other spikes
  build too, so every xcodebuild and simulator install goes through `heavy`), `run` for light commands, `pull`
  to copy a screenshot back. Never script System Events or Finder on the Mac. The screen is locked; xcodebuild
  and the simulator work headless (`xcrun simctl`).
- Make your own simulator so spikes don't fight: `xcrun simctl create pocket-<your-spike> "iPhone 17 Pro"`
  (iOS 26.5 runtime is installed). Bundle id `com.shanekeulen.pocket.<yourspike>`. Build with
  `CODE_SIGNING_ALLOWED=NO` for the simulator. Keep derived data inside your Mac folder and delete it when you
  finish: the Mac has only about 20 GB free.
- Notifications in the simulator: `xcrun simctl push <device> <bundle> payload.json` delivers a push with no
  APNs key. Find out whether it runs a notification service extension (`mutable-content`) and how to show a
  content extension expanded; record what works.
- Screenshots: `xcrun simctl io <device> screenshot x.png`, then pull to
  `~/tmp/investigations/sth-pocket/shots/<your-spike>-<what>.png` on STHDEV. Read each one to check it.
  Take at least: the view in the app, the reply arriving at the server (a text log is fine), the changed view
  after the server-side change, and the notification if your spike covers it.
- The stub server is Bun + Effect v4 under `spikes/<your-spike>/server`. It can run on the Mac mini
  (`localhost` from the simulator) for the spike; start it with `scripts/mac.sh run` in the background with
  `nohup` and stop it when done. Real RPC design comes later; spike-grade code is fine, but keep the house
  style where it costs nothing (no loops, no mutation, Schema at the boundary).
- Timebox: get the scenario working end to end first, then the malleability change, then notes.

## What to hand back

Write `spikes/<your-spike>/FINDINGS.md`: what you built, what worked and what didn't, measured numbers (payload
sizes, time from server change to screen, app binary size, build time), how malleable it really is (what can
change without a build: layout, styling, behaviour, new components), how it fits notifications (the content
extension has a memory cap of roughly 120 MB and limited time), the risks, and the screenshot paths. End your
final message with the findings summary in under 15 lines.
