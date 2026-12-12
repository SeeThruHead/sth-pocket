import { Component } from "@effect/ui"
import { Option, Schema } from "effect"
import { DeployMessage, DeployProps, planReply, replyLine, SendReply, SentReply, withReplyState } from "./Deploy.ts"
import * as Pocket from "./Pocket.ts"

export const DeployModel = Schema.Struct({
  draft: Schema.String,
  sequence: Schema.Number,
  sent: Schema.Array(SentReply)
})
export type DeployModel = typeof DeployModel.Type

const fresh: DeployModel = { draft: "", sequence: 0, sent: [] }

const restore = (restored: unknown): DeployModel =>
  Option.getOrElse(Schema.decodeUnknownOption(DeployModel)(restored), () => fresh)

export const Deploy = Pocket.component({
  name: "Deploy",
  props: DeployProps,
  model: DeployModel,
  message: DeployMessage
}).make({
  init: ($) => $.set(restore($.props.restored)),
  update: {
    PressedAction: ($, { action }) => {
      const reply = planReply({ model: $.model, messageId: $.props.message.id, intent: { label: action, action } })
      return $.set(reply.model).run(reply.command)
    },
    PressedHold: ($) => {
      const reply = planReply({ model: $.model, messageId: $.props.message.id, intent: { label: "hold", action: "hold" } })
      return $.set(reply.model).run(reply.command)
    },
    CancelledHold: ($) => $.model,
    ChangedDraft: ($, { value }) => $.evolve({ draft: value }),
    SubmittedDraft: ($) => {
      if ($.model.draft.trim() === "") return $.model
      const intent = { label: `“${$.model.draft}”`, text: $.model.draft }
      const reply = planReply({ model: $.model, messageId: $.props.message.id, intent })
      return $.set(reply.model).run(reply.command)
    },
    FinishedReply: ($, { idempotencyKey, ok }) => $.evolve({ sent: withReplyState(idempotencyKey, ok) })
  },
  view: (h, model) => {
    const message = h.props.message
    return h.vstack.spacing(14).children(
      h.hstack.spacing(8).children(
        h.text.font("headline").children(message.agent),
        h.chip.tone(message.status.tone).children(message.status.label)
      ),
      h.text.font("title").children(message.title),
      h.markdown(message.markdown),
      h.keyvalue.rows(message.facts),
      h.image.src(message.imageUrl),
      h.hstack.spacing(10).children(
        h.button.role("primary").on("press", DeployMessage.PressedAction({ action: "approve" })).children("Approve"),
        h.button.role("secondary").on("press", DeployMessage.PressedHold()).children("Hold")
      ),
      h.hstack.spacing(8).children(
        h.field.value(model.draft).placeholder("Reply to homelab")
          .on("input", ({ value }) => DeployMessage.ChangedDraft({ value }))
          .on("submit", () => DeployMessage.SubmittedDraft()),
        h.button.role("primary").on("press", DeployMessage.SubmittedDraft()).children("Send")
      ),
      ...model.sent.map((reply) => h.text.key(reply.idempotencyKey).font("caption").children(replyLine(reply))),
      h.text.font("caption").children("bundle v1")
    )
  }
})

export const DeployLive = Deploy.pipe(Component.provide(SendReply.layer))
