import { assert, describe, it } from "@effect/vitest"
import { Conversation, Ids, Patch, ViewTree } from "@sth-pocket/protocol"
import { NonEmptyText } from "@sth-pocket/protocol/Text"
import { Arbitrary, Array, Deferred, Effect, Fiber, Option, Predicate, Result, Schema, Stream } from "effect"
import { Conversations } from "../src/conversations/Conversations.ts"
import * as Timeline from "../src/timeline/Timeline.ts"
import { key, mainAgent, mainConversation, newTurn, servicesOn } from "./support/TestServer.ts"

const viewIds = [
  Ids.ViewId.make("33333333-3333-4333-8333-333333333333"),
  Ids.ViewId.make("44444444-4444-4444-8444-444444444444")
] as const

const toolCallIds = ["call-a", "call-b", "call-c"].map((id) => Ids.ToolCallId.make(id))

const viewSaying = (text: string): ViewTree.View => ({
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.TextNode.make({ id: Ids.NodeId.make("line"), fallback: text, text, style: "body" })
})

const PartSeed = Schema.Struct({
  kind: Schema.Literals(["text", "toolCall", "view", "patch"]),
  slot: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  status: ViewTree.ToolCallStatus,
  text: NonEmptyText
})

const partOf = (seed: typeof PartSeed.Type): Conversation.AnswerPart => {
  const viewId = viewIds[seed.slot] ?? viewIds[0]
  const callId = toolCallIds[seed.slot] ?? Ids.ToolCallId.make("call-a")

  if (seed.kind === "text") return Conversation.TextDelta.make({ text: seed.text })
  if (seed.kind === "toolCall") {
    return Conversation.ToolCallPart.make({ call: { id: callId, name: "habits", status: seed.status, summary: seed.text } })
  }
  if (seed.kind === "view") return Conversation.ViewPart.make({ viewId, view: viewSaying(seed.text) })

  return Conversation.ViewPatchPart.make({
    viewId,
    patch: { ops: [Patch.SetProp.make({ id: Ids.NodeId.make("line"), prop: Patch.PropName.make("text"), value: seed.text })] }
  })
}

const answers = Arbitrary.schema(
  Schema.Struct({
    seeds: Schema.Array(PartSeed).check(Schema.isMaxLength(12)),
    split: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 12 }))
  })
)

const messageId = Ids.MessageId.make("55555555-5555-4555-8555-555555555555")

const call = (status: ViewTree.ToolCallStatus) =>
  Conversation.ToolCallPart.make({ call: { id: Ids.ToolCallId.make("c"), name: "habits", status, summary: "" } })

const statesAreEqual =Schema.toEquivalence(Conversation.Snapshot)

describe("Timeline", () => {
  it.effect.prop(
    "a snapshot taken at any point plus the events after it rebuilds the stored conversation",
    [answers],
    ([{ seeds, split }]) =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const parts = [...seeds.map(partOf), Conversation.FinishedPart.make({ reason: "done" })]
        const turn = yield* conversations.acceptTurn(newTurn({ key: 1, text: "what's on today?" }))
        const send = (part: Conversation.AnswerPart, sequence: number) =>
          conversations.acceptAnswerChunk({
            agentId: mainAgent,
            chunk: { idempotencyKey: key(1000 + sequence), turnId: turn.turnId, messageId, sequence, part }
          })
        const cut = Math.min(split, seeds.length)
        const before = Array.take(parts, cut)
        const after = Array.drop(parts, cut)

        yield* Effect.forEach(before, send)

        const subscribed = yield* Deferred.make<void>()
        const watching = yield* conversations.subscribe({ conversationId: mainConversation }).pipe(
          Stream.tap(() => Deferred.succeed(subscribed, undefined)),
          Stream.takeUntil((event) => Schema.is(Conversation.AnswerPartAdded)(event) && Predicate.isTagged(event.part, "finished")),
          Stream.runCollect,
          Effect.forkChild
        )

        yield* Deferred.await(subscribed)
        yield* Effect.forEach(after, (part, index) => send(part, cut + index))

        const events = yield* Fiber.join(watching)
        const stored = yield* conversations.snapshot(mainConversation)
        const rebuilt = Timeline.replay(events)

        assert.isTrue(Option.exists(rebuilt, (state) => statesAreEqual(state, stored)))
      }).pipe(Effect.provide(servicesOn(":memory:"))),
    { arbitrary: { runs: 40 } }
  )

  it("appends text deltas to the last text part and replaces a tool call by id", () => {
    const message: Conversation.AgentMessage = {
      id: messageId,
      conversationId: mainConversation,
      agentId: mainAgent,
      parts: [],
      status: "streaming",
      createdAt: Ids.EpochMillis.make(0)
    }
    const parts = [
      Conversation.TextDelta.make({ text: "Two " }),
      Conversation.TextDelta.make({ text: "habits." }),
      call("running"),
      call("done")
    ]
    const unfolded: Result.Result<Conversation.AgentMessage, Patch.PatchRejected> = Result.succeed(message)
    const folded = Array.reduce(parts, unfolded, (current, part) =>
      Result.flatMap(current, (shown) => Timeline.withPart(shown, part)))

    assert.deepStrictEqual(Result.map(folded, (shown) => shown.parts), Result.succeed([
      Conversation.TextPart.make({ text: "Two habits." }),
      call("done")
    ]))
  })
})
