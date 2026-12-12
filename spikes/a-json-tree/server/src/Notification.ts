import { Match, Option, Schema } from "effect"
import * as ViewTree from "./ViewTree.ts"

export const apnsLimit = 4096

export const category = "POCKET_DECISION"

const markdownLimit = 240

const byteLength = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

const shortened = (markdown: string) =>
  markdown.length > markdownLimit ? `${markdown.slice(0, markdownLimit - 1)}…` : markdown

const inlineNode = (node: ViewTree.Node): Option.Option<ViewTree.Node> =>
  Match.valueTags(node, {
    stack: (stack) => {
      const children = stack.children.flatMap((child) => Option.toArray(inlineNode(child)))
      return children.length === 0 ? Option.none() : Option.some({ ...stack, children })
    },
    text: Option.some,
    chip: Option.some,
    keyvalue: Option.some,
    divider: Option.some,
    spacer: Option.some,
    markdown: (markdown) => Option.some({ ...markdown, markdown: shortened(markdown.markdown) }),
    image: () => Option.none(),
    button: () => Option.none(),
    textfield: () => Option.none(),
    web: () => Option.none(),
    placeCard: () => Option.none(),
    map: () => Option.none(),
    placeList: () => Option.none(),
    followUps: () => Option.none()
  })

export const ApnsPayload = Schema.Struct({
  aps: Schema.Struct({
    alert: Schema.Struct({ title: Schema.String, body: Schema.String }),
    category: Schema.String,
    "mutable-content": Schema.Literal(1),
    "thread-id": Schema.String,
    sound: Schema.String
  }),
  pocket: Schema.Struct({
    v: Schema.Literal(ViewTree.schemaVersion),
    messageId: Schema.String,
    revision: Schema.Number,
    viewUrl: Schema.String,
    replyUrl: Schema.String,
    inline: Schema.NullOr(ViewTree.Node)
  })
})
export type ApnsPayload = typeof ApnsPayload.Type

export const payloadFor = (options: { readonly document: ViewTree.ViewDocument; readonly publicUrl: string }) => {
  const { document, publicUrl } = options
  const withInline = (inline: ViewTree.Node | null): ApnsPayload => ({
    aps: {
      alert: { title: document.title, body: document.summary },
      category,
      "mutable-content": 1,
      "thread-id": document.messageId,
      sound: "default"
    },
    pocket: {
      v: ViewTree.schemaVersion,
      messageId: document.messageId,
      revision: document.revision,
      viewUrl: `${publicUrl}/messages/${document.messageId}/view`,
      replyUrl: `${publicUrl}/replies`,
      inline
    }
  })
  const full = withInline(Option.getOrNull(inlineNode(document.root)))

  return byteLength(full) <= apnsLimit ? full : withInline(null)
}

export const sizes = (options: { readonly document: ViewTree.ViewDocument; readonly publicUrl: string }) => {
  const payload = payloadFor(options)

  return {
    fullTreeBytes: byteLength(options.document),
    inlineTreeBytes: byteLength(payload.pocket.inline),
    apnsPayloadBytes: byteLength(payload),
    apnsLimit,
    inlineDropped: payload.pocket.inline === null
  }
}
