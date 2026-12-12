import { describe, expect, it } from "@effect/vitest"
import { Option, Schema } from "effect"
import { ConversationId, MessageId, NodeId } from "../src/Ids.ts"
import * as Push from "../src/Push.ts"
import * as ViewTree from "../src/ViewTree.ts"
import { thorough } from "./support/Runs.ts"
import { viewOf, views } from "./support/Views.ts"

const conversationId = ConversationId.make("2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b10")

const messageId = MessageId.make("8e3b5c21-1f0a-4d7e-a2c9-3b4d5e6f7a80")

const markdown = (text: string, index: number): ViewTree.Node =>
  ViewTree.MarkdownNode.make({ id: NodeId.make(`m${index}`), fallback: text, markdown: text })

const stackOf = (children: ReadonlyArray<ViewTree.Node>): ViewTree.View =>
  viewOf(
    ViewTree.StackNode.make({
      id: NodeId.make("root"),
      fallback: "",
      axis: "vertical",
      spacing: 8,
      children
    })
  )

describe("Push", () => {
  it.prop(
    "payloads are always under 4096 bytes",
    {
      title: Schema.String,
      body: Schema.String,
      view: views,
      conversationId: ConversationId,
      messageId: MessageId,
      interruption: Push.Interruption,
      sound: Schema.Boolean
    },
    (content) => {
      const payload = Push.build(content)

      expect(Push.byteLength(payload)).toBeLessThan(Push.apnsLimit)
      expect(Schema.is(Push.PushPayload)(payload)).toBe(true)
    },
    thorough
  )

  it("keeps long titles and bodies under the limit", () => {
    const payload = Push.build({
      title: "\"\u0001🍝".repeat(5_000),
      body: "\\\u0000ü".repeat(20_000),
      conversationId,
      messageId,
      interruption: "active",
      sound: true
    })

    expect(Push.byteLength(payload)).toBeLessThan(Push.apnsLimit)
    expect(payload.aps.alert.title.endsWith("…")).toBe(true)
  })

  it("inlines a small view", () => {
    const payload = Push.build({
      title: "Deploy",
      body: "Needs approval",
      conversationId,
      messageId,
      view: stackOf([markdown("**sth-pocket** is ready to deploy", 0)]),
      interruption: "time-sensitive",
      sound: false
    })

    expect(Option.isSome(Option.fromUndefinedOr(payload.pocket.inline))).toBe(true)
  })

  it("drops the inline view when it would not fit", () => {
    const payload = Push.build({
      title: "Places",
      body: "Twelve places near the Pantheon",
      conversationId,
      messageId,
      view: stackOf(Array.from({ length: 40 }, (_, index) => markdown("x".repeat(400), index))),
      interruption: "passive",
      sound: false
    })

    expect(payload.pocket.inline).toBeUndefined()
    expect(Push.byteLength(payload)).toBeLessThan(Push.apnsLimit)
  })
})
