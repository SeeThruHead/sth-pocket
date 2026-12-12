import { Schema } from "effect"
import * as Activity from "./Activity.ts"
import { Acceptance } from "./Conversation.ts"
import { ActivityId, ConversationId, IdempotencyKey, MessageId, ThreadId, Url } from "./Ids.ts"
import { Interruption } from "./Push.ts"
import { NonEmptyText, Text } from "./Text.ts"
import { View } from "./ViewTree.ts"

export const Notify = Schema.Struct({
  title: NonEmptyText,
  body: Text,
  view: Schema.optionalKey(View),
  priority: Schema.optionalKey(Interruption),
  replyable: Schema.optionalKey(Schema.Boolean),
  replyTo: Schema.optionalKey(Url),
  conversationId: Schema.optionalKey(ConversationId),
  threadId: Schema.optionalKey(ThreadId)
}).annotate({ identifier: "PushNotify" })
export type Notify = typeof Notify.Type

export const NotifyBody = Schema.Struct({
  _tag: Schema.tagDefaultOmit("notify"),
  key: IdempotencyKey,
  notify: Notify
}).annotate({ identifier: "PushNotifyBody" })
export type NotifyBody = typeof NotifyBody.Type

export const ActivityBody = Schema.Struct({
  _tag: Schema.tagDefaultOmit("activity"),
  key: IdempotencyKey,
  activity: Activity.Change
}).annotate({ identifier: "PushActivityBody" })
export type ActivityBody = typeof ActivityBody.Type

export const Body = Schema.Union([NotifyBody, ActivityBody]).annotate({ identifier: "PushBody" })
export type Body = typeof Body.Type

export const NotifyAccepted = Schema.Struct({
  _tag: Schema.tagDefaultOmit("notified"),
  messageId: MessageId,
  conversationId: ConversationId,
  status: Acceptance
}).annotate({ identifier: "PushNotifyAccepted" })
export type NotifyAccepted = typeof NotifyAccepted.Type

export const ActivityAccepted = Schema.Struct({
  _tag: Schema.tagDefaultOmit("activity"),
  id: ActivityId,
  status: Acceptance
}).annotate({ identifier: "PushActivityAccepted" })
export type ActivityAccepted = typeof ActivityAccepted.Type

export const Accepted = Schema.Union([NotifyAccepted, ActivityAccepted]).annotate({ identifier: "PushAccepted" })
export type Accepted = typeof Accepted.Type
