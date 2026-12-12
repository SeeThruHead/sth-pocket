import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun"
import { Ids } from "@sth-pocket/protocol"
import { Config, Effect, FileSystem, Layer, Path, Redacted, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { FetchHttpClient, HttpRouter, HttpServerResponse } from "effect/http"
import { PushSettings, ServerConfig } from "../src/config/ServerConfig.ts"
import { pocketServerWith } from "../src/PocketServer.ts"
import { Pusher } from "../src/push/Pusher.ts"
import { databaseLayer } from "../src/store/Database.ts"
import { agentId, FakeAgent, ReceivedJson } from "./FakeAgent.ts"

const encodeReceived = Schema.encodeEffect(ReceivedJson)

const HarnessRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const fakeAgent = yield* FakeAgent
  const publicUrl = yield* Config.NonEmptyString("POCKET_E2E_PUBLIC_URL")

  const setupLink = `pocket://setup?server=${encodeURIComponent(`${publicUrl}/rpc/phone`)}&token=${
    encodeURIComponent(Redacted.value(fakeAgent.phoneToken))
  }`

  const received = Effect.gen(function*() {
    const seen = yield* fakeAgent.received
    const json = yield* encodeReceived(seen).pipe(Effect.orDie)

    return HttpServerResponse.text(json, { contentType: "application/json" })
  })

  const push = Effect.gen(function*() {
    const opened = yield* fakeAgent.openDeployMessage

    return HttpServerResponse.text(`${opened.messageId}\n`)
  })

  yield* router.add("GET", "/e2e/setup", HttpServerResponse.text(setupLink))
  yield* router.add("GET", "/e2e/received", received)
  yield* router.add("POST", "/e2e/push", push)
})).pipe(Layer.provide(Layer.unwrap(Effect.gen(function*() {
  const port = yield* Config.Port("POCKET_E2E_PORT").pipe(Config.withDefault(8796))

  return FakeAgent.layer(`ws://127.0.0.1:${port}`)
}))))

const settings = Layer.unwrap(Effect.gen(function*() {
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const port = yield* Config.Port("POCKET_E2E_PORT").pipe(Config.withDefault(8796))
  const device = yield* Config.NonEmptyString("POCKET_SIMULATOR_DEVICE").pipe(Config.withDefault("pocket-e2e"))
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "pocket-e2e-" })
  const repository = path.resolve(import.meta.dir, "../../..")
  const macScript = yield* Config.NonEmptyString("POCKET_MAC_SCRIPT").pipe(
    Config.withDefault(path.join(repository, "scripts/mac.sh"))
  )
  const config = ServerConfig.of({
    host: "0.0.0.0",
    port,
    databaseFile: path.join(directory, "pocket.sqlite"),
    mainAgent: agentId,
    mainConversation: Ids.ConversationId.make("6f1c3c2e-6b7a-4d2e-9a51-1d6f3c9b2a10"),
    push: PushSettings.Simulator({ macScript, bundleId: "com.shanekeulen.pocket", device })
  })

  yield* Effect.logInfo("sth-pocket e2e harness").pipe(Effect.annotateLogs({ port, device, macScript, database: config.databaseFile }))

  return Layer.mergeAll(
    Layer.succeed(ServerConfig, config),
    databaseLayer(config.databaseFile),
    BunHttpServer.layer({ port, hostname: config.host, gracefulShutdownTimeout: "1 second" }),
    FetchHttpClient.layer
  ).pipe(Layer.provideMerge(Pusher.layer.pipe(Layer.provide(Layer.succeed(ServerConfig, config)))))
}))

const Harness = pocketServerWith(HarnessRoutes).pipe(
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(settings),
  Layer.provide(BunServices.layer)
)

BunRuntime.runMain(Layer.launch(Harness))
