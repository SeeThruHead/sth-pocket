import { assert, describe, it } from "@effect/vitest"
import { Ids, Patch, ViewTree } from "@sth-pocket/protocol"
import { Arbitrary, Array, Effect, Option, Result, Schema, Stream } from "effect"
import { NonEmptyText } from "@sth-pocket/protocol/Text"
import * as Pocket from "../src/Pocket.ts"
import * as ViewHost from "../src/ViewHost.ts"

const Budget = Schema.Struct({
  category: NonEmptyText,
  left: Schema.Int,
  followUps: Schema.Array(NonEmptyText)
})

const BudgetView = Pocket.component({
  name: "BudgetView",
  props: Budget,
  model: Schema.Struct({}),
  message: Schema.Literal("Refreshed")
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.stack.set({ id: Ids.NodeId.make("root"), fallback: h.props.category, axis: "vertical", spacing: 8 }).children(
      h.heading.set({ id: Ids.NodeId.make("title"), fallback: h.props.category, text: h.props.category, level: "headline" }),
      h.keyValue.set({
        id: Ids.NodeId.make("numbers"),
        fallback: `${h.props.left} left`,
        rows: [{ key: "Left", value: `$${h.props.left}` }]
      }),
      h.props.followUps.length > 0 &&
        h.followUps.set({ id: Ids.NodeId.make("next"), fallback: h.props.followUps.join(", "), items: h.props.followUps })
    )
})

const viewsAreEqual = Schema.toEquivalence(ViewTree.View)

const budgets = Arbitrary.schema(Schema.Array(Budget).check(Schema.isMinLength(1), Schema.isMaxLength(6)))

const reconstructed = (frames: ReadonlyArray<ViewHost.Frame>): Option.Option<ViewTree.View> =>
  Array.reduce(frames, Option.none<ViewTree.View>(), (shown, frame) =>
    ViewHost.Frame.$match(frame, {
      First: ({ view }) => Option.some(view),
      Changed: ({ patch }) =>
        Option.flatMap(shown, (view) => Result.getSuccess(Patch.apply(view, patch)))
    }))

describe("ViewHost", () => {
  it.effect("renders an Effect UI component to the protocol tree in one shot", () =>
    Effect.gen(function*() {
      const view = yield* ViewHost.render(BudgetView, { category: "Eating out", left: 40, followUps: ["Last month?"] })

      assert.deepStrictEqual(view, {
        schemaVersion: ViewTree.schemaVersion,
        root: {
          _tag: "stack",
          id: Ids.NodeId.make("root"),
          fallback: "Eating out",
          axis: "vertical",
          spacing: 8,
          children: [
            { _tag: "heading", id: Ids.NodeId.make("title"), fallback: "Eating out", text: "Eating out", level: "headline" },
            { _tag: "keyValue", id: Ids.NodeId.make("numbers"), fallback: "40 left", rows: [{ key: "Left", value: "$40" }] },
            { _tag: "followUps", id: Ids.NodeId.make("next"), fallback: "Last month?", items: ["Last month?"] }
          ]
        }
      })
    }))

  it.effect.prop("live frames rebuild the last rendered view on the phone", [budgets], ([props]) =>
    Effect.gen(function*() {
      const frames = yield* Stream.runCollect(ViewHost.live(BudgetView, Stream.fromIterable(props)))
      const last = yield* ViewHost.render(BudgetView, Array.lastNonEmpty(props as Array.NonEmptyReadonlyArray<typeof Budget.Type>))

      assert.isTrue(Option.exists(reconstructed(frames), (view) => viewsAreEqual(view, last)))
    }), { arbitrary: { runs: 50 } })

  it.effect("sends no frame when the next props render the same view", () =>
    Effect.gen(function*() {
      const same = { category: "Rent", left: 0, followUps: [] }
      const frames = yield* Stream.runCollect(ViewHost.live(BudgetView, Stream.make(same, same)))

      assert.strictEqual(frames.length, 1)
    }))
})
