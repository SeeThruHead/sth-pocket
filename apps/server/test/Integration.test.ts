import { BunHttpServer } from "@effect/platform-bun"
import { assert, describe, it } from "@effect/vitest"
import { Conversation, Ids, Push, ViewTree } from "@sth-pocket/protocol"
import { Array, Context, Deferred, Effect, Exit, Fiber, Layer, Match, Option, Predicate, Redacted, Schedule, Schema, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpServer } from "effect/http"
import { NetAddress } from "effect/net"
import { Tokens } from "../src/auth/Tokens.ts"
import { AgentClient, PhoneClient } from "../src/client/Clients.ts"
import { Conversations } from "../src/conversations/Conversations.ts"
import { PocketServer } from "../src/PocketServer.ts"
import { databaseLayer } from "../src/store/Database.ts"
import * as Timeline from "../src/timeline/Timeline.ts"
import { key, mainAgent, mainConversation, newTurn, recordingPusher, SentPushes, testConfig } from "./support/TestServer.ts"

const serverLayer = PocketServer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      recordingPusher,
      testConfig,
      databaseLayer(":memory:"),
      BunHttpServer.layer({ port: 0, hostname: "127.0.0.1" }),
      FetchHttpClient.layer
    )
  )
)

const viewId = Ids.ViewId.make("66666666-6666-4666-8666-666666666666")

const habitsView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    _tag: "stack",
    id: Ids.NodeId.make("habits"),
    fallback: "Meditate, stretch",
    axis: "vertical",
    spacing: 8,
    children: [
      ViewTree.KeyValueNode.make({
        id: Ids.NodeId.make("left"),
        fallback: "Meditate: due, Stretch: due",
        rows: [{ key: "Meditate", value: "due" }, { key: "Stretch", value: "due" }]
      }),
      ViewTree.ButtonNode.make({
        id: Ids.NodeId.make("done"),
        fallback: "Mark meditation done",
        label: "Mark meditation done",
        role: "primary",
        action: ViewTree.ReplyAction.make({ value: "meditation-done" })
      })
    ]
  })
}

const toolCall = (status: ViewTree.ToolCallStatus) =>
  Conversation.ToolCallPart.make({
    call: { id: Ids.ToolCallId.make("toolu_01"), name: "habits GetToday", status, summary: "today's habits" }
  })

const answerParts: ReadonlyArray<Conversation.AnswerPart> = [
  Conversation.TextDelta.make({ text: "You have " }),
  toolCall("running"),
  toolCall("done"),
  Conversation.TextDelta.make({ text: "two habits left today." }),
  Conversation.ViewPart.make({ viewId, view: habitsView }),
  Conversation.FinishedPart.make({ reason: "done" })
]

const replyJson = Schema.encodeSync(Schema.fromJsonString(Conversation.Reply))

const messageJson = Schema.decodeUnknownEffect(Schema.fromJsonString(Conversation.AgentMessage))

const isFinished = (event: Conversation.ConversationEvent) =>
  Schema.is(Conversation.AnswerPartAdded)(event) && Predicate.isTagged(event.part, "finished")

const answeredMessage = (state: Timeline.State) =>
  Array.findFirst(state.entries, (entry) =>
    Match.valueTags(entry, { turn: () => Option.none(), message: ({ message }) => Option.some(message) }))

const fakeAgent = Effect.fn("fakeAgent")(function*(replies: Deferred.Deferred<Conversation.Reply>) {
  const agent = yield* AgentClient
  const random = yield* SecureRandom.SecureRandom

  const answer = Effect.fnUntraced(function*(turn: Conversation.Turn) {
    const messageUuid = yield* random.uuidV4()
    const messageId = Ids.MessageId.make(messageUuid)

    yield* Effect.forEach(answerParts, (part, sequence) =>
      Effect.gen(function*() {
        const keyUuid = yield* random.uuidV4()
        const idempotencyKey = Ids.IdempotencyKey.make(keyUuid)

        yield* agent.SendAnswerPart({ idempotencyKey, turnId: turn.id, messageId, sequence, part })
      }))
  })

  yield* agent.Connect({ agentId: mainAgent }).pipe(
    Stream.runForEach((delivery) =>
      Match.valueTags(delivery, {
        turn: ({ turn }) => answer(turn),
        reply: ({ reply }) => Deferred.succeed(replies, reply),
        toolDecision: () => Effect.void,
        activityEnded: () => Effect.void
      }).pipe(Effect.andThen(agent.Acknowledge({ agentId: mainAgent, deliveryId: delivery.deliveryId })))
    )
  )
})

describe("the pocket server, end to end", () => {
  it.live("a phone's turn reaches the agent, its answer streams back, and a reply returns byte for byte", () =>
    Effect.gen(function*() {
      const tokens = yield* Tokens
      const conversations = yield* Conversations
      const server = yield* HttpServer.HttpServer
      const base = NetAddress.formatUrlUnsafe(server.address, "ws")
      const phoneToken = yield* tokens.mint({ kind: "phone", name: "test-phone" })
      const agentToken = yield* tokens.mint({ kind: "agent", name: mainAgent })
      const clients = yield* Layer.build(
        Layer.mergeAll(
          PhoneClient.layer({ url: `${base}/rpc/phone`, token: phoneToken }),
          AgentClient.layer({ url: `${base}/rpc/agent`, token: agentToken })
        )
      )
      const phone = Context.get(clients, PhoneClient)
      const replies = yield* Deferred.make<Conversation.Reply>()

      yield* fakeAgent(replies).pipe(Effect.provide(clients), Effect.forkChild)

      const subscribed = yield* Deferred.make<void>()
      const watching = yield* phone.Subscribe({ conversationId: mainConversation }).pipe(
        Stream.tap(() => Deferred.succeed(subscribed, undefined)),
        Stream.takeUntil(isFinished),
        Stream.runCollect,
        Effect.forkChild
      )

      yield* Deferred.await(subscribed)

      const turn = newTurn({ key: 1, text: "what's on my habits today?" })
      const sent = yield* phone.SendTurn(turn)
      const events = yield* Fiber.join(watching)
      const stored = yield* conversations.snapshot(mainConversation)
      const rebuilt = Timeline.replay(events)

      assert.strictEqual(sent.status, "accepted")
      assert.isTrue(Option.exists(rebuilt, (state) => Schema.toEquivalence(Conversation.Snapshot)(state, stored)))

      const message = yield* Effect.fromOption(answeredMessage(stored))

      assert.deepStrictEqual(message.parts, [
        Conversation.TextPart.make({ text: "You have " }),
        toolCall("done"),
        Conversation.TextPart.make({ text: "two habits left today." }),
        Conversation.ViewPart.make({ viewId, view: habitsView })
      ])
      assert.strictEqual(message.status, "complete")

      const resent = yield* phone.SendTurn(turn)

      assert.deepStrictEqual(resent, { turnId: sent.turnId, status: "duplicate" })

      const reply: Conversation.Reply = {
        idempotencyKey: key(9),
        conversationId: mainConversation,
        messageId: message.id,
        viewId,
        nodeId: Ids.NodeId.make("done"),
        action: ViewTree.ReplyAction.make({ value: "meditation-done" }),
        input: "done ✓ — 10 min, ok 🧘",
        sentAt: Ids.EpochMillis.make(1_765_500_000_123)
      }

      yield* phone.SendReply(reply)

      const received = yield* Deferred.await(replies).pipe(Effect.timeout("10 seconds"))

      assert.strictEqual(replyJson(received), replyJson(reply))

      const fetched = yield* HttpClientRequest.get(`${base.replace(/^ws/, "http")}/messages/${message.id}`).pipe(
        HttpClientRequest.bearerToken(Redacted.value(phoneToken)),
        HttpClient.execute,
        Effect.flatMap((response) => response.text),
        Effect.flatMap(messageJson)
      )

      assert.deepStrictEqual(fetched, message)

      const pushes = yield* SentPushes.use((sentPushes) => sentPushes.all)

      assert.strictEqual(pushes.length, 0)
    }).pipe(Effect.scoped, Effect.provide(Layer.merge(serverLayer, SecureRandom.layerWebCrypto))))

  it.live("an agent's message with a push is pushed once, under the APNs size limit", () =>
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const homelab = Ids.AgentId.make("homelab")
      const message = {
        idempotencyKey: key(42),
        agentId: homelab,
        title: "Plex is down",
        body: "The Plex container exited 3 minutes ago.",
        view: { viewId, view: habitsView },
        push: { interruption: "time-sensitive" as const, sound: true }
      }

      const opened = yield* conversations.openMessage({ agentId: homelab, message })
      const again = yield* conversations.openMessage({ agentId: homelab, message })
      const pushes = yield* Effect.gen(function*() {
        const sentPushes = yield* SentPushes

        return yield* sentPushes.all.pipe(
          Effect.repeat({ until: (sent) => sent.length > 0, schedule: Schedule.spaced("50 millis"), times: 100 })
        )
      })

      assert.strictEqual(again.status, "duplicate")
      assert.strictEqual(pushes.length, 1)
      assert.isTrue(pushes.every((push) => push.payload.pocket.messageId === opened.messageId))
      assert.isTrue(pushes.every((push) => Push.byteLength(push.payload) < Push.apnsLimit))
    }).pipe(Effect.provide(serverLayer)))

  it.live("the app reconnecting closes its previous socket, and a notification extension's socket closes nothing", () =>
    Effect.gen(function*() {
      const tokens = yield* Tokens
      const server = yield* HttpServer.HttpServer
      const url = `${NetAddress.formatUrlUnsafe(server.address, "ws")}/rpc/phone`
      const minted = yield* tokens.mint({ kind: "phone", name: "test-phone" })
      const token = Redacted.value(minted)

      const first = yield* openSocket({ url, token, client: "app" })
      const second = yield* openSocket({ url, token, client: "app" })
      const extension = yield* openSocket({ url, token, client: "content" })

      yield* Deferred.await(first.closed).pipe(Effect.timeout("5 seconds"))

      const secondClosed = yield* Deferred.isDone(second.closed)
      const extensionClosed = yield* Deferred.isDone(extension.closed)

      assert.isFalse(secondClosed)
      assert.isFalse(extensionClosed)
    }).pipe(Effect.scoped, Effect.provide(serverLayer)))
})

const openSocket = (request: { readonly url: string; readonly token: string; readonly client: string }) =>
  Effect.gen(function*() {
    const closed = yield* Deferred.make<void>()
    const headers = { authorization: `Bearer ${request.token}`, "x-pocket-client": request.client }
    const socket = yield* Effect.acquireRelease(
      Effect.sync((): WebSocket => Reflect.construct(WebSocket, [request.url, { headers }])),
      (open) => Effect.sync(() => open.close())
    )

    yield* Effect.callback<void>((resume) => {
      socket.addEventListener("open", () => resume(Effect.void))
    })
    socket.addEventListener("close", () => Deferred.doneUnsafe(closed, Exit.void))

    return { closed }
  })
