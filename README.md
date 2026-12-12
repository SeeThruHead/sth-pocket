# sth-pocket

A push surface for Shane's phone: any agent or tool puts a rich notification or a Live Activity on it, and replies come back to whoever pushed. Chat lives in T3 Code.

- docs/push-surface.md: what it is, the push API, Live Activity kinds
- docs/architecture.md: how the pieces fit
- apps/server/README.md: running the server

The always-on assistant lives in its own repo, sth/assistant. It is one of the agents that push here, and
`scripts/install-services.sh` mints its agent token into `~/.config/sth-pocket/assistant-token` when missing.

## Packages

Two packages are published to the Gitea npm registry for the sth owner (`https://gitea.sthloc.vip/api/packages/sth/npm/`), public, no token needed to install:

- `@sth-pocket/protocol`: the wire protocol, as Effect Schemas and RPC groups.
- `@sth-pocket/views`: building and hosting views (`ViewHost`, tool results, UI resources) over the protocol.

Each ships built JavaScript with `.d.ts` types for Node and plain TypeScript consumers, plus its TypeScript source, which Bun loads through the `bun` export condition. Both need `effect` 4.2.0.

To install, map the scope in the consumer's `.npmrc`:

```
@sth-pocket:registry=https://gitea.sthloc.vip/api/packages/sth/npm/
```

then `bun add @sth-pocket/protocol @sth-pocket/views effect@4.2.0`.

To release, set the same new `version` in `packages/protocol/package.json` and `packages/views/package.json`, commit, and push a tag `packages-v<version>` (for example `packages-v0.2.0`). The `packages` workflow checks that the tag matches both versions, runs the checks, builds, and publishes both with the `NPM_PUBLISH_TOKEN` repo secret (a `write:package` token, kept in OpenBao at `operator/gitea/sth-pocket-publish-token`). Gitea refuses to republish an existing version.
