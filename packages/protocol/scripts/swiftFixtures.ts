import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Arbitrary, Effect, FileSystem, Schema } from "effect"
import * as Activity from "../src/Activity.ts"
import * as Conversation from "../src/Conversation.ts"
import * as PhoneRpcs from "../src/PhoneRpcs.ts"
import { ConversationId, MessageId } from "../src/Ids.ts"
import * as Push from "../src/Push.ts"
import { views } from "../test/support/Views.ts"
import { Fixtures, futureNodes } from "./SwiftRoundTrip.ts"

const pushContent = Arbitrary.all({
  title: Arbitrary.schema(Schema.String),
  body: Arbitrary.schema(Schema.String),
  view: views,
  conversationId: Arbitrary.schema(ConversationId),
  messageId: Arbitrary.schema(MessageId),
  interruption: Arbitrary.schema(Push.Interruption),
  sound: Arbitrary.schema(Schema.Boolean)
})

const encodeFixtures = Schema.encodeEffect(Schema.fromJsonString(Fixtures))

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const target = yield* Effect.fromNullishOr(process.argv[2])
  const sampledViews = yield* Arbitrary.sampleEffect(views, { count: 300, size: 30 })
  const sampledPushes = yield* Arbitrary.sampleEffect(pushContent, { count: 300, size: 30 })
  const sampledEvents = yield* Arbitrary.sampleEffect(Arbitrary.schema(Conversation.ThreadChanged), { count: 50 })
  const sampledActivities = yield* Arbitrary.sampleEffect(Arbitrary.schema(Activity.State), { count: 300, size: 30 })
  const sampledAttributes = yield* Arbitrary.sampleEffect(Arbitrary.schema(Activity.Attributes), { count: 50 })
  const sampledEndings = yield* Arbitrary.sampleEffect(Arbitrary.schema(PhoneRpcs.ActivityEndedLocally), { count: 50 })
  const json = yield* encodeFixtures({
    views: sampledViews,
    pushes: sampledPushes.map(Push.build),
    events: sampledEvents,
    future: futureNodes.map((node) => node.sent),
    activities: sampledActivities,
    attributes: sampledAttributes,
    endings: sampledEndings
  })

  yield* fs.writeFileString(target, json)
  yield* Effect.log(
    `wrote ${sampledViews.length} views, ${sampledPushes.length} pushes and ${sampledActivities.length} activity states to ${target}`
  )
})

BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
