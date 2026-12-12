import { BunHttpServer, BunServices } from "@effect/platform-bun"
import { assert, describe, it, layer } from "@effect/vitest"
import { Activity, Conversation, Ids, PushApi, ViewTree } from "@sth-pocket/protocol"
import { Array, Deferred, Effect, Fiber, FileSystem, Layer, Option, Path, Ref, Schema, Stream } from "effect"
import type { Scope } from "effect"
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { NetAddress } from "effect/net"
import { TestClock } from "effect/testing"
import { Activities } from "../src/activities/Activities.ts"
import * as Tracked from "../src/activities/TrackedActivity.ts"
import { Conversations } from "../src/conversations/Conversations.ts"
import { Outbox } from "../src/outbox/Outbox.ts"
import { deliverDue } from "../src/outbox/OutboxWorker.ts"
import { LiveActivityJob } from "../src/push/Pusher.ts"
import { PushSurface } from "../src/pushapi/PushSurface.ts"
import { key, mainConversation, SentPushes, servicesOn } from "./support/TestServer.ts"

type Services = Layer.Success<ReturnType<typeof servicesOn>>

const deployer = Ids.AgentId.make("deployer")

const someoneElse = Ids.AgentId.make("someone-else")

const progress = (value: number) =>
  Activity.ProgressState.make({
    title: "Deploy sth-encode",
    subtitle: "",
    progress: Activity.KnownProgress.make({ value }),
    step: "build",
    status: "running"
  })

const startOf = (id: Ids.ActivityId) =>
  Activity.Start.make({ id, start: { title: "Deploy sth-encode", state: progress(0.1) } })

const updateOf = (id: Ids.ActivityId, value: number) => Activity.Update.make({ id, update: { state: progress(value) } })

const endOf = (id: Ids.ActivityId) =>
  Activity.End.make({ id, end: { state: progress(1), dismiss: Activity.DismissByDefault.make({}) } })

const start = (request: { readonly id: Ids.ActivityId; readonly key: number }) =>
  Activities.use((activities) => activities.start({ sender: deployer, key: key(request.key), change: startOf(request.id) }))

const update = (request: { readonly id: Ids.ActivityId; readonly key: number; readonly sender?: Ids.AgentId }) =>
  Activities.use((activities) =>
    activities.update({ sender: request.sender ?? deployer, key: key(request.key), change: updateOf(request.id, 0.5) })
  )

const end = (request: { readonly id: Ids.ActivityId; readonly key: number }) =>
  Activities.use((activities) => activities.end({ sender: deployer, key: key(request.key), change: endOf(request.id) }))

const queuedActivityJobs = Outbox.use((outbox) => outbox.dueJobs).pipe(
  Effect.map(Array.filter((due) => Schema.is(LiveActivityJob)(due.job)))
)

const databaseFile = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "pocket-activities-" })

  return path.join(directory, "pocket.sqlite")
})

const withFiles = <E>(name: string, body: () => Effect.Effect<void, E, FileSystem.FileSystem | Path.Path | Scope.Scope>) =>
  it.effect(name, () => body().pipe(Effect.provide(BunServices.layer)))

const runOn = (filename: string) => <A, E>(effect: Effect.Effect<A, E, Services>) =>
  effect.pipe(Effect.provide(servicesOn(filename)))

describe("activity idempotency", () => {
  it.effect.prop(
    "each distinct key starts once, however often it is repeated",
    { keys: Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4 }))) },
    ({ keys }) =>
      Effect.gen(function*() {
        const outcomes = yield* Effect.forEach(keys, (n) => start({ id: Ids.ActivityId.make(`deploy-${n}`), key: n }))
        const jobs = yield* queuedActivityJobs
        const distinct = new Set(keys).size

        assert.strictEqual(outcomes.filter((outcome) => outcome.status === "accepted").length, distinct)
        assert.strictEqual(jobs.length, distinct)
      }).pipe(Effect.provide(servicesOn(":memory:"))),
    { arbitrary: { runs: 25 } }
  )

  withFiles("a repeated start after a restart answers duplicate and queues nothing", () =>
    Effect.gen(function*() {
      const file = yield* databaseFile
      const run = runOn(file)
      const id = Ids.ActivityId.make("deploy-42")

      const first = yield* run(start({ id, key: 1 }))
      const again = yield* run(start({ id, key: 1 }))
      const jobs = yield* run(queuedActivityJobs)

      assert.deepStrictEqual([first.status, again.status], ["accepted", "duplicate"])
      assert.strictEqual(jobs.length, 1)
    }))
})

describe("the activity state machine on the real store", () => {
  layer(servicesOn(":memory:"))((store) => {
    store.effect("start, two updates and an end are accepted; then an update fails", () =>
      Effect.gen(function*() {
        const id = Ids.ActivityId.make("lifecycle")
        const activities = yield* Activities

        yield* start({ id, key: 10 })
        yield* update({ id, key: 11 })
        yield* update({ id, key: 12 })
        yield* end({ id, key: 13 })

        const afterEnd = yield* Effect.flip(update({ id, key: 14 }))
        const stored = yield* activities.find(id)

        assert.strictEqual(afterEnd._tag, "ActivityNotFound")
        assert.isTrue(Option.exists(stored, (tracked) => Schema.is(Tracked.EndedBySender)(tracked.status)))
      }))

    store.effect("an update or end of an unknown id fails with ActivityNotFound", () =>
      Effect.gen(function*() {
        const id = Ids.ActivityId.make("never-started")
        const updated = yield* Effect.flip(update({ id, key: 20 }))
        const ended = yield* Effect.flip(end({ id, key: 21 }))

        assert.deepStrictEqual([updated._tag, ended._tag], ["ActivityNotFound", "ActivityNotFound"])
        assert.strictEqual(updated.id, id)
      }))

    store.effect("only the sender that started an activity may update it", () =>
      Effect.gen(function*() {
        const id = Ids.ActivityId.make("not-yours")

        yield* start({ id, key: 30 })

        const refused = yield* Effect.flip(update({ id, key: 31, sender: someoneElse }))

        assert.strictEqual(refused._tag, "ActivityNotFound")
      }))

    store.effect("an arrival on the phone ends the activity and tells the sender once", () =>
      Effect.gen(function*() {
        const id = Ids.ActivityId.make("trip")
        const activities = yield* Activities
        const outbox = yield* Outbox
        const report = {
          idempotencyKey: key(41),
          activityId: id,
          reason: "arrived" as const,
          state: progress(1),
          endedAt: Ids.EpochMillis.make(5)
        }

        yield* start({ id, key: 40 })

        const first = yield* activities.endedOnPhone(report)
        const again = yield* activities.endedOnPhone(report)
        const refused = yield* Effect.flip(update({ id, key: 42 }))
        const told = yield* outbox.pending(deployer)
        const ended = told.filter(Schema.is(Conversation.ActivityEndedDelivery))

        assert.deepStrictEqual([first.status, again.status], ["accepted", "duplicate"])
        assert.strictEqual(refused._tag, "ActivityNotFound")
        assert.strictEqual(ended.length, 1)
        assert.deepStrictEqual(ended.map((delivery) => [delivery.activityId, delivery.reason]), [[id, "arrived"]])
      }))
  })
})

describe("the activity feed a phone subscribes to", () => {
  layer(servicesOn(":memory:"))((store) => {
    store.effect("a new subscriber gets one snapshot of every live activity, then the changes after it", () =>
      Effect.gen(function*() {
        const activities = yield* Activities
        const live = Ids.ActivityId.make("still-live")
        const finished = Ids.ActivityId.make("finished")
        const later = Ids.ActivityId.make("started-later")
        const subscribed = yield* Deferred.make<void>()

        yield* start({ id: live, key: 50 })
        yield* start({ id: finished, key: 51 })
        yield* end({ id: finished, key: 52 })

        const watching = yield* activities.feed.pipe(
          Stream.tap(() => Deferred.succeed(subscribed, undefined)),
          Stream.take(3),
          Stream.runCollect,
          Effect.forkChild
        )

        yield* Deferred.await(subscribed)
        yield* update({ id: live, key: 53 })
        yield* start({ id: later, key: 54 })

        const events = yield* Fiber.join(watching)

        assert.deepStrictEqual(events, [
          Activity.Snapshot.make({ snapshot: [startOf(live)] }),
          updateOf(live, 0.5),
          startOf(later)
        ])
      }))
  })
})

describe("outbox delivery", () => {
  it.effect.prop(
    "a queued Live Activity push is sent once, however many times the outbox drains",
    { drains: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 6 })) },
    ({ drains }) =>
      Effect.gen(function*() {
        const sent = yield* SentPushes

        yield* start({ id: Ids.ActivityId.make("once"), key: 60 })
        yield* Effect.forEach(Array.range(1, drains), () => deliverDue, { discard: true })

        const pushed = yield* sent.activities

        assert.strictEqual(pushed.length, 1)
      }).pipe(Effect.provide(servicesOn(":memory:"))),
    { arbitrary: { runs: 10 } }
  )
})

const hookServer = Effect.gen(function*() {
  const calls = yield* Ref.make<ReadonlyArray<{ readonly key: string; readonly body: string }>>([])
  const server = yield* HttpServer.HttpServer

  yield* HttpServer.serveEffect(Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const body = yield* request.text
    const seen = yield* Ref.updateAndGet(calls, Array.append({ key: request.headers["idempotency-key"] ?? "", body }))

    return seen.length < 3 ? HttpServerResponse.text("not yet", { status: 503 }) : HttpServerResponse.text("ok")
  }).pipe(Effect.orDie))

  return { calls: Ref.get(calls), url: Ids.Url.make(`${NetAddress.formatUrlUnsafe(server.address, "http")}/hook`) }
})

const replyJson = Schema.encodeSync(Schema.fromJsonString(Conversation.Reply))

describe("reply webhooks", () => {
  it.effect("a reply is posted to the sender's webhook with its key, retried until a 2xx, then never again", () =>
    Effect.gen(function*() {
      const hook = yield* hookServer
      const surface = yield* PushSurface
      const conversations = yield* Conversations
      const notify: PushApi.Notify = { title: "Deploy sth-encode?", body: "Reply yes to ship it", replyTo: hook.url }
      const opened = yield* surface.notify({ sender: deployer, key: key(70), notify })
      const reply: Conversation.Reply = {
        idempotencyKey: key(71),
        conversationId: opened.conversationId,
        messageId: opened.messageId,
        viewId: Ids.ViewId.make("77777777-7777-4777-8777-777777777777"),
        nodeId: Ids.NodeId.make("reply"),
        action: ViewTree.ReplyAction.make({ value: "" }),
        input: "yes",
        sentAt: Ids.EpochMillis.make(1)
      }

      yield* conversations.acceptReply(reply)
      yield* deliverDue
      yield* TestClock.adjust("5 seconds")
      yield* deliverDue
      yield* TestClock.adjust("10 seconds")
      yield* deliverDue
      yield* TestClock.adjust("1 hour")
      yield* deliverDue

      const calls = yield* hook.calls

      assert.strictEqual(calls.length, 3)
      assert.deepStrictEqual(calls.map((call) => call.key), [reply.idempotencyKey, reply.idempotencyKey, reply.idempotencyKey])
      assert.deepStrictEqual(Array.dedupe(calls.map((call) => call.body)), [replyJson(reply)])
      assert.notStrictEqual(opened.conversationId, mainConversation)
    }).pipe(
      Effect.provide(Layer.merge(servicesOn(":memory:"), BunHttpServer.layer({ port: 0, hostname: "127.0.0.1" })))
    ))
})
