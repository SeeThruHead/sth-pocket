import { Ids, ViewTree } from "@sth-pocket/protocol"
import { Array, Option, Predicate, Record, Schema } from "effect"

const itemLimit = 20

const deepestPath = 48

const listKeys = ["places", "results", "items"]

const Lat = Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 }))

const Lng = Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 }))

const placeDetails = {
  name: Schema.NonEmptyString,
  address: Schema.optionalKey(Schema.String),
  category: Schema.optionalKey(Schema.String),
  rating: Schema.optionalKey(Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 5 }))),
  photoUrl: Schema.optionalKey(Ids.Url),
  openNow: Schema.optionalKey(Schema.Boolean),
  distanceMetres: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)))
}

const ShortCoordinates = Schema.Struct({ ...placeDetails, lat: Lat, lng: Lng })

const LongCoordinates = Schema.Struct({ ...placeDetails, latitude: Lat, longitude: Lng })

const NestedCoordinates = Schema.Struct({ ...placeDetails, location: Schema.Struct({ lat: Lat, lng: Lng }) })

const JsonArray = Schema.Array(Schema.Json)

const JsonObject = Schema.Record(Schema.String, Schema.Json)

type JsonObject = typeof JsonObject.Type

const isJsonArray = Schema.is(JsonArray)

const isJsonObject = Schema.is(JsonObject)

const jsonText = Schema.encodeSync(Schema.fromJsonString(Schema.Json))

type PlaceDetails = Omit<typeof NestedCoordinates.Type, "location">

const toPlace = (details: PlaceDetails, at: ViewTree.Coordinate): ViewTree.Place => ({
  name: details.name,
  category: details.category ?? "",
  address: details.address ?? "",
  at,
  ...(details.photoUrl === undefined ? {} : { photoUrl: details.photoUrl }),
  ...(details.rating === undefined ? {} : { rating: details.rating }),
  ...(details.distanceMetres === undefined ? {} : { distanceMetres: details.distanceMetres }),
  ...(details.openNow === undefined ? {} : { openNow: details.openNow })
})

const placeOf = (candidate: Schema.Json): Option.Option<ViewTree.Place> =>
  Option.firstSomeOf([
    Schema.decodeUnknownOption(ShortCoordinates)(candidate).pipe(
      Option.map((place) => toPlace(place, { lat: place.lat, lng: place.lng }))
    ),
    Schema.decodeUnknownOption(LongCoordinates)(candidate).pipe(
      Option.map((place) => toPlace(place, { lat: place.latitude, lng: place.longitude }))
    ),
    Schema.decodeUnknownOption(NestedCoordinates)(candidate).pipe(Option.map((place) => toPlace(place, place.location)))
  ])

const listUnderKey = (content: JsonObject): ReadonlyArray<Schema.Json> =>
  Option.firstSomeOf(listKeys.map((key) => Record.get(content, key).pipe(Option.filter(isJsonArray)))).pipe(
    Option.getOrElse(() => [])
  )

const listIn = (content: Schema.Json): ReadonlyArray<Schema.Json> => {
  if (isJsonArray(content)) return content
  if (isJsonObject(content)) return listUnderKey(content)

  return []
}

const placesInList = (content: Schema.Json): ReadonlyArray<ViewTree.Place> => {
  const list = listIn(content)
  const places = Array.getSomes(list.map(placeOf))

  return places.length === list.length ? places : []
}

const placesIn = (content: Schema.Json): ReadonlyArray<ViewTree.Place> =>
  Option.match(placeOf(content), {
    onSome: (place) => [place],
    onNone: () => placesInList(content)
  })

const nodeId = (path: string) => Ids.NodeId.make(path)

const placeLabel = (place: ViewTree.Place) => [place.name, place.address].filter((part) => part !== "").join(", ")

const placeCard = (path: string, place: ViewTree.Place): ViewTree.Node =>
  ViewTree.PlaceCardNode.make({ id: nodeId(path), fallback: placeLabel(place), place })

const placeMapAndList = (path: string, places: ReadonlyArray<ViewTree.Place>): ViewTree.Node =>
  ViewTree.StackNode.make({
    _tag: "stack",
    id: nodeId(path),
    fallback: places.map(placeLabel).join("\n"),
    axis: "vertical",
    spacing: 12,
    children: [
      ViewTree.MapNode.make({
        id: nodeId(`${path}.map`),
        fallback: `${places.length} places on a map`,
        pins: places.map((place) => ({ label: place.name, at: place.at })),
        height: 180
      }),
      ViewTree.PlaceListNode.make({
        id: nodeId(`${path}.list`),
        fallback: places.map(placeLabel).join("\n"),
        places: Array.take(places, itemLimit)
      })
    ]
  })

const placesNode = (path: string, places: Array.NonEmptyReadonlyArray<ViewTree.Place>): ViewTree.Node =>
  places.length === 1 ? placeCard(path, Array.headNonEmpty(places)) : placeMapAndList(path, places)

const isScalar = (value: Schema.Json): boolean => !isJsonArray(value) && !isJsonObject(value)

const scalarText = (value: Schema.Json): string => (Predicate.isNull(value) ? "—" : jsonText(value).replace(/^"|"$/g, ""))

const humanKey = (key: string): string => key.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")

const textNode = (path: string, text: string): ViewTree.Node =>
  ViewTree.TextNode.make({ id: nodeId(path), fallback: text, text, style: "body" })

const stackOf = (path: string, children: ReadonlyArray<ViewTree.Node>): ViewTree.Node =>
  ViewTree.StackNode.make({
    _tag: "stack",
    id: nodeId(path),
    fallback: children.map((child) => child.fallback).join("\n"),
    axis: "vertical",
    spacing: 8,
    children
  })

const isFlat = (value: Schema.Json): boolean => isScalar(value) || (isJsonArray(value) && value.every(isScalar))

const flatText = (value: Schema.Json): string => (isJsonArray(value) ? value.map(scalarText).join(", ") : scalarText(value))

const rowOf = ([key, value]: readonly [string, Schema.Json]): ViewTree.KeyValueRow => ({
  key: humanKey(key),
  value: flatText(value)
})

const rowsNode = (path: string, rows: ReadonlyArray<ViewTree.KeyValueRow>): ViewTree.Node =>
  ViewTree.KeyValueNode.make({
    id: nodeId(path),
    fallback: rows.map((row) => `${row.key}: ${row.value}`).join("\n"),
    rows
  })

const sectionOf = (path: string) => ([key, value]: readonly [string, Schema.Json], index: number) => [
  ViewTree.HeadingNode.make({
    id: nodeId(`${path}.${index}.title`),
    fallback: humanKey(key),
    text: humanKey(key),
    level: "subheadline"
  }),
  jsonNode(`${path}.${index}`, value)
]

const objectNode = (path: string, fields: JsonObject): ViewTree.Node => {
  const entries = Record.toEntries(fields)
  const rows = entries.filter(([, value]) => isFlat(value)).map(rowOf)
  const sections = entries.filter(([, value]) => !isFlat(value)).flatMap(sectionOf(path))

  return stackOf(path, rows.length === 0 ? sections : [rowsNode(`${path}.rows`, rows), ...sections])
}

const arrayNode = (path: string, items: ReadonlyArray<Schema.Json>): ViewTree.Node => {
  if (items.every(isScalar)) return textNode(path, flatText(items))

  const shown = Array.take(items, itemLimit).map((item, index) => jsonNode(`${path}.${index}`, item))
  const more = items.length > itemLimit ? [textNode(`${path}.more`, `and ${items.length - itemLimit} more`)] : []

  return stackOf(path, [...shown, ...more])
}

const jsonNode = (path: string, value: Schema.Json): ViewTree.Node => {
  if (path.length > deepestPath) return textNode(path, jsonText(value))
  if (isJsonArray(value)) return arrayNode(path, value)
  if (isJsonObject(value)) return objectNode(path, value)

  return textNode(path, scalarText(value))
}

const contentNode = (content: Schema.Json): ViewTree.Node => {
  const places = placesIn(content)

  return Array.isReadonlyArrayNonEmpty(places) ? placesNode("result", places) : jsonNode("result", content)
}

export const toView = (result: { readonly toolName: string; readonly structuredContent: Schema.Json }): ViewTree.View => {
  const title = humanKey(result.toolName)

  return {
    schemaVersion: ViewTree.schemaVersion,
    root: stackOf("root", [
      ViewTree.HeadingNode.make({ id: nodeId("root.title"), fallback: title, text: title, level: "headline" }),
      contentNode(result.structuredContent)
    ])
  }
}
