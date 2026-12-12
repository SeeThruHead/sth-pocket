import { Ids } from "@sth-pocket/protocol"
import { Config, Context, Data, Effect, Layer, Path, Redacted } from "effect"

export type PushSettings = Data.TaggedEnum<{
  Apns: {
    readonly keyFile: string
    readonly keyId: string
    readonly teamId: string
    readonly topic: string
    readonly sandbox: boolean
  }
  Simulator: { readonly macScript: string; readonly bundleId: string; readonly device: string }
  Pushover: { readonly token: Redacted.Redacted; readonly user: Redacted.Redacted }
}>

export const PushSettings = Data.taggedEnum<PushSettings>()

const defaultMainConversation = "6f1c3c2e-6b7a-4d2e-9a51-1d6f3c9b2a10"

const apnsSettings = Effect.gen(function*() {
  const keyFile = yield* Config.NonEmptyString("POCKET_APNS_KEY_FILE")
  const keyId = yield* Config.NonEmptyString("POCKET_APNS_KEY_ID")
  const teamId = yield* Config.NonEmptyString("POCKET_APNS_TEAM_ID")
  const topic = yield* Config.NonEmptyString("POCKET_APNS_TOPIC")
  const sandbox = yield* Config.Boolean("POCKET_APNS_SANDBOX").pipe(Config.withDefault(true))

  return PushSettings.Apns({ keyFile, keyId, teamId, topic, sandbox })
})

const simulatorSettings = (repository: string) =>
  Effect.gen(function*() {
    const path = yield* Path.Path
    const macScript = yield* Config.NonEmptyString("POCKET_MAC_SCRIPT").pipe(
      Config.withDefault(path.join(repository, "scripts/mac.sh"))
    )
    const bundleId = yield* Config.NonEmptyString("POCKET_SIMULATOR_BUNDLE").pipe(
      Config.withDefault("com.shanekeulen.pocket")
    )
    const device = yield* Config.NonEmptyString("POCKET_SIMULATOR_DEVICE").pipe(Config.withDefault("booted"))

    return PushSettings.Simulator({ macScript, bundleId, device })
  })

const pushoverSettings = Effect.gen(function*() {
  const token = yield* Config.Redacted("POCKET_PUSHOVER_TOKEN")
  const user = yield* Config.Redacted("POCKET_PUSHOVER_USER")

  return PushSettings.Pushover({ token, user })
})

export class ServerConfig extends Context.Service<ServerConfig, {
  readonly host: string
  readonly port: number
  readonly databaseFile: string
  readonly mainAgent: Ids.AgentId
  readonly mainConversation: Ids.ConversationId
  readonly push: PushSettings
}>()("sth-pocket/server/config/ServerConfig") {
  static readonly layer = Layer.effect(
    ServerConfig,
    Effect.gen(function*() {
      const path = yield* Path.Path
      const home = yield* Config.NonEmptyString("HOME")
      const repository = path.resolve(import.meta.dir, "../../../..")
      const host = yield* Config.NonEmptyString("POCKET_HOST").pipe(Config.withDefault("0.0.0.0"))
      const port = yield* Config.Port("POCKET_PORT").pipe(Config.withDefault(8795))
      const databaseFile = yield* Config.NonEmptyString("POCKET_DB").pipe(
        Config.withDefault(path.join(home, ".local/share/sth-pocket/server/pocket.sqlite"))
      )
      const mainAgent = yield* Config.schema(Ids.AgentId, "POCKET_MAIN_AGENT").pipe(
        Config.withDefault(Ids.AgentId.make("assistant"))
      )
      const mainConversation = yield* Config.schema(Ids.ConversationId, "POCKET_MAIN_CONVERSATION").pipe(
        Config.withDefault(Ids.ConversationId.make(defaultMainConversation))
      )
      const pusher = yield* Config.Literals(["apns", "simulator", "pushover"], "POCKET_PUSHER").pipe(
        Config.withDefault("simulator")
      )
      const settingsFor = { apns: apnsSettings, pushover: pushoverSettings, simulator: simulatorSettings(repository) }
      const push = yield* settingsFor[pusher]

      return ServerConfig.of({ host, port, databaseFile, mainAgent, mainConversation, push })
    })
  )
}
