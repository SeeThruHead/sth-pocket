import { Activity, Conversation, Ids, LiveActivityPush, PhoneRpcs } from "@sth-pocket/protocol"
import { Array, Clock, Context, Effect, Layer, Match, Option, PubSub, Schema, Stream } from "effect"
import { SqlClient } from "effect/sql"
import { ConversationStore } from "../conversations/ConversationStore.ts"
import { Outbox } from "../outbox/Outbox.ts"
import { Devices } from "../push/Devices.ts"
import { type ActivityToken, LiveActivityJob, Pusher } from "../push/Pusher.ts"
import { ActivityStore, type DeviceToken } from "./ActivityStore.ts"
import * as Tracked from "./TrackedActivity.ts"

type Registration = typeof PhoneRpcs.DeviceRegistration.Type

type Accepted = { readonly id: Ids.ActivityId; readonly status: Conversation.Acceptance }

type Command<C> = { readonly sender: Ids.AgentId; readonly key: Ids.IdempotencyKey; readonly change: C }

const AcceptedId = Schema.fromJsonString(Schema.Struct({ id: Ids.ActivityId }))

const NoResult = Schema.fromJsonString(Schema.Struct({}))

const withEnvironment = (devices: ReadonlyArray<Registration>) => (token: DeviceToken): Option.Option<ActivityToken> =>
  Option.map(
    Array.findFirst(devices, (device) => device.deviceId === token.deviceId),
    (device) => ({ token: token.token, environment: device.environment })
  )

export class Activities extends Context.Service<Activities, {
  start(command: Command<Activity.Start>): Effect.Effect<Accepted>
  update(command: Command<Activity.Update>): Effect.Effect<Accepted, Activity.ActivityNotFound>
  end(command: Command<Activity.End>): Effect.Effect<Accepted, Activity.ActivityNotFound>
  endedOnPhone(report: typeof PhoneRpcs.ActivityEndedLocally.Type): Effect.Effect<
    typeof PhoneRpcs.ActivityEndAccepted.Type,
    Activity.ActivityNotFound
  >
  registerStartToken(request: typeof PhoneRpcs.ActivityStartToken.Type): Effect.Effect<void>
  registerUpdateToken(request: typeof PhoneRpcs.ActivityUpdateToken.Type): Effect.Effect<void, Activity.ActivityNotFound>
  readonly feed: Stream.Stream<Activity.FeedEvent>
  find(id: Ids.ActivityId): Effect.Effect<Option.Option<Tracked.TrackedActivity>>
}>()("sth-pocket/server/activities/Activities") {
  static readonly layer = Layer.effect(
    Activities,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const store = yield* ActivityStore
      const conversations = yield* ConversationStore
      const outbox = yield* Outbox
      const devices = yield* Devices
      const pusher = yield* Pusher
      const published = yield* PubSub.unbounded<Activity.Change>()

      const now = Clock.currentTimeMillis.pipe(Effect.map(Ids.EpochMillis.make))

      const tokensFor = Effect.fnUntraced(function*(change: Activity.Change) {
        const registered = yield* devices.all
        const tokens = yield* Match.valueTags(change, {
          start: () => store.startTokens,
          update: ({ id }) => store.updateTokens(id),
          end: ({ id }) => store.updateTokens(id)
        })

        return Array.getSomes(tokens.map(withEnvironment(registered)))
      })

      const publish = (change: Activity.Change) => sql.afterCommit(PubSub.publish(published, change).pipe(Effect.asVoid))

      const pushed = Effect.fnUntraced(function*(request: {
        readonly tracked: Tracked.TrackedActivity
        readonly change: Activity.Change
      }) {
        const tokens = yield* tokensFor(request.change)
        const payload = LiveActivityPush.build({ change: request.change, at: request.tracked.updatedAt })
        const jobs = pusher.activityTargets(tokens).map((target) => LiveActivityJob.make({ target, payload }))

        yield* store.put(request.tracked)
        yield* outbox.enqueueJobs(jobs)
        yield* publish(request.change)
      })

      const accepted = <E>(request: {
        readonly key: Ids.IdempotencyKey
        readonly kind: string
        readonly id: Ids.ActivityId
        readonly command: Effect.Effect<void, E>
      }) =>
        conversations.once({
          key: request.key,
          kind: request.kind,
          result: AcceptedId,
          command: Effect.as(request.command, { id: request.id })
        }).pipe(Effect.map((outcome) => ({ id: outcome.result.id, status: outcome.status })))

      const start = Effect.fn("Activities.start")(function*(command: Command<Activity.Start>) {
        return yield* accepted({
          key: command.key,
          kind: "activityStart",
          id: command.change.id,
          command: Effect.gen(function*() {
            const at = yield* now
            const tracked = Tracked.started({ sender: command.sender, start: command.change, at })

            yield* pushed({ tracked, change: command.change })
          })
        })
      })

      const update = Effect.fn("Activities.update")(function*(command: Command<Activity.Update>) {
        return yield* accepted({
          key: command.key,
          kind: "activityUpdate",
          id: command.change.id,
          command: Effect.gen(function*() {
            const found = yield* store.find(command.change.id)
            const at = yield* now
            const tracked = yield* Effect.fromResult(
              Tracked.updated({ found, sender: command.sender, update: command.change, at })
            )

            yield* pushed({ tracked, change: command.change })
          })
        })
      })

      const end = Effect.fn("Activities.end")(function*(command: Command<Activity.End>) {
        return yield* accepted({
          key: command.key,
          kind: "activityEnd",
          id: command.change.id,
          command: Effect.gen(function*() {
            const found = yield* store.find(command.change.id)
            const at = yield* now
            const tracked = yield* Effect.fromResult(Tracked.ended({ found, sender: command.sender, end: command.change, at }))

            yield* pushed({ tracked, change: command.change })
          })
        })
      })

      const endedOnPhone = Effect.fn("Activities.endedOnPhone")(
        function*(report: typeof PhoneRpcs.ActivityEndedLocally.Type) {
          const outcome = yield* conversations.once({
            key: report.idempotencyKey,
            kind: "activityEndedOnPhone",
            result: NoResult,
            command: Effect.gen(function*() {
              const found = yield* store.find(report.activityId)
              const tracked = yield* Effect.fromResult(Tracked.endedOnPhone({ found, report }))
              const deliveryId = yield* outbox.newDeliveryId

              yield* store.put(tracked)
              yield* outbox.enqueueDelivery({
                agentId: tracked.sender,
                delivery: Conversation.ActivityEndedDelivery.make({
                  deliveryId,
                  activityId: report.activityId,
                  reason: report.reason,
                  state: report.state,
                  endedAt: report.endedAt
                })
              })
              yield* publish(Tracked.asPhoneEnd(tracked))

              return {}
            })
          })

          return { status: outcome.status }
        }
      )

      const registerStartToken = Effect.fn("Activities.registerStartToken")(
        function*(request: typeof PhoneRpcs.ActivityStartToken.Type) {
          yield* conversations.transaction(store.putStartToken(request))
        }
      )

      const registerUpdateToken = Effect.fn("Activities.registerUpdateToken")(
        function*(request: typeof PhoneRpcs.ActivityUpdateToken.Type) {
          yield* conversations.transaction(Effect.gen(function*() {
            const found = yield* store.find(request.activityId)

            if (Option.isNone(found)) return yield* new Activity.ActivityNotFound({ id: request.activityId })

            yield* store.putUpdateToken(request)
          }))
        }
      )

      const feed = Stream.unwrap(Effect.gen(function*() {
        const { subscription, live } = yield* conversations.exclusive(Effect.all({
          subscription: PubSub.subscribe(published),
          live: store.live
        }))
        const snapshot: Activity.FeedEvent = Activity.Snapshot.make({ snapshot: live.map(Tracked.asStart) })

        return Stream.concat(Stream.succeed(snapshot), Stream.fromSubscription(subscription))
      }))

      return Activities.of({
        start,
        update,
        end,
        endedOnPhone,
        registerStartToken,
        registerUpdateToken,
        feed,
        find: store.find
      })
    })
  )
}
