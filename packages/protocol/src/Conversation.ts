import { Schema } from "effect"
import * as Activity from "./Activity.ts"
import {
  ActivityId,
  AgentId,
  ConversationId,
  DeliveryId,
  EpochMillis,
  IdempotencyKey,
  MessageId,
  NodeId,
  Revision,
  ThreadId,
  ToolCallId,
  TurnId,
  Url,
  ViewId
} from "./Ids.ts"
import { Patch } from "./Patch.ts"
import { NonEmptyText, Text } from "./Text.ts"
import { Coordinate, ServerAction, ToolCall, View } from "./ViewTree.ts"

export const Conversation = Schema.Struct({
  id: ConversationId,
  title: Text,
  createdAt: EpochMillis,
  updatedAt: EpochMillis
}).annotate({ identifier: "Conversation" })
export type Conversation = typeof Conversation.Type

export const Thread = Schema.Struct({
  id: ThreadId,
  conversationId: ConversationId,
  title: Text,
  createdAt: EpochMillis,
  updatedAt: EpochMillis
}).annotate({ identifier: "TopicThread" })
export type Thread = typeof Thread.Type

export const Location = Schema.Struct({
  at: Coordinate,
  accuracyMetres: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))),
  capturedAt: EpochMillis
}).annotate({ identifier: "Location" })
export type Location = typeof Location.Type

export const TypedText = Schema.TaggedStruct("text", { text: NonEmptyText }).annotate({
  identifier: "TypedText"
})

export const VoiceNote = Schema.TaggedStruct("voiceNote", {
  transcript: Text,
  durationMs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  audioUrl: Schema.optionalKey(Url)
}).annotate({ identifier: "VoiceNote" })

export const TurnContent = Schema.Union([TypedText, VoiceNote]).annotate({ identifier: "TurnContent" })
export type TurnContent = typeof TurnContent.Type

const turnFields = {
  idempotencyKey: IdempotencyKey,
  conversationId: ConversationId,
  threadId: Schema.optionalKey(ThreadId),
  content: TurnContent,
  location: Schema.optionalKey(Location),
  sentAt: EpochMillis
}

export const NewTurn = Schema.Struct({
  ...turnFields,
  addressedTo: Schema.optionalKey(AgentId)
}).annotate({ identifier: "NewTurn" })
export type NewTurn = typeof NewTurn.Type

export const Turn = Schema.Struct({
  ...turnFields,
  id: TurnId,
  addressedTo: AgentId
}).annotate({ identifier: "Turn" })
export type Turn = typeof Turn.Type

export const TextDelta = Schema.TaggedStruct("textDelta", { text: Text }).annotate({
  identifier: "TextDelta"
})

export const TextPart = Schema.TaggedStruct("text", { text: Text }).annotate({ identifier: "TextPart" })

export const ToolCallPart = Schema.TaggedStruct("toolCall", { call: ToolCall }).annotate({
  identifier: "ToolCallPart"
})

export const ViewPart = Schema.TaggedStruct("view", { viewId: ViewId, view: View }).annotate({
  identifier: "ViewPart"
})

export const ViewPatchPart = Schema.TaggedStruct("viewPatch", { viewId: ViewId, patch: Patch }).annotate({
  identifier: "ViewPatchPart"
})

export const StopReason = Schema.Literals(["done", "failed", "cancelled"]).annotate({ identifier: "StopReason" })

export const FinishedPart = Schema.TaggedStruct("finished", { reason: StopReason }).annotate({
  identifier: "FinishedPart"
})

export const AnswerPart = Schema.Union([TextDelta, ToolCallPart, ViewPart, ViewPatchPart, FinishedPart]).annotate({
  identifier: "AnswerPart"
})
export type AnswerPart = typeof AnswerPart.Type

export const MessagePart = Schema.Union([TextPart, ToolCallPart, ViewPart]).annotate({ identifier: "MessagePart" })
export type MessagePart = typeof MessagePart.Type

export const MessageStatus = Schema.Literals(["streaming", "complete", "failed"]).annotate({
  identifier: "MessageStatus"
})

export const AgentMessage = Schema.Struct({
  id: MessageId,
  conversationId: ConversationId,
  threadId: Schema.optionalKey(ThreadId),
  agentId: AgentId,
  inReplyTo: Schema.optionalKey(TurnId),
  title: Schema.optionalKey(Text),
  parts: Schema.Array(MessagePart),
  status: MessageStatus,
  createdAt: EpochMillis
}).annotate({ identifier: "AgentMessage" })
export type AgentMessage = typeof AgentMessage.Type

export const TurnEntry = Schema.TaggedStruct("turn", { turn: Turn }).annotate({ identifier: "TurnEntry" })

export const MessageEntry = Schema.TaggedStruct("message", { message: AgentMessage }).annotate({
  identifier: "MessageEntry"
})

export const Entry = Schema.Union([TurnEntry, MessageEntry]).annotate({ identifier: "ConversationEntry" })
export type Entry = typeof Entry.Type

export const Reply = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  conversationId: ConversationId,
  messageId: MessageId,
  viewId: ViewId,
  nodeId: NodeId,
  action: ServerAction,
  input: Schema.optionalKey(Text),
  sentAt: EpochMillis
}).annotate({ identifier: "Reply" })
export type Reply = typeof Reply.Type

export const ToolVerdict = Schema.Literals(["approve", "deny"]).annotate({ identifier: "ToolVerdict" })
export type ToolVerdict = typeof ToolVerdict.Type

export const ToolDecision = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  conversationId: ConversationId,
  messageId: MessageId,
  toolCallId: ToolCallId,
  verdict: ToolVerdict,
  reason: Schema.optionalKey(Text),
  sentAt: EpochMillis
}).annotate({ identifier: "ToolDecision" })
export type ToolDecision = typeof ToolDecision.Type

export const NewThread = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  conversationId: ConversationId,
  threadId: ThreadId,
  title: Schema.optionalKey(NonEmptyText),
  createdAt: EpochMillis
}).annotate({ identifier: "NewThread" })
export type NewThread = typeof NewThread.Type

export const Snapshot = Schema.TaggedStruct("snapshot", {
  revision: Revision,
  conversation: Conversation,
  threads: Schema.Array(Thread),
  entries: Schema.Array(Entry)
}).annotate({ identifier: "SnapshotEvent" })

export const EntryAdded = Schema.TaggedStruct("entryAdded", { revision: Revision, entry: Entry }).annotate({
  identifier: "EntryAddedEvent"
})

export const AnswerPartAdded = Schema.TaggedStruct("answerPart", {
  revision: Revision,
  messageId: MessageId,
  part: AnswerPart
}).annotate({ identifier: "AnswerPartEvent" })

export const ThreadChanged = Schema.TaggedStruct("threadChanged", { revision: Revision, thread: Thread }).annotate({
  identifier: "ThreadChangedEvent"
})

export const ConversationEvent = Schema.Union([Snapshot, EntryAdded, AnswerPartAdded, ThreadChanged]).annotate({
  identifier: "ConversationEvent"
})
export type ConversationEvent = typeof ConversationEvent.Type

export const AnswerChunk = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  turnId: TurnId,
  messageId: MessageId,
  sequence: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  part: AnswerPart
}).annotate({ identifier: "AnswerChunk" })
export type AnswerChunk = typeof AnswerChunk.Type

export const TurnDelivery = Schema.TaggedStruct("turn", {
  deliveryId: DeliveryId,
  turn: Turn
}).annotate({ identifier: "TurnDelivery" })

export const ReplyDelivery = Schema.TaggedStruct("reply", {
  deliveryId: DeliveryId,
  reply: Reply,
  threadId: Schema.optionalKey(ThreadId)
}).annotate({ identifier: "ReplyDelivery" })

export const ToolDecisionDelivery = Schema.TaggedStruct("toolDecision", {
  deliveryId: DeliveryId,
  decision: ToolDecision,
  threadId: Schema.optionalKey(ThreadId)
}).annotate({ identifier: "ToolDecisionDelivery" })

export const ActivityEndedDelivery = Schema.TaggedStruct("activityEnded", {
  deliveryId: DeliveryId,
  activityId: ActivityId,
  reason: Activity.EndReason,
  state: Activity.State,
  endedAt: EpochMillis
}).annotate({ identifier: "ActivityEndedDelivery" })

export const Delivery = Schema.Union([TurnDelivery, ReplyDelivery, ToolDecisionDelivery, ActivityEndedDelivery]).annotate({
  identifier: "AgentDelivery"
})
export type Delivery = typeof Delivery.Type

export const Acceptance = Schema.Literals(["accepted", "duplicate"]).annotate({ identifier: "Acceptance" })
export type Acceptance = typeof Acceptance.Type

export class ConversationNotFound extends Schema.TaggedError<ConversationNotFound, { readonly brand: unique symbol }>()("ConversationNotFound", {
  conversationId: ConversationId
}) {}

export class MessageNotFound extends Schema.TaggedError<MessageNotFound, { readonly brand: unique symbol }>()("MessageNotFound", {
  messageId: MessageId
}) {}

export class ToolCallNotFound extends Schema.TaggedError<ToolCallNotFound, { readonly brand: unique symbol }>()("ToolCallNotFound", {
  messageId: MessageId,
  toolCallId: ToolCallId
}) {}

export class TurnNotFound extends Schema.TaggedError<TurnNotFound, { readonly brand: unique symbol }>()("TurnNotFound", {
  turnId: TurnId
}) {}

export class UnknownAgent extends Schema.TaggedError<UnknownAgent, { readonly brand: unique symbol }>()("UnknownAgent", {
  agentId: AgentId
}) {}
