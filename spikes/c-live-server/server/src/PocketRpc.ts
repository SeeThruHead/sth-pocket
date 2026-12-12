import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Frame } from "./UiTree.ts"

export const ViewAddress = Schema.Struct({
  sessionId: Schema.String,
  messageId: Schema.String
})
export type ViewAddress = typeof ViewAddress.Type

export const UiEvent = Schema.Struct({
  sessionId: Schema.String,
  messageId: Schema.String,
  key: Schema.String,
  nodeId: Schema.String,
  event: Schema.String,
  payload: Schema.Struct({ value: Schema.optional(Schema.String) }),
  queuedMs: Schema.Number
})
export type UiEvent = typeof UiEvent.Type

export const EventOutcome = Schema.Struct({
  status: Schema.Literals(["accepted", "duplicate", "unhandled"])
})
export type EventOutcome = typeof EventOutcome.Type

export const ClientSample = Schema.Struct({
  kind: Schema.String,
  ms: Schema.Number,
  network: Schema.String,
  detail: Schema.optional(Schema.String)
})

export class PocketRpc extends RpcGroup.make(
  Rpc.make("OpenView", { payload: ViewAddress, success: Frame, stream: true }),
  Rpc.make("SendEvent", { payload: UiEvent, success: EventOutcome }),
  Rpc.make("ReportSamples", { payload: { samples: Schema.Array(ClientSample) } })
) {}
