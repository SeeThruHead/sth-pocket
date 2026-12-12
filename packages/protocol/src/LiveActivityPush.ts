import { Match, Schema } from "effect"
import * as Activity from "./Activity.ts"
import { EpochMillis, EpochSeconds } from "./Ids.ts"
import { apnsLimit, alertText, PushAlert } from "./Push.ts"

const alertBodyBudget = 180

const eventFields = {
  timestamp: EpochSeconds,
  "content-state": Activity.State,
  "stale-date": Schema.optionalKey(EpochSeconds)
}

export const StartAps = Schema.Struct({
  event: Schema.Literal("start"),
  ...eventFields,
  "attributes-type": Schema.Literal(Activity.attributesType),
  attributes: Activity.Attributes,
  alert: PushAlert
}).annotate({ identifier: "LiveActivityStartAps" })

export const UpdateAps = Schema.Struct({
  event: Schema.Literal("update"),
  ...eventFields
}).annotate({ identifier: "LiveActivityUpdateAps" })

export const EndAps = Schema.Struct({
  event: Schema.Literal("end"),
  ...eventFields,
  "dismissal-date": Schema.optionalKey(EpochSeconds)
}).annotate({ identifier: "LiveActivityEndAps" })

const PayloadFields = Schema.Struct({ aps: Schema.Union([StartAps, UpdateAps, EndAps]) })

const payloadJson = Schema.encodeSync(Schema.fromJsonString(PayloadFields))

export const byteLength = (payload: typeof PayloadFields.Type): number =>
  new TextEncoder().encode(payloadJson(payload)).length

const fitsApns = (payload: typeof PayloadFields.Type): boolean => byteLength(payload) < apnsLimit

export const LiveActivityPayload = PayloadFields.check(
  Schema.makeFilter(fitsApns, { expected: `a Live Activity payload under ${apnsLimit} bytes` })
).annotate({ identifier: "LiveActivityPayload" })
export type LiveActivityPayload = typeof LiveActivityPayload.Type

const secondsAt = (at: EpochMillis): EpochSeconds => EpochSeconds.make(Math.floor(at / 1000))

const minutesAfter = (at: EpochMillis, minutes: number): EpochSeconds =>
  secondsAt(EpochMillis.make(at + minutes * 60_000))

const staleDate = (staleAt: EpochMillis | undefined) =>
  staleAt === undefined ? {} : { "stale-date": secondsAt(staleAt) }

const dismissalDate = (dismiss: Activity.Dismissal, at: EpochMillis) =>
  Match.valueTags(dismiss, {
    immediate: () => ({ "dismissal-date": secondsAt(at) }),
    after: ({ minutes }) => ({ "dismissal-date": minutesAfter(at, minutes) }),
    default: () => ({})
  })

const summaryOf = (state: Activity.State): string =>
  Match.valueTags(state, {
    route: ({ nextStep }) => nextStep,
    progress: ({ step }) => step,
    countdown: () => ""
  })

const startAps = (start: Activity.Start, at: EpochMillis): typeof StartAps.Type => ({
  event: "start",
  timestamp: secondsAt(at),
  "content-state": start.start.state,
  ...staleDate(start.start.staleAt),
  "attributes-type": Activity.attributesType,
  attributes: { schemaVersion: Activity.schemaVersion, id: start.id, title: start.start.title },
  alert: { title: start.start.title, body: alertText(alertBodyBudget)(summaryOf(start.start.state)) }
})

const updateAps = (update: Activity.Update, at: EpochMillis): typeof UpdateAps.Type => ({
  event: "update",
  timestamp: secondsAt(at),
  "content-state": update.update.state,
  ...staleDate(update.update.staleAt)
})

const endAps = (end: Activity.End, at: EpochMillis): typeof EndAps.Type => ({
  event: "end",
  timestamp: secondsAt(at),
  "content-state": end.end.state,
  ...dismissalDate(end.end.dismiss, at)
})

export const build = (delivery: { readonly change: Activity.Change; readonly at: EpochMillis }): LiveActivityPayload =>
  LiveActivityPayload.make({
    aps: Match.valueTags(delivery.change, {
      start: (start) => startAps(start, delivery.at),
      update: (update) => updateAps(update, delivery.at),
      end: (end) => endAps(end, delivery.at)
    })
  })
