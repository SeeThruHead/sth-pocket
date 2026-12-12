import { Schema } from "effect"
import { NonEmptyText } from "./Text.ts"

export const ConversationId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("ConversationId"),
  Schema.annotate({ identifier: "ConversationId" })
)
export type ConversationId = typeof ConversationId.Type

export const ThreadId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("ThreadId"),
  Schema.annotate({ identifier: "ThreadId" })
)
export type ThreadId = typeof ThreadId.Type

export const TurnId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("TurnId"),
  Schema.annotate({ identifier: "TurnId" })
)
export type TurnId = typeof TurnId.Type

export const MessageId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("MessageId"),
  Schema.annotate({ identifier: "MessageId" })
)
export type MessageId = typeof MessageId.Type

export const ViewId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("ViewId"),
  Schema.annotate({ identifier: "ViewId" })
)
export type ViewId = typeof ViewId.Type

export const DeviceId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("DeviceId"),
  Schema.annotate({ identifier: "DeviceId" })
)
export type DeviceId = typeof DeviceId.Type

export const DeliveryId = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("DeliveryId"),
  Schema.annotate({ identifier: "DeliveryId" })
)
export type DeliveryId = typeof DeliveryId.Type

export const IdempotencyKey = Schema.String.check(Schema.isUUID()).pipe(
  Schema.brand("IdempotencyKey"),
  Schema.annotate({ identifier: "IdempotencyKey" })
)
export type IdempotencyKey = typeof IdempotencyKey.Type

export const NodeId = NonEmptyText.check(Schema.isMaxLength(64)).pipe(
  Schema.brand("NodeId"),
  Schema.annotate({ identifier: "NodeId" })
)
export type NodeId = typeof NodeId.Type

export const ToolCallId = NonEmptyText.check(Schema.isMaxLength(128)).pipe(
  Schema.brand("ToolCallId"),
  Schema.annotate({ identifier: "ToolCallId" })
)
export type ToolCallId = typeof ToolCallId.Type

export const AgentId = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,63}$/)).pipe(
  Schema.brand("AgentId"),
  Schema.annotate({ identifier: "AgentId" })
)
export type AgentId = typeof AgentId.Type

export const Url = Schema.String.check(Schema.isPattern(/^[A-Za-z][A-Za-z0-9+.-]*:[^\s]+$/), Schema.isMaxLength(2048)).pipe(
  Schema.brand("Url"),
  Schema.annotate({ identifier: "Url" })
)
export type Url = typeof Url.Type

export const EpochMillis = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(
  Schema.brand("EpochMillis"),
  Schema.annotate({ identifier: "EpochMillis" })
)
export type EpochMillis = typeof EpochMillis.Type

export const Revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(
  Schema.brand("Revision"),
  Schema.annotate({ identifier: "Revision" })
)
export type Revision = typeof Revision.Type

export const ActivityId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)).pipe(
  Schema.brand("ActivityId"),
  Schema.annotate({ identifier: "ActivityId" })
)
export type ActivityId = typeof ActivityId.Type

export const MapSnapshotRef = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)).pipe(
  Schema.brand("MapSnapshotRef"),
  Schema.annotate({ identifier: "MapSnapshotRef" })
)
export type MapSnapshotRef = typeof MapSnapshotRef.Type

export const EpochSeconds = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).pipe(
  Schema.brand("EpochSeconds"),
  Schema.annotate({ identifier: "EpochSeconds" })
)
export type EpochSeconds = typeof EpochSeconds.Type
