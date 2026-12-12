import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Context, Effect, Layer, Ref, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { appendFile } from "node:fs/promises"

const root = new URL("../..", import.meta.url).pathname
const port = Number(process.env.PORT ?? 8787)
const publicBase = process.env.PUBLIC_BASE ?? `http://localhost:${port}`

const BundleVersion = Schema.Literals(["v1", "v2"])
type BundleVersion = typeof BundleVersion.Type

const SwitchRequest = Schema.Struct({ version: BundleVersion })

const ReplyEnvelope = Schema.Struct({
  messageId: Schema.String,
  idempotencyKey: Schema.String,
  action: Schema.optionalKey(Schema.String),
  text: Schema.optionalKey(Schema.String)
})

const message = {
  id: "msg-deploy-encode-23",
  agent: "homelab",
  title: "Deploy sth-encode 2.3 to STHBAZZ?",
  status: { label: "waiting on you", tone: "amber" },
  markdown: "This moves the **encode worker** on STHBAZZ from 2.2 to 2.3. It adds the AV1 *film grain* preset and fixes the stuck-queue retry.",
  facts: [
    { key: "version", value: "2.2 → 2.3" },
    { key: "commits", value: "3" },
    { key: "tests", value: "green" }
  ],
  imageUrl: `${publicBase}/image.png`
}

class Bundles extends Context.Service<Bundles, {
  readonly current: Effect.Effect<{ readonly version: BundleVersion; readonly changedAt: number }>
  readonly switchTo: (version: BundleVersion) => Effect.Effect<number>
}>()("pocket-server/Bundles") {
  static readonly layer = Layer.effect(Bundles)(
    Effect.gen(function*() {
      const state = yield* Ref.make({ version: "v1" as BundleVersion, changedAt: Date.now() })
      return {
        current: Ref.get(state),
        switchTo: (version) => {
          const changedAt = Date.now()
          return Ref.set(state, { version, changedAt }).pipe(Effect.as(changedAt))
        }
      }
    })
  )
}

class Replies extends Context.Service<Replies, {
  readonly record: (raw: string) => Effect.Effect<{ readonly duplicate: boolean }, Schema.SchemaError>
}>()("pocket-server/Replies") {
  static readonly layer = Layer.effect(Replies)(
    Effect.gen(function*() {
      const seen = yield* Ref.make<ReadonlySet<string>>(new Set())
      const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(ReplyEnvelope))
      return {
        record: (raw) =>
          Effect.gen(function*() {
            const reply = yield* decode(raw)
            const duplicate = (yield* Ref.get(seen)).has(reply.idempotencyKey)
            yield* Ref.update(seen, (keys) => new Set([...keys, reply.idempotencyKey]))
            const line = `${new Date().toISOString()} reply ${duplicate ? "DUPLICATE " : ""}${raw}`
            yield* Effect.promise(() => appendLine(line))
            yield* Effect.log(line)
            return { duplicate }
          })
      }
    })
  )
}

const DriverCommand = Schema.Struct({
  kind: Schema.Literals(["press", "type", "submit"]),
  value: Schema.optionalKey(Schema.String)
})
type DriverCommand = typeof DriverCommand.Type

class Driver extends Context.Service<Driver, {
  readonly push: (command: DriverCommand) => Effect.Effect<void>
  readonly take: Effect.Effect<ReadonlyArray<DriverCommand>>
}>()("pocket-server/Driver") {
  static readonly layer = Layer.effect(Driver)(
    Effect.gen(function*() {
      const queue = yield* Ref.make<ReadonlyArray<DriverCommand>>([])
      return {
        push: (command) => Ref.update(queue, (commands) => [...commands, command]),
        take: Ref.getAndSet(queue, [])
      }
    })
  )
}

const appendLine =(line: string) => appendFile(`${root}server/replies.log`, `${line}\n`)

const bundleFile = (version: BundleVersion) => Bun.file(`${root}dist/${version}.js`)

const Routes = Layer.mergeAll(
  HttpRouter.add("GET", "/message/:id", HttpServerResponse.json(message)),
  HttpRouter.add("GET", "/image.png", Effect.promise(() => Bun.file(`${root}server/image.png`).bytes()).pipe(
    Effect.map((bytes) => HttpServerResponse.uint8Array(bytes, { contentType: "image/png" }))
  )),
  HttpRouter.add("GET", "/bundle/current", Effect.gen(function*() {
    const current = yield* (yield* Bundles).current
    return yield* HttpServerResponse.json(current)
  })),
  HttpRouter.add("GET", "/bundle/:version", Effect.gen(function*() {
    const params = yield* HttpRouter.schemaPathParams(Schema.Struct({ version: Schema.String }))
    const version = yield* Schema.decodeUnknownEffect(BundleVersion)(params.version.replace(/\.js$/, ""))
    const source = yield* Effect.promise(() => bundleFile(version).text())
    return HttpServerResponse.text(source, { contentType: "application/javascript" })
  })),
  HttpRouter.add("POST", "/admin/bundle", Effect.gen(function*() {
    const request = yield* HttpServerRequest.schemaBodyJson(SwitchRequest)
    const changedAt = yield* (yield* Bundles).switchTo(request.version)
    yield* Effect.log(`bundle switched to ${request.version} at ${changedAt}`)
    return yield* HttpServerResponse.json({ version: request.version, changedAt })
  })),
  HttpRouter.add("POST", "/debug/command", Effect.gen(function*() {
    const command = yield* HttpServerRequest.schemaBodyJson(DriverCommand)
    yield* (yield* Driver).push(command)
    return yield* HttpServerResponse.json({ queued: command })
  })),
  HttpRouter.add("GET", "/debug/next", Effect.gen(function*() {
    const next = yield* (yield* Driver).take
    return yield* HttpServerResponse.json(next)
  })),
  HttpRouter.add("POST", "/reply", Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const raw = yield* request.text
    const result = yield* (yield* Replies).record(raw)
    return yield* HttpServerResponse.json(result)
  }))
)

const Server = HttpRouter.serve(Routes).pipe(
  Layer.provide(Layer.mergeAll(Bundles.layer, Replies.layer, Driver.layer)),
  Layer.provide(BunHttpServer.layer({ port }))
)

BunRuntime.runMain(Layer.launch(Server))
