import { Component, UiSchema } from "@effect/ui"
import type { View } from "@effect/ui"
import { Option, Schema } from "effect"

export const Layout = Schema.Literals([1, 2])
export type Layout = typeof Layout.Type

const Decision = Schema.Literals(["waiting", "approved", "approvedWatching", "held"])
type Decision = typeof Decision.Type

export const DeployApprovalMessage = UiSchema.TaggedEnum({
  ClickedApprove: {},
  ClickedApproveAndWatch: {},
  ClickedHold: {},
  UpdatedDraft: { value: Schema.String },
  ClickedSend: {},
  DeployedLayout: { layout: Layout }
})
type DeployApprovalMessage = typeof DeployApprovalMessage.Type

const DeployApprovalModel = Schema.Struct({
  decision: Decision,
  draft: Schema.String,
  replies: Schema.Array(Schema.String),
  askingReason: Schema.Boolean,
  layout: Layout
})
type DeployApprovalModel = typeof DeployApprovalModel.Type

const DeployApprovalProps = Schema.Struct({ messageId: Schema.String, layout: Layout })

const ValuePayload = Schema.Struct({ value: Schema.String })

const fromValue = (payload: unknown): DeployApprovalMessage | undefined =>
  Schema.decodeUnknownOption(ValuePayload)(payload).pipe(
    Option.map(({ value }) => DeployApprovalMessage.UpdatedDraft({ value })),
    Option.getOrUndefined
  )

const chips: Record<Layout, Record<Decision, { readonly label: string; readonly tone: string }>> = {
  1: {
    waiting: { label: "waiting on you", tone: "amber" },
    approved: { label: "approved", tone: "green" },
    approvedWatching: { label: "approved, watching", tone: "green" },
    held: { label: "held", tone: "gray" }
  },
  2: {
    waiting: { label: "waiting on you", tone: "purple" },
    approved: { label: "approved", tone: "green" },
    approvedWatching: { label: "approved, watching", tone: "teal" },
    held: { label: "held", tone: "red" }
  }
}

const explanation = [
  "sth-encode **2.3** moves the AV1 preset to `p6` and retries a stalled segment once before failing the job.",
  "STHBAZZ will drain its queue first, so nothing in flight is lost."
].join(" ")

const facts = [
  { key: "Version", value: "2.2 → 2.3" },
  { key: "Commits", value: "3" },
  { key: "Tests", value: "green" },
  { key: "Target", value: "STHBAZZ" }
]

const DeployApprovalDef = Component.define({
  name: "DeployApproval",
  props: DeployApprovalProps,
  model: DeployApprovalModel,
  message: DeployApprovalMessage
})

type H = View.WithTags<DeployApprovalMessage, unknown, never>

const sendReply = (model: DeployApprovalModel): DeployApprovalModel =>
  model.draft.trim() === ""
    ? model
    : {
      ...model,
      replies: [...model.replies, model.askingReason ? `Held: ${model.draft}` : model.draft],
      decision: model.askingReason ? "held" : model.decision,
      askingReason: false,
      draft: ""
    }

const holdFor = (model: DeployApprovalModel): DeployApprovalModel =>
  model.layout === 2 ? { ...model, askingReason: true } : { ...model, decision: "held" }

const Header = (h: H, model: DeployApprovalModel) => {
  const chip = chips[model.layout][model.decision]
  return h.el("stack").key("header").prop("axis", "horizontal").children(
    h.el("text").prop("style", "headline").children("homelab"),
    h.el("chip").attr("nid", "status").prop("tone", chip.tone).children(chip.label)
  )
}

const Actions = (h: H, model: DeployApprovalModel) =>
  h.el("stack").key("actions").prop("axis", "horizontal").children(
    h.el("button").key("approve").attr("nid", "approve").prop("role", "primary").prop("pendingLabel", "Approving…")
      .on("tap", DeployApprovalMessage.ClickedApprove()).children("Approve"),
    model.layout === 2 &&
      h.el("button").key("approveWatch").attr("nid", "approveWatch").prop("role", "secondary").prop("pendingLabel", "Approving…")
        .on("tap", DeployApprovalMessage.ClickedApproveAndWatch()).children("Approve and watch"),
    h.el("button").key("hold").attr("nid", "hold").prop("role", "secondary").prop("pendingLabel", "Holding…")
      .on("tap", DeployApprovalMessage.ClickedHold()).children("Hold")
  )

const Facts = (h: H) => h.el("keyvalue").key("facts").prop("items", facts)

const Reply = (h: H, model: DeployApprovalModel) =>
  h.el("stack").key("reply").prop("axis", "horizontal").children(
    h.el("field").attr("nid", "reply").prop("value", model.draft)
      .prop("placeholder", model.askingReason ? "Why hold?" : "Reply to homelab")
      .on("input", fromValue),
    h.el("button").attr("nid", "send").prop("role", "primary").prop("pendingLabel", "Sending…")
      .on("tap", DeployApprovalMessage.ClickedSend())
      .children(model.askingReason ? "Hold with reason" : "Send")
  )

const Replies = (h: H, model: DeployApprovalModel) =>
  h.el("stack").key("replies").prop("axis", "vertical").children(
    ...model.replies.map((reply, index) =>
      h.el("text").key(`reply-${index}`).prop("style", "caption").children(`You: ${reply}`)
    )
  )

const Body = (h: H, model: DeployApprovalModel) =>
  model.layout === 1
    ? [Facts(h), h.el("image").key("image").prop("src", "/deploy.png").prop("aspect", 2), Actions(h, model)]
    : [Actions(h, model), Facts(h), h.el("image").key("image").prop("src", "/deploy.png").prop("aspect", 2)]

export const DeployApproval = DeployApprovalDef.make({
  init: ($) => ({ decision: "waiting", draft: "", replies: [], askingReason: false, layout: $.props.layout }),
  update: {
    ClickedApprove: ($) => ({ ...$.model, decision: "approved" as const, askingReason: false }),
    ClickedApproveAndWatch: ($) => ({ ...$.model, decision: "approvedWatching" as const, askingReason: false }),
    ClickedHold: ($) => holdFor($.model),
    UpdatedDraft: ($, { value }) => ({ ...$.model, draft: value }),
    ClickedSend: ($) => sendReply($.model),
    DeployedLayout: ($, { layout }) => ({ ...$.model, layout })
  },
  view: (h, model) =>
    h.el("stack").prop("axis", "vertical").children(
      Header(h, model),
      h.el("text").key("title").prop("style", "title").children("Deploy sth-encode 2.3 to STHBAZZ?"),
      h.el("markdown").key("why").children(explanation),
      ...Body(h, model),
      Reply(h, model),
      Replies(h, model)
    )
})
