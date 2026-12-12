import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Patch, ViewTree } from "@sth-pocket/protocol"
import { Arbitrary, Effect, FileSystem, Result, Schema } from "effect"
import { edited, views } from "../node_modules/@sth-pocket/protocol/test/support/Views.ts"
import { Rome } from "./Rome.ts"

const Outcome = Schema.Union([
  Schema.Struct({ applied: ViewTree.View }),
  Schema.Struct({ rejected: Patch.RejectionReason })
])

const Case = Schema.Struct({ name: Schema.String, view: ViewTree.View, patch: Patch.Patch, outcome: Outcome })

const Cases = Schema.Array(Case)

type Case = typeof Case.Type

const outcomeOf = (view: ViewTree.View, patch: Patch.Patch): typeof Outcome.Type =>
  Result.match(Patch.apply(view, patch), {
    onFailure: (rejection) => ({ rejected: rejection.reason }),
    onSuccess: (applied) => ({ applied })
  })

const caseOf = (name: string, view: ViewTree.View, patch: Patch.Patch): Case => ({
  name,
  view,
  patch,
  outcome: outcomeOf(view, patch)
})

const id = ViewTree.TextNode.fields.id.make

const prop = Patch.PropName.make

const handwritten: ReadonlyArray<Case> = [
  caseOf("set a text node's text", Rome.answerView, {
    ops: [Patch.SetProp.make({ id: id("intro"), prop: prop("text"), value: "Two spots, both open now." })]
  }),
  caseOf("insert a chip at the end of the root", Rome.answerView, {
    ops: [
      Patch.InsertChild.make({
        parent: id("answer"),
        index: 4,
        node: ViewTree.ChipNode.make({ id: id("new-chip"), fallback: "new", label: "new", tone: "info" })
      })
    ]
  }),
  caseOf("remove the place list", Rome.answerView, {
    ops: [Patch.RemoveChild.make({ parent: id("answer"), id: id("list") })]
  }),
  caseOf("remove an optional prop", Rome.answerView, {
    ops: [Patch.RemoveProp.make({ id: id("intro"), prop: prop("tone") })]
  }),
  caseOf("replace the follow-ups", Rome.answerView, {
    ops: [
      Patch.ReplaceNode.make({
        id: id("follow"),
        node: ViewTree.FollowUpsNode.make({ id: id("follow"), fallback: "open late", items: ["open late"] })
      })
    ]
  }),
  caseOf("op on a node that is not there", Rome.answerView, {
    ops: [Patch.SetProp.make({ id: id("missing"), prop: prop("text"), value: "x" })]
  }),
  caseOf("insert into a leaf", Rome.answerView, {
    ops: [
      Patch.InsertChild.make({
        parent: id("intro"),
        index: 0,
        node: ViewTree.DividerNode.make({ id: id("d"), fallback: "" })
      })
    ]
  }),
  caseOf("insert past the end", Rome.answerView, {
    ops: [
      Patch.InsertChild.make({
        parent: id("answer"),
        index: 9,
        node: ViewTree.DividerNode.make({ id: id("d"), fallback: "" })
      })
    ]
  }),
  caseOf("remove a child that is not there", Rome.answerView, {
    ops: [Patch.RemoveChild.make({ parent: id("answer"), id: id("nobody") })]
  }),
  caseOf("a prop value of the wrong type", Rome.answerView, {
    ops: [Patch.SetProp.make({ id: id("intro"), prop: prop("text"), value: 42 })]
  }),
  caseOf("a duplicate id makes the view invalid", Rome.answerView, {
    ops: [
      Patch.InsertChild.make({
        parent: id("answer"),
        index: 0,
        node: ViewTree.DividerNode.make({ id: id("intro"), fallback: "" })
      })
    ]
  }),
  caseOf("a later op sees an earlier op's result", Rome.answerView, {
    ops: [
      Patch.InsertChild.make({
        parent: id("answer"),
        index: 0,
        node: ViewTree.StackNode.make({ id: id("box"), fallback: "", axis: "horizontal", spacing: 4, children: [] })
      }),
      Patch.InsertChild.make({
        parent: id("box"),
        index: 0,
        node: ViewTree.ChipNode.make({ id: id("inside"), fallback: "inside", label: "inside", tone: "neutral" })
      })
    ]
  })
]

const encodeCases = Schema.encodeEffect(Schema.fromJsonString(Cases))

const generatedCase = (index: number) => (pair: readonly [ViewTree.View, number]): Case => {
  const [before, seed] = pair
  const after = { ...before, root: edited(seed)(before.root) }

  return caseOf(`generated edit ${index}`, before, Patch.diff(before, after))
}

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const target = yield* Effect.fromNullishOr(process.argv[2])
  const sampled = yield* Arbitrary.sampleEffect(
    Arbitrary.all([views, Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100_000 })))]),
    { count: 40, size: 20 }
  )
  const generated = sampled.map((pair, index) => generatedCase(index)(pair))
  const json = yield* encodeCases([...handwritten, ...generated])

  yield* fs.writeFileString(target, json)
  yield* Effect.log(`wrote ${handwritten.length + generated.length} patch cases to ${target}`)
})

BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
