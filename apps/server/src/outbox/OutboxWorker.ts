import { Effect, Layer, Match, Stream } from "effect"
import { ActivityStore } from "../activities/ActivityStore.ts"
import { Devices } from "../push/Devices.ts"
import { type LiveActivityJob, type PushJob, type PushOutcome, Pusher } from "../push/Pusher.ts"
import { ReplyHooks } from "../replies/ReplyHooks.ts"
import { type DueJob, Outbox } from "./Outbox.ts"

const pollEvery = "5 seconds"

const whenGone = (forget: Effect.Effect<void>) => (outcome: PushOutcome) => outcome === "gone" ? forget : Effect.void

export const deliverDue = Effect.gen(function*() {
  const outbox = yield* Outbox
  const pusher = yield* Pusher
  const devices = yield* Devices
  const activityStore = yield* ActivityStore
  const replyHooks = yield* ReplyHooks

  const forgetGoneDevice = (job: PushJob) =>
    Match.valueTags(job.target, {
      device: ({ registration }) => devices.forget(registration.deviceId),
      account: () => Effect.void
    })

  const forgetGoneActivityToken = (job: LiveActivityJob) =>
    Match.valueTags(job.target, {
      activityToken: ({ token }) => activityStore.forgetToken(token),
      simulator: () => Effect.void
    })

  const sent = (job: DueJob["job"]) =>
    Match.valueTags(job, {
      push: (push) => pusher.send(push).pipe(Effect.flatMap(whenGone(forgetGoneDevice(push)))),
      liveActivity: (activity) => pusher.sendActivity(activity).pipe(Effect.flatMap(whenGone(forgetGoneActivityToken(activity)))),
      replyWebhook: replyHooks.post
    })

  const deliver = (due: DueJob) =>
    sent(due.job).pipe(
      Effect.andThen(outbox.jobDone(due.id)),
      Effect.catchTags({
        PushFailed: (failure) => outbox.jobFailed({ due, failure: failure.message }),
        WebhookFailed: (failure) => outbox.jobFailed({ due, failure: failure.message })
      }),
      Effect.withSpan("OutboxWorker.deliver")
    )

  const due = yield* outbox.dueJobs

  yield* Effect.forEach(due, deliver, { discard: true })
})

export const OutboxWorker = Layer.effectDiscard(Effect.gen(function*() {
  const outbox = yield* Outbox

  yield* Stream.merge(outbox.jobWakeups, Stream.tick(pollEvery)).pipe(
    Stream.runForEach(() => deliverDue),
    Effect.forkScoped
  )
}))
