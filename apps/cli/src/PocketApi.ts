import { PushApi } from "@sth-pocket/protocol"
import { Context, Effect, Layer, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { CliSettings, type SettingsUnusable } from "./CliSettings.ts"

export class PushRefused extends Schema.TaggedError<PushRefused, { readonly brand: unique symbol }>()("PushRefused", {
  status: Schema.Int,
  message: Schema.String
}) {}

const encodeBody = Schema.encodeEffect(Schema.fromJsonString(PushApi.Body))

const decodeAccepted = Schema.decodeEffect(Schema.fromJsonString(PushApi.Accepted))

const unreachable = 0

export class PocketApi extends Context.Service<PocketApi, {
  push(body: PushApi.Body): Effect.Effect<PushApi.Accepted, PushRefused | SettingsUnusable>
}>()("sth-pocket/cli/PocketApi") {
  static readonly layer = Layer.effect(
    PocketApi,
    Effect.gen(function*() {
      const cli = yield* CliSettings
      const client = yield* HttpClient.HttpClient

      const push = Effect.fn("PocketApi.push")(
        function*(body: PushApi.Body) {
          const settings = yield* cli.server
          const json = yield* encodeBody(body)
          const response = yield* HttpClientRequest.post(`${settings.url}/v1/push`).pipe(
            HttpClientRequest.bearerToken(Redacted.value(settings.token)),
            HttpClientRequest.bodyText(json, "application/json"),
            client.execute,
            Effect.timeout("30 seconds")
          )
          const text = yield* response.text

          if (response.status !== 200) {
            return yield* new PushRefused({ status: response.status, message: `the pocket server answered ${response.status}: ${text.trim()}` })
          }

          return yield* decodeAccepted(text)
        },
        Effect.catchTags({
          HttpClientError: (error) => Effect.fail(new PushRefused({ status: unreachable, message: error.message })),
          TimeoutError: () => Effect.fail(new PushRefused({ status: unreachable, message: "The pocket server did not answer within 30 seconds." })),
          SchemaError: (error) => Effect.fail(new PushRefused({ status: unreachable, message: error.message }))
        })
      )

      return PocketApi.of({ push })
    })
  )
}
