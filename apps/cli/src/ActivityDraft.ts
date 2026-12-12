import { Activity, Ids } from "@sth-pocket/protocol"
import { Match, Option, Result, Schema } from "effect"

export const Kind = Schema.Literals(["route", "progress", "countdown"])
export type Kind = typeof Kind.Type

export const Verb = Schema.Literals(["start", "update", "end"])
export type Verb = typeof Verb.Type

export type Flags = {
  readonly kind: Option.Option<Kind>
  readonly title: Option.Option<string>
  readonly subtitle: Option.Option<string>
  readonly step: Option.Option<string>
  readonly status: Option.Option<Activity.Status>
  readonly progress: Option.Option<number>
  readonly indeterminate: boolean
  readonly eta: Option.Option<Ids.EpochMillis>
  readonly target: Option.Option<Ids.EpochMillis>
}

export class DraftIncomplete extends Schema.TaggedError<DraftIncomplete, { readonly brand: unique symbol }>()(
  "DraftIncomplete",
  { message: Schema.String }
) {}

type StateInput = typeof Activity.State.Encoded

type Draft = Result.Result<StateInput, DraftIncomplete>

type Request = { readonly base: Option.Option<Activity.State>; readonly flags: Flags; readonly verb: Verb }

const incomplete = (message: string): Draft => Result.fail(new DraftIncomplete({ message }))

const either = <A>(given: Option.Option<A>, fallback: Option.Option<A>): Option.Option<A> =>
  Option.firstSomeOf([given, fallback])

const optionalEta = (eta: Option.Option<number>) =>
  Option.match(eta, { onNone: () => ({}), onSome: (value) => ({ eta: value }) })

const statusOf = (request: { readonly flags: Flags; readonly verb: Verb; readonly base: Option.Option<Activity.ProgressState> }) =>
  Option.getOrElse(
    either(request.flags.status, request.verb === "end" ? Option.some("done" as const) : Option.map(request.base, (base) => base.status)),
    () => "running" as const
  )

const finished = Activity.KnownProgress.make({ value: 1 })

const completionOf = (request: {
  readonly flags: Flags
  readonly base: Option.Option<Activity.ProgressState>
  readonly status: Activity.Status
}): Activity.Completion => {
  if (Option.isSome(request.flags.progress)) return Activity.KnownProgress.make({ value: request.flags.progress.value })
  if (request.flags.indeterminate) return Activity.Indeterminate.make({})
  if (request.status === "done") return finished

  return Option.getOrElse(Option.map(request.base, (base) => base.progress), () => Activity.Indeterminate.make({}))
}

const progressDraft = (request: Request): Draft => {
  const base = Option.filter(request.base, Schema.is(Activity.ProgressState))
  const flags = request.flags
  const status = statusOf({ flags, verb: request.verb, base })
  const title = either(flags.title, Option.map(base, (state) => state.title))

  if (Option.isNone(title)) return incomplete("A progress activity needs --title.")

  return Result.succeed({
    _tag: "progress",
    title: title.value,
    subtitle: Option.getOrElse(either(flags.subtitle, Option.map(base, (state) => state.subtitle)), () => ""),
    progress: completionOf({ flags, base, status }),
    step: Option.getOrElse(either(flags.step, Option.map(base, (state) => state.step)), () => ""),
    status,
    ...optionalEta(either(flags.eta, Option.flatMap(base, (state) => Option.fromUndefinedOr(state.eta))))
  })
}

const countdownDraft = (request: Request): Draft => {
  const base = Option.filter(request.base, Schema.is(Activity.CountdownState))
  const title = either(request.flags.title, Option.map(base, (state) => state.title))
  const target = either(request.flags.target, Option.map(base, (state) => state.target))

  if (Option.isNone(title)) return incomplete("A countdown activity needs --title.")
  if (Option.isNone(target)) return incomplete("A countdown activity needs --target (+10m, an ISO time or epoch ms).")

  return Result.succeed({ _tag: "countdown", title: title.value, target: target.value })
}

const routeDraft = (request: Request): Draft => {
  const base = Option.filter(request.base, Schema.is(Activity.RouteState))
  const flags = request.flags

  if (Option.isNone(base)) return incomplete("A route activity needs --state file.json the first time.")

  return Result.succeed({
    ...base.value,
    eta: Option.getOrElse(flags.eta, () => base.value.eta),
    progress: Option.getOrElse(flags.progress, () => base.value.progress),
    nextStep: Option.getOrElse(flags.step, () => base.value.nextStep)
  })
}

const drafts: Record<Kind, (request: Request) => Draft> = {
  route: routeDraft,
  progress: progressDraft,
  countdown: countdownDraft
}

const kindOf = (state: Activity.State): Kind =>
  Match.valueTags(state, { route: () => "route" as const, progress: () => "progress" as const, countdown: () => "countdown" as const })

export const stateInput = (request: Request): Draft => {
  const kind = either(request.flags.kind, Option.map(request.base, kindOf))

  if (Option.isNone(kind)) return incomplete("Say which kind of activity with --kind route|progress|countdown.")

  return drafts[kind.value](request)
}

export const titleOf = (state: Activity.State): string =>
  Match.valueTags(state, {
    route: ({ destination }) => destination.name,
    progress: ({ title }) => title,
    countdown: ({ title }) => title
  })
