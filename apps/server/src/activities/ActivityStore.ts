import { Ids, PhoneRpcs } from "@sth-pocket/protocol"
import { Array, Clock, Context, Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import * as Tracked from "./TrackedActivity.ts"

export type DeviceToken = { readonly deviceId: Ids.DeviceId; readonly token: string }

const TrackedJson = Schema.fromJsonString(Tracked.TrackedActivity)

const encodeTracked = Schema.encodeEffect(TrackedJson)

const TokenRow = Schema.Struct({ device_id: Ids.DeviceId, token: Schema.String })

const tokenOf = (row: typeof TokenRow.Type): DeviceToken => ({ deviceId: row.device_id, token: row.token })

export class ActivityStore extends Context.Service<ActivityStore, {
  find(id: Ids.ActivityId): Effect.Effect<Option.Option<Tracked.TrackedActivity>>
  put(tracked: Tracked.TrackedActivity): Effect.Effect<void>
  readonly live: Effect.Effect<ReadonlyArray<Tracked.TrackedActivity>>
  putStartToken(request: typeof PhoneRpcs.ActivityStartToken.Type): Effect.Effect<void>
  putUpdateToken(request: typeof PhoneRpcs.ActivityUpdateToken.Type): Effect.Effect<void>
  readonly startTokens: Effect.Effect<ReadonlyArray<DeviceToken>>
  updateTokens(activityId: Ids.ActivityId): Effect.Effect<ReadonlyArray<DeviceToken>>
  forgetToken(token: string): Effect.Effect<void>
}>()("sth-pocket/server/activities/ActivityStore") {
  static readonly layer = Layer.effect(
    ActivityStore,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient

      const byId = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: Schema.Struct({ body: TrackedJson }),
        execute: (id) => sql`SELECT body FROM activities WHERE id = ${id}`
      })

      const liveRows = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Schema.Struct({ body: TrackedJson }),
        execute: () => sql`SELECT body FROM activities WHERE live = 1 ORDER BY updated_at, rowid`
      })

      const startTokenRows = SqlSchema.findAll({
        Request: Schema.Void,
        Result: TokenRow,
        execute: () => sql`SELECT device_id, token FROM activity_start_tokens ORDER BY updated_at`
      })

      const updateTokenRows = SqlSchema.findAll({
        Request: Schema.String,
        Result: TokenRow,
        execute: (activityId) => sql`SELECT device_id, token FROM activity_tokens WHERE activity_id = ${activityId}`
      })

      const find = (id: Ids.ActivityId) => byId(id).pipe(Effect.map(Option.map((row) => row.body)), Effect.orDie)

      const put = Effect.fn("ActivityStore.put")(
        function*(tracked: Tracked.TrackedActivity) {
          const body = yield* encodeTracked(tracked)
          const live = Tracked.isLive(tracked) ? 1 : 0

          yield* sql`INSERT INTO activities ${sql.insert({ id: tracked.id, live, body, updated_at: tracked.updatedAt })}
                     ON CONFLICT (id) DO UPDATE SET live = excluded.live, body = excluded.body, updated_at = excluded.updated_at`
        },
        Effect.orDie
      )

      const live = liveRows(undefined).pipe(
        Effect.map(Array.map((row) => row.body)),
        Effect.orDie,
        Effect.withSpan("ActivityStore.live")
      )

      const putStartToken = Effect.fn("ActivityStore.putStartToken")(
        function*(request: typeof PhoneRpcs.ActivityStartToken.Type) {
          const now = yield* Clock.currentTimeMillis

          yield* sql`INSERT INTO activity_start_tokens ${
            sql.insert({ device_id: request.deviceId, token: request.token, updated_at: now })
          } ON CONFLICT (device_id) DO UPDATE SET token = excluded.token, updated_at = excluded.updated_at`
        },
        Effect.orDie
      )

      const putUpdateToken = Effect.fn("ActivityStore.putUpdateToken")(
        function*(request: typeof PhoneRpcs.ActivityUpdateToken.Type) {
          const now = yield* Clock.currentTimeMillis

          yield* sql`INSERT INTO activity_tokens ${
            sql.insert({ activity_id: request.activityId, device_id: request.deviceId, token: request.token, updated_at: now })
          } ON CONFLICT (activity_id, device_id) DO UPDATE SET token = excluded.token, updated_at = excluded.updated_at`
        },
        Effect.orDie
      )

      const startTokens = startTokenRows(undefined).pipe(
        Effect.map(Array.map(tokenOf)),
        Effect.orDie,
        Effect.withSpan("ActivityStore.startTokens")
      )

      const updateTokens = (activityId: Ids.ActivityId) =>
        updateTokenRows(activityId).pipe(Effect.map(Array.map(tokenOf)), Effect.orDie)

      const forgetToken = Effect.fn("ActivityStore.forgetToken")(
        function*(token: string) {
          yield* sql`DELETE FROM activity_start_tokens WHERE token = ${token}`
          yield* sql`DELETE FROM activity_tokens WHERE token = ${token}`
        },
        Effect.orDie
      )

      return ActivityStore.of({
        find,
        put,
        live,
        putStartToken,
        putUpdateToken,
        startTokens,
        updateTokens,
        forgetToken
      })
    })
  )
}
