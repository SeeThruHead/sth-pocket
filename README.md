# sth-pocket

Shane's iOS app for agent messages: agents send views, he answers from the app or a notification.

See docs/spikes.md for the spike phase and docs/architecture.md for how the pieces fit.

## Pieces

- `packages/protocol` the RPC groups (`PhoneRpcs`, `AgentRpcs`) and schemas; `bun run gen:swift` writes
  `ios/Shared/Protocol.generated.swift` from them, and a test fails when the two drift.
- `apps/server` the pocket server (port 8795): conversations, outbox, pushes (see its README).
- `apps/assistant` the always-on assistant, an agent on the server (see its README).
- `ios` the app, its notification extensions and the UI tests, built on the Mac mini through `scripts/mac.sh`.

## Checks

```sh
bun install
bun run typecheck && bun run lint && bun run test
```

## End-to-end test

`scripts/e2e.sh` runs the core journeys through the real pieces: a fresh pocket server with a scripted fake
agent (`apps/server/e2e/harness.ts`, port 8796, throwaway database), the real app built on the Mac mini in
the `pocket-e2e` simulator, and real simulator pushes. `PocketE2ETests.testAgentAndPhoneRoundTrips` asks a
chat turn and checks the streamed answer, its tool-call card and view; sends a typed reply from a view and
checks the agent got it byte for byte, once; then has the agent open a message with a push, opens the
expanded notification, taps Approve and checks the agent got exactly one approve for that tool call.
Screenshots land in `~/tmp/investigations/sth-pocket/shots/e2e-*.png`.

## CI

`.gitea/workflows/ci.yml` runs on every push. `check` runs on the `sthdev` runner: typecheck, lint, test and
the generated-Swift drift check. `.gitea/workflows/ios.yml` is a separate workflow (pushes to main and manual
runs) so that it never holds up `check`: it runs the unit tests and the end-to-end test and needs a runner
labelled `macos`, which does not exist yet. Until one does, its run waits in the queue (a newer push replaces
the waiting one) and the `check` run is green on its own. The runner needs a Gitea act_runner on the Mac mini registered with the
label `macos` in host mode (not docker), Xcode 26 with an iOS simulator runtime, `xcodegen` and `bun` on the
PATH (`/opt/homebrew/bin`), and about 15 GB free for derived data. On that runner the scripts run locally
through `scripts/mac-local.sh` instead of reaching the Mac over sth-seat.

## Always on (STHDEV)

`scripts/install-services.sh` installs the systemd user units in `deploy/systemd/` for the server and the
assistant, mints the assistant's agent token if it is missing, and starts both. State is under
`~/.local/share/sth-pocket/`, logs in the journal (`journalctl --user -u sth-pocket-server -f`). Pushes go
to the `pocket-e2e` simulator on the Mac mini until the app ships to a phone.
