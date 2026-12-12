import { AgentRpcs, Conversation, PhoneRpcs } from "@sth-pocket/protocol"
import { Effect, Layer, Stream } from "effect"
import { AgentAuth, CurrentAgent, PhoneAuth } from "../auth/Auth.ts"
import { Activities } from "../activities/Activities.ts"
import { Conversations } from "../conversations/Conversations.ts"
import { Outbox } from "../outbox/Outbox.ts"
import { Devices } from "../push/Devices.ts"

export const PocketPhoneRpcs = PhoneRpcs.PhoneRpcs.middleware(PhoneAuth)

export const PocketAgentRpcs = AgentRpcs.AgentRpcs.middleware(AgentAuth)

const PhoneHandlers = PocketPhoneRpcs.toLayer(Effect.gen(function*() {
  const conversations = yield* Conversations
  const devices = yield* Devices
  const activities = yield* Activities

  return PocketPhoneRpcs.of({
    Subscribe: conversations.subscribe,
    SendTurn: conversations.acceptTurn,
    SendReply: conversations.acceptReply,
    DecideToolCall: conversations.acceptDecision,
    CreateThread: conversations.acceptThread,
    GetMessage: ({ messageId }) => conversations.messageById(messageId),
    RegisterDevice: devices.register,
    ListConversations: () => conversations.list,
    ListThreads: ({ conversationId }) => conversations.threads(conversationId),
    SubscribeActivities: () => activities.changes,
    RegisterActivityStartToken: activities.registerStartToken,
    RegisterActivityUpdateToken: activities.registerUpdateToken,
    ReportActivityEnded: activities.endedOnPhone
  })
}))

const AgentHandlers = PocketAgentRpcs.toLayer(Effect.gen(function*() {
  const conversations = yield* Conversations
  const outbox = yield* Outbox
  const activities = yield* Activities

  const connect = ({ agentId }: typeof AgentRpcs.AgentHello.Type) =>
    Stream.unwrap(Effect.gen(function*() {
      const current = yield* CurrentAgent

      if (current.agentId !== agentId) return yield* new Conversation.UnknownAgent({ agentId })

      yield* Effect.logInfo("Agent connected").pipe(Effect.annotateLogs({ "pocket.agent": agentId }))

      return outbox.deliveriesFor(agentId)
    }))

  const acknowledge = Effect.fn("AgentHandlers.acknowledge")(function*(ack: typeof AgentRpcs.DeliveryAck.Type) {
    const current = yield* CurrentAgent

    if (current.agentId !== ack.agentId) return yield* new Conversation.UnknownAgent({ agentId: ack.agentId })

    yield* outbox.acknowledge(ack)
  })

  const sendAnswerPart = Effect.fn("AgentHandlers.sendAnswerPart")(function*(chunk: Conversation.AnswerChunk) {
    const current = yield* CurrentAgent

    return yield* conversations.acceptAnswerChunk({ agentId: current.agentId, chunk })
  })

  const openMessage = Effect.fn("AgentHandlers.openMessage")(function*(message: typeof AgentRpcs.OutgoingMessage.Type) {
    const current = yield* CurrentAgent

    return yield* conversations.openMessage({ agentId: current.agentId, message })
  })

  const startActivity = Effect.fn("AgentHandlers.startActivity")(function*(request: typeof AgentRpcs.StartActivity.Type) {
    const current = yield* CurrentAgent

    return yield* activities.start({ sender: current.agentId, key: request.idempotencyKey, change: request.activity })
  })

  const updateActivity = Effect.fn("AgentHandlers.updateActivity")(function*(request: typeof AgentRpcs.UpdateActivity.Type) {
    const current = yield* CurrentAgent

    return yield* activities.update({ sender: current.agentId, key: request.idempotencyKey, change: request.activity })
  })

  const endActivity = Effect.fn("AgentHandlers.endActivity")(function*(request: typeof AgentRpcs.EndActivity.Type) {
    const current = yield* CurrentAgent

    return yield* activities.end({ sender: current.agentId, key: request.idempotencyKey, change: request.activity })
  })

  return PocketAgentRpcs.of({
    Connect: connect,
    Acknowledge: acknowledge,
    SendAnswerPart: sendAnswerPart,
    OpenMessage: openMessage,
    StartActivity: startActivity,
    UpdateActivity: updateActivity,
    EndActivity: endActivity
  })
}))

export const Handlers = Layer.mergeAll(PhoneHandlers, AgentHandlers)
