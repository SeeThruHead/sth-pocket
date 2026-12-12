import { Command, UiSchema } from "@effect/ui"
import { Effect, Schema } from "effect"
import { Bridge, ReplyBody } from "./Bridge.ts"

export const Tone = Schema.Literals(["amber", "green", "red", "blue", "gray", "purple"])

export const AgentMessage = Schema.Struct({
  id: Schema.String,
  agent: Schema.String,
  title: Schema.String,
  status: Schema.Struct({ label: Schema.String, tone: Tone }),
  markdown: Schema.String,
  facts: Schema.Array(Schema.Struct({ key: Schema.String, value: Schema.String })),
  imageUrl: Schema.String
})
export type AgentMessage = typeof AgentMessage.Type

export const DeployProps = Schema.Struct({
  message: AgentMessage,
  restored: Schema.optionalKey(Schema.Unknown)
})
export type DeployProps = typeof DeployProps.Type

export const ReplyState = Schema.Literals(["sending", "sent", "failed"])

export const SentReply = Schema.Struct({
  idempotencyKey: Schema.String,
  label: Schema.String,
  state: ReplyState
})
export type SentReply = typeof SentReply.Type

export const DeployMessage = UiSchema.TaggedEnum({
  PressedAction: { action: Schema.String },
  ChangedDraft: { value: Schema.String },
  SubmittedDraft: {},
  PressedHold: {},
  CancelledHold: {},
  FinishedReply: { idempotencyKey: Schema.String, ok: Schema.Boolean }
})

type ReplyArgs = typeof ReplyBody.Type

export class SendReply extends Command.Service<SendReply>()("pocket/SendReply", {
  args: ReplyBody.fields,
  success: DeployMessage
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function*() {
      const bridge = yield* Bridge
      return (reply: ReplyArgs) =>
        bridge.reply(reply).pipe(
          Effect.map((status) => DeployMessage.FinishedReply({ idempotencyKey: reply.idempotencyKey, ok: status < 300 })),
          Effect.catch(() => Effect.succeed(DeployMessage.FinishedReply({ idempotencyKey: reply.idempotencyKey, ok: false })))
        )
    })
  )
}

export const idempotencyKeyFor = (messageId: string, sequence: number): string => `${messageId}:reply:${sequence}`

export type ReplyIntent = { readonly label: string; readonly action?: string; readonly text?: string }

export type Outbox = {
  readonly draft: string
  readonly sequence: number
  readonly sent: ReadonlyArray<SentReply>
}

export const planReply = <M extends Outbox>(options: {
  readonly model: M
  readonly messageId: string
  readonly intent: ReplyIntent
}) => {
  const { model, messageId, intent } = options
  const idempotencyKey = idempotencyKeyFor(messageId, model.sequence)
  return {
    model: {
      ...model,
      draft: intent.text === undefined ? model.draft : "",
      sequence: model.sequence + 1,
      sent: [...model.sent, { idempotencyKey, label: intent.label, state: "sending" as const }]
    },
    command: SendReply.make({
      messageId,
      idempotencyKey,
      ...(intent.action === undefined ? {} : { action: intent.action }),
      ...(intent.text === undefined ? {} : { text: intent.text })
    })
  }
}

export const withReplyState = (idempotencyKey: string, ok: boolean) => (sent: ReadonlyArray<SentReply>) =>
  sent.map((reply) => (reply.idempotencyKey === idempotencyKey ? { ...reply, state: ok ? "sent" as const : "failed" as const } : reply))

const stateMarks: Record<typeof ReplyState.Type, string> = { sending: "…", sent: "✓", failed: "✗" }

export const replyLine = (reply: SentReply): string => `${stateMarks[reply.state]} ${reply.label}`
