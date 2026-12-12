import { Conversation, Ids, ViewTree } from "@sth-pocket/protocol"
import { Array, Context, Effect, Layer, Match, Redacted, Ref, Schedule, Schema, Stream } from "effect"
import type { AgentRpcs } from "@sth-pocket/protocol"
import { SecureRandom } from "effect/crypto"
import { Tokens } from "../src/auth/Tokens.ts"
import { AgentClient } from "../src/client/Clients.ts"

export const agentId = Ids.AgentId.make("assistant")

export const habitsCall = Ids.ToolCallId.make("habits-1")

export const deployCall = Ids.ToolCallId.make("deploy-1")

const Received = Schema.Struct({
  replies: Schema.Array(Conversation.Reply),
  decisions: Schema.Array(Conversation.ToolDecision),
  turns: Schema.Array(Conversation.Turn)
})

export const ReceivedJson = Schema.fromJsonString(Received)

type Received = typeof Received.Type

const node = Ids.NodeId.make

const habitsView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    _tag: "stack",
    id: node("habits"),
    fallback: "Meditate: due, Stretch: done",
    axis: "vertical",
    spacing: 8,
    children: [
      ViewTree.HeadingNode.make({ id: node("title"), fallback: "Habits today", text: "Habits today", level: "headline" }),
      ViewTree.KeyValueNode.make({
        id: node("left"),
        fallback: "Meditate: due, Stretch: done",
        rows: [{ key: "Meditate", value: "due" }, { key: "Stretch", value: "done" }]
      }),
      ViewTree.TextFieldNode.make({
        id: node("note"),
        fallback: "Add a note",
        placeholder: "Add a note",
        submitLabel: "Send",
        multiline: false,
        action: ViewTree.ReplyAction.make({ value: "habit-note" })
      })
    ]
  })
}

const deployView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    _tag: "stack",
    id: node("deploy"),
    fallback: "Deploy sth-encode 2.3 to STHBAZZ?",
    axis: "vertical",
    spacing: 8,
    children: [
      ViewTree.KeyValueNode.make({
        id: node("facts"),
        fallback: "Host: STHBAZZ, Tests: 214 passed",
        rows: [{ key: "Host", value: "STHBAZZ" }, { key: "Tests", value: "214 passed" }]
      }),
      ViewTree.ToolCallNode.make({
        id: node("deploy-call"),
        fallback: "Deploy sth-encode 2.3",
        call: { id: deployCall, name: "homelab Deploy", status: "needsApproval", summary: "sth-encode 2.3 to STHBAZZ" }
      })
    ]
  })
}

const habitsCallPart = (status: ViewTree.ToolCallStatus) =>
  Conversation.ToolCallPart.make({
    call: { id: habitsCall, name: "habits GetToday", status, summary: "today's habits" }
  })

const answerParts = (viewId: Ids.ViewId): ReadonlyArray<Conversation.AnswerPart> => [
  Conversation.TextDelta.make({ text: "Let me look. " }),
  habitsCallPart("running"),
  habitsCallPart("done"),
  Conversation.TextDelta.make({ text: "You have " }),
  Conversation.TextDelta.make({ text: "two habits left " }),
  Conversation.TextDelta.make({ text: "today." }),
  Conversation.ViewPart.make({ viewId, view: habitsView }),
  Conversation.FinishedPart.make({ reason: "done" })
]

const nothingYet: Received = { replies: [], decisions: [], turns: [] }

export class FakeAgent extends Context.Service<FakeAgent, {
  readonly received: Effect.Effect<Received>
  readonly phoneToken: Redacted.Redacted
  readonly openDeployMessage: Effect.Effect<typeof AgentRpcs.MessageOpened.Type>
}>()("sth-pocket/server/e2e/FakeAgent") {
  static readonly layer = (serverUrl: string) =>
    Layer.effect(
      FakeAgent,
      Effect.gen(function*() {
        const tokens = yield* Tokens
        const random = yield* SecureRandom.SecureRandom
        const phoneToken = yield* tokens.mint({ kind: "phone", name: "pocket-e2e" }).pipe(Effect.orDie)
        const agentToken = yield* tokens.mint({ kind: "agent", name: agentId }).pipe(Effect.orDie)
        const seen = yield* Ref.make(nothingYet)
        const clients = yield* Layer.build(AgentClient.layer({ url: `${serverUrl}/rpc/agent`, token: agentToken }))
        const agent = Context.get(clients, AgentClient)

        const newMessageId = random.uuidV4().pipe(Effect.map(Ids.MessageId.make))

        const newViewId = random.uuidV4().pipe(Effect.map(Ids.ViewId.make))

        const newKey = random.uuidV4().pipe(Effect.map(Ids.IdempotencyKey.make))

        const answer = Effect.fnUntraced(function*(turn: Conversation.Turn) {
          const messageId = yield* newMessageId
          const viewId = yield* newViewId

          yield* Effect.forEach(answerParts(viewId), (part, sequence) =>
            Effect.gen(function*() {
              const idempotencyKey = yield* newKey

              yield* Effect.sleep("400 millis")
              yield* agent.SendAnswerPart({ idempotencyKey, turnId: turn.id, messageId, sequence, part })
            }), { discard: true })
        })

        const record = (change: (now: Received) => Received) => Ref.update(seen, change)

        const handle = (delivery: Conversation.Delivery) =>
          Match.valueTags(delivery, {
            turn: ({ turn }) =>
              record((now) => ({ ...now, turns: Array.append(now.turns, turn) })).pipe(Effect.andThen(answer(turn))),
            reply: ({ reply }) => record((now) => ({ ...now, replies: Array.append(now.replies, reply) })),
            toolDecision: ({ decision }) => record((now) => ({ ...now, decisions: Array.append(now.decisions, decision) })),
            activityEnded: () => Effect.void
          }).pipe(Effect.andThen(agent.Acknowledge({ agentId, deliveryId: delivery.deliveryId })))

        yield* agent.Connect({ agentId }).pipe(
          Stream.runForEach(handle),
          Effect.catchCause((cause) => Effect.logWarning("The fake agent's connection dropped", cause)),
          Effect.repeat(Schedule.spaced("1 second")),
          Effect.forkScoped
        )

        const openDeployMessage = Effect.gen(function*() {
          const idempotencyKey = yield* newKey
          const viewId = yield* newViewId

          return yield* agent.OpenMessage({
            idempotencyKey,
            agentId,
            title: "Deploy sth-encode 2.3?",
            body: "sth-encode 2.3 is built and its tests passed. Deploy it to STHBAZZ?",
            view: { viewId, view: deployView },
            push: { interruption: "active", sound: true }
          })
        }).pipe(Effect.orDie)

        return FakeAgent.of({ received: Ref.get(seen), phoneToken, openDeployMessage })
      })
    )
}
