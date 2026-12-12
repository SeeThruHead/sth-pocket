import { Effect, Layer, Match, Stream } from "effect"
import { Devices } from "../push/Devices.ts"
import { type PushOutcome, Pusher } from "../push/Pusher.ts"
import { type DuePush, Outbox } from "./Outbox.ts"

const pollEvery = "5 seconds"

export const PushWorker = Layer.effectDiscard(Effect.gen(function*() {
  const outbox = yield* Outbox
  const pusher = yield* Pusher
  const devices = yield* Devices

  const forgetGoneDevice = (push: DuePush) =>
    Match.valueTags(push.job.target, {
      device: ({ registration }) => devices.forget(registration.deviceId),
      account: () => Effect.void
    })

  const settle = (push: DuePush) =>
    Effect.fnUntraced(function*(outcome: PushOutcome) {
      if (outcome === "gone") yield* forgetGoneDevice(push)

      yield* outbox.pushSent(push.id)
    })

  const deliver = (push: DuePush) =>
    pusher.send(push.job).pipe(
      Effect.flatMap(settle(push)),
      Effect.catchTag("PushFailed", (failure) => outbox.pushFailed({ push, failure: failure.message })),
      Effect.withSpan("PushWorker.deliver")
    )

  const drain = Effect.gen(function*() {
    const due = yield* outbox.duePushes

    yield* Effect.forEach(due, deliver, { discard: true })
  })

  yield* Stream.merge(outbox.pushWakeups, Stream.tick(pollEvery)).pipe(
    Stream.runForEach(() => drain),
    Effect.forkScoped
  )
}))
