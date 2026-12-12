import type { ViewTree } from "@sth-pocket/protocol"
import { Component, View } from "effect/ui"

type PropsOf<T> = Omit<T, "_tag" | "children">

type OptionsOf = {
  readonly stack: PropsOf<ViewTree.StackNode>
  readonly text: PropsOf<typeof ViewTree.TextNode.Type>
  readonly markdown: PropsOf<typeof ViewTree.MarkdownNode.Type>
  readonly heading: PropsOf<typeof ViewTree.HeadingNode.Type>
  readonly chip: PropsOf<typeof ViewTree.ChipNode.Type>
  readonly keyValue: PropsOf<typeof ViewTree.KeyValueNode.Type>
  readonly image: PropsOf<typeof ViewTree.ImageNode.Type>
  readonly button: PropsOf<typeof ViewTree.ButtonNode.Type>
  readonly textField: PropsOf<typeof ViewTree.TextFieldNode.Type>
  readonly divider: PropsOf<typeof ViewTree.DividerNode.Type>
  readonly spacer: PropsOf<typeof ViewTree.SpacerNode.Type>
  readonly toolCall: PropsOf<typeof ViewTree.ToolCallNode.Type>
  readonly placeCard: PropsOf<typeof ViewTree.PlaceCardNode.Type>
  readonly map: PropsOf<typeof ViewTree.MapNode.Type>
  readonly placeList: PropsOf<typeof ViewTree.PlaceListNode.Type>
  readonly followUps: PropsOf<typeof ViewTree.FollowUpsNode.Type>
  readonly chart: PropsOf<typeof ViewTree.ChartNode.Type>
  readonly web: PropsOf<typeof ViewTree.WebNode.Type>
}

export class LeafElement<
  out Msg,
  out R = never,
  in out E = Record<string, unknown>,
  in out Node = unknown,
  out Tag extends string = string,
  in Options extends object = Record<string, unknown>
> extends View.ElementBuilder<Msg, R, E, Node, Tag> {
  declare readonly "~With"?: LeafElement<Msg, R | this["~Add"], E, Node, Tag, Options>

  set(options: Options): this {
    return this.props(options as Readonly<Record<string, unknown>>)
  }
}

export class StackElement<
  out Msg,
  out R = never,
  in out E = Record<string, unknown>,
  in out Node = unknown,
  out Tag extends string = string,
  in Options extends object = Record<string, unknown>
> extends LeafElement<Msg, R, E, Node, Tag, Options> {
  declare readonly "~With"?: StackElement<Msg, R | this["~Add"], E, Node, Tag, Options>

  children<This, const C extends ReadonlyArray<View.Input<Msg, unknown>>>(
    this: This,
    ...inputs: C
  ): View.WithRequirements<This, View.Requirements<C[number]>>
  children(...inputs: ReadonlyArray<View.Input<Msg, unknown>>): unknown {
    return View.withNoTextContent(this, inputs, vocabulary)
  }
}

export const leafTags = [
  "text",
  "markdown",
  "heading",
  "chip",
  "keyValue",
  "image",
  "button",
  "textField",
  "divider",
  "spacer",
  "toolCall",
  "placeCard",
  "map",
  "placeList",
  "followUps",
  "chart",
  "web"
] as const

type LeafTag = (typeof leafTags)[number]

export type Tags<Msg> = {
  readonly stack: StackElement<Msg, never, {}, unknown, "stack", OptionsOf["stack"]>
} & {
  readonly [K in LeafTag]: LeafElement<Msg, never, {}, unknown, K, OptionsOf[K]>
}

export class Host {
  declare readonly _: "PocketHost"
}

export interface Elements extends View.Elements {
  readonly Tags: Tags<this["Msg"]>
  readonly Host: Host
}

export type H<Msg> = View.WithTags<Msg, unknown, Elements>

export const name = "pocket"

const tags: Readonly<Record<string, View.ElementBuilder<unknown, unknown>>> = Object.fromEntries([
  ["stack", new StackElement("stack")],
  ...leafTags.map((tag) => [tag, new LeafElement(tag)] as const)
])

export const vocabulary: View.Vocabulary<Elements> = { name, tags }

export const component: Component.Define<Elements> = Component.withElements(vocabulary)
