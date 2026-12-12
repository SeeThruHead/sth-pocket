import { describe, expect, it } from "@effect/vitest"
import { Result, Schema } from "effect"
import { NodeId } from "../src/Ids.ts"
import * as Patch from "../src/Patch.ts"
import * as ViewTree from "../src/ViewTree.ts"
import { thorough } from "./support/Runs.ts"
import { edited, viewOf, views } from "./support/Views.ts"

const viewsAreEqual = Schema.toEquivalence(ViewTree.View)

const reachesTarget = (before: ViewTree.View, after: ViewTree.View): boolean =>
  Result.match(Patch.apply(before, Patch.diff(before, after)), {
    onFailure: () => false,
    onSuccess: (patched) => viewsAreEqual(patched, after)
  })

const seeds = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 }))

describe("Patch", () => {
  it.prop(
    "apply(a, diff(a, b)) equals b for unrelated trees",
    [views, views],
    ([before, after]) => reachesTarget(before, after),
    thorough
  )

  it.prop(
    "apply(a, diff(a, b)) equals b when b is an edit of a",
    [views, seeds],
    ([before, seed]) => reachesTarget(before, { ...before, root: edited(seed)(before.root) }),
    thorough
  )

  it.prop("diff of a tree with itself is empty", [views], ([view]) => Patch.diff(view, view).ops.length === 0)

  it("rejects an op on a node that is not there", () => {
    const view = viewOf(ViewTree.DividerNode.make({ id: NodeId.make("x"), fallback: "" }))
    const patch: Patch.Patch = {
      ops: [Patch.RemoveChild.make({ parent: NodeId.make("missing"), id: NodeId.make("x") })]
    }
    const outcome = Result.match(Patch.apply(view, patch), {
      onFailure: (rejection) => rejection.reason,
      onSuccess: () => "applied"
    })

    expect(outcome).toBe("nodeNotFound")
  })

  it("rejects a prop value the node's schema does not allow", () => {
    const view = viewOf(ViewTree.DividerNode.make({ id: NodeId.make("x"), fallback: "" }))
    const patch: Patch.Patch = {
      ops: [Patch.SetProp.make({ id: NodeId.make("n0"), prop: Patch.PropName.make("fallback"), value: 42 })]
    }
    const outcome = Result.match(Patch.apply(view, patch), {
      onFailure: (rejection) => rejection.reason,
      onSuccess: () => "applied"
    })

    expect(outcome).toBe("invalidNode")
  })
})
