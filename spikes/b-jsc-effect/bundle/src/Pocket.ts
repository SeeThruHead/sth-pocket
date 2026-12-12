import { Component, View } from "@effect/ui"
import { Context } from "effect"

export type Tone = "amber" | "green" | "red" | "blue" | "gray" | "purple"

export type ButtonRole = "primary" | "secondary" | "destructive"

export type KeyValueRow = { readonly key: string; readonly value: string }

export class PocketHost extends Context.Service<PocketHost, { readonly bundleVersion: string }>()("sth-pocket/PocketHost") {}

export type PressPayload = {}

export type ValuePayload = { readonly value: string }

export class PocketVoid<
  out Msg,
  out R = never,
  in out Handlers = Record<string, unknown>,
  in out Node = unknown
> extends View.ElementBuilder<Msg, R, Handlers, Node> {
  declare readonly "~With"?: PocketVoid<Msg, R | this["~Add"], Handlers, Node>
  tone(tone: Tone): this {
    return this.prop("tone", tone)
  }
  role(role: ButtonRole): this {
    return this.prop("role", role)
  }
  src(url: string): this {
    return this.prop("src", url)
  }
  rows(rows: ReadonlyArray<KeyValueRow>): this {
    return this.prop("rows", rows)
  }
  value(value: string): this {
    return this.prop("value", value)
  }
  placeholder(text: string): this {
    return this.prop("placeholder", text)
  }
  spacing(points: number): this {
    return this.prop("spacing", points)
  }
  font(font: "title" | "headline" | "body" | "caption"): this {
    return this.prop("font", font)
  }
  disabled(disabled: boolean): this {
    return this.prop("disabled", disabled)
  }
}

export class PocketElement<
  out Msg,
  out R = never,
  in out Handlers = Record<string, unknown>,
  in out Node = unknown
> extends PocketVoid<Msg, R, Handlers, Node> {
  declare readonly "~With"?: PocketElement<Msg, R | this["~Add"], Handlers, Node>
  children<This, const C extends ReadonlyArray<View.Input<Msg, any>>>(
    this: This,
    ...inputs: C
  ): View.WithRequirements<This, View.Requirements<C[number]>>
  children(...inputs: ReadonlyArray<View.Input<Msg, unknown>>): unknown {
    return View.withContent(this, inputs)
  }
}

type Pressable = { readonly press: PressPayload }

type Editable = { readonly input: ValuePayload; readonly submit: ValuePayload }

export type PocketTags<Msg> = {
  readonly vstack: View.Shorthand<PocketElement<Msg>>
  readonly hstack: View.Shorthand<PocketElement<Msg>>
  readonly text: View.Shorthand<PocketElement<Msg>>
  readonly markdown: View.Shorthand<PocketElement<Msg>>
  readonly chip: View.Shorthand<PocketElement<Msg>>
  readonly button: View.Shorthand<PocketElement<Msg, never, Pressable>>
  readonly keyvalue: PocketVoid<Msg>
  readonly image: PocketVoid<Msg>
  readonly field: PocketVoid<Msg, never, Editable>
}

export interface Pocket extends View.Elements {
  readonly Tags: PocketTags<this["Msg"]>
  readonly Host: PocketHost
}

export const textParents = ["text", "markdown", "chip", "button"] as const

export const vocabulary: View.Vocabulary<Pocket> = {
  name: "pocket",
  tags: {
    vstack: View.shorthand(new PocketElement("vstack")),
    hstack: View.shorthand(new PocketElement("hstack")),
    text: View.shorthand(new PocketElement("text")),
    markdown: View.shorthand(new PocketElement("markdown")),
    chip: View.shorthand(new PocketElement("chip")),
    button: View.shorthand(new PocketElement("button")),
    keyvalue: new PocketVoid("keyvalue"),
    image: new PocketVoid("image"),
    field: new PocketVoid("field")
  },
  textParents
}

export const component: Component.Define<Pocket> = Component.withElements(vocabulary)
