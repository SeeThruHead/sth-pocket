import { Activity, Ids, PhoneRpcs } from "@sth-pocket/protocol"
import { Match, Option, Result, Schema, Struct } from "effect"

export const Live = Schema.TaggedStruct("live", {})

export const EndedBySender = Schema.TaggedStruct("endedBySender", { at: Ids.EpochMillis })

export const EndedOnPhone = Schema.TaggedStruct("endedOnPhone", { reason: Activity.EndReason, at: Ids.EpochMillis })

export const Status = Schema.Union([Live, EndedBySender, EndedOnPhone])
export type Status = typeof Status.Type

export const TrackedActivity = Schema.Struct({
  id: Ids.ActivityId,
  sender: Ids.AgentId,
  title: Activity.Title,
  state: Activity.State,
  staleAt: Schema.optionalKey(Ids.EpochMillis),
  status: Status,
  startedAt: Ids.EpochMillis,
  updatedAt: Ids.EpochMillis
})
export type TrackedActivity = typeof TrackedActivity.Type

type Found = Option.Option<TrackedActivity>

type Transition = Result.Result<TrackedActivity, Activity.ActivityNotFound>

export const isLive = (tracked: TrackedActivity): boolean =>
  Match.valueTags(tracked.status, { live: () => true, endedBySender: () => false, endedOnPhone: () => false })

const staleOf = (staleAt: Ids.EpochMillis | undefined) => (staleAt === undefined ? {} : { staleAt })

const liveOne = (request: { readonly found: Found; readonly id: Ids.ActivityId }): Transition =>
  Result.fromOption(Option.filter(request.found, isLive), () => new Activity.ActivityNotFound({ id: request.id }))

const sentBy = (sender: Ids.AgentId) => (found: Found): Found =>
  Option.filter(found, (tracked) => tracked.sender === sender)

export const started = (request: {
  readonly sender: Ids.AgentId
  readonly start: Activity.Start
  readonly at: Ids.EpochMillis
}): TrackedActivity => ({
  id: request.start.id,
  sender: request.sender,
  title: request.start.start.title,
  state: request.start.start.state,
  ...staleOf(request.start.start.staleAt),
  status: Live.make({}),
  startedAt: request.at,
  updatedAt: request.at
})

export const updated = (request: {
  readonly found: Found
  readonly sender: Ids.AgentId
  readonly update: Activity.Update
  readonly at: Ids.EpochMillis
}): Transition =>
  Result.map(liveOne({ found: sentBy(request.sender)(request.found), id: request.update.id }), (tracked) => ({
    ...Struct.omit(tracked, ["staleAt"]),
    state: request.update.update.state,
    ...staleOf(request.update.update.staleAt),
    updatedAt: request.at
  }))

export const ended = (request: {
  readonly found: Found
  readonly sender: Ids.AgentId
  readonly end: Activity.End
  readonly at: Ids.EpochMillis
}): Transition =>
  Result.map(liveOne({ found: sentBy(request.sender)(request.found), id: request.end.id }), (tracked) => ({
    ...tracked,
    state: request.end.end.state,
    status: EndedBySender.make({ at: request.at }),
    updatedAt: request.at
  }))

export const endedOnPhone = (request: {
  readonly found: Found
  readonly report: typeof PhoneRpcs.ActivityEndedLocally.Type
}): Transition =>
  Result.map(liveOne({ found: request.found, id: request.report.activityId }), (tracked) => ({
    ...tracked,
    state: request.report.state,
    status: EndedOnPhone.make({ reason: request.report.reason, at: request.report.endedAt }),
    updatedAt: request.report.endedAt
  }))

export const asStart = (tracked: TrackedActivity): Activity.Start =>
  Activity.Start.make({
    id: tracked.id,
    start: { title: tracked.title, state: tracked.state, ...staleOf(tracked.staleAt) }
  })

export const asPhoneEnd = (tracked: TrackedActivity): Activity.End =>
  Activity.End.make({ id: tracked.id, end: { state: tracked.state, dismiss: Activity.DismissImmediately.make({}) } })
