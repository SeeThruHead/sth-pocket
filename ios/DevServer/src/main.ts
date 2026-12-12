import { BunHttpServer, BunRuntime } from "@effect/platform-bun"
import { Activity, Conversation, Ids, LiveActivityPush, Patch, PhoneRpcs, Push } from "@sth-pocket/protocol"
import { Array, Clock, Config, Context, Effect, Layer, Option, PubSub, Ref, Result, Schema, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { Activities, Reports } from "./Activities.ts"
import { photoPng } from "./Photo.ts"
import { Rome } from "./Rome.ts"
import { answerFor, approvalOutcome, type Step } from "./Script.ts"

const assistant = Ids.AgentId.make("assistant")

const homelab = Ids.AgentId.make("homelab")

const conversationId = Ids.ConversationId.make("00000000-0000-4000-8000-00000000c001")

const romeThreadId = Ids.ThreadId.make("00000000-0000-4000-8000-00000000a001")

type Received = {
  readonly turns: ReadonlyArray<Conversation.NewTurn>
  readonly replies: ReadonlyArray<Conversation.Reply>
  readonly devices: ReadonlyArray<typeof PhoneRpcs.DeviceRegistration.Type>
}

type World = {
  readonly revision: number
  readonly conversation: Conversation.Conversation
  readonly threads: ReadonlyArray<Conversation.Thread>
  readonly entries: ReadonlyArray<Conversation.Entry>
  readonly turnKeys: ReadonlyMap<string, Ids.TurnId>
  readonly replyKeys: ReadonlySet<string>
  readonly received: Received
}

const uuid = (): string => crypto.randomUUID()

const millis = Ids.EpochMillis.make

const textPart = (text: string): Conversation.MessagePart => ({ _tag: "text", text })

const historyTurn = (fields: {
  readonly text: string
  readonly at: number
  readonly threadId?: Ids.ThreadId
}): Conversation.Turn => ({
  id: Ids.TurnId.make(uuid()),
  idempotencyKey: Ids.IdempotencyKey.make(uuid()),
  conversationId,
  content: { _tag: "text", text: fields.text },
  sentAt: millis(fields.at),
  addressedTo: assistant,
  ...(fields.threadId === undefined ? {} : { threadId: fields.threadId })
})

const message = (fields: {
  readonly agentId: Ids.AgentId
  readonly parts: ReadonlyArray<Conversation.MessagePart>
  readonly at: number
  readonly inReplyTo?: Ids.TurnId
  readonly title?: string
  readonly threadId?: Ids.ThreadId
  readonly status?: typeof Conversation.MessageStatus.Type
}): Conversation.AgentMessage => ({
  id: Ids.MessageId.make(uuid()),
  conversationId,
  agentId: fields.agentId,
  parts: fields.parts,
  status: fields.status ?? "complete",
  createdAt: millis(fields.at),
  ...(fields.inReplyTo === undefined ? {} : { inReplyTo: fields.inReplyTo }),
  ...(fields.title === undefined ? {} : { title: fields.title }),
  ...(fields.threadId === undefined ? {} : { threadId: fields.threadId })
})

const deployMessage = (at: number): Conversation.AgentMessage =>
  message({
    agentId: homelab,
    at,
    title: "Deploy sth-encode 2.3?",
    parts: [
      textPart("sth-encode 2.3 is built and its tests passed. Deploy it to STHBAZZ?"),
      { _tag: "view", viewId: Ids.ViewId.make(uuid()), view: Rome.deployView }
    ]
  })

const history = (now: number): ReadonlyArray<Conversation.Entry> => {
  const spendTurn = historyTurn({ text: "How much did I spend on food this week?", at: now - 7_200_000 })
  const tableTurn = historyTurn({ text: "Book a table for Saturday night?", at: now - 5_400_000, threadId: romeThreadId })

  return [
    { _tag: "turn", turn: spendTurn },
    {
      _tag: "message",
      message: message({
        agentId: assistant,
        at: now - 7_190_000,
        inReplyTo: spendTurn.id,
        parts: [
          { _tag: "toolCall", call: { id: Ids.ToolCallId.make("budget-0"), name: "budget.week", status: "done", summary: "Food, this week" } },
          textPart("You spent **€182** on food this week."),
          { _tag: "view", viewId: Ids.ViewId.make(uuid()), view: Rome.spendingView }
        ]
      })
    },
    { _tag: "turn", turn: tableTurn },
    {
      _tag: "message",
      message: message({
        agentId: assistant,
        at: now - 5_390_000,
        inReplyTo: tableTurn.id,
        threadId: romeThreadId,
        parts: [textPart("Roscioli has a table at 20:30 on Saturday. Want it?")]
      })
    },
    { _tag: "message", message: deployMessage(now - 3_600_000) }
  ]
}

const freshWorld = (now: number): World => ({
  revision: 1,
  conversation: { id: conversationId, title: "Shane and the assistant", createdAt: millis(now - 86_400_000), updatedAt: millis(now) },
  threads: [
    { id: romeThreadId, conversationId, title: "Rome trip", createdAt: millis(now - 6_000_000), updatedAt: millis(now - 5_390_000) }
  ],
  entries: history(now),
  turnKeys: new Map(),
  replyKeys: new Set(),
  received: { turns: [], replies: [], devices: [] }
})

const nextRevision = (world: World): Ids.Revision => Ids.Revision.make(world.revision + 1)

const appendText = (parts: ReadonlyArray<Conversation.MessagePart>, text: string): ReadonlyArray<Conversation.MessagePart> => {
  const last = Array.last(parts)
  if (Option.isSome(last) && last.value._tag === "text") {
    return [...parts.slice(0, -1), textPart(`${last.value.text}${text}`)]
  }

  return [...parts, textPart(text)]
}

const upsertCall = (parts: ReadonlyArray<Conversation.MessagePart>, part: typeof Conversation.ToolCallPart.Type) =>
  parts.some((existing) => existing._tag === "toolCall" && existing.call.id === part.call.id)
    ? parts.map((existing) => (existing._tag === "toolCall" && existing.call.id === part.call.id ? part : existing))
    : [...parts, part]

const patchView = (parts: ReadonlyArray<Conversation.MessagePart>, part: typeof Conversation.ViewPatchPart.Type) =>
  parts.map((existing) => {
    if (existing._tag !== "view" || existing.viewId !== part.viewId) return existing

    return Result.match(Patch.apply(existing.view, part.patch), {
      onFailure: () => existing,
      onSuccess: (view) => ({ ...existing, view })
    })
  })

const withPart = (
  message: Conversation.AgentMessage,
  part: Conversation.AnswerPart
): Conversation.AgentMessage => {
  switch (part._tag) {
    case "textDelta":
      return { ...message, parts: appendText(message.parts, part.text) }
    case "toolCall":
      return { ...message, parts: upsertCall(message.parts, part) }
    case "view":
      return { ...message, parts: [...message.parts, part] }
    case "viewPatch":
      return { ...message, parts: patchView(message.parts, part) }
    case "finished":
      return { ...message, status: part.reason === "done" ? "complete" : "failed" }
  }
}

class Pocket extends Context.Service<Pocket, {
  readonly subscribe: (
    request: typeof PhoneRpcs.SubscribeRequest.Type
  ) => Stream.Stream<Conversation.ConversationEvent, Conversation.ConversationNotFound>
  readonly sendTurn: (turn: Conversation.NewTurn) => Effect.Effect<typeof PhoneRpcs.TurnAccepted.Type, Conversation.ConversationNotFound>
  readonly sendReply: (reply: Conversation.Reply) => Effect.Effect<typeof PhoneRpcs.ReplyAccepted.Type, Conversation.ConversationNotFound>
  readonly register: (device: typeof PhoneRpcs.DeviceRegistration.Type) => Effect.Effect<void>
  readonly conversations: Effect.Effect<ReadonlyArray<Conversation.Conversation>>
  readonly threads: Effect.Effect<ReadonlyArray<Conversation.Thread>>
  readonly received: Effect.Effect<Received>
  readonly reset: Effect.Effect<void>
  readonly newAgentMessage: Effect.Effect<Conversation.AgentMessage>
  readonly findMessage: (id: string) => Effect.Effect<Option.Option<Conversation.AgentMessage>>
}>()("dev/Pocket") {
  static readonly layer = Layer.effect(
    Pocket,
    Effect.gen(function* () {
      const started = yield* Clock.currentTimeMillis
      const world = yield* Ref.make(freshWorld(started))
      const events = yield* PubSub.unbounded<Conversation.ConversationEvent>()

      const publish = (event: Conversation.ConversationEvent) => PubSub.publish(events, event)

      const addEntry = (entry: Conversation.Entry) =>
        Ref.modify(world, (current) => {
          const revision = nextRevision(current)
          const event: Conversation.ConversationEvent = { _tag: "entryAdded", revision, entry }

          return [event, { ...current, revision, entries: [...current.entries, entry] }] as const
        }).pipe(Effect.flatMap(publish))

      const addPart = (messageId: Ids.MessageId, part: Conversation.AnswerPart) =>
        Ref.modify(world, (current) => {
          const revision = nextRevision(current)
          const event: Conversation.ConversationEvent = { _tag: "answerPart", revision, messageId, part }
          const entries = current.entries.map((entry) =>
            entry._tag === "message" && entry.message.id === messageId ? { ...entry, message: withPart(entry.message, part) } : entry
          )

          return [event, { ...current, revision, entries }] as const
        }).pipe(Effect.flatMap(publish))

      const play = (messageId: Ids.MessageId, steps: ReadonlyArray<Step>) =>
        Effect.forEach(steps, (step) => Effect.sleep(step.delayMs).pipe(Effect.andThen(addPart(messageId, step.part))), {
          discard: true
        })

      const answer = (turn: Conversation.Turn, text: string) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const reply = message({
            agentId: assistant,
            at: now,
            inReplyTo: turn.id,
            status: "streaming",
            parts: [],
            ...(turn.threadId === undefined ? {} : { threadId: turn.threadId })
          })
          yield* Effect.sleep(250)
          yield* addEntry({ _tag: "message", message: reply })
          yield* play(reply.id, answerFor(text, uuid()))
        })

      const ensureThread = (threadId: Ids.ThreadId | undefined, title: string) =>
        Effect.gen(function* () {
          if (threadId === undefined) return
          const now = yield* Clock.currentTimeMillis
          const thread = yield* Ref.modify(world, (current) => {
            if (current.threads.some((existing) => existing.id === threadId)) return [Option.none(), current] as const
            const created: Conversation.Thread = { id: threadId, conversationId, title, createdAt: millis(now), updatedAt: millis(now) }
            const revision = nextRevision(current)

            return [Option.some({ revision, created }), { ...current, revision, threads: [...current.threads, created] }] as const
          })
          yield* Option.match(thread, {
            onNone: () => Effect.void,
            onSome: ({ revision, created }) => publish({ _tag: "threadChanged", revision, thread: created })
          })
        })

      const notFound = (id: Ids.ConversationId) => new Conversation.ConversationNotFound({ conversationId: id })

      const checkConversation = (id: Ids.ConversationId) =>
        id === conversationId ? Effect.void : Effect.fail(notFound(id))

      const turnText = (content: Conversation.TurnContent): string =>
        content._tag === "text" ? content.text : content.transcript

      const sendTurn = (newTurn: Conversation.NewTurn) =>
        Effect.gen(function* () {
          yield* checkConversation(newTurn.conversationId)
          const turnId = Ids.TurnId.make(uuid())
          const claimed = yield* Ref.modify(world, (current) => {
            const known = current.turnKeys.get(newTurn.idempotencyKey)
            if (known !== undefined) return [{ turnId: known, status: "duplicate" as const }, current] as const
            const received = { ...current.received, turns: [...current.received.turns, newTurn] }
            const turnKeys = new Map([...current.turnKeys, [newTurn.idempotencyKey, turnId]])

            return [{ turnId, status: "accepted" as const }, { ...current, turnKeys, received }] as const
          })
          yield* Effect.logInfo(`turn ${claimed.status}: ${turnText(newTurn.content)}`)
          if (claimed.status === "duplicate") return claimed
          const turn: Conversation.Turn = { ...newTurn, id: turnId, addressedTo: newTurn.addressedTo ?? assistant }
          yield* ensureThread(newTurn.threadId, turnText(newTurn.content).slice(0, 40))
          yield* addEntry({ _tag: "turn", turn })
          if (turn.addressedTo === assistant) yield* Effect.forkDetach(answer(turn, turnText(newTurn.content)))

          return claimed
        })

      const answerTo = (text: string) =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          yield* addEntry({ _tag: "message", message: message({ agentId: homelab, at: now, parts: [textPart(text)] }) })
        })

      const reactTo = (reply: Conversation.Reply) => {
        switch (reply.action._tag) {
          case "approve":
            return play(reply.messageId, approvalOutcome(true))
          case "deny":
            return play(reply.messageId, approvalOutcome(false))
          case "reply":
            return answerTo(reply.input === undefined ? `Got it: ${reply.action.value}.` : `Noted: ${reply.input}`)
        }
      }

      const sendReply = (reply: Conversation.Reply) =>
        Effect.gen(function* () {
          yield* checkConversation(reply.conversationId)
          const status = yield* Ref.modify(world, (current) => {
            if (current.replyKeys.has(reply.idempotencyKey)) return ["duplicate" as const, current] as const
            const received = { ...current.received, replies: [...current.received.replies, reply] }

            return ["accepted" as const, { ...current, replyKeys: new Set([...current.replyKeys, reply.idempotencyKey]), received }] as const
          })
          yield* Effect.logInfo(`reply ${status}: ${reply.action._tag} on ${reply.nodeId}`)
          if (status === "accepted") yield* Effect.forkDetach(reactTo(reply))

          return { status }
        })

      return {
        subscribe: (request) =>
          Stream.unwrap(
            Effect.gen(function* () {
              yield* checkConversation(request.conversationId)
              const subscription = yield* PubSub.subscribe(events)
              const current = yield* Ref.get(world)
              const snapshot: Conversation.ConversationEvent = {
                _tag: "snapshot",
                revision: Ids.Revision.make(current.revision),
                conversation: current.conversation,
                threads: current.threads,
                entries: current.entries
              }

              return Stream.concat(Stream.succeed(snapshot), Stream.fromSubscription(subscription))
            })
          ),
        sendTurn,
        sendReply,
        register: (device) =>
          Ref.update(world, (current) => ({
            ...current,
            received: { ...current.received, devices: [...current.received.devices, device] }
          })),
        conversations: Effect.map(Ref.get(world), (current) => [current.conversation]),
        threads: Effect.map(Ref.get(world), (current) => current.threads),
        received: Effect.map(Ref.get(world), (current) => current.received),
        reset: Effect.flatMap(Clock.currentTimeMillis, (now) => Ref.set(world, freshWorld(now))),
        newAgentMessage: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const created = deployMessage(now)
          yield* addEntry({ _tag: "message", message: created })

          return created
        }),
        findMessage: (id) =>
          Effect.map(Ref.get(world), (current) =>
            Array.findFirst(current.entries, (entry) =>
              entry._tag === "message" && entry.message.id === id ? Option.some(entry.message) : Option.none()
            )
          )
      }
    })
  )
}

const Handlers = PhoneRpcs.PhoneRpcs.toLayer(
  Effect.gen(function* () {
    const pocket = yield* Pocket
    const activities = yield* Activities

    return {
      Subscribe: pocket.subscribe,
      SendTurn: pocket.sendTurn,
      SendReply: pocket.sendReply,
      RegisterDevice: pocket.register,
      ListConversations: () => pocket.conversations,
      ListThreads: () => pocket.threads,
      SubscribeActivities: () => activities.subscribe,
      RegisterActivityStartToken: activities.registerStartToken,
      RegisterActivityUpdateToken: activities.registerUpdateToken,
      ReportActivityEnded: activities.reportEnded
    }
  })
)

const encodeReceived = Schema.encodeSync(
  Schema.Struct({
    turns: Schema.Array(Conversation.NewTurn),
    replies: Schema.Array(Conversation.Reply),
    devices: Schema.Array(PhoneRpcs.DeviceRegistration)
  })
)

const encodePush = Schema.encodeSync(Push.PushPayload)

const encodeActivityPush = Schema.encodeSync(LiveActivityPush.LiveActivityPayload)

const encodeReports = Schema.encodeSync(Reports)

const bundleId = "com.shanekeulen.pocket"

const firstView = (message: Conversation.AgentMessage) =>
  Array.findFirst(message.parts, (part) => (part._tag === "view" ? Option.some(part.view) : Option.none()))

const firstText = (message: Conversation.AgentMessage): string =>
  Option.getOrElse(
    Array.findFirst(message.parts, (part) => (part._tag === "text" ? Option.some(part.text) : Option.none())),
    () => ""
  )

const pushFor = (message: Conversation.AgentMessage) => ({
  ...encodePush(
    Push.build({
      title: message.title ?? message.agentId,
      body: firstText(message),
      conversationId: message.conversationId,
      messageId: message.id,
      interruption: "active",
      sound: true,
      ...Option.match(firstView(message), { onNone: () => ({}), onSome: (view) => ({ view }) })
    })
  ),
  "Simulator Target Bundle": bundleId
})

const AdminRoutes = Layer.effectDiscard(
  Effect.gen(function* () {
    const pocket = yield* Pocket
    const activities = yield* Activities
    const router = yield* HttpRouter.HttpRouter

    yield* router.add("GET", "/admin/received", Effect.map(pocket.received, (received) => HttpServerResponse.jsonUnsafe(encodeReceived(received))))
    yield* router.add("POST", "/admin/reset", Effect.as(Effect.andThen(pocket.reset, activities.reset), HttpServerResponse.text("reset\n")))
    yield* router.add(
      "POST",
      "/admin/activity",
      HttpServerRequest.schemaBodyJson(Activity.Change).pipe(
        Effect.flatMap(activities.apply),
        Effect.map((payload) => HttpServerResponse.jsonUnsafe({ ...encodeActivityPush(payload), "Simulator Target Bundle": bundleId })),
        Effect.catch((error) => Effect.succeed(HttpServerResponse.text(`${error}\n`, { status: 400 })))
      )
    )
    yield* router.add(
      "POST",
      "/admin/activity-push",
      HttpServerRequest.schemaBodyJson(Activity.Change).pipe(
        Effect.flatMap((change) => Effect.map(Clock.currentTimeMillis, (now) => LiveActivityPush.build({ change, at: Ids.EpochMillis.make(now) }))),
        Effect.map((payload) => HttpServerResponse.jsonUnsafe({ ...encodeActivityPush(payload), "Simulator Target Bundle": bundleId })),
        Effect.catch((error) => Effect.succeed(HttpServerResponse.text(`${error}\n`, { status: 400 })))
      )
    )
    yield* router.add("GET", "/admin/activity-reports", Effect.map(activities.reports, (reports) => HttpServerResponse.jsonUnsafe(encodeReports(reports))))
    yield* router.add("POST", "/admin/agent-message", Effect.map(pocket.newAgentMessage, (created) => HttpServerResponse.jsonUnsafe(pushFor(created))))
    yield* router.add(
      "GET",
      "/admin/push/:messageId",
      Effect.gen(function* () {
        const params = yield* HttpRouter.params
        const found = yield* pocket.findMessage(params["messageId"] ?? "")

        return Option.match(found, {
          onNone: () => HttpServerResponse.text("no such message\n", { status: 404 }),
          onSome: (created) => HttpServerResponse.jsonUnsafe(pushFor(created))
        })
      })
    )
    yield* router.add(
      "GET",
      "/photo/:name",
      Effect.map(HttpRouter.params, (params) =>
        HttpServerResponse.uint8Array(photoPng((params["name"] ?? "x").replace(/\.png$/, "")), { contentType: "image/png" })
      )
    )
  })
)

const Port = Config.Port("PORT").pipe(Config.withDefault(8795))

const ServerLive = Layer.unwrap(Effect.map(Port, (port) => BunHttpServer.layer({ port, hostname: "0.0.0.0" })))

const RpcRoute = RpcServer.layerHttp({ group: PhoneRpcs.PhoneRpcs, path: "/rpc", protocol: "websocket" })

const App = HttpRouter.serve(Layer.mergeAll(RpcRoute, AdminRoutes), { disableLogger: true }).pipe(
  Layer.provide(Handlers),
  Layer.provide([Pocket.layer, Activities.layer, RpcSerialization.layerJson]),
  Layer.provide(ServerLive)
)

BunRuntime.runMain(Layer.launch(App))
