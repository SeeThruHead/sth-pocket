import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Config, Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AskBody, Chat, Thread } from "./Chat.ts"
import { Messages, ReplyBody, ReplyOutcome } from "./Messages.ts"
import * as Notification from "./Notification.ts"
import * as ViewTree from "./ViewTree.ts"

const messagePath = HttpRouter.schemaPathParams(Schema.Struct({ id: Schema.String }))

const SeenAt = Schema.Struct({ lat: Schema.optionalKey(Schema.NumberFromString), lng: Schema.optionalKey(Schema.NumberFromString) })

const seenAtOf = (params: typeof SeenAt.Type) => {
  if (params.lat === undefined) return undefined
  if (params.lng === undefined) return undefined

  return { lat: params.lat, lng: params.lng }
}

const TelemetryBody = Schema.Struct({ event: Schema.String })

const VersionBody = Schema.Struct({ version: Schema.Literals([1, 2]) })

const decodeAsk = Schema.decodeUnknownEffect(Schema.fromJsonString(AskBody))

const placeFile = HttpRouter.schemaPathParams(Schema.Struct({ file: Schema.Literals(["armando.png", "ciambella.png", "sostegno.png", "supplizio.png"]) }))

const decodeReply = Schema.decodeUnknownEffect(Schema.fromJsonString(ReplyBody))

const Routes = (publicUrl: string) =>
  HttpRouter.addAll([
    HttpRouter.route("GET", "/health", Effect.succeed(HttpServerResponse.text("ok"))),
    HttpRouter.route(
      "GET",
      "/messages/:id/view",
      Effect.gen(function* () {
        const messages = yield* Messages
        const { id } = yield* messagePath
        const document = yield* messages.view(id)
        yield* Effect.logInfo(`served view revision ${document.revision}`)

        return yield* HttpServerResponse.schemaJson(ViewTree.ViewDocument)(document)
      })
    ),
    HttpRouter.route(
      "GET",
      "/messages/:id/push",
      Effect.gen(function* () {
        const messages = yield* Messages
        const { id } = yield* messagePath
        const document = yield* messages.view(id)

        return yield* HttpServerResponse.schemaJson(Notification.ApnsPayload)(
          Notification.payloadFor({ document, publicUrl })
        )
      })
    ),
    HttpRouter.route(
      "GET",
      "/messages/:id/sizes",
      Effect.gen(function* () {
        const messages = yield* Messages
        const { id } = yield* messagePath
        const document = yield* messages.view(id)

        return yield* HttpServerResponse.json(Notification.sizes({ document, publicUrl }))
      })
    ),
    HttpRouter.route(
      "POST",
      "/replies",
      Effect.gen(function* () {
        const messages = yield* Messages
        const request = yield* HttpServerRequest.HttpServerRequest
        const raw = yield* request.text
        const body = yield* decodeReply(raw)
        const outcome = yield* messages.reply(raw, body)

        return yield* HttpServerResponse.schemaJson(ReplyOutcome)(outcome)
      })
    ),
    HttpRouter.route(
      "POST",
      "/admin/version",
      Effect.gen(function* () {
        const messages = yield* Messages
        const { version } = yield* HttpServerRequest.schemaBodyJson(VersionBody)
        const revision = yield* messages.setVersion(version)

        return yield* HttpServerResponse.json({ version, revision })
      })
    ),
    HttpRouter.route(
      "GET",
      "/chat/threads/:id",
      Effect.gen(function* () {
        const chat = yield* Chat
        const { id } = yield* messagePath

        const seenAt = seenAtOf(yield* HttpServerRequest.schemaSearchParams(SeenAt))

        return yield* HttpServerResponse.schemaJson(Thread)(yield* chat.thread(id, seenAt))
      })
    ),
    HttpRouter.route(
      "POST",
      "/chat/messages",
      Effect.gen(function* () {
        const chat = yield* Chat
        const request = yield* HttpServerRequest.HttpServerRequest
        const raw = yield* request.text
        const body = yield* decodeAsk(raw)

        return yield* HttpServerResponse.schemaJson(Thread)(yield* chat.ask(raw, body))
      })
    ),
    HttpRouter.route(
      "GET",
      "/places/:file",
      Effect.gen(function* () {
        const { file } = yield* placeFile

        return yield* HttpServerResponse.file(new URL(`../assets/places/${file}`, import.meta.url).pathname)
      })
    ),
    HttpRouter.route(
      "POST",
      "/telemetry",
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const { event } = yield* HttpServerRequest.schemaBodyJson(TelemetryBody)
        yield* Effect.logInfo(`telemetry ${request.headers["user-agent"] ?? "?"}: ${event}`)

        return HttpServerResponse.empty({ status: 204 })
      })
    ),
    HttpRouter.route(
      "POST",
      "/admin/reset",
      Effect.gen(function* () {
        const messages = yield* Messages
        const revision = yield* messages.reset

        return yield* HttpServerResponse.json({ revision })
      })
    ),
    HttpRouter.route(
      "GET",
      "/graph.png",
      HttpServerResponse.file(new URL("../assets/graph.png", import.meta.url).pathname)
    )
  ])

const Main = Layer.unwrap(
  Effect.gen(function* () {
    const port = yield* Config.Int("PORT").pipe(Config.withDefault(8791))
    const publicUrl = yield* Config.String("PUBLIC_URL").pipe(Config.withDefault(`http://localhost:${port}`))
    const replyLog = yield* Config.String("REPLY_LOG").pipe(Config.withDefault("replies.log"))

    return HttpRouter.serve(Routes(publicUrl)).pipe(
      Layer.provide(Messages.layer({ publicUrl, replyLog })),
      Layer.provide(Chat.layer({ publicUrl, replyLog })),
      Layer.provide(BunHttpServer.layer({ port, hostname: "0.0.0.0" }))
    )
  })
)

Layer.launch(Main).pipe(BunRuntime.runMain)
