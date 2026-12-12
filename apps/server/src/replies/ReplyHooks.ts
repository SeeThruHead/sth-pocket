import { Conversation, Ids } from "@sth-pocket/protocol"
import { Context, Effect, Layer, Option, Schema } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { SqlClient, SqlSchema } from "effect/sql"

export const ReplyWebhookJob = Schema.TaggedStruct("replyWebhook", {
  url: Ids.Url,
  reply: Conversation.Reply
})
export type ReplyWebhookJob = typeof ReplyWebhookJob.Type

export class WebhookFailed extends Schema.TaggedError<WebhookFailed, { readonly brand: unique symbol }>()(
  "WebhookFailed",
  { message: Schema.String }
) {}

const replyJson = Schema.encodeSync(Schema.fromJsonString(Conversation.Reply))

const waitPerAttempt = "15 seconds"

export class ReplyHooks extends Context.Service<ReplyHooks, {
  remember(request: { readonly messageId: Ids.MessageId; readonly url: Ids.Url }): Effect.Effect<void>
  urlFor(messageId: Ids.MessageId): Effect.Effect<Option.Option<Ids.Url>>
  post(job: ReplyWebhookJob): Effect.Effect<void, WebhookFailed>
}>()("sth-pocket/server/replies/ReplyHooks") {
  static readonly layer = Layer.effect(
    ReplyHooks,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const client = yield* HttpClient.HttpClient

      const hookOf = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: Schema.Struct({ url: Ids.Url }),
        execute: (messageId) => sql`SELECT url FROM reply_hooks WHERE message_id = ${messageId}`
      })

      const remember = Effect.fn("ReplyHooks.remember")(
        function*(request: { readonly messageId: Ids.MessageId; readonly url: Ids.Url }) {
          yield* sql`INSERT INTO reply_hooks ${sql.insert({ message_id: request.messageId, url: request.url })}
                     ON CONFLICT (message_id) DO UPDATE SET url = excluded.url`
        },
        Effect.orDie
      )

      const urlFor = (messageId: Ids.MessageId) =>
        hookOf(messageId).pipe(Effect.map(Option.map((row) => row.url)), Effect.orDie)

      const post = Effect.fn("ReplyHooks.post")(
        function*(job: ReplyWebhookJob) {
          const response = yield* HttpClientRequest.post(job.url).pipe(
            HttpClientRequest.setHeader("idempotency-key", job.reply.idempotencyKey),
            HttpClientRequest.bodyText(replyJson(job.reply), "application/json"),
            client.execute,
            Effect.timeout(waitPerAttempt)
          )

          if (response.status < 200 || response.status >= 300) {
            return yield* new WebhookFailed({ message: `The reply webhook answered ${response.status}.` })
          }
        },
        Effect.catchTags({
          HttpClientError: (error) => Effect.fail(new WebhookFailed({ message: `The reply webhook failed: ${error.message}` })),
          TimeoutError: () => Effect.fail(new WebhookFailed({ message: `The reply webhook did not answer within ${waitPerAttempt}.` }))
        })
      )

      return ReplyHooks.of({ remember, urlFor, post })
    })
  )
}
