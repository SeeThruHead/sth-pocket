import { assert, describe, layer } from "@effect/vitest"
import { Conversation, Ids, ViewTree } from "@sth-pocket/protocol"
import { Effect, Schema } from "effect"
import { Conversations } from "../src/conversations/Conversations.ts"
import { Outbox } from "../src/outbox/Outbox.ts"
import { key, mainConversation, servicesOn } from "./support/TestServer.ts"

const homelab = Ids.AgentId.make("homelab")

const deployThread = Ids.ThreadId.make("77777777-7777-4777-8777-777777777777")

const viewId = Ids.ViewId.make("88888888-8888-4888-8888-888888888888")

const deployCall = Ids.ToolCallId.make("deploy-1")

const deployView: ViewTree.View = {
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.StackNode.make({
    _tag: "stack",
    id: Ids.NodeId.make("root"),
    fallback: "Deploy sth-encode 2.3 to STHBAZZ?",
    axis: "vertical",
    spacing: 8,
    children: [
      ViewTree.ToolCallNode.make({
        id: Ids.NodeId.make("deploy"),
        fallback: "deploy sth-encode 2.3",
        call: { id: deployCall, name: "homelab Deploy", status: "needsApproval", summary: "sth-encode 2.3 to STHBAZZ" }
      }),
      ViewTree.TextFieldNode.make({
        id: Ids.NodeId.make("note"),
        fallback: "Add a note",
        placeholder: "Add a note",
        submitLabel: "Send",
        multiline: false,
        action: ViewTree.ReplyAction.make({ value: "note" })
      })
    ]
  })
}

const sentAt = Ids.EpochMillis.make(1_765_500_000_000)

const openDeploy = (request: { readonly key: number; readonly threadId?: Ids.ThreadId }) =>
  Conversations.use((conversations) =>
    conversations.openMessage({
      agentId: homelab,
      message: {
        idempotencyKey: key(request.key),
        agentId: homelab,
        ...(request.threadId === undefined ? {} : { threadId: request.threadId }),
        title: "Deploy sth-encode 2.3?",
        body: "Its tests passed.",
        view: { viewId, view: deployView }
      }
    })
  )

const decision = (request: {
  readonly key: number
  readonly opened: typeof Conversation.Snapshot.Type["conversation"]["id"]
  readonly messageId: Ids.MessageId
  readonly toolCallId: Ids.ToolCallId
}): Conversation.ToolDecision => ({
  idempotencyKey: key(request.key),
  conversationId: request.opened,
  messageId: request.messageId,
  toolCallId: request.toolCallId,
  verdict: "approve",
  sentAt
})

const decisionJson = Schema.encodeSync(Schema.fromJsonString(Conversation.ToolDecision))

const deliveriesTo = (agentId: Ids.AgentId) => Outbox.use((outbox) => outbox.pending(agentId))

describe("phone commands", () => {
  layer(servicesOn(":memory:"))((it) => {
    it.effect("a tool-call decision reaches the agent that owns the message, once, with the message's thread", () =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const opened = yield* openDeploy({ key: 1, threadId: deployThread })
        const approve = decision({ key: 2, opened: opened.conversationId, messageId: opened.messageId, toolCallId: deployCall })

        const first = yield* conversations.acceptDecision(approve)
        const again = yield* conversations.acceptDecision(approve)
        const delivered = yield* deliveriesTo(homelab)
        const decisions = delivered.filter(Schema.is(Conversation.ToolDecisionDelivery))

        assert.deepStrictEqual([first.status, again.status], ["accepted", "duplicate"])
        assert.strictEqual(decisions.length, 1)
        assert.strictEqual(decisionJson(decisions[0]?.decision ?? approve), decisionJson(approve))
        assert.strictEqual(decisions[0]?.threadId, deployThread)
      }))

    it.effect("a decision about a tool call the message does not have is refused", () =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const opened = yield* openDeploy({ key: 3 })
        const stranger = decision({
          key: 4,
          opened: opened.conversationId,
          messageId: opened.messageId,
          toolCallId: Ids.ToolCallId.make("not-here")
        })

        const error = yield* Effect.flip(conversations.acceptDecision(stranger))

        assert.strictEqual(error._tag, "ToolCallNotFound")
      }))

    it.effect("a reply in a topic thread is delivered with that thread, so the agent answers in its session", () =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const opened = yield* openDeploy({ key: 5, threadId: deployThread })

        yield* conversations.acceptReply({
          idempotencyKey: key(6),
          conversationId: opened.conversationId,
          messageId: opened.messageId,
          viewId,
          nodeId: Ids.NodeId.make("note"),
          action: ViewTree.ReplyAction.make({ value: "note" }),
          input: "after 6pm",
          sentAt
        })

        const delivered = yield* deliveriesTo(homelab)
        const replies = delivered.filter(Schema.is(Conversation.ReplyDelivery))

        assert.isTrue(replies.some((reply) => reply.reply.idempotencyKey === key(6) && reply.threadId === deployThread))
      }))

    it.effect("a thread made on the phone is created once and named by its first turn", () =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const threadId = Ids.ThreadId.make("99999999-9999-4999-8999-999999999999")
        const request = { idempotencyKey: key(7), conversationId: mainConversation, threadId, createdAt: sentAt }

        const created = yield* conversations.acceptThread(request)
        const again = yield* conversations.acceptThread(request)

        yield* conversations.acceptTurn({
          idempotencyKey: key(8),
          conversationId: mainConversation,
          threadId,
          content: Conversation.TypedText.make({ text: "Dinner plans for Saturday" }),
          sentAt
        })

        const threads = yield* conversations.threads(mainConversation)
        const named = threads.filter((thread) => thread.id === threadId)

        assert.deepStrictEqual([created.status, again.status], ["accepted", "duplicate"])
        assert.strictEqual(created.thread.title, "")
        assert.deepStrictEqual(named.map((thread) => thread.title), ["Dinner plans for Saturday"])
      }))

    it.effect("GetMessage answers with the stored message, or MessageNotFound", () =>
      Effect.gen(function*() {
        const conversations = yield* Conversations
        const opened = yield* openDeploy({ key: 9 })
        const missing = Ids.MessageId.make("12121212-1212-4121-8121-121212121212")

        const found = yield* conversations.messageById(opened.messageId)
        const error = yield* Effect.flip(conversations.messageById(missing))

        assert.strictEqual(found.title, "Deploy sth-encode 2.3?")
        assert.strictEqual(error._tag, "MessageNotFound")
      }))
  })
})
