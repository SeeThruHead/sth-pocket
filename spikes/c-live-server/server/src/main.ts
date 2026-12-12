import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { appendFile } from "node:fs/promises"
import { Config, Context, DateTime, Effect, Layer, Option, PubSub, Schema } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { Layout } from "./DeployApproval.ts"
import { PocketRpc } from "./PocketRpc.ts"
import { Sessions } from "./Sessions.ts"
import * as UiTree from "./UiTree.ts"

class Connections extends Context.Service<Connections, {
  readonly dropAll: Effect.Effect<void>
  readonly dropped: Effect.Effect<void, never, never>
}>()("pocket/Connections") {}

class LogWriteFailed extends Schema.TaggedError<LogWriteFailed>()("LogWriteFailed", {
  file: Schema.String
}) {}

const appendLine = (file: string, line: string) =>
  Effect.tryPromise({
    try: () => appendFile(file, `${line}\n`),
    catch: () => new LogWriteFailed({ file })
  }).pipe(Effect.catchTag("LogWriteFailed", (failure) => Effect.logWarning("log write failed", failure)))

const ClientRequest = Schema.Struct({ tag: Schema.String })

const logClientMessage = (message: unknown) =>
  Effect.gen(function*() {
    const isEvent = Schema.decodeUnknownOption(ClientRequest)(message).pipe(
      Option.exists((request) => request.tag === "SendEvent")
    )
    if (!isEvent) return
    const line = JSON.stringify({ ...Object(message), headers: undefined })
    const now = yield* DateTime.now
    yield* Effect.logInfo(`reply ${line}`)
    yield* appendLine("replies.log", `${DateTime.formatIso(now)} ${line}`)
  })

const RpcRoute = Layer.effectDiscard(
  Effect.gen(function*() {
    const { httpEffect, protocol } = yield* RpcServer.makeProtocolWithHttpEffectWebsocket
    const connections = yield* Connections
    const router = yield* HttpRouter.HttpRouter
    yield* router.add("GET", "/rpc", Effect.raceFirst(httpEffect, Effect.as(connections.dropped, HttpServerResponse.empty())))
    const loggingProtocol: typeof protocol = {
      ...protocol,
      run: (f) => protocol.run((clientId, message) => Effect.andThen(logClientMessage(message), f(clientId, message)))
    }
    yield* RpcServer.make(PocketRpc).pipe(
      Effect.provideService(RpcServer.Protocol, loggingProtocol),
      Effect.forkScoped
    )
  })
)

const ConnectionsLive = Layer.effect(
  Connections,
  Effect.gen(function*() {
    const drops = yield* PubSub.unbounded<void>()
    return {
      dropAll: PubSub.publish(drops, undefined).pipe(Effect.asVoid),
      dropped: PubSub.subscribe(drops).pipe(
        Effect.flatMap((subscription) => PubSub.take(subscription)),
        Effect.scoped,
        Effect.asVoid
      )
    }
  })
)

const RpcHandlers = PocketRpc.toLayer(
  Effect.gen(function*() {
    const sessions = yield* Sessions
    return {
      OpenView: (address) => sessions.open(address),
      SendEvent: (event) => sessions.send(event),
      ReportSamples: ({ samples }) =>
        Effect.forEach(samples, (sample) => appendLine("client-samples.jsonl", JSON.stringify(sample)))
          .pipe(Effect.asVoid)
    }
  })
)

const AdminRoutes = Layer.effectDiscard(
  Effect.gen(function*() {
    const sessions = yield* Sessions
    const connections = yield* Connections
    const router = yield* HttpRouter.HttpRouter
    yield* router.add(
      "POST",
      "/admin/layout/:layout",
      Effect.gen(function*() {
        const params = yield* HttpRouter.params
        const layout = yield* Schema.decodeUnknownEffect(Schema.NumberFromString.pipe(Schema.decodeTo(Layout)))(
          params.layout
        ).pipe(Effect.orDie)
        const views = yield* sessions.deployLayout(layout)
        yield* Effect.logInfo("layout deployed").pipe(Effect.annotateLogs({ layout, views }))
        return HttpServerResponse.jsonUnsafe({ layout, views })
      })
    )
    yield* router.add(
      "POST",
      "/admin/drop",
      Effect.as(connections.dropAll, HttpServerResponse.text("dropped\n"))
    )
    yield* router.add(
      "GET",
      "/tree/:messageId",
      Effect.gen(function*() {
        const params = yield* HttpRouter.params
        const root = yield* sessions.snapshot(params.messageId ?? "unknown")
        yield* Effect.logInfo("snapshot").pipe(Effect.annotateLogs({ bytes: UiTree.encodedSize(root) }))
        return HttpServerResponse.jsonUnsafe(root)
      })
    )
    yield* router.add(
      "GET",
      "/deploy.png",
      Effect.tryPromise(() => Bun.file("public/deploy.png").bytes()).pipe(
        Effect.orDie,
        Effect.map((bytes) => HttpServerResponse.uint8Array(bytes, { contentType: "image/png" }))
      )
    )
  })
)

const Port = Config.Port("PORT").pipe(Config.withDefault(8793))

const ServerLive = Layer.unwrap(
  Effect.map(Port, (port) => BunHttpServer.layer({ port, hostname: "0.0.0.0" }))
)

const App = HttpRouter.serve(Layer.mergeAll(RpcRoute, AdminRoutes), { disableLogger: true }).pipe(
  Layer.provide(RpcHandlers),
  Layer.provide([Sessions.layer, ConnectionsLive, RpcSerialization.layerJson]),
  Layer.provide(ServerLive)
)

BunRuntime.runMain(Layer.launch(App))

