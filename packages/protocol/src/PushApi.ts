import { Schema } from "effect"
import * as Activity from "./Activity.ts"
import { ConversationId, IdempotencyKey, ThreadId } from "./Ids.ts"
import { Interruption } from "./Push.ts"
import { NonEmptyText, Text } from "./Text.ts"
import { View } from "./ViewTree.ts"

export const Notify = Schema.Struct({
  title: NonEmptyText,
  body: Text,
  view: Schema.optionalKey(View),
  priority: Schema.optionalKey(Interruption),
  replyable: Schema.optionalKey(Schema.Boolean),
  conversationId: Schema.optionalKey(ConversationId),
  threadId: Schema.optionalKey(ThreadId)
}).annotate({ identifier: "PushNotify" })
export type Notify = typeof Notify.Type

export const NotifyBody = Schema.Struct({
  _tag: Schema.tagDefaultOmit("notify"),
  key: IdempotencyKey,
  notify: Notify
}).annotate({ identifier: "PushNotifyBody" })

export const ActivityBody = Schema.Struct({
  _tag: Schema.tagDefaultOmit("activity"),
  key: IdempotencyKey,
  activity: Activity.Change
}).annotate({ identifier: "PushActivityBody" })

export const Body = Schema.Union([NotifyBody, ActivityBody]).annotate({ identifier: "PushBody" })
export type Body = typeof Body.Type
