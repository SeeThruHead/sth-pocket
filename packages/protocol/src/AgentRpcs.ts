import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  Acceptance,
  AnswerChunk,
  ConversationNotFound,
  Delivery,
  TurnNotFound,
  UnknownAgent
} from "./Conversation.ts"
import { AgentId, ConversationId, DeliveryId, IdempotencyKey, MessageId, ThreadId, ViewId } from "./Ids.ts"
import { Interruption } from "./Push.ts"
import { NonEmptyText, Text } from "./Text.ts"
import { View } from "./ViewTree.ts"

export const AgentHello = Schema.Struct({ agentId: AgentId }).annotate({ identifier: "AgentHello" })

export const DeliveryAck = Schema.Struct({ agentId: AgentId, deliveryId: DeliveryId }).annotate({
  identifier: "DeliveryAck"
})

export const ChunkAccepted = Schema.Struct({ status: Acceptance }).annotate({ identifier: "ChunkAccepted" })

export const PushRequest = Schema.Struct({
  interruption: Interruption,
  sound: Schema.Boolean
}).annotate({ identifier: "PushRequest" })

export const OutgoingView = Schema.Struct({ viewId: ViewId, view: View }).annotate({ identifier: "OutgoingView" })

export const OutgoingMessage = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  agentId: AgentId,
  conversationId: Schema.optionalKey(ConversationId),
  threadId: Schema.optionalKey(ThreadId),
  title: NonEmptyText,
  body: Text,
  view: Schema.optionalKey(OutgoingView),
  push: Schema.optionalKey(PushRequest)
}).annotate({ identifier: "OutgoingMessage" })

export const MessageOpened = Schema.Struct({
  messageId: MessageId,
  conversationId: ConversationId,
  status: Acceptance
}).annotate({ identifier: "MessageOpened" })

export class AgentRpcs extends RpcGroup.make(
  Rpc.make("Connect", { payload: AgentHello, success: Delivery, error: UnknownAgent, stream: true }),
  Rpc.make("Acknowledge", { payload: DeliveryAck, error: UnknownAgent }),
  Rpc.make("SendAnswerPart", {
    payload: AnswerChunk,
    success: ChunkAccepted,
    error: Schema.Union([TurnNotFound, UnknownAgent])
  }),
  Rpc.make("OpenMessage", {
    payload: OutgoingMessage,
    success: MessageOpened,
    error: Schema.Union([ConversationNotFound, UnknownAgent])
  })
) {}
