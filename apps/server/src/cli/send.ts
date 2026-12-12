import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Conversation, Ids, ViewTree } from "@sth-pocket/protocol"
import { Config, Effect, Layer, Schema, Stream, Terminal } from "effect"
import { Command, Flag } from "effect/cli"
import { SecureRandom } from "effect/crypto"
import { AgentClient } from "../client/Clients.ts"

const replyJson = Schema.encodeSync(Schema.fromJsonString(Conversation.Reply))

const client = Layer.unwrap(Effect.gen(function*() {
  const url = yield* Config.NonEmptyString("POCKET_URL").pipe(Config.withDefault("ws://127.0.0.1:8795"))
  const token = yield* Config.Redacted("POCKET_AGENT_TOKEN")

  return AgentClient.layer({ url: `${url}/rpc/agent`, token })
}))

const isReplyDelivery = Schema.is(Conversation.ReplyDelivery)

const replyTo = (messageId: Ids.MessageId) => (delivery: typeof Conversation.ReplyDelivery.Type) =>
  delivery.reply.messageId === messageId

const send = Command.make(
  "send",
  {
    view: Flag.FileSchema("view", ViewTree.View).pipe(Flag.withDescription("A JSON file holding a protocol view")),
    title: Flag.String("title").pipe(Flag.withDefault("A message from an agent")),
    body: Flag.String("body").pipe(Flag.withDefault("")),
    agent: Flag.String("agent").pipe(Flag.withDefault("homelab"), Flag.withDescription("The agent id the token belongs to"))
  },
  Effect.fn(function*({ view, title, body, agent }) {
    const pocket = yield* AgentClient
    const terminal = yield* Terminal.Terminal
    const random = yield* SecureRandom.SecureRandom
    const agentId = yield* Schema.decodeEffect(Ids.AgentId)(agent)
    const idempotencyKey = yield* random.uuidV4().pipe(Effect.map((uuid) => Ids.IdempotencyKey.make(uuid)))
    const viewId = yield* random.uuidV4().pipe(Effect.map((uuid) => Ids.ViewId.make(uuid)))

    const opened = yield* pocket.OpenMessage({
      idempotencyKey,
      agentId,
      title,
      body,
      view: { viewId, view },
      push: { interruption: "active", sound: true }
    })

    yield* terminal.display(`Opened message ${opened.messageId} (${opened.status}). Waiting for Shane's reply…\n`)

    const reply = yield* pocket.Connect({ agentId }).pipe(
      Stream.filter(isReplyDelivery),
      Stream.filter(replyTo(opened.messageId)),
      Stream.take(1),
      Stream.runHead,
      Effect.flatMap(Effect.fromOption)
    )

    yield* pocket.Acknowledge({ agentId, deliveryId: reply.deliveryId })
    yield* terminal.display(`${replyJson(reply.reply)}\n`)
  })
).pipe(Command.withDescription("Open a message to Shane with a view and print his reply"))

Command.run(send, { version: "0.1.0" }).pipe(
  Effect.provide([client, BunServices.layer, SecureRandom.layerWebCrypto]),
  BunRuntime.runMain
)
