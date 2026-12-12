import { Activity, Ids, LiveActivityPush, PhoneRpcs } from "@sth-pocket/protocol"
import { Clock, Context, Effect, Layer, Match, PubSub, Ref, Schema, Stream } from "effect"

type Live = { readonly title: string; readonly state: Activity.State }

type LiveActivities = ReadonlyMap<Ids.ActivityId, Live>

export const Reports = Schema.Struct({
  startTokens: Schema.Array(PhoneRpcs.ActivityStartToken),
  updateTokens: Schema.Array(PhoneRpcs.ActivityUpdateToken),
  ended: Schema.Array(PhoneRpcs.ActivityEndedLocally)
})
export type Reports = typeof Reports.Type

const noReports: Reports = { startTokens: [], updateTokens: [], ended: [] }

const withLive = (live: LiveActivities, id: Ids.ActivityId, entry: Live): LiveActivities => new Map([...live, [id, entry]])

const without = (live: LiveActivities, id: Ids.ActivityId): LiveActivities =>
  new Map([...live].filter(([known]) => known !== id))

const updated = (live: LiveActivities, id: Ids.ActivityId, state: Activity.State): LiveActivities => {
  const known = live.get(id)
  return known === undefined ? live : withLive(live, id, { ...known, state })
}

const applied = (live: LiveActivities, change: Activity.Change): LiveActivities =>
  Match.valueTags(change, {
    start: ({ id, start }) => withLive(live, id, { title: start.title, state: start.state }),
    update: ({ id, update }) => updated(live, id, update.state),
    end: ({ id }) => without(live, id)
  })

const snapshotOf = (live: LiveActivities): Activity.FeedEvent =>
  Activity.Snapshot.make({
    snapshot: [...live].map(([id, entry]) => Activity.Start.make({ id, start: { title: entry.title, state: entry.state } }))
  })

export class Activities extends Context.Service<Activities, {
  readonly subscribe: Stream.Stream<Activity.FeedEvent>
  readonly apply: (change: Activity.Change) => Effect.Effect<LiveActivityPush.LiveActivityPayload>
  readonly registerStartToken: (token: typeof PhoneRpcs.ActivityStartToken.Type) => Effect.Effect<void>
  readonly registerUpdateToken: (token: typeof PhoneRpcs.ActivityUpdateToken.Type) => Effect.Effect<void>
  readonly reportEnded: (ended: typeof PhoneRpcs.ActivityEndedLocally.Type) => Effect.Effect<typeof PhoneRpcs.ActivityEndAccepted.Type>
  readonly reports: Effect.Effect<Reports>
  readonly reset: Effect.Effect<void>
}>()("dev/Activities") {
  static readonly layer = Layer.effect(
    Activities,
    Effect.gen(function* () {
      const live = yield* Ref.make<LiveActivities>(new Map())
      const reports = yield* Ref.make(noReports)
      const changes = yield* PubSub.unbounded<Activity.Change>()

      const apply = (change: Activity.Change) =>
        Effect.gen(function* () {
          const at = Ids.EpochMillis.make(yield* Clock.currentTimeMillis)
          yield* Ref.update(live, (current) => applied(current, change))
          yield* PubSub.publish(changes, change)
          yield* Effect.logInfo(`activity ${change._tag} ${change.id}`)

          return LiveActivityPush.build({ change, at })
        })

      const reportEnded = (ended: typeof PhoneRpcs.ActivityEndedLocally.Type) =>
        Ref.modify(reports, (current) => {
          const seen = current.ended.some((known) => known.idempotencyKey === ended.idempotencyKey)
          if (seen) return [{ status: "duplicate" as const }, current] as const

          return [{ status: "accepted" as const }, { ...current, ended: [...current.ended, ended] }] as const
        }).pipe(
          Effect.tap(() => Ref.update(live, (current) => without(current, ended.activityId))),
          Effect.tap(({ status }) => Effect.logInfo(`activity ${ended.activityId} ended on the phone: ${ended.reason} (${status})`))
        )

      return {
        subscribe: Stream.unwrap(
          Effect.gen(function* () {
            const subscription = yield* PubSub.subscribe(changes)
            const current = yield* Ref.get(live)

            return Stream.concat(Stream.succeed(snapshotOf(current)), Stream.fromSubscription(subscription))
          })
        ),
        apply,
        registerStartToken: (token) => Ref.update(reports, (current) => ({ ...current, startTokens: [...current.startTokens, token] })),
        registerUpdateToken: (token) => Ref.update(reports, (current) => ({ ...current, updateTokens: [...current.updateTokens, token] })),
        reportEnded,
        reports: Ref.get(reports),
        reset: Effect.andThen(Ref.set(live, new Map()), Ref.set(reports, noReports))
      }
    })
  )
}
