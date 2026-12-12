import { Config, Effect, Layer, Redacted, Schema, String } from "effect"
import { Digest } from "effect/crypto"
import { FetchHttpClient } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { RingNotes } from "./RingNotes.ts"
import { VoiceNotes } from "./VoiceNotes.ts"

export class RouterTokenUnavailable extends Schema.TaggedError<
  RouterTokenUnavailable,
  { readonly brand: unique symbol }
>()("RouterTokenUnavailable", {
  message: Schema.String
}) {}

const routerToken = Effect.gen(function*() {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  return yield* spawner.string(ChildProcess.make("sth-bao", ["get", "shared/mcp-router/password", "value"])).pipe(
    Effect.mapBoth({
      onSuccess: (printed) => Redacted.make(String.trim(printed)),
      onFailure: () =>
        new RouterTokenUnavailable({
          message: "sth-bao could not read shared/mcp-router/password; ring voice notes need the router token."
        })
    })
  )
})

const followThroughRouter = Effect.gen(function*() {
  const url = yield* Config.NonEmptyString("POCKET_ROUTER_URL").pipe(Config.withDefault("https://mcp.sthloc.vip"))
  const token = yield* routerToken

  yield* Effect.logInfo("following ring voice notes through the router").pipe(Effect.annotateLogs({ router: url }))

  return VoiceNotes.following.pipe(
    Layer.provideMerge(VoiceNotes.layer),
    Layer.provide(RingNotes.layerRouter({ url, token })),
    Layer.provide(Layer.mergeAll(FetchHttpClient.layer, Digest.layerWebCrypto))
  )
})

export const voiceNotesFromEnvironment = Layer.unwrap(Effect.gen(function*() {
  const source = yield* Config.Literals(["router", "off"], "POCKET_VOICE_NOTES").pipe(Config.withDefault("off"))

  if (source === "off") return Layer.empty

  return yield* followThroughRouter
}))
