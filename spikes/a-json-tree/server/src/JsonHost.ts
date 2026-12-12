import { Renderer } from "@effect/ui"
import { Effect, Match, Schema } from "effect"
import * as ViewTree from "./ViewTree.ts"

const looseNodes = (node: Renderer.ServerNode): ReadonlyArray<unknown> =>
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

export class NotOneRoot extends Schema.TaggedError<NotOneRoot>()("NotOneRoot", {
  count: Schema.Number
}) {}

type Renderable<Props> = Parameters<typeof Renderer.prerender<string, Props, any, any, any, never, any>>[0]

export const render = Effect.fn("JsonHost.render")(function* <Props>(component: Renderable<Props>, props: Props) {
  const rendered = yield* Renderer.prerender(component, Effect.succeed(props), { budget: "50 millis" })
  const roots = rendered.nodes.flatMap(looseNodes)

  if (roots.length !== 1) return yield* new NotOneRoot({ count: roots.length })

  return yield* Schema.decodeUnknownEffect(ViewTree.Node)(roots[0])
})
