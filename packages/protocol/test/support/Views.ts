import { Array, Arbitrary, Predicate, Schema } from "effect"
import { NodeId } from "../../src/Ids.ts"
import * as ViewTree from "../../src/ViewTree.ts"

const sizeOf = (node: ViewTree.Node): number => ViewTree.nodesOf(node).length

const relabelled =
  (start: number) =>
  (node: ViewTree.Node): ViewTree.Node => {
    const id = NodeId.make(`n${start}`)

    if (!Predicate.isTagged(node, "stack")) return { ...node, id }

    const starts = Array.scan(node.children.map(sizeOf), start + 1, (at, size) => at + size)
    const children = Array.zipWith(node.children, starts, (child, childStart) => relabelled(childStart)(child))

    return { ...node, id, children }
  }

export const viewOf = (root: ViewTree.Node): ViewTree.View => ({
  schemaVersion: ViewTree.schemaVersion,
  root: relabelled(0)(root)
})

const leaves = Arbitrary.schema(ViewTree.Leaf)

const stacks = Arbitrary.schema(ViewTree.StackNode)

const branching = Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3 })))

const stackOf = (depth: number): Arbitrary.Arbitrary<ViewTree.Node> =>
  Arbitrary.map(
    Arbitrary.all({ stack: stacks, children: Arbitrary.array(treeOf(depth - 1), { maxLength: 5 }) }),
    ({ stack, children }) => ({ ...stack, children })
  )

const treeOf = (depth: number): Arbitrary.Arbitrary<ViewTree.Node> =>
  depth === 0 ? leaves : Arbitrary.flatMap(branching, (branch) => (branch === 0 ? leaves : stackOf(depth)))

export const views = Arbitrary.map(treeOf(4), viewOf)

const reordered = (seed: number) => (children: ReadonlyArray<ViewTree.Node>): ReadonlyArray<ViewTree.Node> =>
  seed % 2 === 0 ? children : Array.reverse(children)

export const edited =
  (seed: number) =>
  (node: ViewTree.Node): ViewTree.Node => {
    const touched = seed % 3 === 0 ? { ...node, fallback: `${node.fallback}·${seed}` } : node

    if (!Predicate.isTagged(touched, "stack")) return touched

    const children = reordered(seed)(touched.children)
      .filter((_, index) => index !== seed % (touched.children.length + 1))
      .map((child, index) => edited(seed * 31 + index + 1)(child))

    return { ...touched, children }
  }
