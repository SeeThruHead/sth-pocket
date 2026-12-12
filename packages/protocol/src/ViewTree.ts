import { Predicate, Schema } from "effect"
import { NodeId, ToolCallId, Url } from "./Ids.ts"
import { NonEmptyText, Text } from "./Text.ts"

export const schemaVersion = 1 as const

export const Tone = Schema.Literals(["neutral", "info", "success", "warning", "danger"]).annotate({
  identifier: "Tone"
})
export type Tone = typeof Tone.Type

export const Axis = Schema.Literals(["vertical", "horizontal"]).annotate({ identifier: "Axis" })
export type Axis = typeof Axis.Type

export const TextStyle = Schema.Literals(["body", "callout", "caption", "footnote"]).annotate({
  identifier: "TextStyle"
})
export type TextStyle = typeof TextStyle.Type

export const HeadingLevel = Schema.Literals(["title", "headline", "subheadline"]).annotate({
  identifier: "HeadingLevel"
})
export type HeadingLevel = typeof HeadingLevel.Type

export const ButtonRole = Schema.Literals(["primary", "secondary", "destructive"]).annotate({
  identifier: "ButtonRole"
})
export type ButtonRole = typeof ButtonRole.Type

export const ToolCallStatus = Schema.Literals(["running", "done", "failed", "needsApproval"]).annotate({
  identifier: "ToolCallStatus"
})
export type ToolCallStatus = typeof ToolCallStatus.Type

export const TravelMode = Schema.Literals(["walking", "driving", "transit", "cycling"]).annotate({
  identifier: "TravelMode"
})
export type TravelMode = typeof TravelMode.Type

export const ChartKind = Schema.Literals(["line", "bar"]).annotate({ identifier: "ChartKind" })
export type ChartKind = typeof ChartKind.Type

const Length = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))

export const ReplyAction = Schema.TaggedStruct("reply", { value: Text }).annotate({
  identifier: "ReplyAction"
})

export const SendTurnAction = Schema.TaggedStruct("sendTurn", { text: NonEmptyText }).annotate({
  identifier: "SendTurnAction"
})

export const OpenUrlAction = Schema.TaggedStruct("openUrl", {
  url: Url,
  fallbacks: Schema.Array(Url)
}).annotate({ identifier: "OpenUrlAction" })

export const SetLocalAction = Schema.TaggedStruct("setLocal", {
  key: NonEmptyText,
  value: Text
}).annotate({ identifier: "SetLocalAction" })

export const ApproveAction = Schema.TaggedStruct("approve", { toolCallId: ToolCallId }).annotate({
  identifier: "ApproveAction"
})

export const DenyAction = Schema.TaggedStruct("deny", {
  toolCallId: ToolCallId,
  reason: Schema.optionalKey(Text)
}).annotate({ identifier: "DenyAction" })

export const Action = Schema.Union([
  ReplyAction,
  SendTurnAction,
  OpenUrlAction,
  SetLocalAction,
  ApproveAction,
  DenyAction
]).annotate({ identifier: "Action" })
export type Action = typeof Action.Type

export const ServerAction = Schema.Union([ReplyAction, ApproveAction, DenyAction]).annotate({
  identifier: "ServerAction"
})
export type ServerAction = typeof ServerAction.Type

export const LocalCondition = Schema.Struct({
  key: NonEmptyText,
  equals: Text
}).annotate({ identifier: "LocalCondition" })
export type LocalCondition = typeof LocalCondition.Type

export const KeyValueRow = Schema.Struct({ key: Text, value: Text }).annotate({
  identifier: "KeyValueRow"
})
export type KeyValueRow = typeof KeyValueRow.Type

export const Coordinate = Schema.Struct({
  lat: Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 })),
  lng: Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 }))
}).annotate({ identifier: "Coordinate" })
export type Coordinate = typeof Coordinate.Type

export const Place = Schema.Struct({
  name: NonEmptyText,
  category: Text,
  address: Text,
  at: Coordinate,
  photoUrl: Schema.optionalKey(Url),
  rating: Schema.optionalKey(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 5 }))),
  distanceMetres: Schema.optionalKey(Length),
  openNow: Schema.optionalKey(Schema.Boolean)
}).annotate({ identifier: "Place" })
export type Place = typeof Place.Type

export const RoutePreview = Schema.Struct({
  mode: TravelMode,
  durationSeconds: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  distanceMetres: Schema.optionalKey(Length),
  path: Schema.Array(Coordinate)
}).annotate({ identifier: "RoutePreview" })
export type RoutePreview = typeof RoutePreview.Type

export const MapPin = Schema.Struct({
  label: Text,
  at: Coordinate,
  action: Schema.optionalKey(Action)
}).annotate({ identifier: "MapPin" })
export type MapPin = typeof MapPin.Type

export const ChartPoint = Schema.Struct({ x: Text, y: Schema.Finite }).annotate({
  identifier: "ChartPoint"
})
export type ChartPoint = typeof ChartPoint.Type

export const ChartSeries = Schema.Struct({
  name: Text,
  points: Schema.Array(ChartPoint)
}).annotate({ identifier: "ChartSeries" })
export type ChartSeries = typeof ChartSeries.Type

export const WebHtml = Schema.TaggedStruct("html", { html: Text }).annotate({ identifier: "WebHtml" })

export const WebUrl = Schema.TaggedStruct("url", { url: Url }).annotate({ identifier: "WebUrl" })

export const WebSource = Schema.Union([WebHtml, WebUrl]).annotate({ identifier: "WebSource" })
export type WebSource = typeof WebSource.Type

export const ToolCall = Schema.Struct({
  id: ToolCallId,
  name: NonEmptyText,
  status: ToolCallStatus,
  summary: Text,
  detail: Schema.optionalKey(Text)
}).annotate({ identifier: "ToolCall" })
export type ToolCall = typeof ToolCall.Type

const common = {
  id: NodeId,
  fallback: Text,
  visibleWhen: Schema.optionalKey(LocalCondition)
}

export const TextNode = Schema.TaggedStruct("text", {
  ...common,
  text: Text,
  style: TextStyle,
  tone: Schema.optionalKey(Tone)
}).annotate({ identifier: "TextNode" })

export const MarkdownNode = Schema.TaggedStruct("markdown", { ...common, markdown: Text }).annotate({
  identifier: "MarkdownNode"
})

export const HeadingNode = Schema.TaggedStruct("heading", {
  ...common,
  text: Text,
  level: HeadingLevel
}).annotate({ identifier: "HeadingNode" })

export const ChipNode = Schema.TaggedStruct("chip", {
  ...common,
  label: Text,
  tone: Tone,
  action: Schema.optionalKey(Action)
}).annotate({ identifier: "ChipNode" })

export const KeyValueNode = Schema.TaggedStruct("keyValue", {
  ...common,
  rows: Schema.Array(KeyValueRow)
}).annotate({ identifier: "KeyValueNode" })

export const ImageNode = Schema.TaggedStruct("image", {
  ...common,
  url: Url,
  alt: Text,
  aspectRatio: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(0)))
}).annotate({ identifier: "ImageNode" })

export const ButtonNode = Schema.TaggedStruct("button", {
  ...common,
  label: Text,
  role: ButtonRole,
  action: Action
}).annotate({ identifier: "ButtonNode" })

export const TextFieldNode = Schema.TaggedStruct("textField", {
  ...common,
  placeholder: Text,
  submitLabel: Text,
  multiline: Schema.Boolean,
  action: Action
}).annotate({ identifier: "TextFieldNode" })

export const DividerNode = Schema.TaggedStruct("divider", { ...common }).annotate({ identifier: "DividerNode" })

export const SpacerNode = Schema.TaggedStruct("spacer", {
  ...common,
  size: Schema.optionalKey(Length)
}).annotate({ identifier: "SpacerNode" })

export const ToolCallNode = Schema.TaggedStruct("toolCall", { ...common, call: ToolCall }).annotate({
  identifier: "ToolCallNode"
})

export const PlaceCardNode = Schema.TaggedStruct("placeCard", {
  ...common,
  place: Place,
  route: Schema.optionalKey(RoutePreview),
  action: Schema.optionalKey(Action)
}).annotate({ identifier: "PlaceCardNode" })

export const MapNode = Schema.TaggedStruct("map", {
  ...common,
  pins: Schema.Array(MapPin),
  height: Schema.optionalKey(Length)
}).annotate({ identifier: "MapNode" })

export const PlaceListNode = Schema.TaggedStruct("placeList", {
  ...common,
  places: Schema.Array(Place)
}).annotate({ identifier: "PlaceListNode" })

export const FollowUpsNode = Schema.TaggedStruct("followUps", {
  ...common,
  items: Schema.Array(NonEmptyText)
}).annotate({ identifier: "FollowUpsNode" })

export const ChartNode = Schema.TaggedStruct("chart", {
  ...common,
  kind: ChartKind,
  series: Schema.Array(ChartSeries),
  unit: Schema.optionalKey(Text)
}).annotate({ identifier: "ChartNode" })

export const WebNode = Schema.TaggedStruct("web", {
  ...common,
  source: WebSource,
  resourceUri: Schema.optionalKey(Text),
  height: Length
}).annotate({ identifier: "WebNode" })

export const Leaf = Schema.Union([
  TextNode,
  MarkdownNode,
  HeadingNode,
  ChipNode,
  KeyValueNode,
  ImageNode,
  ButtonNode,
  TextFieldNode,
  DividerNode,
  SpacerNode,
  ToolCallNode,
  PlaceCardNode,
  MapNode,
  PlaceListNode,
  FollowUpsNode,
  ChartNode,
  WebNode
])
export type Leaf = typeof Leaf.Type

export type StackNode = {
  readonly _tag: "stack"
  readonly id: NodeId
  readonly fallback: string
  readonly visibleWhen?: LocalCondition
  readonly axis: Axis
  readonly spacing: number
  readonly children: ReadonlyArray<Node>
}

export type StackNodeEncoded = {
  readonly _tag: "stack"
  readonly id: string
  readonly fallback: string
  readonly visibleWhen?: typeof LocalCondition.Encoded
  readonly axis: Axis
  readonly spacing: number
  readonly children: ReadonlyArray<NodeEncoded>
}

export type Node = StackNode | Leaf

export type NodeEncoded = StackNodeEncoded | typeof Leaf.Encoded

export const StackNode: Schema.Codec<StackNode, StackNodeEncoded> = Schema.TaggedStruct("stack", {
  ...common,
  axis: Axis,
  spacing: Length,
  children: Schema.Array(Schema.suspend((): Schema.Codec<Node, NodeEncoded> => Node))
}).annotate({ identifier: "StackNode" })

export const Node: Schema.Codec<Node, NodeEncoded> = Schema.Union([StackNode, ...Leaf.members]).annotate({
  identifier: "Node"
})

export const childrenOf = (node: Node): ReadonlyArray<Node> => (Predicate.isTagged(node, "stack") ? node.children : [])

export const nodesOf = (node: Node): ReadonlyArray<Node> => [node, ...childrenOf(node).flatMap(nodesOf)]

const idsAreUnique = (view: { readonly root: Node }): boolean => {
  const ids = nodesOf(view.root).map((node) => node.id)

  return new Set(ids).size === ids.length
}

export const View = Schema.Struct({
  schemaVersion: Schema.Literal(schemaVersion),
  root: Node
})
  .check(Schema.makeFilter(idsAreUnique, { expected: "a view whose node ids are unique" }))
  .annotate({ identifier: "PocketView" })
export type View = typeof View.Type
