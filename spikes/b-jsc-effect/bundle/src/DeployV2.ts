import { Component } from "@effect/ui"
import { Effect, Option, Schema } from "effect"
import { DeployMessage, DeployProps, planReply, replyLine, SendReply, SentReply, withReplyState } from "./Deploy.ts"
import * as Pocket from "./Pocket.ts"

export const DeployModel = Schema.Struct({
  draft: Schema.String,
  sequence: Schema.Number,
  sent: Schema.Array(SentReply),
  askingReason: Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(false)))
})
export type DeployModel = typeof DeployModel.Type

const fresh: DeployModel = { draft: "", sequence: 0, sent: [], askingReason: false }

const restore = (restored: unknown): DeployModel =>
  Option.getOrElse(Schema.decodeUnknownOption(DeployModel)(restored), () => fresh)

const toneShift: Record<Pocket.Tone, Pocket.Tone> = {
  amber: "purple",
  green: "green",
  red: "red",
  blue: "blue",
  gray: "gray",
  purple: "amber"
}

const Definition = Pocket.component({
  name: "Deploy",
  props: DeployProps,
  model: DeployModel,
  message: DeployMessage
})

const actions = Definition.fragment((h) =>
  h.vstack.spacing(8).children(
    h.hstack.spacing(10).children(
      h.button.role("primary").on("press", DeployMessage.PressedAction({ action: "approve" })).children("Approve"),
      h.button.role("secondary").on("press", DeployMessage.PressedHold()).children("Hold")
    ),
    h.button.role("primary").on("press", DeployMessage.PressedAction({ action: "approve-and-watch" })).children(
      "Approve and watch"
    )
  )
)

const replyField = Definition.fragment((h, model: DeployModel) =>
  model.askingReason
    ? h.vstack.spacing(8).children(
      h.text.font("headline").children("Why hold?"),
      h.hstack.spacing(8).children(
        h.field.value(model.draft).placeholder("A reason for homelab")
          .on("input", ({ value }) => DeployMessage.ChangedDraft({ value }))
          .on("submit", () => DeployMessage.SubmittedDraft()),
        h.button.role("destructive").on("press", DeployMessage.SubmittedDraft()).children("Hold"),
        h.button.role("secondary").on("press", DeployMessage.CancelledHold()).children("Cancel")
      )
    )
    : h.hstack.spacing(8).children(
      h.field.value(model.draft).placeholder("Reply to homelab")
        .on("input", ({ value }) => DeployMessage.ChangedDraft({ value }))
        .on("submit", () => DeployMessage.SubmittedDraft()),
      h.button.role("primary").on("press", DeployMessage.SubmittedDraft()).children("Send")
    )
)

const submitDraft = (model: DeployModel, messageId: string) => {
  if (model.askingReason) {
    return planReply({
      model: { ...model, askingReason: false },
      messageId,
      intent: { label: `hold: “${model.draft}”`, action: "hold", text: model.draft }
    })
  }
  return planReply({ model, messageId, intent: { label: `“${model.draft}”`, text: model.draft } })
}

export const Deploy = Definition.make({
  init: ($) => $.set(restore($.props.restored)),
  update: {
    PressedAction: ($, { action }) => {
      const reply = planReply({ model: $.model, messageId: $.props.message.id, intent: { label: action, action } })
      return $.set(reply.model).run(reply.command)
    },
    PressedHold: ($) => $.evolve({ askingReason: true }),
    CancelledHold: ($) => $.evolve({ askingReason: false, draft: "" }),
    ChangedDraft: ($, { value }) => $.evolve({ draft: value }),
    SubmittedDraft: ($) => {
      if ($.model.draft.trim() === "") return $.model
      const reply = submitDraft($.model, $.props.message.id)
      return $.set(reply.model).run(reply.command)
    },
    FinishedReply: ($, { idempotencyKey, ok }) => $.evolve({ sent: withReplyState(idempotencyKey, ok) })
  },
  view: (h, model) => {
    const message = h.props.message
    return h.vstack.spacing(14).children(
      h.hstack.spacing(8).children(
        h.text.font("headline").children(message.agent),
        h.chip.tone(toneShift[message.status.tone]).children(message.status.label)
      ),
      h.text.font("title").children(message.title),
      h.markdown(message.markdown),
      actions(h),
      h.keyvalue.rows(message.facts),
      h.image.src(message.imageUrl),
      replyField(h, model),
      ...model.sent.map((reply) => h.text.key(reply.idempotencyKey).font("caption").children(replyLine(reply))),
      h.text.font("caption").children("bundle v2")
    )
  }
})

export const DeployLive = Deploy.pipe(Component.provide(SendReply.layer))
