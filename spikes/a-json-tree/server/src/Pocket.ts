import { Component, View } from "@effect/ui"
import type * as ViewTree from "./ViewTree.ts"

type PropsOf<T> = Omit<T, "_tag" | "children">

type OptionsOf = {
  readonly stack: PropsOf<ViewTree.Stack>
  readonly text: PropsOf<typeof ViewTree.Text.Type>
  readonly markdown: PropsOf<typeof ViewTree.Markdown.Type>
  readonly chip: PropsOf<typeof ViewTree.Chip.Type>
  readonly keyvalue: PropsOf<typeof ViewTree.KeyValue.Type>
  readonly image: PropsOf<typeof ViewTree.Image.Type>
  readonly button: PropsOf<typeof ViewTree.Button.Type>
  readonly textfield: PropsOf<typeof ViewTree.TextField.Type>
  readonly spacer: PropsOf<typeof ViewTree.Spacer.Type>
  readonly divider: PropsOf<typeof ViewTree.Divider.Type>
  readonly web: PropsOf<typeof ViewTree.Web.Type>
  readonly placeCard: PropsOf<typeof ViewTree.PlaceCard.Type>
  readonly map: PropsOf<typeof ViewTree.MapView.Type>
  readonly placeList: PropsOf<typeof ViewTree.PlaceList.Type>
  readonly followUps: PropsOf<typeof ViewTree.FollowUps.Type>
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
  "chip",
  "keyvalue",
  "image",
  "button",
  "textfield",
  "spacer",
  "divider",
  "web",
  "placeCard",
  "map",
  "placeList",
  "followUps"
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

const tags: Readonly<Record<string, View.ElementBuilder<any, any, any, any>>> = Object.fromEntries([
  ["stack", new StackElement("stack")],
  ...leafTags.map((tag) => [tag, new LeafElement(tag)] as const)
])

export const vocabulary: View.Vocabulary<Elements> = { name, tags }

export const component: Component.Define<Elements> = Component.withElements(vocabulary)
