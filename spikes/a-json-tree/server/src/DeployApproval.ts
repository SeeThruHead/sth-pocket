import { Schema } from "effect"
import * as Pocket from "./Pocket.ts"
import * as ViewTree from "./ViewTree.ts"

export const DeployProps = Schema.Struct({
  messageId: Schema.String,
  imageUrl: Schema.String,
  decision: Schema.NullOr(Schema.String)
})
export type DeployProps = typeof DeployProps.Type

const explanation =
  "Ships the **AV1 film-grain** fix and the new `--probe-only` flag. " +
  "STHBAZZ restarts the encode worker; the queue drains first, so nothing in flight is lost."

const header = (h: Pocket.H<"Refreshed">, props: DeployProps, waitingTint: "amber" | "blue") =>
  h.stack.set({ axis: "horizontal", spacing: 8 }).children(
    h.text.set({ text: "homelab", style: "headline" }),
    h.spacer,
    props.decision === null
      ? h.chip.set({ label: "waiting on you", tint: waitingTint })
      : h.chip.set({ label: props.decision, tint: "green" })
  )

const facts = (h: Pocket.H<"Refreshed">) =>
  h.keyvalue.set({
    rows: [
      { key: "Version", value: "2.2 → 2.3" },
      { key: "Commits", value: "3" },
      { key: "Tests", value: "green" }
    ]
  })

const graph = (h: Pocket.H<"Refreshed">, props: DeployProps) =>
  h.image.set({ url: props.imageUrl, alt: "Encode throughput, last 24h", height: 140 })

const replyField = (h: Pocket.H<"Refreshed">) =>
  h.textfield.set({
    id: "reply",
    placeholder: "Reply to homelab",
    submitLabel: "Send",
    action: ViewTree.Reply.make({ value: "text", field: "reply" })
  })

const approve = (h: Pocket.H<"Refreshed">) =>
  h.button.set({ label: "Approve", role: "primary", action: ViewTree.Reply.make({ value: "approve" }) })

export const DeployApprovalV1 = Pocket.component({
  name: "DeployApproval",
  props: DeployProps,
  model: Schema.Struct({}),
  message: Schema.Literal("Refreshed")
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.stack.set({ axis: "vertical", spacing: 12 }).children(
      header(h, h.props, "amber"),
      h.text.set({ text: "Deploy sth-encode 2.3 to STHBAZZ?", style: "title" }),
      h.markdown.set({ markdown: explanation }),
      facts(h),
      graph(h, h.props),
      h.stack.set({ axis: "horizontal", spacing: 8 }).children(
        approve(h),
        h.button.set({ label: "Hold", role: "secondary", action: ViewTree.Reply.make({ value: "hold" }) })
      ),
      replyField(h)
    )
})

export const DeployApprovalV2 = Pocket.component({
  name: "DeployApproval",
  props: DeployProps,
  model: Schema.Struct({}),
  message: Schema.Literal("Refreshed")
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.stack.set({ axis: "vertical", spacing: 12 }).children(
      header(h, h.props, "blue"),
      h.text.set({ text: "Deploy sth-encode 2.3 to STHBAZZ?", style: "title" }),
      h.markdown.set({ markdown: explanation }),
      h.stack.set({ axis: "vertical", spacing: 8 }).children(
        h.stack.set({ axis: "horizontal", spacing: 8 }).children(
          approve(h),
          h.button.set({
            label: "Hold",
            role: "secondary",
            action: ViewTree.SetLocal.make({ key: "askReason", value: "yes" })
          })
        ),
        h.button.set({
          label: "Approve and watch",
          role: "secondary",
          action: ViewTree.Reply.make({ value: "approve-and-watch" })
        }),
        h.stack.set({ axis: "vertical", spacing: 6, visibleWhen: { key: "askReason", equals: "yes" } }).children(
          h.text.set({ text: "Why hold?", style: "caption", tint: "red" }),
          h.textfield.set({
            id: "reason",
            placeholder: "Reason for holding",
            submitLabel: "Hold",
            action: ViewTree.Reply.make({ value: "hold", field: "reason" })
          })
        )
      ),
      h.divider,
      facts(h),
      graph(h, h.props),
      h.web.set({
        height: 64,
        html:
          "<div style=\"font:15px -apple-system;display:flex;gap:6px;align-items:end;height:48px\">" +
          [12, 20, 34, 28, 40, 44, 38].map((v) => `<div style="width:14px;height:${v}px;background:#4a8"></div>`).join("") +
          "<span style=\"margin-left:8px;color:#666\">queue depth (web island)</span></div>"
      }),
      replyField(h)
    )
})

export const versions = { 1: DeployApprovalV1, 2: DeployApprovalV2 } as const
export type Version = keyof typeof versions
