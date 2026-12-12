import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  Acceptance,
  AgentMessage,
  Conversation,
  ConversationEvent,
  ConversationNotFound,
  MessageNotFound,
  NewThread,
  NewTurn,
  Reply,
  Thread,
  ToolCallNotFound,
  ToolDecision
} from "./Conversation.ts"
import * as Activity from "./Activity.ts"
import {
  ActivityId,
  ConversationId,
  DeviceId,
  EpochMillis,
  IdempotencyKey,
  MessageId,
  Revision,
  TurnId
} from "./Ids.ts"
import { NonEmptyText, Text } from "./Text.ts"

export const SubscribeRequest = Schema.Struct({
  conversationId: ConversationId,
  sinceRevision: Schema.optionalKey(Revision)
}).annotate({ identifier: "SubscribeRequest" })

export const TurnAccepted = Schema.Struct({ turnId: TurnId, status: Acceptance }).annotate({
  identifier: "TurnAccepted"
})

export const ReplyAccepted = Schema.Struct({ status: Acceptance }).annotate({ identifier: "ReplyAccepted" })

export const DecisionAccepted = Schema.Struct({ status: Acceptance }).annotate({ identifier: "DecisionAccepted" })

export const ThreadAccepted = Schema.Struct({ thread: Thread, status: Acceptance }).annotate({
  identifier: "ThreadAccepted"
})

export const MessageRequest = Schema.Struct({ messageId: MessageId }).annotate({ identifier: "MessageRequest" })

export const PushEnvironment = Schema.Literals(["production", "sandbox", "simulator"]).annotate({
  identifier: "PushEnvironment"
})

const PushToken = Text.check(Schema.isPattern(/^[0-9a-f]{16,200}$/))

export const DeviceRegistration = Schema.Struct({
  deviceId: DeviceId,
  token: PushToken,
  environment: PushEnvironment,
  bundleId: NonEmptyText
}).annotate({ identifier: "DeviceRegistration" })

export const ThreadsRequest = Schema.Struct({ conversationId: ConversationId }).annotate({
  identifier: "ThreadsRequest"
})

export const ActivityStartToken = Schema.Struct({ deviceId: DeviceId, token: PushToken }).annotate({
  identifier: "ActivityStartToken"
})

export const ActivityUpdateToken = Schema.Struct({
  deviceId: DeviceId,
  activityId: ActivityId,
  token: PushToken
}).annotate({ identifier: "ActivityUpdateToken" })

export const LocalEndReason = Activity.EndReason

export const ActivitiesRequest = Schema.Struct({ deviceId: DeviceId }).annotate({ identifier: "ActivitiesRequest" })

export const ActivityEndedLocally = Schema.Struct({
  idempotencyKey: IdempotencyKey,
  activityId: ActivityId,
  reason: LocalEndReason,
  state: Activity.State,
  endedAt: EpochMillis
}).annotate({ identifier: "ActivityEndedLocally" })

export const ActivityEndAccepted = Schema.Struct({ status: Acceptance }).annotate({
  identifier: "ActivityEndAccepted"
})

export class PhoneRpcs extends RpcGroup.make(
  Rpc.make("Subscribe", {
    payload: SubscribeRequest,
    success: ConversationEvent,
    error: ConversationNotFound,
    stream: true
  }),
  Rpc.make("SendTurn", { payload: NewTurn, success: TurnAccepted, error: ConversationNotFound }),
  Rpc.make("SendReply", {
    payload: Reply,
    success: ReplyAccepted,
    error: Schema.Union([ConversationNotFound, MessageNotFound])
  }),
  Rpc.make("DecideToolCall", {
    payload: ToolDecision,
    success: DecisionAccepted,
    error: Schema.Union([ConversationNotFound, MessageNotFound, ToolCallNotFound])
  }),
  Rpc.make("CreateThread", { payload: NewThread, success: ThreadAccepted, error: ConversationNotFound }),
  Rpc.make("GetMessage", { payload: MessageRequest, success: AgentMessage, error: MessageNotFound }),
  Rpc.make("RegisterDevice", { payload: DeviceRegistration }),
  Rpc.make("ListConversations", { success: Schema.Array(Conversation) }),
  Rpc.make("ListThreads", { payload: ThreadsRequest, success: Schema.Array(Thread), error: ConversationNotFound }),
  Rpc.make("SubscribeActivities", { payload: ActivitiesRequest, success: Activity.FeedEvent, stream: true }),
  Rpc.make("RegisterActivityStartToken", { payload: ActivityStartToken }),
  Rpc.make("RegisterActivityUpdateToken", { payload: ActivityUpdateToken, error: Activity.ActivityNotFound }),
  Rpc.make("ReportActivityEnded", {
    payload: ActivityEndedLocally,
    success: ActivityEndAccepted,
    error: Activity.ActivityNotFound
  })
) {}
