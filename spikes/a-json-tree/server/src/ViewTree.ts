import { Schema } from "effect"

export const schemaVersion = 1 as const

export const Tint = Schema.Literals(["amber", "green", "red", "blue", "gray"])
export type Tint = typeof Tint.Type

export const LocalCondition = Schema.Struct({
  key: Schema.String,
  equals: Schema.String
})
export type LocalCondition = typeof LocalCondition.Type

export const Reply = Schema.TaggedStruct("reply", {
  value: Schema.String,
  field: Schema.optionalKey(Schema.String)
})

export const OpenUrl = Schema.TaggedStruct("openUrl", { url: Schema.String })

export const SetLocal = Schema.TaggedStruct("setLocal", {
  key: Schema.String,
  value: Schema.String
})

export const Say = Schema.TaggedStruct("say", { text: Schema.String })

export const Action = Schema.Union([Reply, OpenUrl, SetLocal, Say])
export type Action = typeof Action.Type

const common = {
  id: Schema.optionalKey(Schema.String),
  visibleWhen: Schema.optionalKey(LocalCondition)
}

export const Text = Schema.TaggedStruct("text", {
  ...common,
  text: Schema.String,
  style: Schema.Literals(["title", "headline", "body", "caption"]),
  tint: Schema.optionalKey(Tint)
})

export const Markdown = Schema.TaggedStruct("markdown", {
  ...common,
  markdown: Schema.String
})

export const Chip = Schema.TaggedStruct("chip", {
  ...common,
  label: Schema.String,
  tint: Tint
})

export const KeyValueRow = Schema.Struct({ key: Schema.String, value: Schema.String })

export const KeyValue = Schema.TaggedStruct("keyvalue", {
  ...common,
  rows: Schema.Array(KeyValueRow)
})

export const Image = Schema.TaggedStruct("image", {
  ...common,
  url: Schema.String,
  alt: Schema.String,
  height: Schema.Number
})

export const Button = Schema.TaggedStruct("button", {
  ...common,
  label: Schema.String,
  role: Schema.Literals(["primary", "secondary", "destructive"]),
  action: Action
})

export const TextField = Schema.TaggedStruct("textfield", {
  ...common,
  id: Schema.String,
  placeholder: Schema.String,
  submitLabel: Schema.String,
  action: Action
})

export const Spacer = Schema.TaggedStruct("spacer", { ...common })

export const Divider = Schema.TaggedStruct("divider", { ...common })

export const Web = Schema.TaggedStruct("web", {
  ...common,
  html: Schema.String,
  height: Schema.Number
})

export const Coordinate = Schema.Struct({ lat: Schema.Number, lng: Schema.Number })
export type Coordinate = typeof Coordinate.Type

export const PlaceSummary = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  photoUrl: Schema.String,
  rating: Schema.Number,
  distanceMeters: Schema.Number,
  openNow: Schema.Boolean,
  at: Coordinate
})

export const PlaceCard = Schema.TaggedStruct("placeCard", {
  ...common,
  place: PlaceSummary,
  category: Schema.String,
  address: Schema.String,
  hours: Schema.String
})

export const MapPin = Schema.Struct({ id: Schema.String, name: Schema.String, at: Coordinate })

export const MapView = Schema.TaggedStruct("map", {
  ...common,
  height: Schema.Number,
  pins: Schema.Array(MapPin)
})

export const PlaceList = Schema.TaggedStruct("placeList", {
  ...common,
  places: Schema.Array(PlaceSummary)
})

export const FollowUps = Schema.TaggedStruct("followUps", {
  ...common,
  items: Schema.Array(Schema.String)
})

export type Stack = {
  readonly _tag: "stack"
  readonly id?: string
  readonly visibleWhen?: LocalCondition
  readonly axis: "vertical" | "horizontal"
  readonly spacing: number
  readonly children: ReadonlyArray<Node>
}

export const Stack: Schema.Codec<Stack> = Schema.TaggedStruct("stack", {
  ...common,
  axis: Schema.Literals(["vertical", "horizontal"]),
  spacing: Schema.Number,
  children: Schema.Array(Schema.suspend((): Schema.Codec<Node> => Node))
})

export const Leaf = Schema.Union([
  Text,
  Markdown,
  Chip,
  KeyValue,
  Image,
  Button,
  TextField,
  Spacer,
  Divider,
  Web,
  PlaceCard,
  MapView,
  PlaceList,
  FollowUps
])
export type Leaf = typeof Leaf.Type

export type Node = Stack | Leaf

export const Node: Schema.Codec<Node> = Schema.Union([Stack, Leaf])

export const ViewDocument = Schema.Struct({
  schemaVersion: Schema.Literal(schemaVersion),
  messageId: Schema.String,
  revision: Schema.Number,
  title: Schema.String,
  summary: Schema.String,
  root: Node
})
export type ViewDocument = typeof ViewDocument.Type

export const componentTags = [
  "stack",
  "text",
  "markdown",
  "chip",
  "keyvalue",
  "image",
  "button",
  "textfield",
  "spacer",
  "divider",
  "web",
  "placeCard",
  "map",
  "placeList",
  "followUps"
] as const
export type ComponentTag = (typeof componentTags)[number]
