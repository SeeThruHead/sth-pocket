import { Context, Effect, Layer, Schema } from "effect"
import * as Platform from "./Platform.ts"

export class BridgeError extends Schema.TaggedError<BridgeError>()("BridgeError", {
  reason: Schema.String
}) {}

export const ReplyBody = Schema.Struct({
  messageId: Schema.String,
  idempotencyKey: Schema.String,
  action: Schema.optionalKey(Schema.String),
  text: Schema.optionalKey(Schema.String)
})
export type ReplyBody = typeof ReplyBody.Type

const BridgeRequest = Schema.Union([
  Schema.TaggedStruct("Reply", { reply: ReplyBody }),
  Schema.TaggedStruct("Fetch", { path: Schema.String })
])

const ReplyAck = Schema.Struct({ status: Schema.Number, body: Schema.String })

const encodeRequest = Schema.encodeSync(Schema.fromJsonString(BridgeRequest))
const decodeAck = Schema.decodeUnknownEffect(Schema.fromJsonString(ReplyAck))

export class Bridge extends Context.Service<Bridge, {
  readonly reply: (reply: ReplyBody) => Effect.Effect<number, BridgeError>
  readonly fetch: (path: string) => Effect.Effect<string, BridgeError>
}>()("sth-pocket/Bridge") {
  static readonly native = Layer.succeed(Bridge, {
    reply: (reply) => call(encodeRequest({ _tag: "Reply", reply })).pipe(Effect.map((ack) => ack.status)),
    fetch: (path) => call(encodeRequest({ _tag: "Fetch", path })).pipe(Effect.map((ack) => ack.body))
  })
}

const call = (body: string) =>
  Effect.tryPromise({
    try: () => Platform.request(body),
    catch: (cause) => new BridgeError({ reason: String(cause) })
  }).pipe(
    Effect.flatMap(decodeAck),
    Effect.mapError((error) => (error instanceof BridgeError ? error : new BridgeError({ reason: error.message })))
  )
