import { Effect, Match, Schema, SchemaTransformation } from "effect"
import { ActivityId, EpochMillis, MapSnapshotRef } from "./Ids.ts"
import { NonEmptyText, Text } from "./Text.ts"
import { Coordinate } from "./ViewTree.ts"

export const schemaVersion = 1

export const activityKitLimit = 4096

export const stateBudget = 2560

export const attributesType = "PocketActivityAttributes"

const Fraction = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))

const Metres = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))

export const Title = NonEmptyText.check(Schema.isMaxLength(64))

export const TravelMode = Schema.Literals(["walk", "transit", "drive"]).annotate({ identifier: "RouteTravelMode" })
export type TravelMode = typeof TravelMode.Type

export const Destination = Schema.Struct({ name: NonEmptyText, at: Coordinate }).annotate({
  identifier: "RouteDestination"
})
export type Destination = typeof Destination.Type

export const RouteState = Schema.TaggedStruct("route", {
  destination: Destination,
  mode: TravelMode,
  remainingMetres: Metres,
  eta: EpochMillis,
  progress: Fraction,
  nextStep: Text,
  mapSnapshot: Schema.optionalKey(MapSnapshotRef)
}).annotate({ identifier: "RouteActivityState" })
export type RouteState = typeof RouteState.Type

export const KnownProgress = Schema.TaggedStruct("fraction", { value: Fraction }).annotate({
  identifier: "KnownProgress"
})

export const Indeterminate = Schema.TaggedStruct("indeterminate", {}).annotate({ identifier: "IndeterminateProgress" })

export const Completion = Schema.Union([KnownProgress, Indeterminate]).annotate({ identifier: "ProgressCompletion" })
export type Completion = typeof Completion.Type

export const Status = Schema.Literals(["running", "done", "failed"]).annotate({ identifier: "ActivityStatus" })
export type Status = typeof Status.Type

export const ProgressState = Schema.TaggedStruct("progress", {
  title: NonEmptyText,
  subtitle: Text,
  progress: Completion,
  step: Text,
  status: Status,
  eta: Schema.optionalKey(EpochMillis)
}).annotate({ identifier: "ProgressActivityState" })
export type ProgressState = typeof ProgressState.Type

export const CountdownState = Schema.TaggedStruct("countdown", {
  title: NonEmptyText,
  target: EpochMillis
}).annotate({ identifier: "CountdownActivityState" })
export type CountdownState = typeof CountdownState.Type

const AnyState = Schema.Union([RouteState, ProgressState, CountdownState])

const stateJson = Schema.encodeSync(Schema.fromJsonString(AnyState))

const utf8Length = (json: string): number => new TextEncoder().encode(json).length

export const byteLength = (state: typeof AnyState.Type): number => utf8Length(stateJson(state).replaceAll("/", "\\/"))

const fitsBudget = (state: typeof AnyState.Type): boolean => byteLength(state) <= stateBudget

export const State = AnyState.check(
  Schema.makeFilter(fitsBudget, {
    expected: `an activity state of at most ${stateBudget} bytes as JSON, within ActivityKit's ${activityKitLimit}`
  })
).annotate({ identifier: "ActivityState" })
export type State = typeof State.Type

export const Attributes = Schema.Struct({
  schemaVersion: Schema.Literal(schemaVersion),
  id: ActivityId,
  title: Title
}).annotate({ identifier: attributesType })
export type Attributes = typeof Attributes.Type

const maxDismissalMinutes = 240

export const DismissImmediately = Schema.TaggedStruct("immediate", {})

export const DismissAfter = Schema.TaggedStruct("after", {
  minutes: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: maxDismissalMinutes }))
})

export const DismissByDefault = Schema.TaggedStruct("default", {})

const DismissalPolicy = Schema.Union([DismissImmediately, DismissAfter, DismissByDefault])
export type Dismissal = typeof DismissalPolicy.Type

const AfterText = Schema.TemplateLiteralParser(["after-", Schema.Int, Schema.Literals(["m", "h"])])

const DismissalText = Schema.Union([Schema.Literals(["immediate", "default"]), AfterText])

const minutesIn = (amount: number, unit: "m" | "h"): number => (unit === "h" ? amount * 60 : amount)

const policyOf = (text: typeof DismissalText.Type): typeof DismissalPolicy.Encoded => {
  if (text === "immediate") return DismissImmediately.make({})
  if (text === "default") return DismissByDefault.make({})

  return DismissAfter.make({ minutes: minutesIn(text[1], text[2]) }, { disableChecks: true })
}

const afterText = (minutes: number): typeof AfterText.Type =>
  minutes % 60 === 0 ? ["after-", minutes / 60, "h"] : ["after-", minutes, "m"]

const textOf = (policy: typeof DismissalPolicy.Encoded): typeof DismissalText.Type =>
  Match.valueTags(policy, {
    immediate: () => "immediate" as const,
    default: () => "default" as const,
    after: ({ minutes }) => afterText(minutes)
  })

export const Dismissal = DismissalText.pipe(
  Schema.decodeTo(DismissalPolicy, SchemaTransformation.transform({ decode: policyOf, encode: textOf }))
).annotate({ identifier: "ActivityDismissal" })

export const StartFields = Schema.Struct({
  title: Title,
  state: State,
  staleAt: Schema.optionalKey(EpochMillis)
})

export const UpdateFields = Schema.Struct({
  state: State,
  staleAt: Schema.optionalKey(EpochMillis)
})

export const EndFields = Schema.Struct({
  state: State,
  dismiss: Dismissal.pipe(Schema.withDecodingDefaultKey(Effect.succeed("default" as const)))
})

export const Start = Schema.Struct({
  _tag: Schema.tagDefaultOmit("start"),
  id: ActivityId,
  start: StartFields
}).annotate({ identifier: "ActivityStart" })
export type Start = typeof Start.Type

export const Update = Schema.Struct({
  _tag: Schema.tagDefaultOmit("update"),
  id: ActivityId,
  update: UpdateFields
}).annotate({ identifier: "ActivityUpdate" })
export type Update = typeof Update.Type

export const End = Schema.Struct({
  _tag: Schema.tagDefaultOmit("end"),
  id: ActivityId,
  end: EndFields
}).annotate({ identifier: "ActivityEnd" })
export type End = typeof End.Type

export const Change = Schema.Union([Start, Update, End]).annotate({ identifier: "ActivityChange" })
export type Change = typeof Change.Type

export const Snapshot = Schema.Struct({
  _tag: Schema.tagDefaultOmit("snapshot"),
  snapshot: Schema.Array(Start)
}).annotate({ identifier: "ActivitySnapshot" })
export type Snapshot = typeof Snapshot.Type

export const FeedEvent = Schema.Union([Snapshot, Start, Update, End]).annotate({ identifier: "ActivityFeedEvent" })
export type FeedEvent = typeof FeedEvent.Type

export const EndReason = Schema.Literals(["arrived", "dismissed"]).annotate({ identifier: "ActivityEndReason" })
export type EndReason = typeof EndReason.Type

export class ActivityNotFound extends Schema.TaggedError<ActivityNotFound, { readonly brand: unique symbol }>()(
  "ActivityNotFound",
  { id: ActivityId }
) {}
