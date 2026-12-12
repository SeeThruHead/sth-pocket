import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Activity, Ids, LiveActivityPush } from "@sth-pocket/protocol"
import { Effect, FileSystem, Schema } from "effect"
import { Trip } from "./Trip.ts"

const at = Ids.EpochMillis.make(1_765_550_000_000)

const minutes = (count: number) => Ids.EpochMillis.make(at + count * 60_000)

const states: ReadonlyArray<readonly [string, Activity.State]> = [
  ["route walking with a map", Trip.routeState({ remainingMetres: 1840, progress: 0.12, etaAt: minutes(23), nextStep: "Head south on Via della Rotonda", mapSnapshot: Ids.MapSnapshotRef.make("trip-colosseum-1") })],
  ["route driving without a map", { ...Trip.routeState({ remainingMetres: 12_400, progress: 0.5, etaAt: minutes(18), nextStep: "" }), mode: "drive" }],
  ["route by transit", { ...Trip.routeState({ remainingMetres: 3_100, progress: 0, etaAt: minutes(15), nextStep: "Tram 8 to Arenula" }), mode: "transit" }],
  ["route arrived", Trip.routeState({ remainingMetres: 0, progress: 1, etaAt: at, nextStep: "Arrived" })],
  ["deploy running with an eta", Trip.deployState({ fraction: 0.4, step: "Building image", status: "running", eta: minutes(6) })],
  ["deploy running indeterminate", Trip.deployState({ step: "Waiting for a runner", status: "running" })],
  ["deploy done", Trip.deployState({ fraction: 1, step: "Live on STHBAZZ", status: "done" })],
  ["deploy failed", Trip.deployState({ fraction: 0.7, step: "Health check failed", status: "failed" })],
  ["countdown to a train", { _tag: "countdown", title: "Frecciarossa to Florence", target: minutes(42) }]
]

const id = Ids.ActivityId.make("trip-colosseum")

const tripStart = Activity.Start.make({ id, start: { title: "To the Colosseum", state: states[0][1], staleAt: minutes(60) } })

const deployStart = Activity.Start.make({ id: Ids.ActivityId.make("deploy-42"), start: { title: "Deploy sth-encode", state: states[4][1] } })

const changes: ReadonlyArray<readonly [string, Activity.Change]> = [
  ["start", tripStart],
  ["start without a stale date", Activity.Start.make({ id, start: { title: "Deploy sth-encode", state: states[4][1] } })],
  ["update", Activity.Update.make({ id, update: { state: states[1][1] } })],
  ["end by default", Activity.End.make({ id, end: { state: states[3][1], dismiss: Activity.DismissByDefault.make({}) } })],
  ["end immediately", Activity.End.make({ id, end: { state: states[6][1], dismiss: Activity.DismissImmediately.make({}) } })],
  ["end after 30 minutes", Activity.End.make({ id, end: { state: states[7][1], dismiss: Activity.DismissAfter.make({ minutes: 30 }) } })],
  ["end after 2 hours", Activity.End.make({ id, end: { state: states[8][1], dismiss: Activity.DismissAfter.make({ minutes: 120 }) } })]
]

const encodeState = Schema.encodeSync(Activity.State)

const encodeChange = Schema.encodeSync(Activity.Change)

const encodePayload = Schema.encodeSync(LiveActivityPush.LiveActivityPayload)

const encodeEvent = Schema.encodeSync(Activity.FeedEvent)

const snapshots: ReadonlyArray<readonly [string, Activity.Snapshot]> = [
  ["an empty snapshot", Activity.Snapshot.make({ snapshot: [] })],
  ["a snapshot of two live activities", Activity.Snapshot.make({ snapshot: [tripStart, deployStart] })]
]

const newerKind = { ...encodeState(states[4][1]), _tag: "delivery" }

const fixtures = {
  states: [...states.map(([name, state]) => ({ name, state: encodeState(state) })), { name: "a kind newer than the app", state: newerKind }],
  changes: changes.map(([name, change]) => ({ name, change: encodeChange(change) })),
  snapshots: snapshots.map(([name, snapshot]) => ({ name, event: encodeEvent(snapshot) })),
  pushes: changes.map(([name, change]) => ({ name, payload: encodePayload(LiveActivityPush.build({ change, at })) }))
}

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const target = yield* Effect.fromNullishOr(process.argv[2])

  yield* fs.writeFileString(target, `${JSON.stringify(fixtures, null, 2)}\n`)
  yield* Effect.log(`wrote ${fixtures.states.length} states, ${fixtures.changes.length} changes, ${fixtures.snapshots.length} snapshots and ${fixtures.pushes.length} pushes to ${target}`)
})

BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
