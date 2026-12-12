import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  Acceptance,
  Conversation,
  ConversationEvent,
  ConversationNotFound,
  MessageNotFound,
  NewTurn,
  Reply,
  Thread
} from "./Conversation.ts"
import { ConversationId, DeviceId, Revision, TurnId } from "./Ids.ts"
import { NonEmptyText, Text } from "./Text.ts"

export const SubscribeRequest = Schema.Struct({
  conversationId: ConversationId,
  sinceRevision: Schema.optionalKey(Revision)
}).annotate({ identifier: "SubscribeRequest" })

export const TurnAccepted = Schema.Struct({ turnId: TurnId, status: Acceptance }).annotate({
  identifier: "TurnAccepted"
})

export const ReplyAccepted = Schema.Struct({ status: Acceptance }).annotate({ identifier: "ReplyAccepted" })

export const PushEnvironment = Schema.Literals(["production", "sandbox", "simulator"]).annotate({
  identifier: "PushEnvironment"
})

export const DeviceRegistration = Schema.Struct({
  deviceId: DeviceId,
  token: Text.check(Schema.isPattern(/^[0-9a-f]{16,200}$/)),
  environment: PushEnvironment,
  bundleId: NonEmptyText
}).annotate({ identifier: "DeviceRegistration" })

export const ThreadsRequest = Schema.Struct({ conversationId: ConversationId }).annotate({
  identifier: "ThreadsRequest"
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
  Rpc.make("RegisterDevice", { payload: DeviceRegistration }),
  Rpc.make("ListConversations", { success: Schema.Array(Conversation) }),
  Rpc.make("ListThreads", { payload: ThreadsRequest, success: Schema.Array(Thread), error: ConversationNotFound })
) {}
