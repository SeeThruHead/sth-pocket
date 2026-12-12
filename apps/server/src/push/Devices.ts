import { PhoneRpcs } from "@sth-pocket/protocol"
import type { Ids } from "@sth-pocket/protocol"
import { Array, Clock, Context, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"

type Registration = typeof PhoneRpcs.DeviceRegistration.Type

const RegistrationJson = Schema.fromJsonString(PhoneRpcs.DeviceRegistration)

const encodeRegistration = Schema.encodeEffect(RegistrationJson)

export class Devices extends Context.Service<Devices, {
  register(registration: Registration): Effect.Effect<void>
  readonly all: Effect.Effect<ReadonlyArray<Registration>>
  forget(deviceId: Ids.DeviceId): Effect.Effect<void>
}>()("sth-pocket/server/push/Devices") {
  static readonly layer = Layer.effect(
    Devices,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient

      const registered = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Schema.Struct({ body: RegistrationJson }),
        execute: () => sql`SELECT body FROM devices ORDER BY updated_at`
      })

      const register = Effect.fn("Devices.register")(
        function*(registration: Registration) {
          const body = yield* encodeRegistration(registration)
          const now = yield* Clock.currentTimeMillis

          yield* sql`
            INSERT INTO devices (device_id, body, updated_at) VALUES (${registration.deviceId}, ${body}, ${now})
            ON CONFLICT (device_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at
          `
        },
        Effect.orDie
      )

      const all = registered(undefined).pipe(
        Effect.map(Array.map((row) => row.body)),
        Effect.orDie,
        Effect.withSpan("Devices.all")
      )

      const forget = Effect.fn("Devices.forget")(
        function*(deviceId: Ids.DeviceId) {
          yield* sql`DELETE FROM devices WHERE device_id = ${deviceId}`
        },
        Effect.orDie
      )

      return Devices.of({ register, all, forget })
    })
  )
}
