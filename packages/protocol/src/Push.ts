import { Array, Match, Option, Schema, Struct } from "effect"
import { ConversationId, MessageId, ThreadId } from "./Ids.ts"
import { Text } from "./Text.ts"
import * as ViewTree from "./ViewTree.ts"

export const apnsLimit = 4096

export const category = "POCKET_MESSAGE"

const titleBudget = 180

const bodyBudget = 900

const markdownBudget = 480

const ellipsis = "…"

export const Interruption = Schema.Literals(["passive", "active", "time-sensitive"]).annotate({
  identifier: "PushInterruption"
})
export type Interruption = typeof Interruption.Type

export const PushAlert = Schema.Struct({ title: Text, body: Text }).annotate({
  identifier: "PushAlert"
})

export const Aps = Schema.Struct({
  alert: PushAlert,
  category: Text,
  "mutable-content": Schema.Literal(1),
  "thread-id": Text,
  "interruption-level": Interruption,
  sound: Schema.optionalKey(Text)
}).annotate({ identifier: "Aps" })

export const PocketPush = Schema.Struct({
  v: Schema.Literal(ViewTree.schemaVersion),
  conversationId: ConversationId,
  messageId: MessageId,
  threadId: Schema.optionalKey(ThreadId),
  inline: Schema.optionalKey(ViewTree.Node)
}).annotate({ identifier: "PocketPush" })

const PushFields = Schema.Struct({ aps: Aps, pocket: PocketPush })

const utf8Length = (json: string): number => new TextEncoder().encode(json).length

const pushJson = Schema.encodeSync(Schema.fromJsonString(PushFields))

const stringJson = Schema.encodeSync(Schema.fromJsonString(Schema.String))

export const byteLength = (payload: typeof PushFields.Type): number => utf8Length(pushJson(payload))

const fitsApns = (payload: typeof PushFields.Type): boolean => byteLength(payload) < apnsLimit

export const PushPayload = PushFields.check(
  Schema.makeFilter(fitsApns, { expected: `a push payload under ${apnsLimit} bytes` })
).annotate({ identifier: "PushPayload" })
export type PushPayload = typeof PushPayload.Type

const jsonBytes = (text: string): number => utf8Length(stringJson(text)) - 2

const truncated =
  (budget: number) =>
  (text: string): string => {
    if (jsonBytes(text) <= budget) return text

    const points = Array.take(Array.fromIterable(text), budget)
    const ends = Array.scan(points, 0, (total, point) => total + jsonBytes(point))
    const kept = ends.filter((end) => end <= budget - jsonBytes(ellipsis)).length - 1

    return `${points.slice(0, kept).join("")}${ellipsis}`
  }

export const alertText = (budget: number) => (text: string): string => truncated(budget)(text.toWellFormed())

const inlineStack = (stack: ViewTree.StackNode): Option.Option<ViewTree.Node> => {
  const children = Array.getSomes(stack.children.map(inlineNode))

  return Array.isReadonlyArrayNonEmpty(children) ? Option.some({ ...stack, children }) : Option.none()
}

const inlineNode = (node: ViewTree.Node): Option.Option<ViewTree.Node> =>
  Match.valueTags(node, {
    stack: inlineStack,
    text: Option.some,
    heading: Option.some,
    chip: Option.some,
    keyValue: Option.some,
    divider: Option.some,
    spacer: Option.some,
    markdown: (markdown) => Option.some({ ...markdown, markdown: truncated(markdownBudget)(markdown.markdown) }),
    toolCall: (toolCall) => Option.some({ ...toolCall, call: Struct.omit(toolCall.call, ["detail"]) }),
    image: Option.none,
    button: Option.none,
    textField: Option.none,
    placeCard: Option.none,
    map: Option.none,
    placeList: Option.none,
    followUps: Option.none,
    chart: Option.none,
    web: Option.none
  })

export type PushContent = {
  readonly title: string
  readonly body: string
  readonly conversationId: ConversationId
  readonly messageId: MessageId
  readonly threadId?: ThreadId
  readonly view?: ViewTree.View
  readonly interruption: Interruption
  readonly sound: boolean
}

const payloadWith = (content: PushContent, inline: Option.Option<ViewTree.Node>): PushPayload => ({
  aps: {
    alert: { title: alertText(titleBudget)(content.title), body: alertText(bodyBudget)(content.body) },
    category,
    "mutable-content": 1,
    "thread-id": content.threadId ?? content.conversationId,
    "interruption-level": content.interruption,
    ...(content.sound ? { sound: "default" } : {})
  },
  pocket: {
    v: ViewTree.schemaVersion,
    conversationId: content.conversationId,
    messageId: content.messageId,
    ...(content.threadId === undefined ? {} : { threadId: content.threadId }),
    ...Option.match(inline, { onNone: () => ({}), onSome: (node) => ({ inline: node }) })
  }
})

export const build = (content: PushContent): PushPayload => {
  const inline = Option.flatMap(Option.fromUndefinedOr(content.view), (view) => inlineNode(view.root))
  const withInline = payloadWith(content, inline)

  return PushPayload.make(fitsApns(withInline) ? withInline : payloadWith(content, Option.none()))
}
