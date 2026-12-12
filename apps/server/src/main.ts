import { BunHttpServer, BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, FileSystem, Layer, Path } from "effect"
import { FetchHttpClient } from "effect/http"
import { ServerConfig } from "./config/ServerConfig.ts"
import { PocketServer } from "./PocketServer.ts"
import { Pusher } from "./push/Pusher.ts"
import { databaseLayer } from "./store/Database.ts"
import { voiceNotesFromEnvironment } from "./voice/VoiceNotesLive.ts"

const platform = Layer.unwrap(Effect.gen(function*() {
  const config = yield* ServerConfig
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  yield* fs.makeDirectory(path.dirname(config.databaseFile), { recursive: true })
  yield* Effect.logInfo("sth-pocket server").pipe(
    Effect.annotateLogs({ port: config.port, database: config.databaseFile, push: config.push._tag })
  )

  return Layer.mergeAll(
    BunHttpServer.layer({ port: config.port, hostname: config.host, gracefulShutdownTimeout: "3 seconds" }),
    databaseLayer(config.databaseFile),
    FetchHttpClient.layer
  ).pipe(Layer.merge(Pusher.layer))
}))

const Server = PocketServer.pipe(
  Layer.provideMerge(platform),
  Layer.provideMerge(ServerConfig.layer),
  Layer.provideMerge(BunServices.layer)
)

const App = voiceNotesFromEnvironment.pipe(Layer.provideMerge(Server))

BunRuntime.runMain(Layer.launch(App))
