# sth-pocket architecture (after the spikes)

Picked 12 Dec 2026 from the three spikes (see `spikes/*/FINDINGS.md` and the comparison page): native components
(A) + a live Effect RPC socket for open chats and views (C) + notifications rendering the same tree (A). Effect
on the phone (B) is held for later.

## Pieces

```
ring / app / notification            agents (homelab, coding threads)
          │                                       │
          ▼                                       ▼
   ┌──────────────┐   Effect RPC (socket)   ┌──────────────┐   Effect RPC   ┌───────────────────┐
   │ iOS app      │ ◄─────────────────────► │ pocket server│ ◄────────────► │ assistant (Agent  │
   │ SwiftUI      │   views, patches,       │ Effect v4    │   turns in,    │ SDK, Opus, router,│
   │ renderer     │   turns, replies        │ SQLite log   │   answers out  │ memory, code mode)│
   └──────────────┘                         └──────────────┘                └───────────────────┘
          ▲  APNs / simctl push                    │
          └────────────────────────────────────────┘
```

Repo layout (Bun workspaces):

- `packages/protocol`: the one source of truth. Effect Schema for the component tree (versioned), actions,
  conversations, threads, turns, tool-call cards, replies, and the RPC groups (`PhoneRpcs`, `AgentRpcs`).
  `bun run gen:swift` writes `ios/Shared/Protocol.generated.swift` from it, so Swift can't drift.
- `packages/views`: an Effect UI host whose output is the protocol tree (one-shot and live diffing, from spikes A
  and C), plus mappers: an MCP tool result (structured content) → components, an MCP Apps `ui://` resource → a
  `web` island component.
- `apps/server`: the pocket server. Effect RPC over a WebSocket for the phone and for agents. Conversations and
  topic threads in SQLite as an event log; outbox with idempotency keys for everything that leaves (pushes,
  answers to agents); push through APNs when a key exists, else `xcrun simctl push` in dev, else Pushover.
- Ring voice notes: the server follows sth-fold's voice app (its `list` action, read through the MCP router's
  REST call every 15 seconds; `POCKET_VOICE_NOTES=router`). A note whose `route` is the one named by
  `POCKET_VOICE_ROUTE` (required, no default) becomes Shane's turn in the main conversation, addressed to the
  assistant, with the transcript and audio link; notes on any other route are left alone. Its
  idempotency key is a name-based UUID of the note's own id, so a note seen again is a duplicate. Only notes
  recorded after the server first followed are taken (`voice_following`). sth-fold is unchanged.
- The always-on assistant (Claude Agent SDK) lives in its own repo, sth/assistant. It connects to the pocket server
  as an agent like any other and depends on the published `@sth-pocket/protocol`. See docs/push-surface.md for
  what sth-pocket is now: a push surface for any agent or tool.
- `ios/`: the app (xcodegen). Chat with topic threads, streaming answers, tool-call cards, the component
  renderer, notification service and content extensions, a pure reducer store, a durable on-device outbox.

## Rules that hold everywhere

- Every message, reply, turn and voice note carries an idempotency key minted where it was created (a UUID on the
  phone, never a counter; spike B found counter keys colliding between the app and its extension). The server
  stores keys durably, so a restart can't apply a resend twice (spike C's in-memory keys could).
- The phone keeps a durable outbox: what Shane typed or tapped is saved first and retried until acknowledged.
- A component newer than the app falls back to its text form (`fallback` field on every node).
- Pushes are under 4 KB: title, body, conversation and message ids, plus the inline subset of the tree when it
  fits. The service extension fetches the full tree.
