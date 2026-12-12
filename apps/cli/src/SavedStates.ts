import { Activity, type Ids } from "@sth-pocket/protocol"
import { Config, Context, Effect, FileSystem, Layer, Option, Path, Schema } from "effect"

const StateJson = Schema.fromJsonString(Activity.State)

export class SavedStates extends Context.Service<SavedStates, {
  read(id: Ids.ActivityId): Effect.Effect<Option.Option<Activity.State>>
  write(request: { readonly id: Ids.ActivityId; readonly state: Activity.State }): Effect.Effect<void>
  forget(id: Ids.ActivityId): Effect.Effect<void>
}>()("sth-pocket/cli/SavedStates") {
  static readonly layer = Layer.effect(
    SavedStates,
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const home = yield* Config.NonEmptyString("HOME").pipe(Effect.orDie)
      const directory = yield* Config.NonEmptyString("POCKET_CLI_STATE").pipe(
        Config.withDefault(path.join(home, ".local/state/sth-pocket/activities")),
        Effect.orDie
      )

      const fileOf = (id: Ids.ActivityId) => path.join(directory, `${id}.json`)

      const read = Effect.fn("SavedStates.read")(function*(id: Ids.ActivityId) {
        const text = yield* fs.readFileString(fileOf(id)).pipe(Effect.option)

        return Option.flatMap(text, Schema.decodeOption(StateJson))
      })

      const write = Effect.fn("SavedStates.write")(
        function*(request: { readonly id: Ids.ActivityId; readonly state: Activity.State }) {
          const json = yield* Schema.encodeEffect(StateJson)(request.state)

          yield* fs.makeDirectory(directory, { recursive: true })
          yield* fs.writeFileString(fileOf(request.id), json)
        },
        Effect.orDie
      )

      const forget = Effect.fn("SavedStates.forget")(
        function*(id: Ids.ActivityId) {
          yield* fs.remove(fileOf(id), { force: true })
        },
        Effect.orDie
      )

      return SavedStates.of({ read, write, forget })
    })
  )
}
