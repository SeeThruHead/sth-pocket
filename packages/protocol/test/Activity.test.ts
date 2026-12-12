import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import * as Activity from "../src/Activity.ts"
import { ActivityId, EpochMillis } from "../src/Ids.ts"
import * as LiveActivityPush from "../src/LiveActivityPush.ts"
import * as PushApi from "../src/PushApi.ts"
import { thorough } from "./support/Runs.ts"

const decodeBody = Schema.decodeUnknownEffect(PushApi.Body)

const encodeBody = Schema.encodeEffect(PushApi.Body)

const at = EpochMillis.make(1_765_540_800_000)

const route = Activity.RouteState.make({
  destination: { name: "Colosseum", at: { lat: 41.8902, lng: 12.4922 } },
  mode: "walk",
  remainingMetres: 850,
  eta: EpochMillis.make(1_765_541_700_000),
  progress: 0.4,
  nextStep: "Turn left onto Via dei Fori Imperiali"
})

const endOf = (dismiss: Activity.Dismissal): Activity.End =>
  Activity.End.make({ id: ActivityId.make("trip-colosseum"), end: { state: route, dismiss } })

describe("Activity", () => {
  it.prop(
    "every state fits the state budget",
    { state: Activity.State },
    ({ state }) => {
      expect(Activity.byteLength(state)).toBeLessThanOrEqual(Activity.stateBudget)
    },
    thorough
  )

  it("rejects a state over the budget", () => {
    const oversized = { ...route, nextStep: "/".repeat(Activity.stateBudget) }

    expect(Schema.is(Activity.State)(oversized)).toBe(false)
  })

  it.prop(
    "every Live Activity payload is under the APNs limit",
    { change: Activity.Change, at: EpochMillis },
    ({ change, at: deliveredAt }) => {
      const payload = LiveActivityPush.build({ change, at: deliveredAt })

      expect(LiveActivityPush.byteLength(payload)).toBeLessThan(4096)
      expect(Schema.is(LiveActivityPush.LiveActivityPayload)(payload)).toBe(true)
    },
    thorough
  )

  it("the largest start still fits the APNs limit", () => {
    const control = "\u0001"
    const room = Activity.stateBudget - Activity.byteLength({ ...route, nextStep: "" })
    const state = { ...route, nextStep: control.repeat(Math.floor(room / 6)) }
    const start = Activity.Start.make({
      id: ActivityId.make(`a${"-".repeat(63)}`),
      start: { title: control.repeat(64), state, staleAt: EpochMillis.make(Number.MAX_SAFE_INTEGER) }
    })
    const payload = LiveActivityPush.build({ change: start, at: EpochMillis.make(Number.MAX_SAFE_INTEGER) })

    expect(Activity.byteLength(state)).toBeGreaterThan(Activity.stateBudget - 6)
    expect(LiveActivityPush.byteLength(payload)).toBeLessThan(4096)
  })

  it.effect("reads the push API bodies from the docs", () =>
    Effect.gen(function* () {
      const notify = yield* decodeBody({
        key: "2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b10",
        notify: { title: "Deploy", body: "Ready", priority: "active", replyable: true }
      })
      const start = yield* decodeBody({
        key: "2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b11",
        activity: { id: "trip-colosseum", start: { kind: "route", title: "To the Colosseum", state: route } }
      })
      const end = yield* decodeBody({
        key: "2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b12",
        activity: { id: "trip-colosseum", end: { state: route, dismiss: "after-4h" } }
      })

      expect(notify._tag).toBe("notify")
      expect(start).toMatchObject({ _tag: "activity", activity: { _tag: "start", start: { title: "To the Colosseum" } } })
      expect(end).toMatchObject({ activity: { _tag: "end", end: { dismiss: { _tag: "after", minutes: 240 } } } })
      const encoded = yield* encodeBody(end)

      expect(encoded).toEqual({
        key: "2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b12",
        activity: { id: "trip-colosseum", end: { state: route, dismiss: "after-4h" } }
      })
    })
  )

  it.effect("an end without a dismissal policy uses the default", () =>
    Effect.gen(function* () {
      const body = yield* decodeBody({
        key: "2f1c7a52-8a43-4c1e-9d1b-5d6f0e2a9b13",
        activity: { id: "trip-colosseum", update: { state: route } }
      })
      const end = yield* Schema.decodeEffect(Activity.End)({ id: "trip-colosseum", end: { state: route } })

      expect(body).toMatchObject({ activity: { _tag: "update" } })
      expect(end.end.dismiss).toEqual(Activity.DismissByDefault.make({}))
    })
  )

  it.effect("refuses a dismissal past four hours", () =>
    Effect.gen(function* () {
      const decoded = yield* Effect.flip(Schema.decodeEffect(Activity.Dismissal)("after-241m"))

      expect(decoded._tag).toBe("SchemaError")
    })
  )

  it.effect("a snapshot goes on the wire as the list of live starts", () =>
    Effect.gen(function* () {
      const start = Activity.Start.make({ id: ActivityId.make("trip-colosseum"), start: { title: "To the Colosseum", state: route } })
      const encoded = yield* Schema.encodeEffect(Activity.FeedEvent)(Activity.Snapshot.make({ snapshot: [start] }))
      const decoded = yield* Schema.decodeEffect(Activity.FeedEvent)(encoded)

      expect(encoded).toEqual({ snapshot: [{ id: "trip-colosseum", start: { title: "To the Colosseum", state: route } }] })
      expect(decoded).toEqual(Activity.Snapshot.make({ snapshot: [start] }))
    })
  )

  it("sets the dismissal date from the policy", () => {
    const seconds = at / 1000
    const dismissalOf = (dismiss: Activity.Dismissal) => LiveActivityPush.build({ change: endOf(dismiss), at }).aps

    expect(dismissalOf(Activity.DismissImmediately.make({}))).toMatchObject({ "dismissal-date": seconds })
    expect(dismissalOf(Activity.DismissAfter.make({ minutes: 30 }))).toMatchObject({ "dismissal-date": seconds + 1800 })
    expect(dismissalOf(Activity.DismissByDefault.make({}))).not.toHaveProperty("dismissal-date")
  })

  it("a start names the attributes type and carries an alert", () => {
    const start = Activity.Start.make({
      id: ActivityId.make("trip-colosseum"),
      start: { title: "To the Colosseum", state: route }
    })

    expect(LiveActivityPush.build({ change: start, at }).aps).toEqual({
      event: "start",
      timestamp: at / 1000,
      "content-state": route,
      "attributes-type": "PocketActivityAttributes",
      attributes: { schemaVersion: 1, id: "trip-colosseum", title: "To the Colosseum" },
      alert: { title: "To the Colosseum", body: "Turn left onto Via dei Fori Imperiali" }
    })
  })
})
