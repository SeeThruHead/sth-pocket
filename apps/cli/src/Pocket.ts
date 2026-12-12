import { Activity, Ids, PushApi, ViewTree } from "@sth-pocket/protocol"
import { Clock, Console, Effect, Layer, Option, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { SecureRandom } from "effect/crypto"
import { FetchHttpClient } from "effect/http"
import * as ActivityDraft from "./ActivityDraft.ts"
import { CliSettings } from "./CliSettings.ts"
import * as Moment from "./Moment.ts"
import { PocketApi } from "./PocketApi.ts"
import { SavedStates } from "./SavedStates.ts"

export const version = "0.1.0"

const acceptedJson = Schema.encodeSync(Schema.fromJsonString(PushApi.Accepted))

const decodeNotifyBody = Schema.decodeEffect(PushApi.NotifyBody)

const decodeActivityBody = Schema.decodeUnknownEffect(PushApi.ActivityBody)

const decodeState = Schema.decodeEffect(Activity.State)

const keyFlag = Flag.String("key").pipe(
  Flag.withSchema(Ids.IdempotencyKey),
  Flag.withDescription("Idempotency key (a UUID); a repeat with the same key pushes nothing. Generated when left out."),
  Flag.optional
)

const keyOf = Effect.fnUntraced(function*(given: Option.Option<Ids.IdempotencyKey>) {
  const random = yield* SecureRandom.SecureRandom
  const generated = yield* random.uuidV4()

  return Option.getOrElse(given, () => Ids.IdempotencyKey.make(generated))
})

const momentOf = Effect.fnUntraced(function*(request: { readonly flag: string; readonly text: Option.Option<string> }) {
  const now = yield* Clock.currentTimeMillis

  if (Option.isNone(request.text)) return Option.none<Ids.EpochMillis>()

  const at = Moment.at({ text: request.text.value, now: Ids.EpochMillis.make(now) })

  if (Option.isNone(at)) {
    return yield* new ActivityDraft.DraftIncomplete({
      message: `--${request.flag} takes +10m, +2h, an ISO time or epoch milliseconds, not ${request.text.value}.`
    })
  }

  return at
})

const push = Command.make(
  "push",
  {
    title: Argument.String("title").pipe(Argument.withDescription("The notification's title")),
    body: Flag.String("body").pipe(Flag.withDescription("The notification's body"), Flag.withDefault("")),
    view: Flag.FileSchema("view", ViewTree.View).pipe(Flag.withDescription("A JSON file holding a protocol view"), Flag.optional),
    priority: Flag.Literals("priority", ["passive", "active", "time-sensitive"]).pipe(
      Flag.withDescription("How much it may interrupt"),
      Flag.optional
    ),
    replyTo: Flag.String("reply-to").pipe(Flag.withDescription("A webhook URL that replies are posted to"), Flag.optional),
    replyable: Flag.Boolean("replyable").pipe(Flag.withDescription("Offer a text reply"), Flag.withDefault(false)),
    key: keyFlag
  },
  Effect.fn("pocket.push")(function*(input) {
    const api = yield* PocketApi
    const key = yield* keyOf(input.key)
    const view = yield* Effect.transposeOption(Option.map(input.view, Schema.encodeEffect(ViewTree.View)))
    const body = yield* decodeNotifyBody({
      key,
      notify: {
        title: input.title,
        body: input.body,
        ...Option.match(view, { onNone: () => ({}), onSome: (given) => ({ view: given }) }),
        ...Option.match(input.priority, { onNone: () => ({}), onSome: (priority) => ({ priority }) }),
        ...Option.match(input.replyTo, { onNone: () => ({}), onSome: (replyTo) => ({ replyTo }) }),
        ...(input.replyable ? { replyable: true } : {})
      }
    })
    const accepted = yield* api.push(body)

    yield* Console.log(acceptedJson(accepted))
  })
).pipe(
  Command.withDescription("Put a notification on Shane's phone"),
  Command.withExamples([
    { command: "pocket push \"Plex is down\" --body \"Exited 3 minutes ago\" --priority time-sensitive", description: "An alert" },
    { command: "pocket push \"Deploy?\" --reply-to https://example.test/hook", description: "Replies are posted to a webhook" }
  ])
)

const activityFlags = {
  id: Argument.String("id").pipe(Argument.withSchema(Ids.ActivityId), Argument.withDescription("The activity's id, e.g. deploy-42")),
  kind: Flag.Literals("kind", ActivityDraft.Kind.literals).pipe(Flag.withDescription("route, progress or countdown"), Flag.optional),
  state: Flag.FileSchema("state", Activity.State).pipe(Flag.withDescription("A JSON file holding the whole state"), Flag.optional),
  title: Flag.String("title").pipe(Flag.withDescription("The activity's title"), Flag.optional),
  subtitle: Flag.String("subtitle").pipe(Flag.withDescription("A progress activity's subtitle"), Flag.optional),
  step: Flag.String("step").pipe(Flag.withDescription("The current step (a route's next-step line)"), Flag.optional),
  status: Flag.Literals("status", Activity.Status.literals).pipe(Flag.withDescription("running, done or failed"), Flag.optional),
  progress: Flag.Finite("progress").pipe(Flag.withDescription("Progress from 0 to 1"), Flag.optional),
  indeterminate: Flag.Boolean("indeterminate").pipe(Flag.withDescription("Progress with no known fraction"), Flag.withDefault(false)),
  eta: Flag.String("eta").pipe(Flag.withDescription("When it should be done: +10m, an ISO time or epoch ms"), Flag.optional),
  target: Flag.String("target").pipe(Flag.withDescription("A countdown's target time: +10m, an ISO time or epoch ms"), Flag.optional),
  staleAt: Flag.String("stale-at").pipe(Flag.withDescription("When the shown state goes stale: +10m, an ISO time or epoch ms"), Flag.optional),
  key: keyFlag
}

type ActivityInput = Command.Command.Config.Infer<typeof activityFlags>

const draftedState = Effect.fnUntraced(function*(request: { readonly input: ActivityInput; readonly verb: ActivityDraft.Verb }) {
  const saved = yield* SavedStates
  const input = request.input
  const remembered = request.verb === "start" ? Option.none<Activity.State>() : yield* saved.read(input.id)
  const flags: ActivityDraft.Flags = {
    kind: input.kind,
    title: input.title,
    subtitle: input.subtitle,
    step: input.step,
    status: input.status,
    progress: input.progress,
    indeterminate: input.indeterminate,
    eta: yield* momentOf({ flag: "eta", text: input.eta }),
    target: yield* momentOf({ flag: "target", text: input.target })
  }
  const drafted = yield* Effect.fromResult(
    ActivityDraft.stateInput({ base: Option.orElse(input.state, () => remembered), flags, verb: request.verb })
  )

  return yield* decodeState(drafted)
})

const changeOf = Effect.fnUntraced(function*(request: {
  readonly input: ActivityInput
  readonly verb: ActivityDraft.Verb
  readonly state: Activity.State
  readonly dismiss: string
}) {
  const state = yield* Schema.encodeEffect(Activity.State)(request.state)
  const staleAt = yield* momentOf({ flag: "stale-at", text: request.input.staleAt })
  const timing = { state, ...Option.match(staleAt, { onNone: () => ({}), onSome: (at) => ({ staleAt: at }) }) }
  const title = Option.getOrElse(request.input.title, () => ActivityDraft.titleOf(request.state))
  const changes = {
    start: { id: request.input.id, start: { title, ...timing } },
    update: { id: request.input.id, update: timing },
    end: { id: request.input.id, end: { state, dismiss: request.dismiss } }
  }

  return changes[request.verb]
})

const activityCommand = (verb: ActivityDraft.Verb) =>
  Effect.fn(`pocket.activity.${verb}`)(function*(input: ActivityInput & { readonly dismiss?: string }) {
    const api = yield* PocketApi
    const saved = yield* SavedStates
    const state = yield* draftedState({ input, verb })
    const activity = yield* changeOf({ input, verb, state, dismiss: input.dismiss ?? "default" })
    const key = yield* keyOf(input.key)
    const body = yield* decodeActivityBody({ key, activity })
    const accepted = yield* api.push(body)

    yield* verb === "end" ? saved.forget(input.id) : saved.write({ id: input.id, state })
    yield* Console.log(acceptedJson(accepted))
  })

const start = Command.make("start", activityFlags, activityCommand("start")).pipe(
  Command.withDescription("Start a Live Activity"),
  Command.withExamples([
    {
      command: "pocket activity start deploy-42 --kind progress --title \"Deploy sth-encode\" --progress 0.1 --step build",
      description: "A deploy with a progress bar"
    },
    { command: "pocket activity start pizza --kind countdown --title \"Pizza\" --target +25m", description: "A countdown" }
  ])
)

const update = Command.make("update", activityFlags, activityCommand("update")).pipe(
  Command.withDescription("Update a running Live Activity; flags left out keep the last state this CLI sent"),
  Command.withExamples([{ command: "pocket activity update deploy-42 --progress 0.6 --step test", description: "Move the bar" }])
)

const end = Command.make(
  "end",
  {
    ...activityFlags,
    dismiss: Flag.String("dismiss").pipe(
      Flag.withDescription("immediate, default, or after-<n>m / after-<n>h (at most 4h)"),
      Flag.withDefault("default")
    )
  },
  activityCommand("end")
).pipe(
  Command.withDescription("End a Live Activity"),
  Command.withExamples([{ command: "pocket activity end deploy-42 --status done --dismiss after-15m", description: "Finish it" }])
)

const activity = Command.make("activity").pipe(
  Command.withDescription("Start, update and end Live Activities"),
  Command.withSubcommands([start, update, end])
)

export const pocket = Command.make("pocket").pipe(
  Command.withDescription("Notifications and Live Activities on Shane's phone, through the pocket server"),
  Command.withSubcommands([push, activity])
)

export const PocketCliServices = Layer.mergeAll(PocketApi.layer, SavedStates.layer, SecureRandom.layerWebCrypto).pipe(
  Layer.provide(CliSettings.layer),
  Layer.provide(FetchHttpClient.layer)
)
