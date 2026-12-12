import * as http2 from "node:http2"
import { PhoneRpcs, Push } from "@sth-pocket/protocol"
import { Clock, Context, Effect, FileSystem, Layer, Match, Option, Redacted, Result, Schedule, Schema } from "effect"
import { Base64, Base64Url } from "effect/encoding"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { type PushSettings, ServerConfig } from "../config/ServerConfig.ts"

type Registration = typeof PhoneRpcs.DeviceRegistration.Type

export const DeviceTarget = Schema.TaggedStruct("device", { registration: PhoneRpcs.DeviceRegistration })

export const AccountTarget = Schema.TaggedStruct("account", {})

export const PushTarget = Schema.Union([DeviceTarget, AccountTarget])
export type PushTarget = typeof PushTarget.Type

export const PushJob = Schema.Struct({ target: PushTarget, payload: Push.PushPayload })
export type PushJob = typeof PushJob.Type

export const PushOutcome = Schema.Literals(["delivered", "gone"])
export type PushOutcome = typeof PushOutcome.Type

export class PushFailed extends Schema.TaggedError<PushFailed, { readonly brand: unique symbol }>()("PushFailed", {
  message: Schema.String
}) {}

const waitPerAttempt = "15 seconds"

const retries = { times: 2, schedule: Schedule.exponential("500 millis") }

const tokenLifetime = "40 minutes"

const goneReasons: ReadonlyArray<string> = ["BadDeviceToken", "Unregistered", "DeviceTokenNotForTopic"]

const bundlePattern = /^[A-Za-z0-9.-]+$/

const payloadJson = Schema.encodeSync(Schema.fromJsonString(Push.PushPayload))

const headerJson = Schema.encodeSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Union([Schema.String, Schema.Int]))))

const ApnsAnswer = Schema.fromJsonString(Schema.Struct({ reason: Schema.String }))

const jwtPart = (fields: Record<string, string | number>) => Base64Url.encode(headerJson(fields))

const pkcs8Of = (pem: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(
    Result.getOrElse(
      Base64.decode(pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "")),
      () => new Uint8Array()
    )
  )

const devicesOnly = (environments: ReadonlyArray<typeof PhoneRpcs.PushEnvironment.Type>) =>
  (devices: ReadonlyArray<Registration>): ReadonlyArray<PushTarget> =>
    devices
      .filter((device) => environments.includes(device.environment))
      .map((registration) => DeviceTarget.make({ registration }))

const simulatorTargets = (devices: ReadonlyArray<Registration>): ReadonlyArray<PushTarget> => {
  const simulators = devicesOnly(["simulator"])(devices)

  return simulators.length === 0 ? [AccountTarget.make({})] : simulators
}

const simulatorPushCommand = (request: {
  readonly device: string
  readonly bundleId: string
  readonly payload: Push.PushPayload
}) =>
  [
    "f=$(mktemp)",
    `echo ${Base64.encode(payloadJson(request.payload))} | base64 -d > "$f"`,
    `xcrun simctl push ${request.device} ${request.bundleId} "$f"`,
    "status=$?",
    'rm -f "$f"',
    "exit $status"
  ].join("; ")

type Answer = { readonly status: number; readonly body: string }

const posted = (request: {
  readonly origin: string
  readonly path: string
  readonly headers: Record<string, string>
  readonly body: string
}) =>
  Effect.callback<Answer, PushFailed>((resume) => {
    const session = http2.connect(request.origin)
    const failed = (error: Error) => resume(new PushFailed({ message: `APNs could not be reached: ${error.message}` }))
    session.on("error", failed)
    const stream = session.request({ ":method": "POST", ":path": request.path, ...request.headers })
    stream.setEncoding("utf8")
    stream.on("error", failed)
    stream.on("response", (answered) => {
      void Array.fromAsync(stream).then((chunks) => {
        session.close()
        resume(Effect.succeed({ status: Number(answered[":status"]), body: chunks.join("") }))
      }, failed)
    })
    stream.end(request.body)

    return Effect.sync(() => session.destroy())
  })

const isGone = (answer: Answer): boolean =>
  (answer.status === 400 || answer.status === 410) &&
  Option.exists(Schema.decodeOption(ApnsAnswer)(answer.body), (decoded) => goneReasons.includes(decoded.reason))

const outcomeOf = (answer: Answer): Effect.Effect<PushOutcome, PushFailed> => {
  if (answer.status === 200) return Effect.succeed("delivered")
  if (isGone(answer)) return Effect.succeed("gone")

  return Effect.fail(new PushFailed({ message: `APNs refused the push with ${answer.status}: ${answer.body}` }))
}

const originFor = (registration: Registration) =>
  registration.environment === "production" ? "https://api.push.apple.com" : "https://api.sandbox.push.apple.com"

export class Pusher extends Context.Service<Pusher, {
  targetsFor(devices: ReadonlyArray<Registration>): ReadonlyArray<PushTarget>
  send(job: PushJob): Effect.Effect<PushOutcome, PushFailed>
}>()("sth-pocket/server/push/Pusher") {
  static readonly layerApns = (settings: Extract<PushSettings, { readonly _tag: "Apns" }>) =>
    Layer.effect(
      Pusher,
      Effect.gen(function*() {
        const fs = yield* FileSystem.FileSystem
        const pem = yield* fs.readFileString(settings.keyFile).pipe(
          Effect.mapError(() => new PushFailed({ message: `The APNs key ${settings.keyFile} could not be read.` }))
        )
        const key = Redacted.make(pem)

        const signed = Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis
          const unsigned = `${jwtPart({ alg: "ES256", kid: settings.keyId })}.${
            jwtPart({ iss: settings.teamId, iat: Math.floor(now / 1000) })
          }`
          const signature = yield* Effect.tryPromise({
            try: async () => {
              const imported = await crypto.subtle.importKey(
                "pkcs8",
                pkcs8Of(Redacted.value(key)),
                { name: "ECDSA", namedCurve: "P-256" },
                false,
                ["sign"]
              )

              return crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, imported, new TextEncoder().encode(unsigned))
            },
            catch: () => new PushFailed({ message: "The APNs signing key could not sign a token." })
          })

          return `${unsigned}.${Base64Url.encode(new Uint8Array(signature))}`
        })

        const token = yield* Effect.cachedWithTTL(signed, tokenLifetime)

        const sendToDevice = Effect.fnUntraced(function*(registration: Registration, payload: Push.PushPayload) {
          const bearer = yield* token

          return yield* posted({
            origin: originFor(registration),
            path: `/3/device/${registration.token}`,
            headers: {
              authorization: `bearer ${bearer}`,
              "apns-topic": settings.topic,
              "apns-push-type": "alert",
              "apns-priority": payload.aps["interruption-level"] === "passive" ? "5" : "10"
            },
            body: payloadJson(payload)
          }).pipe(
            Effect.timeoutOrElse({
              duration: waitPerAttempt,
              orElse: () => Effect.fail(new PushFailed({ message: `APNs did not answer within ${waitPerAttempt}.` }))
            }),
            Effect.flatMap(outcomeOf),
            Effect.retry(retries)
          )
        })

        const send = Effect.fn("Pusher.send")(function*(job: PushJob) {
          return yield* Match.valueTags(job.target, {
            device: ({ registration }) => sendToDevice(registration, job.payload),
            account: () => Effect.fail(new PushFailed({ message: "APNs pushes need a registered device." }))
          })
        })

        return Pusher.of({ targetsFor: devicesOnly(["production", "sandbox"]), send })
      })
    )

  static readonly layerSimulator = (settings: Extract<PushSettings, { readonly _tag: "Simulator" }>) =>
    Layer.effect(
      Pusher,
      Effect.gen(function*() {
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

        const send = Effect.fn("Pusher.send")(function*(job: PushJob) {
          const bundleId = Match.valueTags(job.target, {
            device: ({ registration }) => registration.bundleId,
            account: () => settings.bundleId
          })

          if (!bundlePattern.test(bundleId)) {
            return yield* new PushFailed({ message: `The bundle id ${bundleId} is not safe to pass to a shell.` })
          }

          if (!bundlePattern.test(settings.device)) {
            return yield* new PushFailed({ message: `The simulator ${settings.device} is not safe to pass to a shell.` })
          }

          const command = simulatorPushCommand({ device: settings.device, bundleId, payload: job.payload })

          yield* spawner.string(ChildProcess.make("bash", [settings.macScript, "run", command])).pipe(
            Effect.timeout("90 seconds"),
            Effect.mapError((cause) => new PushFailed({ message: `xcrun simctl push failed on the Mac mini: ${String(cause)}` }))
          )

          return "delivered" as const
        })

        return Pusher.of({ targetsFor: simulatorTargets, send })
      })
    )

  static readonly layerPushover = (settings: Extract<PushSettings, { readonly _tag: "Pushover" }>) =>
    Layer.effect(
      Pusher,
      Effect.gen(function*() {
        const client = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)

        const send = Effect.fn("Pusher.send")(
          function*(job: PushJob) {
            const alert = job.payload.aps.alert

            yield* HttpClientRequest.post("https://api.pushover.net/1/messages.json").pipe(
              HttpClientRequest.bodyUrlParams({
                token: Redacted.value(settings.token),
                user: Redacted.value(settings.user),
                title: alert.title,
                message: alert.body === "" ? alert.title : alert.body,
                priority: job.payload.aps["interruption-level"] === "time-sensitive" ? "1" : "0"
              }),
              client.execute,
              Effect.timeout(waitPerAttempt),
              Effect.retry(retries)
            )

            return "delivered" as const
          },
          Effect.mapError(() => new PushFailed({ message: "Pushover did not accept the message." }))
        )

        return Pusher.of({ targetsFor: () => [AccountTarget.make({})], send })
      })
    ).pipe(Layer.provide(FetchHttpClient.layer))

  static readonly layer = Layer.unwrap(Effect.gen(function*() {
    const config = yield* ServerConfig

    return Match.valueTags(config.push, {
      Apns: Pusher.layerApns,
      Simulator: Pusher.layerSimulator,
      Pushover: Pusher.layerPushover
    })
  }))
}
