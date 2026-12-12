import { assert, describe, it } from "@effect/vitest"
import { Conversation, Ids, ViewTree } from "@sth-pocket/protocol"
import { BunServices } from "@effect/platform-bun"
import { Array, Duration, Effect, Fiber, FileSystem, Layer, Path, Schema, Stream } from "effect"
import type { Scope } from "effect"
import { Conversations } from "../src/conversations/Conversations.ts"
import { Outbox, retryDelay } from "../src/outbox/Outbox.ts"
import { key, mainAgent, mainConversation, newTurn, servicesOn } from "./support/TestServer.ts"

type Services = Layer.Success<ReturnType<typeof servicesOn>>

const databaseFile = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "pocket-durability-" })

  return path.join(directory, "pocket.sqlite")
})

const withFiles = <E>(name: string, body: () => Effect.Effect<void, E, FileSystem.FileSystem | Path.Path | Scope.Scope>) =>
  it.effect(name, () => body().pipe(Effect.provide(BunServices.layer)))

const runOn = (filename: string) => <A, E>(effect: Effect.Effect<A, E, Services>) =>
  effect.pipe(Effect.provide(servicesOn(filename)))

const homelab = Ids.AgentId.make("homelab")

const view: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.ButtonNode.make({
    id: Ids.NodeId.make("restart"),
    fallback: "Restart Plex?",
    label: "Restart Plex",
    role: "primary",
    action: ViewTree.ReplyAction.make({ value: "restart" })
  })
}

const openFromHomelab = Conversations.use((conversations) =>
  conversations.openMessage({
    agentId: homelab,
    message: {
      idempotencyKey: key(100),
      agentId: homelab,
      title: "Plex is down",
      body: "Restart it?",
      view: { viewId: Ids.ViewId.make("11111111-1111-4111-8111-111111111111"), view }
    }
  })
)

const replyTo = (opened: typeof Conversation.Snapshot.Type["conversation"]["id"], messageId: Ids.MessageId) =>
  Conversations.use((conversations) =>
    conversations.acceptReply({
      idempotencyKey: key(200),
      conversationId: opened,
      messageId,
      viewId: Ids.ViewId.make("11111111-1111-4111-8111-111111111111"),
      nodeId: Ids.NodeId.make("restart"),
      action: ViewTree.ReplyAction.make({ value: "restart" }),
      sentAt: Ids.EpochMillis.make(1)
    })
  )

const pendingFor = (agentId: Ids.AgentId) => Outbox.use((outbox) => outbox.pending(agentId))

const snapshot = Conversations.use((conversations) => conversations.snapshot(mainConversation))

const accept = (n: number) =>
  Conversations.use((conversations) => conversations.acceptTurn(newTurn({ key: n, text: `turn ${n}` })))

const textOf =Schema.encodeSync(Schema.fromJsonString(Conversation.Entry))

describe("idempotency keys survive a restart", () => {
  withFiles("a resent turn is applied once", () =>
    Effect.gen(function*() {
      const file = yield* databaseFile
      const run = runOn(file)
      const send = Conversations.use((conversations) => conversations.acceptTurn(newTurn({ key: 1, text: "habits today?" })))

      const first = yield* run(send)
      const again = yield* run(send)
      const after = yield* run(snapshot)
      const deliveries = yield* run(pendingFor(mainAgent))

      assert.strictEqual(first.status, "accepted")
      assert.strictEqual(again.status, "duplicate")
      assert.strictEqual(again.turnId, first.turnId)
      assert.strictEqual(after.entries.length, 1)
      assert.strictEqual(deliveries.length, 1)
    }))

  withFiles("a resent reply reaches the agent once", () =>
    Effect.gen(function*() {
      const file = yield* databaseFile
      const run = runOn(file)
      const opened = yield* run(openFromHomelab)
      const reopened = yield* run(openFromHomelab)

      const first = yield* run(replyTo(opened.conversationId, opened.messageId))
      const again = yield* run(replyTo(opened.conversationId, opened.messageId))
      const deliveries = yield* run(pendingFor(homelab))

      assert.strictEqual(reopened.status, "duplicate")
      assert.strictEqual(reopened.messageId, opened.messageId)
      assert.deepStrictEqual([first.status, again.status], ["accepted", "duplicate"])
      assert.strictEqual(deliveries.length, 1)
    }))

  withFiles("a resent answer chunk adds its text once", () =>
    Effect.gen(function*() {
      const file = yield* databaseFile
      const run = runOn(file)
      const turn = yield* run(Conversations.use((conversations) => conversations.acceptTurn(newTurn({ key: 1, text: "hi" }))))
      const chunk: Conversation.AnswerChunk = {
        idempotencyKey: key(300),
        turnId: turn.turnId,
        messageId: Ids.MessageId.make("22222222-2222-4222-8222-222222222222"),
        sequence: 0,
        part: Conversation.TextDelta.make({ text: "Hello there." })
      }
      const send = Conversations.use((conversations) => conversations.acceptAnswerChunk({ agentId: mainAgent, chunk }))

      yield* run(send)
      const again = yield* run(send)
      const after = yield* run(snapshot)

      const entries = after.entries.map((entry) => textOf(entry)).join("\n")

      assert.strictEqual(again.status, "duplicate")
      assert.include(entries, "Hello there.")
      assert.notInclude(entries, "Hello there.Hello there.")
    }))
})

describe("the outbox", () => {
  withFiles("delivers each turn once per connection and never again once acknowledged", () =>
    Effect.gen(function*() {
      const file = yield* databaseFile
      const run = runOn(file)

      const delivered = yield* run(Effect.gen(function*() {
        const outbox = yield* Outbox

        yield* accept(1)

        const collecting = yield* outbox.deliveriesFor(mainAgent).pipe(
          Stream.take(3),
          Stream.runCollect,
          Effect.forkChild
        )

        yield* accept(2)
        yield* accept(3)

        return yield* Fiber.join(collecting)
      }))

      const ids = delivered.map((delivery) => delivery.deliveryId)

      assert.strictEqual(new Set(ids).size, 3)

      yield* run(Outbox.use((outbox) =>
        Effect.forEach(Array.take(ids, 1), (deliveryId) => outbox.acknowledge({ agentId: mainAgent, deliveryId }))
      ))

      const afterRestart = yield* run(pendingFor(mainAgent))

      assert.deepStrictEqual(afterRestart.map((delivery) => delivery.deliveryId), ids.slice(1))
    }))

  it("waits longer after each failed push, up to an hour", () => {
    const delays = [1, 2, 3, 4, 10, 20].map((attempts) => Duration.toMillis(retryDelay(attempts)))

    assert.deepStrictEqual(delays, [5_000, 10_000, 20_000, 40_000, 2_560_000, 3_600_000])
  })
})
