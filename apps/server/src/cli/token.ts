import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, FileSystem, Layer, Path, Redacted, Terminal } from "effect"
import { Argument, Command } from "effect/cli"
import { Digest, SecureRandom } from "effect/crypto"
import { Tokens } from "../auth/Tokens.ts"
import { ServerConfig } from "../config/ServerConfig.ts"
import { databaseLayer } from "../store/Database.ts"

const database = Layer.unwrap(Effect.gen(function*() {
  const config = yield* ServerConfig
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  yield* fs.makeDirectory(path.dirname(config.databaseFile), { recursive: true })

  return databaseLayer(config.databaseFile)
}))

const tokens = Tokens.layer.pipe(
  Layer.provide([database, Digest.layerWebCrypto, SecureRandom.layerWebCrypto]),
  Layer.provide(ServerConfig.layer),
  Layer.provide(BunServices.layer)
)

const newToken = Command.make(
  "token:new",
  {
    kind: Argument.Literals("kind", ["phone", "agent"]).pipe(Argument.withDescription("Who the token is for")),
    name: Argument.String("name").pipe(Argument.withDescription("The phone's name, or the agent's id"))
  },
  Effect.fn(function*({ kind, name }) {
    const minted = yield* Tokens.use((service) => service.mint({ kind, name }))
    const terminal = yield* Terminal.Terminal

    yield* terminal.display(`${Redacted.value(minted)}\n`)
    yield* terminal.display(`A new ${kind} token for ${name}. It is shown once; the server keeps only its hash.\n`)
  })
).pipe(Command.withDescription("Mint a bearer token for a phone or an agent and print it once"))

Command.run(newToken, { version: "0.1.0" }).pipe(
  Effect.provide([tokens, BunServices.layer]),
  BunRuntime.runMain
)
