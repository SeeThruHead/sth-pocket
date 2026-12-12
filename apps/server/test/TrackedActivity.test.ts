import { describe, expect, it } from "@effect/vitest"
import { Activity, Ids } from "@sth-pocket/protocol"
import { Array, Match, Option, Result, Schema } from "effect"
import * as Tracked from "../src/activities/TrackedActivity.ts"

const id = Ids.ActivityId.make("deploy-42")

const Sender = Schema.Literals(["alpha", "beta"])

const at = Ids.EpochMillis.make(1_765_540_800_000)

const sameState = Schema.toEquivalence(Activity.State)

const Op = Schema.Union([
  Schema.TaggedStruct("start", { sender: Sender, state: Activity.State }),
  Schema.TaggedStruct("update", { sender: Sender, state: Activity.State }),
  Schema.TaggedStruct("end", { sender: Sender, state: Activity.State }),
  Schema.TaggedStruct("phoneEnd", { reason: Activity.EndReason, state: Activity.State })
])
type Op = typeof Op.Type

type Model = Option.Option<{ readonly owner: string; readonly live: boolean }>

type Step = { readonly found: Option.Option<Tracked.TrackedActivity>; readonly model: Model; readonly agreed: boolean }

const agent = (sender: string) => Ids.AgentId.make(sender)

const liveOwnedBy = (model: Model, sender: string): boolean =>
  Option.exists(model, (known) => known.live && known.owner === sender)

const isLive = (model: Model): boolean => Option.exists(model, (known) => known.live)

const transition = (found: Option.Option<Tracked.TrackedActivity>, op: Op) =>
  Match.valueTags(op, {
    start: ({ sender, state }) =>
      Result.succeed(Tracked.started({ sender: agent(sender), start: Activity.Start.make({ id, start: { title: "Deploy", state } }), at })),
    update: ({ sender, state }) =>
      Tracked.updated({ found, sender: agent(sender), update: Activity.Update.make({ id, update: { state } }), at }),
    end: ({ sender, state }) =>
      Tracked.ended({
        found,
        sender: agent(sender),
        end: Activity.End.make({ id, end: { state, dismiss: Activity.DismissByDefault.make({}) } }),
        at
      }),
    phoneEnd: ({ reason, state }) =>
      Tracked.endedOnPhone({
        found,
        report: { idempotencyKey: Ids.IdempotencyKey.make("00000000-0000-4000-8000-000000000001"), activityId: id, reason, state, endedAt: at }
      })
  })

const expected = (model: Model, op: Op): Option.Option<Model> =>
  Match.valueTags(op, {
    start: ({ sender }) => Option.some(Option.some({ owner: sender, live: true })),
    update: ({ sender }) => (liveOwnedBy(model, sender) ? Option.some(model) : Option.none()),
    end: ({ sender }) => (liveOwnedBy(model, sender) ? Option.some(Option.some({ owner: sender, live: false })) : Option.none()),
    phoneEnd: () => (isLive(model) ? Option.some(Option.map(model, (known) => ({ ...known, live: false }))) : Option.none())
  })

const step = (current: Step, op: Op): Step => {
  const result = transition(current.found, op)
  const predicted = expected(current.model, op)
  const agreed = Result.match(result, {
    onSuccess: (tracked) => Option.exists(predicted, (model) => isLive(model) === Tracked.isLive(tracked)) && sameState(tracked.state, op.state),
    onFailure: (error) => Option.isNone(predicted) && error.id === id
  })

  return {
    found: Result.match(result, { onSuccess: Option.some, onFailure: () => current.found }),
    model: Option.getOrElse(predicted, () => current.model),
    agreed: current.agreed && agreed
  }
}

describe("a tracked activity", () => {
  it.prop(
    "follows start, update and end, refuses an unknown, ended or someone else's activity, and ends on the phone once",
    { ops: Schema.Array(Op) },
    ({ ops }) => {
      const final = Array.reduce(ops, { found: Option.none(), model: Option.none(), agreed: true } satisfies Step, step)

      expect(final.agreed).toBe(true)
    }
  )

  it("an arrival on the phone ends a live activity with its reason and final state", () => {
    const state = Activity.CountdownState.make({ title: "Train", target: at })
    const started = Tracked.started({ sender: agent("alpha"), start: Activity.Start.make({ id, start: { title: "Train", state } }), at })
    const arrived = Tracked.endedOnPhone({
      found: Option.some(started),
      report: { idempotencyKey: Ids.IdempotencyKey.make("00000000-0000-4000-8000-000000000002"), activityId: id, reason: "arrived", state, endedAt: at }
    })

    expect(Result.map(arrived, (tracked) => tracked.status)).toEqual(Result.succeed(Tracked.EndedOnPhone.make({ reason: "arrived", at })))
  })
})
