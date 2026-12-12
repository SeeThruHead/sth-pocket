import { Patch, ViewTree } from "@sth-pocket/protocol"
import { Array, Data, Effect, Match, Option, Schema, Stream } from "effect"
import { Renderer } from "effect/ui"
import type { Component, View } from "effect/ui"

export class NotOneRoot extends Schema.TaggedError<NotOneRoot, { readonly brand: unique symbol }>()("NotOneRoot", {
  count: Schema.Int
}) {}

export class InvalidView extends Schema.TaggedError<InvalidView, { readonly brand: unique symbol }>()("InvalidView", {
  message: Schema.String
}) {}

type LooseNode = { readonly [key: string]: unknown }

export type Frame = Data.TaggedEnum<{
  First: { readonly view: ViewTree.View }
  Changed: { readonly view: ViewTree.View; readonly patch: Patch.Patch }
}>

export const Frame = Data.taggedEnum<Frame>()

const looseNodes = (node: Renderer.ServerNode): ReadonlyArray<LooseNode> =>
  Match.valueTags(node, {
    Range: (range) => range.children.flatMap(looseNodes),
    Text: () => [],
    Element: (element) => [
      {
        _tag: element.tag,
        ...element.props,
        ...(element.tag === "stack" ? { children: element.children.flatMap(looseNodes) } : {})
      }
    ]
  })

const decodeView = Schema.decodeUnknownEffect(ViewTree.View)

const onlyRoot = (roots: ReadonlyArray<LooseNode>) =>
  Effect.fromOption(Array.head(roots).pipe(Option.filter(() => roots.length === 1))).pipe(
    Effect.mapError(() => new NotOneRoot({ count: roots.length }))
  )

export const render = Effect.fn("ViewHost.render")(function*<Props, Model, Msg, Events, V extends View.Elements>(
  component: Component.Members<string, Props, Model, Msg, Events, never, V>,
  props: Props
) {
  const rendered = yield* Renderer.prerender(component, Effect.succeed(props), { budget: "50 millis" })
  const root = yield* onlyRoot(rendered.nodes.flatMap(looseNodes))

  return yield* decodeView({ schemaVersion: ViewTree.schemaVersion, root }).pipe(
    Effect.mapError((issue) => new InvalidView({ message: issue.message }))
  )
})

const framesFrom = (
  previous: Option.Option<ViewTree.View>,
  view: ViewTree.View
): readonly [Option.Option<ViewTree.View>, ReadonlyArray<Frame>] =>
  Option.match(previous, {
    onNone: () => [Option.some(view), [Frame.First({ view })]] as const,
    onSome: (before) => {
      const patch = Patch.diff(before, view)

      return [Option.some(view), patch.ops.length === 0 ? [] : [Frame.Changed({ view, patch })]] as const
    }
  })

export const live = <Props, Model, Msg, Events, V extends View.Elements, E>(
  component: Component.Members<string, Props, Model, Msg, Events, never, V>,
  props: Stream.Stream<Props, E>
) =>
  props.pipe(
    Stream.mapEffect((next) => render(component, next)),
    Stream.mapAccum(Option.none<ViewTree.View>, framesFrom)
  )
