import { Schema } from "effect"

export type UiNode = {
  readonly id: string
  readonly type: string
  readonly props: { readonly [key: string]: Schema.Json }
  readonly events: ReadonlyArray<string>
  readonly children: ReadonlyArray<UiNode>
}

export const UiNode: Schema.Codec<UiNode> = Schema.Struct({
  id: Schema.String,
  type: Schema.String,
  props: Schema.Record(Schema.String, Schema.Json),
  events: Schema.Array(Schema.String),
  children: Schema.Array(Schema.suspend((): Schema.Codec<UiNode> => UiNode))
})

export const NodeRef = Schema.Struct({ ref: Schema.String })
export type NodeRef = typeof NodeRef.Type

export const PlacedChild = Schema.Union([NodeRef, UiNode])
export type PlacedChild = typeof PlacedChild.Type

export const Op = Schema.Union([
  Schema.TaggedStruct("Set", {
    id: Schema.String,
    props: Schema.Record(Schema.String, Schema.Json),
    events: Schema.Array(Schema.String)
  }),
  Schema.TaggedStruct("Place", { id: Schema.String, children: Schema.Array(PlacedChild) }),
  Schema.TaggedStruct("Root", { root: UiNode })
])
export type Op = typeof Op.Type

export const Frame = Schema.Union([
  Schema.TaggedStruct("Tree", { rev: Schema.Number, root: UiNode }),
  Schema.TaggedStruct("Patch", {
    rev: Schema.Number,
    causes: Schema.Array(Schema.String),
    ops: Schema.Array(Op)
  })
])
export type Frame = typeof Frame.Type

type Indexed = ReadonlyMap<string, UiNode>

export const index = (root: UiNode): Indexed =>
  new Map(walk(root).map((node) => [node.id, node] as const))

const walk = (node: UiNode): ReadonlyArray<UiNode> => [node, ...node.children.flatMap(walk)]

const sameProps = (before: UiNode, after: UiNode): boolean =>
  JSON.stringify(before.props) === JSON.stringify(after.props)

const sameEvents = (before: UiNode, after: UiNode): boolean =>
  before.events.join(",") === after.events.join(",")

const childIds = (node: UiNode): string => node.children.map((child) => child.id).join(",")

const placed = (known: Indexed) => (child: UiNode): PlacedChild =>
  known.has(child.id) ? { ref: child.id } : child

const opsFor = (known: Indexed) => (after: UiNode): ReadonlyArray<Op> => {
  const before = known.get(after.id)
  if (before === undefined) return []
  const set: ReadonlyArray<Op> = sameProps(before, after) && sameEvents(before, after)
    ? []
    : [{ _tag: "Set", id: after.id, props: after.props, events: after.events }]
  const place: ReadonlyArray<Op> = childIds(before) === childIds(after)
    ? []
    : [{ _tag: "Place", id: after.id, children: after.children.map(placed(known)) }]
  return [...set, ...place, ...after.children.flatMap(opsFor(known))]
}

export const diff = (before: UiNode, after: UiNode): ReadonlyArray<Op> =>
  before.id === after.id ? opsFor(index(before))(after) : [{ _tag: "Root", root: after }]

export const encodedSize = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length

export const isEmpty = (ops: ReadonlyArray<Op>): boolean => ops.length === 0
