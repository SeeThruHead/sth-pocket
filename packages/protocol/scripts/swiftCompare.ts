import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, FileSystem, Schema } from "effect"
import { Fixtures, futureNodes } from "./SwiftRoundTrip.ts"

class SwiftDisagrees extends Schema.TaggedError<SwiftDisagrees, { readonly brand: unique symbol }>()(
  "SwiftDisagrees",
  { part: Schema.String }
) {}

const decodeFixtures = Schema.decodeEffect(Schema.fromJsonString(Fixtures))

const viewsAgree = Schema.toEquivalence(Fixtures.fields.views)

const pushesAgree = Schema.toEquivalence(Fixtures.fields.pushes)

const eventsAgree = Schema.toEquivalence(Fixtures.fields.events)

const futureAgrees = Schema.toEquivalence(Fixtures.fields.future)

const activitiesAgree = Schema.toEquivalence(Fixtures.fields.activities)

const attributesAgree = Schema.toEquivalence(Fixtures.fields.attributes)

const endingsAgree = Schema.toEquivalence(Fixtures.fields.endings)

const readFixtures = Effect.fnUntraced(function* (path: string | undefined) {
  const fs = yield* FileSystem.FileSystem
  const file = yield* Effect.fromNullishOr(path)
  const json = yield* fs.readFileString(file)

  return yield* decodeFixtures(json)
})

const program = Effect.gen(function* () {
  const [sentPath, echoedPath] = process.argv.slice(2)
  const sent = yield* readFixtures(sentPath)
  const echoed = yield* readFixtures(echoedPath)
  const understood = futureNodes.map((node) => node.understood)

  if (!viewsAgree(sent.views, echoed.views)) return yield* new SwiftDisagrees({ part: "views" })
  if (!pushesAgree(sent.pushes, echoed.pushes)) return yield* new SwiftDisagrees({ part: "pushes" })
  if (!eventsAgree(sent.events, echoed.events)) return yield* new SwiftDisagrees({ part: "events" })
  if (!futureAgrees(understood, echoed.future)) return yield* new SwiftDisagrees({ part: "future components" })
  if (!activitiesAgree(sent.activities, echoed.activities)) return yield* new SwiftDisagrees({ part: "activity states" })
  if (!attributesAgree(sent.attributes, echoed.attributes)) return yield* new SwiftDisagrees({ part: "activity attributes" })
  if (!endingsAgree(sent.endings, echoed.endings)) return yield* new SwiftDisagrees({ part: "local activity endings" })

  yield* Effect.log(
    `Swift decoded and re-encoded ${sent.views.length} views, ${sent.pushes.length} pushes, ${sent.events.length} events, ${sent.future.length} unknown components and ${sent.activities.length} activity states unchanged`
  )
})

BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
