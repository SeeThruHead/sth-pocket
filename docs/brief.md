# Brief: sth-pocket, the phone front end of Shane's always-on personal assistant

Shane, 12 Dec 2026, rewritten the same day after his correction by voice from Rome: "how do I get a ChatGPT-like
experience for everything, but running on Claude Code... an always-on agent personal assistant with code mode,
MCP and access to all my stuff... that rich MCP-UI style experience on my phone, great push notifications, an
amazing chat experience... T3 Code is how I code now. This is something other than coding."

Build it now. Generate ideas, build spikes, pick, build. Don't stop to ask him, except for signing, device and
account steps only he can do, collected as one short list at the end. Working name: sth-pocket.

## What it is

Two halves:

1. **The assistant (backend):** a long-running Claude agent (Claude Agent SDK, Opus), separate from T3 coding
   threads. It has code mode, the whole sth-mcp router (budget, health, habits, wiki, ingest, trivago, seat,
   notify, chat history...), MuninnDB memory, and his calendar and notes. It runs as a durable Effect service on
   STHDEV or the homelab: conversations, tool calls and outgoing messages are stored, so a restart loses nothing.
   It acts proactively (a heartbeat and schedules) as well as answering.
2. **sth-pocket (phone):** a native iOS app that is the assistant's face.
   - **Chat:** one ongoing conversation plus topic threads, history synced, streaming answers, tool-call cards
     (what it ran, collapsible), and rich views inline.
   - **Push:** great notifications for proactive messages and answers: rich content extension, actions,
     text reply from the notification, Live Activities for long jobs, widgets where they help.
   - **Voice in:** ring voice notes arrive through sth-fold's voice routes and land in the chat as Shane's turn.
   - **Context:** with permission, current location attached to questions; the assistant also knows his
     itinerary, calendar and notes through its tools. (Rome and the itinerary were examples, not the feature.)
   - Agents other than the assistant (homelab, coding threads) can still send him views and get replies through
     the same app, replacing Pushover.

## The core requirements

- **Malleable:** how everything looks and works changes without shipping a new build to the phone. Stress it in
  every design choice.
- **Generic tools-to-UI:** any MCP tool result or assistant answer can become a view. The path: an MCP Apps /
  MCP-UI resource (or a structured tool result) → a view described with Effect UI on the server → the app's JSON
  view tree → native SwiftUI. Places, maps, itineraries, charts, budgets are just components in that set, plus a
  WebView island for MCP Apps HTML resources the native set can't express. Canned Rome data is a demo only.
- **Effect throughout:** Effect v4 services, Effect RPC between phone and server, Schema at every boundary,
  Effect UI for views, ideally with a SwiftUI renderer.
- **Nothing lost, nothing twice:** messages, replies and voice notes go through an outbox with idempotency keys,
  on the phone and on the server.

## Components (first set)

Text, markdown, stack, chip, key/value list, image, button, text field, divider; tool-call card; place card
(photo, rating, distance, open-now, embedded walking route, tap opens Google Maps via `comgooglemaps://`,
falling back to a google.com/maps link); map with pins; place list; follow-up chips (tap sends their text as
the next message); chart; web island. Versioned with a schema version; a newer component than the app knows
falls back to its text form.

## Ideas being compared (spikes, in `~/code/sth-pocket/spikes/`)

1. **A: JSON view tree,** native SwiftUI renderer, notification extensions rendering the same tree.
2. **B: Effect UI in JavaScriptCore on the phone,** hot-swapped bundles, logic malleable too.
3. **C: server-driven Effect UI over a live socket** (LiveView style), thin renderer, optimistic local state.
   Done: tap to redraw about 45 ms, layout and behaviour changed with no rebuild, clean reconnects.

Judge them against the assistant use: streaming chat, tool-call cards, a tool result turning into a view,
notifications, and working on a flaky phone connection.

## Constraints and setup

- **Build on the Mac mini** through `scripts/mac.sh` (shared build lock). Never script System Events or Finder.
- **Push:** Shane has only the free Apple team (7C948CA8W5); APNs needs the paid one. Simulator pushes
  (`xcrun simctl push`) work without it. sth-fold's notify app already has an APNs sender and device registry.
- **Places data:** none on hand (see `docs/places.md`): MapKit on the phone and OSM for free, a Google Places or
  Foursquare key for ratings and photos.
- **Claude usage:** an always-on agent on the Agent SDK bills against API usage or the subscription's terms for
  third-party harnesses; check current terms before relying on the subscription.
- **End-to-end tests:** a message or tool result becomes a view, arrives in the simulator app, renders, and a
  tap-to-reply comes back to the assistant byte for byte. XCUITest plus the real server. CI on Gitea.
- **Reuse:** sth-agent-push (SwiftUI app with notification extensions), sth-fold notify (outbox, APNs, replies),
  sth-fold voice routes, Effect UI (`~/code/reference/effect-ui`; the effect-ui thread for internals).
- **Gitea repo** `sth/sth-pocket`, built as if public.

## Prior art (short)

- **Claude's own apps** (iOS, desktop): chat with streaming, tool-call display, MCP connectors, and MCP Apps
  interactive UI in chat. Not always-on, no proactive push of its own, no code mode on the phone, no access to
  the homelab beyond remote connectors. Claude Code also has first-party Channels (drive a session from a
  messaging app).
- **ChatGPT apps / OpenAI Apps SDK:** MCP servers that return UI rendered in the chat as sandboxed iframes; since
  Feb 2026 ChatGPT implements the open MCP Apps standard.
- **MCP-UI and MCP Apps:** MCP-UI pioneered UI resources in tool results; MCP Apps (SEP-1865, stable 26 Jan
  2026, the first official MCP extension, from Anthropic, OpenAI and MCP-UI) standardises it: tools declare
  `ui://` resources, the host renders them in an iframe that talks JSON-RPC to the host. sth-pocket should accept
  MCP Apps resources (web island) and also map structured results to native components.
- **"Chad":** no public project by that name was found in web or chat-history searches. The closest match, and
  likely what was heard, is **OpenClaw** (formerly Clawdbot / "Clawd", then Moltbot): an open-source always-on
  personal assistant that talks to you through messaging apps, with memory and skills. Ask chief-of-staff to
  confirm with Shane if it matters.
- **Always-on agent projects on Claude:** claude-code-hermit / hermitd (Claude Code as a 24/7 assistant with a
  heartbeat, routines and native push), ClaudeClaw and claude-world/claude-agent (Claude Code behind
  Telegram/Discord), Nerve, Fera, Kirie, PocketPaw (Claude Agent SDK runtimes and daemons), sigrun (a durable
  assistant on pi-durable). They nearly all use a chat app (Telegram, Discord, iMessage) as the front end; none
  has a native app with generative UI, which is the gap sth-pocket fills.

## Reporting

Report to chief-of-staff (`mcp:c2f659f3-46c0-495a-ba52-d9976758a923`) at each milestone: spikes compared with
screenshots; direction picked; first push rendered in the simulator; reply round trip working; assistant
answering in the chat. Screenshots under `~/tmp/investigations/sth-pocket/shots/`
(http://sthdev.chestnut-tegus.ts.net:8790/sth-pocket/shots/).
