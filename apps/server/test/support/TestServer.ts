import { BunServices } from "@effect/platform-bun"
import { Conversation, Ids } from "@sth-pocket/protocol"
import { Array, Context, Effect, Layer, Ref } from "effect"
import { FetchHttpClient } from "effect/http"
import { PushSettings, ServerConfig } from "../../src/config/ServerConfig.ts"
import { PocketServices } from "../../src/PocketServer.ts"
import { AccountTarget, type LiveActivityJob, type PushJob, Pusher, SimulatorTarget } from "../../src/push/Pusher.ts"
import { databaseLayer } from "../../src/store/Database.ts"

export const mainAgent = Ids.AgentId.make("assistant")

export const mainConversation = Ids.ConversationId.make("6f1c3c2e-6b7a-4d2e-9a51-1d6f3c9b2a10")

export const testConfig = Layer.succeed(
  ServerConfig,
  ServerConfig.of({
    host: "127.0.0.1",
    port: 0,
    databaseFile: ":memory:",
    mainAgent,
    mainConversation,
    push: PushSettings.Simulator({ macScript: "/nonexistent/mac.sh", bundleId: "com.example.test", device: "booted" })
  })
)

export class SentPushes extends Context.Service<SentPushes, {
  readonly all: Effect.Effect<ReadonlyArray<PushJob>>
  readonly activities: Effect.Effect<ReadonlyArray<LiveActivityJob>>
}>()("sth-pocket/server/test/SentPushes") {}

export const recordingPusher = Layer.effectContext(Effect.gen(function*() {
  const sent = yield* Ref.make<ReadonlyArray<PushJob>>([])
  const activities = yield* Ref.make<ReadonlyArray<LiveActivityJob>>([])

  return Context.make(
    Pusher,
    Pusher.of({
      targetsFor: () => [AccountTarget.make({})],
      send: (job) => Ref.update(sent, Array.append(job)).pipe(Effect.as("delivered" as const)),
      activityTargets: () => [SimulatorTarget.make({})],
      sendActivity: (job) => Ref.update(activities, Array.append(job)).pipe(Effect.as("delivered" as const))
    })
  ).pipe(Context.add(SentPushes, SentPushes.of({ all: Ref.get(sent), activities: Ref.get(activities) })))
}))

export const servicesOn = (filename: string) =>
  PocketServices.pipe(
    Layer.provideMerge(Layer.mergeAll(recordingPusher, testConfig, FetchHttpClient.layer)),
    Layer.provideMerge(databaseLayer(filename)),
    Layer.provideMerge(BunServices.layer)
  )

export const key = (n: number) => Ids.IdempotencyKey.make(`00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`)

export const typed = (text: string) => Conversation.TypedText.make({ text })

export const newTurn = (request: { readonly key: number; readonly text: string }): Conversation.NewTurn => ({
  idempotencyKey: key(request.key),
  conversationId: mainConversation,
  content: typed(request.text),
  sentAt: Ids.EpochMillis.make(1_765_500_000_000)
})
