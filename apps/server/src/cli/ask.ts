import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Conversation, Ids } from "@sth-pocket/protocol"
import { Clock, Config, Deferred, Effect, Fiber, Layer, Predicate, Schema, Stream, Terminal } from "effect"
import { Argument, Command } from "effect/cli"
import { SecureRandom } from "effect/crypto"
import { PhoneClient } from "../client/Clients.ts"

const eventJson = Schema.encodeSync(Schema.fromJsonString(Conversation.ConversationEvent))

const client = Layer.unwrap(Effect.gen(function*() {
  const url = yield* Config.NonEmptyString("POCKET_URL").pipe(Config.withDefault("ws://127.0.0.1:8795"))
  const token = yield* Config.Redacted("POCKET_PHONE_TOKEN")

  return PhoneClient.layer({ url: `${url}/rpc/phone`, token })
}))

const isFinished = (event: Conversation.ConversationEvent) =>
  Schema.is(Conversation.AnswerPartAdded)(event) && Predicate.isTagged(event.part, "finished")

const lineOf = (event: Conversation.ConversationEvent) =>
  Schema.is(Conversation.Snapshot)(event)
    ? `snapshot revision ${event.revision}, ${event.entries.length} entries`
    : eventJson(event)

const ask = Command.make(
  "ask",
  { text: Argument.String("text").pipe(Argument.withDescription("What the phone sends")) },
  Effect.fn(function*({ text }) {
    const phone = yield* PhoneClient
    const terminal = yield* Terminal.Terminal
    const random = yield* SecureRandom.SecureRandom
    const conversationId = yield* Config.schema(Ids.ConversationId, "POCKET_MAIN_CONVERSATION").pipe(
      Config.withDefault(Ids.ConversationId.make("6f1c3c2e-6b7a-4d2e-9a51-1d6f3c9b2a10"))
    )
    const content = yield* Schema.decodeEffect(Conversation.TypedText)({ _tag: "text", text })
    const subscribed = yield* Deferred.make<void>()

    const watching = yield* phone.Subscribe({ conversationId }).pipe(
      Stream.tap(() => Deferred.succeed(subscribed, undefined)),
      Stream.takeUntil(isFinished),
      Stream.runForEach((event) => terminal.display(`${lineOf(event)}\n`)),
      Effect.forkChild
    )

    yield* Deferred.await(subscribed)

    const idempotencyKey = yield* random.uuidV4().pipe(Effect.map((uuid) => Ids.IdempotencyKey.make(uuid)))
    const sentAt = yield* Clock.currentTimeMillis.pipe(Effect.map((millis) => Ids.EpochMillis.make(millis)))
    const accepted = yield* phone.SendTurn({ idempotencyKey, conversationId, content, sentAt })

    yield* terminal.display(`turn ${accepted.turnId} ${accepted.status}\n`)
    yield* Fiber.join(watching)
  })
).pipe(Command.withDescription("Send a turn as a test phone and print every event until the answer finishes"))

Command.run(ask, { version: "0.1.0" }).pipe(
  Effect.provide([client, BunServices.layer, SecureRandom.layerWebCrypto]),
  BunRuntime.runMain
)
