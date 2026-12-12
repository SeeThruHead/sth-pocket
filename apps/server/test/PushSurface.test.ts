import { BunHttpServer, BunServices } from "@effect/platform-bun"
import { assert, describe, it } from "@effect/vitest"
import { pocket, PocketCliServices, version } from "@sth-pocket/cli/Pocket"
import { Activity, Conversation, Ids } from "@sth-pocket/protocol"
import { ConfigProvider, Context, Deferred, Effect, Fiber, FileSystem, Layer, Match, Option, Redacted, Schema, Stream } from "effect"
import { Command } from "effect/cli"
import { SecureRandom } from "effect/crypto"
import { FetchHttpClient, HttpServer } from "effect/http"
import { NetAddress } from "effect/net"
import { Tokens } from "../src/auth/Tokens.ts"
import { AgentClient, PhoneClient } from "../src/client/Clients.ts"
import { PocketServer } from "../src/PocketServer.ts"
import { databaseLayer } from "../src/store/Database.ts"
import { key, recordingPusher, testConfig } from "./support/TestServer.ts"

const serverLayer = PocketServer.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      recordingPusher,
      testConfig,
      databaseLayer(":memory:"),
      BunHttpServer.layer({ port: 0, hostname: "127.0.0.1" }),
      FetchHttpClient.layer
    )
  )
)

const deployer = Ids.AgentId.make("deployer")

const deviceId = Ids.DeviceId.make("88888888-8888-4888-8888-888888888888")

const isProgress = Schema.is(Activity.ProgressState)

const stateOf = (change: Activity.Change): Activity.State =>
  Match.valueTags(change, { start: ({ start }) => start.state, update: ({ update }) => update.state, end: ({ end }) => end.state })

const progressOf = (change: Activity.Change): Option.Option<number> =>
  Option.flatMap(Option.liftPredicate(stateOf(change), isProgress), (state) =>
    Match.valueTags(state.progress, { fraction: ({ value }) => Option.some(value), indeterminate: () => Option.none() }))

const cliEnvironment = (request: { readonly url: string; readonly token: Redacted.Redacted; readonly home: string }) =>
  ConfigProvider.layer(ConfigProvider.fromEnv({
    env: {
      HOME: request.home,
      POCKET_URL: request.url,
      POCKET_TOKEN: Redacted.value(request.token),
      POCKET_CLI_STATE: `${request.home}/state`
    }
  }))

const cliRun =(request: { readonly url: string; readonly token: Redacted.Redacted; readonly home: string }) =>
  (argv: ReadonlyArray<string>) =>
    Command.runWith(pocket, { version })(argv).pipe(
      Effect.provide(PocketCliServices.pipe(Layer.provideMerge(Layer.mergeAll(BunServices.layer, cliEnvironment(request)))))
    )

describe("the push surface, end to end", () => {
  it.live("CLI → server → phone: a start and two updates reach the phone, and its arrival reaches the sender", () =>
    Effect.gen(function*() {
      const tokens = yield* Tokens
      const fs = yield* FileSystem.FileSystem
      const server = yield* HttpServer.HttpServer
      const base = NetAddress.formatUrlUnsafe(server.address, "ws")
      const phoneToken = yield* tokens.mint({ kind: "phone", name: "test-phone" })
      const agentToken = yield* tokens.mint({ kind: "agent", name: deployer })
      const home = yield* fs.makeTempDirectoryScoped({ prefix: "pocket-cli-" })
      const pocketCli = cliRun({ url: base.replace(/^ws/, "http"), token: agentToken, home })
      const clients = yield* Layer.build(
        Layer.mergeAll(
          PhoneClient.layer({ url: `${base}/rpc/phone`, token: phoneToken }),
          AgentClient.layer({ url: `${base}/rpc/agent`, token: agentToken })
        )
      )
      const phone = Context.get(clients, PhoneClient)
      const agent = Context.get(clients, AgentClient)
      const subscribed = yield* Deferred.make<void>()

      const watching = yield* phone.SubscribeActivities({ deviceId }).pipe(
        Stream.tap(() => Deferred.succeed(subscribed, undefined)),
        Stream.take(4),
        Stream.runCollect,
        Effect.forkChild
      )
      const told = yield* agent.Connect({ agentId: deployer }).pipe(
        Stream.filter(Schema.is(Conversation.ActivityEndedDelivery)),
        Stream.runHead,
        Effect.flatMap(Effect.fromOption),
        Effect.forkChild
      )

      yield* Deferred.await(subscribed)
      yield* pocketCli(["activity", "start", "deploy-42", "--kind", "progress", "--title", "Deploy sth-encode", "--progress", "0.1", "--step", "build"])
      yield* pocketCli(["activity", "update", "deploy-42", "--progress", "0.5", "--step", "test"])
      yield* pocketCli(["activity", "update", "deploy-42", "--progress", "0.9", "--step", "ship"])

      const events = yield* Fiber.join(watching).pipe(Effect.timeout("10 seconds"))
      const changes = events.filter(Schema.is(Activity.Change))

      assert.deepStrictEqual(events[0], Activity.Snapshot.make({ snapshot: [] }))
      assert.deepStrictEqual(changes.map((change) => change.id), ["deploy-42", "deploy-42", "deploy-42"])
      assert.deepStrictEqual(changes.map((change) => change._tag), ["start", "update", "update"])
      assert.deepStrictEqual(changes.map(progressOf), [Option.some(0.1), Option.some(0.5), Option.some(0.9)])

      const arrived = yield* phone.ReportActivityEnded({
        idempotencyKey: key(900),
        activityId: Ids.ActivityId.make("deploy-42"),
        reason: "arrived",
        state: Activity.ProgressState.make({
          title: "Deploy sth-encode",
          subtitle: "",
          progress: Activity.KnownProgress.make({ value: 1 }),
          step: "ship",
          status: "done"
        }),
        endedAt: Ids.EpochMillis.make(1_765_541_000_000)
      })
      const ended = yield* Fiber.join(told).pipe(Effect.timeout("10 seconds"))

      assert.strictEqual(arrived.status, "accepted")
      assert.deepStrictEqual([ended.activityId, ended.reason], [Ids.ActivityId.make("deploy-42"), "arrived"])

      const afterArrival = yield* Effect.flip(pocketCli(["activity", "update", "deploy-42", "--progress", "0.95"]))

      assert.strictEqual(afterArrival._tag, "PushRefused")
    }).pipe(Effect.scoped, Effect.provide([serverLayer, SecureRandom.layerWebCrypto, BunServices.layer])))
})
