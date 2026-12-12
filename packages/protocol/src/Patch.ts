import { Array, Match, Option, Predicate, Record, Result, Schema } from "effect"
import { NodeId } from "./Ids.ts"
import { NonEmptyText } from "./Text.ts"
import * as ViewTree from "./ViewTree.ts"

const structuralProps: ReadonlyArray<string> = ["_tag", "id", "children"]

const isEditable = (name: string): boolean => !structuralProps.includes(name)

export const PropName = NonEmptyText.check(
  Schema.makeFilter(isEditable, { expected: "a prop other than _tag, id or children" })
).pipe(Schema.brand("PropName"), Schema.annotate({ identifier: "PropName" }))
export type PropName = typeof PropName.Type

export const ReplaceNode = Schema.TaggedStruct("replaceNode", {
  id: NodeId,
  node: ViewTree.Node
}).annotate({ identifier: "ReplaceNodeOp" })

export const InsertChild = Schema.TaggedStruct("insertChild", {
  parent: NodeId,
  index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  node: ViewTree.Node
}).annotate({ identifier: "InsertChildOp" })

export const RemoveChild = Schema.TaggedStruct("removeChild", {
  parent: NodeId,
  id: NodeId
}).annotate({ identifier: "RemoveChildOp" })

export const SetProp = Schema.TaggedStruct("setProp", {
  id: NodeId,
  prop: PropName,
  value: Schema.Json
}).annotate({ identifier: "SetPropOp" })

export const RemoveProp = Schema.TaggedStruct("removeProp", {
  id: NodeId,
  prop: PropName
}).annotate({ identifier: "RemovePropOp" })

export const Op = Schema.Union([ReplaceNode, InsertChild, RemoveChild, SetProp, RemoveProp]).annotate({
  identifier: "PatchOp"
})
export type Op = typeof Op.Type

export const Patch = Schema.Struct({ ops: Schema.Array(Op) }).annotate({ identifier: "Patch" })
export type Patch = typeof Patch.Type

export const RejectionReason = Schema.Literals([
  "nodeNotFound",
  "childNotFound",
  "notAContainer",
  "indexOutOfRange",
  "invalidNode",
  "invalidView"
]).annotate({ identifier: "PatchRejectionReason" })

export class PatchRejected extends Schema.TaggedError<PatchRejected, { readonly brand: unique symbol }>()("PatchRejected", {
  reason: RejectionReason,
  nodeId: Schema.optionalKey(NodeId)
}) {}

type Applied = Result.Result<ViewTree.Node, PatchRejected>

type Rewrite = (node: ViewTree.Node) => Applied

const JsonObject = Schema.Record(Schema.String, Schema.Json)

const jsonOptionEquals = Option.makeEquivalence(Schema.toEquivalence(Schema.Json))

const isPropName = Schema.is(PropName)

const encodeNode = Schema.encodeSync(ViewTree.Node)

const decodeNode = (nodeId: NodeId) => (candidate: unknown): Applied =>
  Result.mapError(
    Schema.decodeUnknownResult(ViewTree.Node)(candidate),
    () => new PatchRejected({ reason: "invalidNode", nodeId })
  )

const decodeView = (candidate: unknown): Result.Result<ViewTree.View, PatchRejected> =>
  Result.mapError(Schema.decodeUnknownResult(ViewTree.View)(candidate), () => new PatchRejected({ reason: "invalidView" }))

const rejected = (reason: typeof RejectionReason.Type, nodeId: NodeId): Applied =>
  Result.fail(new PatchRejected({ reason, nodeId }))

const withChildren = (stack: ViewTree.StackNode, children: ReadonlyArray<ViewTree.Node>): ViewTree.Node => ({
  ...stack,
  children
})

const rewriteAt = (id: NodeId, rewrite: Rewrite) => (node: ViewTree.Node): Option.Option<Applied> =>
  node.id === id ? Option.some(rewrite(node)) : rewriteWithin(id, rewrite)(node)

const rewriteWithin = (id: NodeId, rewrite: Rewrite) => (node: ViewTree.Node): Option.Option<Applied> => {
  if (!Predicate.isTagged(node, "stack")) return Option.none()

  return Array.findFirst(node.children, (child, index) =>
    Option.map(
      rewriteAt(id, rewrite)(child),
      Result.map((replaced) =>
        withChildren(node, node.children.map((sibling, at) => (at === index ? replaced : sibling)))
      )
    )
  )
}

const rewriteNode = (root: ViewTree.Node, id: NodeId, rewrite: Rewrite): Applied =>
  Option.getOrElse(rewriteAt(id, rewrite)(root), () => rejected("nodeNotFound", id))

const insertChild = (op: typeof InsertChild.Type): Rewrite => (parent) => {
  if (!Predicate.isTagged(parent, "stack")) return rejected("notAContainer", op.parent)

  return Option.match(Array.insertAt(parent.children, op.index, op.node), {
    onNone: () => rejected("indexOutOfRange", op.parent),
    onSome: (children) => Result.succeed(withChildren(parent, children))
  })
}

const removeChild = (op: typeof RemoveChild.Type): Rewrite => (parent) => {
  if (!Predicate.isTagged(parent, "stack")) return rejected("notAContainer", op.parent)

  return Option.match(
    Array.findFirstIndex(parent.children, (child) => child.id === op.id),
    {
      onNone: () => rejected("childNotFound", op.id),
      onSome: (index) => Result.succeed(withChildren(parent, Array.remove(parent.children, index)))
    }
  )
}

const setProp = (op: typeof SetProp.Type): Rewrite => (node) => decodeNode(op.id)({ ...node, [op.prop]: op.value })

const removeProp = (op: typeof RemoveProp.Type): Rewrite => (node) =>
  decodeNode(op.id)(Object.fromEntries(Object.entries(node).filter(([name]) => name !== op.prop)))

const applyOp = (op: Op) => (root: ViewTree.Node): Applied =>
  Match.valueTags(op, {
    replaceNode: (replace) => rewriteNode(root, replace.id, () => Result.succeed(replace.node)),
    insertChild: (insert) => rewriteNode(root, insert.parent, insertChild(insert)),
    removeChild: (remove) => rewriteNode(root, remove.parent, removeChild(remove)),
    setProp: (set) => rewriteNode(root, set.id, setProp(set)),
    removeProp: (remove) => rewriteNode(root, remove.id, removeProp(remove))
  })

export const apply = (view: ViewTree.View, patch: Patch): Result.Result<ViewTree.View, PatchRejected> => {
  const unpatched: Applied = Result.succeed(view.root)
  const patched = Array.reduce(patch.ops, unpatched, (root, op) => Result.flatMap(root, applyOp(op)))

  return Result.flatMap(patched, (root) => decodeView({ schemaVersion: view.schemaVersion, root }))
}

const propsOf = (node: ViewTree.Node): typeof JsonObject.Type => Schema.decodeSync(JsonObject)(encodeNode(node))

const propChange =
  (change: { readonly id: NodeId; readonly was: typeof JsonObject.Type; readonly now: typeof JsonObject.Type }) =>
  (prop: PropName): ReadonlyArray<Op> => {
    const previous = Record.get(change.was, prop)
    const next = Record.get(change.now, prop)

    if (jsonOptionEquals(previous, next)) return []

    return Option.match(next, {
      onNone: () => [RemoveProp.make({ id: change.id, prop })],
      onSome: (value) => [SetProp.make({ id: change.id, prop, value })]
    })
  }

const propOps = (before: ViewTree.Node, after: ViewTree.Node): ReadonlyArray<Op> => {
  const was = propsOf(before)
  const now = propsOf(after)
  const props = Array.dedupe([...Record.keys(was), ...Record.keys(now)]).filter(isPropName)

  return props.flatMap(propChange({ id: after.id, was, now }))
}

type StablePair = readonly [before: ViewTree.Node, after: ViewTree.Node]

type Matching = { readonly next: number; readonly pair: Option.Option<StablePair> }

const nothingMatched: Matching = { next: 0, pair: Option.none() }

const matchNext =
  (kept: ReadonlyArray<ViewTree.Node>) =>
  (matched: Matching, child: ViewTree.Node): Matching =>
    Option.match(
      Array.get(kept, matched.next).pipe(Option.filter((candidate) => candidate.id === child.id)),
      {
        onNone: () => ({ next: matched.next, pair: Option.none() }),
        onSome: (candidate) => ({ next: matched.next + 1, pair: Option.some([candidate, child] as const) })
      }
    )

const stablePairs = (kept: ReadonlyArray<ViewTree.Node>, now: ReadonlyArray<ViewTree.Node>): ReadonlyArray<StablePair> =>
  Array.getSomes(Array.scan(now, nothingMatched, matchNext(kept)).map((matched) => matched.pair))

const childOps = (before: ViewTree.Node, after: ViewTree.Node): ReadonlyArray<Op> => {
  const was = ViewTree.childrenOf(before)
  const now = ViewTree.childrenOf(after)
  const idsNow = new Set(now.map((child) => child.id))
  const pairs = stablePairs(was.filter((child) => idsNow.has(child.id)), now)
  const stableIds = new Set(pairs.map(([, child]) => child.id))
  const removals = was
    .filter((child) => !stableIds.has(child.id))
    .map((child) => RemoveChild.make({ parent: before.id, id: child.id }))
  const insertions = now.flatMap((child, index) =>
    stableIds.has(child.id) ? [] : [InsertChild.make({ parent: after.id, index, node: child })]
  )

  return [...removals, ...insertions, ...pairs.flatMap(([previous, next]) => diffNode(previous, next))]
}

const isSameNode = (before: ViewTree.Node, after: ViewTree.Node): boolean =>
  before.id === after.id && Predicate.isTagged(after, before._tag)

const diffNode = (before: ViewTree.Node, after: ViewTree.Node): ReadonlyArray<Op> =>
  isSameNode(before, after)
    ? [...propOps(before, after), ...childOps(before, after)]
    : [ReplaceNode.make({ id: before.id, node: after })]

export const diff = (before: ViewTree.View, after: ViewTree.View): Patch => ({ ops: diffNode(before.root, after.root) })
