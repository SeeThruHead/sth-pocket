import { Array, Context, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { RecentNotes, type RingNote } from "./RingNote.ts"

export class RingNotesUnavailable extends Schema.TaggedError<
  RingNotesUnavailable,
  { readonly brand: unique symbol }
>()("RingNotesUnavailable", {
  message: Schema.String
}) {}

const Invocation = Schema.Struct({
  result: Schema.Struct({
    content: Schema.optional(Schema.Array(Schema.Struct({ type: Schema.String, text: Schema.optional(Schema.String) }))),
    isError: Schema.optional(Schema.Boolean)
  })
})

const listedAtOnce = 100

const waitPerAttempt = "20 seconds"

const decodeRecent = Schema.decodeEffect(RecentNotes)

const textOf = (invocation: typeof Invocation.Type) =>
  Array.findFirst(invocation.result.content ?? [], (content) => Option.fromUndefinedOr(content.text))

const unavailable = (message: string) => new RingNotesUnavailable({ message })

export class RingNotes extends Context.Service<RingNotes, {
  readonly recent: Effect.Effect<ReadonlyArray<RingNote>, RingNotesUnavailable>
}>()("sth-pocket/server/voice/RingNotes") {
  static readonly layerRouter = (options: { readonly url: string; readonly token: Redacted.Redacted }) =>
    Layer.effect(
      RingNotes,
      Effect.gen(function*() {
        const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
        const request = HttpClientRequest.post(`${options.url.replace(/\/$/, "")}/api/v1/tool-invocations`).pipe(
          HttpClientRequest.bearerToken(Redacted.value(options.token)),
          HttpClientRequest.bodyJsonUnsafe({ tool: "voice/list", args: { limit: listedAtOnce } })
        )

        const recent = Effect.gen(function*() {
          const response = yield* client.execute(request).pipe(Effect.timeout(waitPerAttempt))
          const invocation = yield* HttpClientResponse.schemaBodyJson(Invocation)(response)

          if (invocation.result.isError === true) return yield* unavailable("The voice app refused the list call.")

          const text = yield* Effect.fromOption(textOf(invocation)).pipe(
            Effect.mapError(() => unavailable("The voice app answered the list call with no text."))
          )
          const listed = yield* decodeRecent(text)

          return listed.recordings
        }).pipe(
          Effect.catchTags({
            TimeoutError: () => Effect.fail(unavailable(`The router did not answer within ${waitPerAttempt}.`)),
            HttpClientError: (error) => Effect.fail(unavailable(`The router call failed: ${error.message}`)),
            SchemaError: (error) => Effect.fail(unavailable(`The voice list did not decode: ${error.message}`))
          }),
          Effect.withSpan("RingNotes.recent")
        )

        return RingNotes.of({ recent })
      })
    )
}
