import { Config, Context, Effect, FileSystem, Layer, Option, Path, Redacted, Schema } from "effect"

export class SettingsUnusable extends Schema.TaggedError<SettingsUnusable, { readonly brand: unique symbol }>()(
  "SettingsUnusable",
  { message: Schema.String }
) {}

export type Server = { readonly url: string; readonly token: Redacted.Redacted }

const SettingsFile = Schema.fromJsonString(Schema.Struct({
  url: Schema.optionalKey(Schema.NonEmptyString),
  token: Schema.optionalKey(Schema.NonEmptyString)
}))

const defaultUrl = "http://127.0.0.1:8795"

const readableByOthers = 0o077

const httpBase = (url: string): string => url.replace(/^ws/, "http").replace(/\/+$/, "")

const firstOf = <A>(options: ReadonlyArray<Option.Option<A>>): Option.Option<A> => Option.firstSomeOf(options)

export class CliSettings extends Context.Service<CliSettings, {
  readonly server: Effect.Effect<Server, SettingsUnusable>
}>()("sth-pocket/cli/CliSettings") {
  static readonly layer = Layer.effect(
    CliSettings,
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      const privateSettings = Effect.fnUntraced(function*(file: string) {
        const info = yield* fs.stat(file)

        if ((info.mode & readableByOthers) !== 0) {
          return yield* new SettingsUnusable({ message: `${file} holds a token, so it must be mode 600 (chmod 600 ${file}).` })
        }

        const text = yield* fs.readFileString(file)

        return yield* Schema.decodeEffect(SettingsFile)(text).pipe(
          Effect.mapError((error) => new SettingsUnusable({ message: `${file} is not valid: ${error.message}` }))
        )
      })

      const load = Effect.gen(function*() {
        const home = yield* Config.NonEmptyString("HOME")
        const file = yield* Config.NonEmptyString("POCKET_CLI_CONFIG").pipe(
          Config.withDefault(path.join(home, ".config/sth-pocket/cli.json"))
        )
        const envUrl = yield* Config.option(Config.NonEmptyString("POCKET_URL"))
        const envToken = yield* Config.option(Config.NonEmptyString("POCKET_TOKEN"))
        const agentToken = yield* Config.option(Config.NonEmptyString("POCKET_AGENT_TOKEN"))
        const exists = yield* fs.exists(file)
        const stored = exists ? yield* privateSettings(file) : {}
        const url = firstOf([envUrl, Option.fromUndefinedOr(stored.url)])
        const token = firstOf([envToken, agentToken, Option.fromUndefinedOr(stored.token)])

        if (Option.isNone(token)) {
          return yield* new SettingsUnusable({
            message: `No token: set POCKET_TOKEN or put {"url": "...", "token": "..."} in ${file} (mode 600).`
          })
        }

        return { url: httpBase(Option.getOrElse(url, () => defaultUrl)), token: Redacted.make(token.value) }
      }).pipe(
        Effect.catchTags({
          PlatformError: (error) => Effect.fail(new SettingsUnusable({ message: `The settings could not be read: ${error.message}` })),
          ConfigError: (error) => Effect.fail(new SettingsUnusable({ message: `The settings are not valid: ${error.message}` }))
        })
      )

      const server = yield* Effect.cached(load)

      return CliSettings.of({ server })
    })
  )
}
