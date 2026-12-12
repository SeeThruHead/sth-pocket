import { Conversation, Ids } from "@sth-pocket/protocol"
import { Array, Clock, Context, Duration, Effect, HashSet, Layer, PubSub, Schema, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { SqlClient, SqlSchema } from "effect/sql"
import { LiveActivityJob, PushJob } from "../push/Pusher.ts"
import { ReplyWebhookJob } from "../replies/ReplyHooks.ts"

export const OutboxJob = Schema.Union([PushJob, LiveActivityJob, ReplyWebhookJob])
export type OutboxJob = typeof OutboxJob.Type

const DeliveryJson = Schema.fromJsonString(Conversation.Delivery)

const OutboxJobJson = Schema.fromJsonString(OutboxJob)

const encodeDelivery = Schema.encodeEffect(DeliveryJson)

const encodeJob = Schema.encodeEffect(OutboxJobJson)

const firstRetry = Duration.seconds(5)

const longestWait = Duration.hours(1)

const attemptsBeforeGivingUp = 12

export type DueJob = {
  readonly id: string
  readonly job: OutboxJob
  readonly attempts: number
}

const deliveryIdOf = (delivery: Conversation.Delivery): Ids.DeliveryId => delivery.deliveryId

const unsent = (sent: HashSet.HashSet<Ids.DeliveryId>, delivery: Conversation.Delivery) =>
  HashSet.has(sent, deliveryIdOf(delivery))
    ? [sent, []] as const
    : [HashSet.add(sent, deliveryIdOf(delivery)), [delivery]] as const

export const retryDelay = (attempts: number): Duration.Duration =>
  Duration.min(Duration.times(firstRetry, 2 ** Math.max(0, attempts - 1)), longestWait)

export class Outbox extends Context.Service<Outbox, {
  enqueueDelivery(request: {
    readonly agentId: Ids.AgentId
    readonly delivery: Conversation.Delivery
  }): Effect.Effect<void>
  enqueueJobs(jobs: ReadonlyArray<OutboxJob>): Effect.Effect<void>
  deliveriesFor(agentId: Ids.AgentId): Stream.Stream<Conversation.Delivery>
  pending(agentId: Ids.AgentId): Effect.Effect<ReadonlyArray<Conversation.Delivery>>
  acknowledge(request: { readonly agentId: Ids.AgentId; readonly deliveryId: Ids.DeliveryId }): Effect.Effect<void>
  readonly dueJobs: Effect.Effect<ReadonlyArray<DueJob>>
  jobDone(id: string): Effect.Effect<void>
  jobFailed(request: { readonly due: DueJob; readonly failure: string }): Effect.Effect<void>
  readonly jobWakeups: Stream.Stream<void>
  readonly newDeliveryId: Effect.Effect<Ids.DeliveryId>
}>()("sth-pocket/server/outbox/Outbox") {
  static readonly layer = Layer.effect(
    Outbox,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const random = yield* SecureRandom.SecureRandom
      const deliveryWakeups = yield* PubSub.unbounded<Ids.AgentId>()
      const jobWakeups = yield* PubSub.unbounded<void>()

      const pendingRows = SqlSchema.findAll({
        Request: Ids.AgentId,
        Result: Schema.Struct({ body: DeliveryJson }),
        execute: (agentId) =>
          sql`SELECT body FROM outbox
              WHERE kind = 'delivery' AND agent_id = ${agentId} AND done_at IS NULL
              ORDER BY created_at, rowid`
      })

      const dueRows = SqlSchema.findAll({
        Request: Schema.Int,
        Result: Schema.Struct({ id: Schema.String, body: OutboxJobJson, attempts: Schema.Int }),
        execute: (now) =>
          sql`SELECT id, body, attempts FROM outbox
              WHERE kind <> 'delivery' AND done_at IS NULL AND due_at <= ${now}
              ORDER BY due_at, rowid LIMIT 50`
      })

      const newDeliveryId = random.uuidV4().pipe(Effect.map(Ids.DeliveryId.make))

      const enqueueDelivery = Effect.fn("Outbox.enqueueDelivery")(
        function*(request: { readonly agentId: Ids.AgentId; readonly delivery: Conversation.Delivery }) {
          const body = yield* encodeDelivery(request.delivery)
          const now = yield* Clock.currentTimeMillis

          yield* sql`INSERT INTO outbox ${
            sql.insert({
              id: request.delivery.deliveryId,
              kind: "delivery",
              agent_id: request.agentId,
              body,
              created_at: now,
              due_at: now
            })
          }`
          yield* sql.afterCommit(PubSub.publish(deliveryWakeups, request.agentId).pipe(Effect.asVoid))
        },
        Effect.orDie
      )

      const enqueueJob = Effect.fnUntraced(function*(job: OutboxJob) {
        const id = yield* random.uuidV4()
        const body = yield* encodeJob(job)
        const now = yield* Clock.currentTimeMillis

        yield* sql`INSERT INTO outbox ${sql.insert({ id, kind: job._tag, agent_id: null, body, created_at: now, due_at: now })}`
      })

      const enqueueJobs = Effect.fn("Outbox.enqueueJobs")(
        function*(jobs: ReadonlyArray<OutboxJob>) {
          yield* Effect.forEach(jobs, enqueueJob, { discard: true })
          yield* sql.afterCommit(PubSub.publish(jobWakeups, undefined).pipe(Effect.asVoid))
        },
        Effect.orDie
      )

      const pending = (agentId: Ids.AgentId) =>
        pendingRows(agentId).pipe(
          Effect.map(Array.map((row) => row.body)),
          Effect.orDie
        )

      const deliveriesFor = (agentId: Ids.AgentId) =>
        Stream.unwrap(Effect.gen(function*() {
          const wakeups = yield* PubSub.subscribe(deliveryWakeups)
          const forThisAgent = Stream.fromSubscription(wakeups).pipe(Stream.filter((woken) => woken === agentId))

          return Stream.concat(Stream.make(agentId), forThisAgent).pipe(
            Stream.mapEffect(() => pending(agentId)),
            Stream.flatMap(Stream.fromIterable),
            Stream.mapAccum(HashSet.empty<Ids.DeliveryId>, unsent)
          )
        }))

      const acknowledge = Effect.fn("Outbox.acknowledge")(
        function*(request: { readonly agentId: Ids.AgentId; readonly deliveryId: Ids.DeliveryId }) {
          const now = yield* Clock.currentTimeMillis

          yield* sql`UPDATE outbox SET done_at = ${now}
                     WHERE id = ${request.deliveryId} AND agent_id = ${request.agentId} AND done_at IS NULL`
        },
        Effect.orDie
      )

      const dueJobs = Effect.gen(function*() {
        const now = yield* Clock.currentTimeMillis
        const rows = yield* dueRows(now)

        return rows.map((row) => ({ id: row.id, job: row.body, attempts: row.attempts }))
      }).pipe(Effect.orDie, Effect.withSpan("Outbox.dueJobs"))

      const jobDone = Effect.fn("Outbox.jobDone")(
        function*(id: string) {
          const now = yield* Clock.currentTimeMillis

          yield* sql`UPDATE outbox SET done_at = ${now}, attempts = attempts + 1 WHERE id = ${id}`
        },
        Effect.orDie
      )

      const jobFailed = Effect.fn("Outbox.jobFailed")(
        function*(request: { readonly due: DueJob; readonly failure: string }) {
          const now = yield* Clock.currentTimeMillis
          const attempts = request.due.attempts + 1
          const givenUp = attempts >= attemptsBeforeGivingUp ? now : null
          const dueAt = now + Duration.toMillis(retryDelay(attempts))

          yield* sql`UPDATE outbox
                     SET attempts = ${attempts}, due_at = ${dueAt}, failure = ${request.failure}, done_at = ${givenUp}
                     WHERE id = ${request.due.id}`
        },
        Effect.orDie
      )

      return Outbox.of({
        enqueueDelivery,
        enqueueJobs,
        deliveriesFor,
        pending,
        acknowledge,
        dueJobs,
        jobDone,
        jobFailed,
        jobWakeups: Stream.fromPubSub(jobWakeups),
        newDeliveryId
      })
    })
  )
}
