import { AgentRpcs, Conversation, Ids, PhoneRpcs, Push } from "@sth-pocket/protocol"
import { Clock, Context, Effect, HashMap, Layer, Option, Predicate, Ref, Result, Schema, Stream } from "effect"
import { SecureRandom } from "effect/crypto"
import { ServerConfig } from "../config/ServerConfig.ts"
import { Outbox } from "../outbox/Outbox.ts"
import { Devices } from "../push/Devices.ts"
import { Pusher } from "../push/Pusher.ts"
import * as Timeline from "../timeline/Timeline.ts"
import { ConversationStore, type OwnedConversation } from "./ConversationStore.ts"
import { pushContentOf, threadTitle, turnText } from "./Notification.ts"
import * as StoredEvent from "./StoredEvent.ts"

type Acceptance = Conversation.Acceptance

const TurnResult = Schema.fromJsonString(Schema.Struct({ turnId: Ids.TurnId }))

const OpenedResult = Schema.fromJsonString(Schema.Struct({ messageId: Ids.MessageId, conversationId: Ids.ConversationId }))

const NoResult = Schema.fromJsonString(Schema.Struct({}))

const ThreadResult = Schema.fromJsonString(Conversation.Thread)

const messageNotFound = (messageId: Ids.MessageId) => new Conversation.MessageNotFound({ messageId })

const answerPush = { interruption: "active", sound: false } as const

const partsOfOutgoing = (outgoing: typeof AgentRpcs.OutgoingMessage.Type): ReadonlyArray<Conversation.MessagePart> => [
  ...(outgoing.body === "" ? [] : [Conversation.TextPart.make({ text: outgoing.body })]),
  ...(outgoing.view === undefined ? [] : [Conversation.ViewPart.make(outgoing.view)])
]

const threadOf = (message: Conversation.AgentMessage): { readonly threadId?: Ids.ThreadId } =>
  message.threadId === undefined ? {} : { threadId: message.threadId }

const conversationNotFound = (conversationId: Ids.ConversationId) => new Conversation.ConversationNotFound({ conversationId })

export class Conversations extends Context.Service<Conversations, {
  subscribe(request: typeof PhoneRpcs.SubscribeRequest.Type): Stream.Stream<Conversation.ConversationEvent, Conversation.ConversationNotFound>
  snapshot(conversationId: Ids.ConversationId): Effect.Effect<Timeline.State, Conversation.ConversationNotFound>
  acceptTurn(turn: Conversation.NewTurn): Effect.Effect<typeof PhoneRpcs.TurnAccepted.Type, Conversation.ConversationNotFound>
  acceptReply(reply: Conversation.Reply): Effect.Effect<
    typeof PhoneRpcs.ReplyAccepted.Type,
    Conversation.ConversationNotFound | Conversation.MessageNotFound
  >
  acceptDecision(decision: Conversation.ToolDecision): Effect.Effect<
    typeof PhoneRpcs.DecisionAccepted.Type,
    Conversation.ConversationNotFound | Conversation.MessageNotFound | Conversation.ToolCallNotFound
  >
  acceptThread(request: Conversation.NewThread): Effect.Effect<typeof PhoneRpcs.ThreadAccepted.Type, Conversation.ConversationNotFound>
  messageById(messageId: Ids.MessageId): Effect.Effect<Conversation.AgentMessage, Conversation.MessageNotFound>
  acceptAnswerChunk(request: {
    readonly agentId: Ids.AgentId
    readonly chunk: Conversation.AnswerChunk
  }): Effect.Effect<typeof AgentRpcs.ChunkAccepted.Type, Conversation.TurnNotFound | Conversation.UnknownAgent>
  openMessage(request: {
    readonly agentId: Ids.AgentId
    readonly message: typeof AgentRpcs.OutgoingMessage.Type
  }): Effect.Effect<typeof AgentRpcs.MessageOpened.Type, Conversation.ConversationNotFound | Conversation.UnknownAgent>
  readonly list: Effect.Effect<ReadonlyArray<Conversation.Conversation>>
  threads(conversationId: Ids.ConversationId): Effect.Effect<ReadonlyArray<Conversation.Thread>, Conversation.ConversationNotFound>
  message(messageId: Ids.MessageId): Effect.Effect<Option.Option<Conversation.AgentMessage>>
}>()("sth-pocket/server/conversations/Conversations") {
  static readonly layer = Layer.effect(
    Conversations,
    Effect.gen(function*() {
      const store = yield* ConversationStore
      const outbox = yield* Outbox
      const devices = yield* Devices
      const pusher = yield* Pusher
      const config = yield* ServerConfig
      const random = yield* SecureRandom.SecureRandom
      const watchers = yield* Ref.make(HashMap.empty<Ids.ConversationId, number>())

      const now = Clock.currentTimeMillis.pipe(Effect.map(Ids.EpochMillis.make))

      const uuid = random.uuidV4()

      const once = <A, E, R>(request: {
        readonly key: Ids.IdempotencyKey
        readonly kind: string
        readonly result: Schema.Codec<A, string>
        readonly command: Effect.Effect<A, E, R>
      }) =>
        store.transaction(Effect.gen(function*() {
          const remembered = yield* store.rememberedResult(request.key)

          if (Option.isSome(remembered)) {
            const result = yield* Schema.decodeEffect(request.result)(remembered.value).pipe(Effect.orDie)

            return { result, status: "duplicate" as Acceptance }
          }

          const result = yield* request.command
          const encoded = yield* Schema.encodeEffect(request.result)(result).pipe(Effect.orDie)

          yield* store.remember({ key: request.key, kind: request.kind, result: encoded })

          return { result, status: "accepted" as Acceptance }
        }))

      const existing = (conversationId: Ids.ConversationId) =>
        store.conversation(conversationId).pipe(
          Effect.flatMap(Effect.fromOption),
          Effect.mapError(() => conversationNotFound(conversationId))
        )

      const openConversation = Effect.fnUntraced(function*(request: {
        readonly id: Ids.ConversationId
        readonly agentId: Ids.AgentId
      }) {
        const at = yield* now
        const opened: OwnedConversation = {
          agentId: request.agentId,
          conversation: { id: request.id, title: request.agentId, createdAt: at, updatedAt: at }
        }

        yield* store.append({ conversationId: request.id, event: StoredEvent.ConversationOpened.make(opened) })
        yield* store.putConversation(opened)

        return opened
      })

      const conversationOfAgent = Effect.fnUntraced(function*(agentId: Ids.AgentId) {
        const found = yield* store.conversationOfAgent(agentId)

        if (Option.isSome(found)) return found.value

        if (agentId === config.mainAgent) return yield* openConversation({ id: config.mainConversation, agentId })

        const id = yield* uuid.pipe(Effect.map((value) => Ids.ConversationId.make(value)))

        return yield* openConversation({ id, agentId })
      })

      const openThread = Effect.fnUntraced(function*(request: {
        readonly conversationId: Ids.ConversationId
        readonly threadId: Ids.ThreadId
        readonly title: string
      }) {
        const at = yield* now
        const thread: Conversation.Thread = {
          id: request.threadId,
          conversationId: request.conversationId,
          title: threadTitle(request.title),
          createdAt: at,
          updatedAt: at
        }

        yield* store.append({ conversationId: request.conversationId, event: StoredEvent.ThreadOpened.make({ thread }) })
        yield* store.putThread(thread)

        return thread
      })

      const retitled = Effect.fnUntraced(function*(thread: Conversation.Thread, title: string) {
        if (thread.title !== "" || title.trim() === "") return thread

        const named: Conversation.Thread = { ...thread, title: threadTitle(title), updatedAt: yield* now }

        yield* store.append({ conversationId: thread.conversationId, event: StoredEvent.ThreadRetitled.make({ thread: named }) })
        yield* store.putThread(named)

        return named
      })

      const ensureThread = Effect.fnUntraced(function*(request: {
        readonly conversationId: Ids.ConversationId
        readonly threadId: Ids.ThreadId | undefined
        readonly title: string
      }) {
        const threadId = request.threadId

        if (threadId === undefined) return

        const known = yield* store.thread(threadId)

        yield* Option.match(known, {
          onNone: () => openThread({ conversationId: request.conversationId, threadId, title: request.title }),
          onSome: (thread) => retitled(thread, request.title)
        })
      })

      const messageById = Effect.fn("Conversations.messageById")(function*(messageId: Ids.MessageId) {
        const found = yield* store.message(messageId)

        if (Option.isNone(found)) return yield* messageNotFound(messageId)

        return found.value
      })

      const messageIn = Effect.fnUntraced(function*(request: {
        readonly conversationId: Ids.ConversationId
        readonly messageId: Ids.MessageId
      }) {
        yield* existing(request.conversationId)

        const message = yield* messageById(request.messageId)

        if (message.conversationId !== request.conversationId) return yield* messageNotFound(request.messageId)

        return message
      })

      const addEntry = Effect.fnUntraced(function*(request: {
        readonly conversationId: Ids.ConversationId
        readonly event: StoredEvent.StoredEvent
        readonly entry: Conversation.Entry
      }) {
        const revision = yield* store.append({ conversationId: request.conversationId, event: request.event })

        yield* store.putEntry({ conversationId: request.conversationId, revision, entry: request.entry })
      })

      const enqueuePushFor = Effect.fnUntraced(function*(
        message: Conversation.AgentMessage,
        options: { readonly interruption: Push.Interruption; readonly sound: boolean }
      ) {
        const registered = yield* devices.all
        const payload = Push.build(pushContentOf(message, options))

        yield* outbox.enqueuePushes(pusher.targetsFor(registered).map((target) => ({ target, payload })))
      })

      const isWatched = (conversationId: Ids.ConversationId) =>
        Ref.get(watchers).pipe(Effect.map((watching) => Option.exists(HashMap.get(watching, conversationId), (count) => count > 0)))

      const watch = (conversationId: Ids.ConversationId, change: number) =>
        Ref.update(watchers, HashMap.modifyAt(conversationId, (count) => Option.some(Option.getOrElse(count, () => 0) + change)))

      const snapshot = Effect.fn("Conversations.snapshot")(function*(conversationId: Ids.ConversationId) {
        const owned = yield* existing(conversationId)
        const threads = yield* store.threads(conversationId)
        const entries = yield* store.entries(conversationId)
        const revision = yield* store.revisionOf(conversationId)

        return Conversation.Snapshot.make({ revision, conversation: owned.conversation, threads, entries })
      })

      const subscribe = (request: typeof PhoneRpcs.SubscribeRequest.Type) =>
        Stream.unwrap(Effect.gen(function*() {
          const { changes, current } = yield* store.exclusive(Effect.all({
            changes: store.changes,
            current: snapshot(request.conversationId)
          }))

          yield* watch(request.conversationId, 1)

          const later = Stream.fromSubscription(changes).pipe(
            Stream.filter((change) => change.conversationId === request.conversationId),
            Stream.map((change) => change.event),
            Stream.filter((event) => event.revision > current.revision)
          )

          const first: Conversation.ConversationEvent = current

          return Stream.concat(Stream.make(first), later).pipe(
            Stream.ensuring(watch(request.conversationId, -1))
          )
        }))

      const acceptTurn = Effect.fn("Conversations.acceptTurn")(function*(turn: Conversation.NewTurn) {
        const outcome = yield* once({
          key: turn.idempotencyKey,
          kind: "turn",
          result: TurnResult,
          command: Effect.gen(function*() {
            const owned = yield* existing(turn.conversationId)
            const turnUuid = yield* uuid
            const id = Ids.TurnId.make(turnUuid)
            const accepted: Conversation.Turn = { ...turn, id, addressedTo: turn.addressedTo ?? owned.agentId }
            const deliveryId = yield* outbox.newDeliveryId

            yield* ensureThread({ conversationId: turn.conversationId, threadId: turn.threadId, title: turnText(turn.content) })
            yield* addEntry({
              conversationId: turn.conversationId,
              event: StoredEvent.TurnAccepted.make({ turn: accepted }),
              entry: Conversation.TurnEntry.make({ turn: accepted })
            })
            yield* outbox.enqueueDelivery({
              agentId: accepted.addressedTo,
              delivery: Conversation.TurnDelivery.make({ deliveryId, turn: accepted })
            })

            return { turnId: id }
          })
        })

        return { turnId: outcome.result.turnId, status: outcome.status }
      })

      const acceptReply = Effect.fn("Conversations.acceptReply")(function*(reply: Conversation.Reply) {
        const outcome = yield* once({
          key: reply.idempotencyKey,
          kind: "reply",
          result: NoResult,
          command: Effect.gen(function*() {
            const message = yield* messageIn(reply)
            const deliveryId = yield* outbox.newDeliveryId

            yield* store.append({ conversationId: reply.conversationId, event: StoredEvent.ReplyAccepted.make({ reply }) })
            yield* outbox.enqueueDelivery({
              agentId: message.agentId,
              delivery: Conversation.ReplyDelivery.make({ deliveryId, reply, ...threadOf(message) })
            })

            return {}
          })
        })

        return { status: outcome.status }
      })

      const acceptDecision = Effect.fn("Conversations.acceptDecision")(function*(decision: Conversation.ToolDecision) {
        const outcome = yield* once({
          key: decision.idempotencyKey,
          kind: "decision",
          result: NoResult,
          command: Effect.gen(function*() {
            const message = yield* messageIn(decision)

            if (!Timeline.hasToolCall(message, decision.toolCallId)) {
              return yield* new Conversation.ToolCallNotFound({ messageId: message.id, toolCallId: decision.toolCallId })
            }

            const deliveryId = yield* outbox.newDeliveryId

            yield* store.append({ conversationId: decision.conversationId, event: StoredEvent.ToolDecided.make({ decision }) })
            yield* outbox.enqueueDelivery({
              agentId: message.agentId,
              delivery: Conversation.ToolDecisionDelivery.make({ deliveryId, decision, ...threadOf(message) })
            })

            return {}
          })
        })

        return { status: outcome.status }
      })

      const acceptThread = Effect.fn("Conversations.acceptThread")(function*(request: Conversation.NewThread) {
        const outcome = yield* once({
          key: request.idempotencyKey,
          kind: "thread",
          result: ThreadResult,
          command: Effect.gen(function*() {
            yield* existing(request.conversationId)

            const known = yield* store.thread(request.threadId)

            if (Option.isSome(known)) return known.value

            return yield* openThread({ conversationId: request.conversationId, threadId: request.threadId, title: request.title ?? "" })
          })
        })

        return { thread: outcome.result, status: outcome.status }
      })

      const startedMessage = Effect.fnUntraced(function*(request: {
        readonly agentId: Ids.AgentId
        readonly turn: Conversation.Turn
        readonly messageId: Ids.MessageId
      }) {
        const known = yield* store.message(request.messageId)

        if (Option.isSome(known)) return known.value

        const message: Conversation.AgentMessage = {
          id: request.messageId,
          conversationId: request.turn.conversationId,
          ...(request.turn.threadId === undefined ? {} : { threadId: request.turn.threadId }),
          agentId: request.agentId,
          inReplyTo: request.turn.id,
          parts: [],
          status: "streaming",
          createdAt: yield* now
        }

        yield* addEntry({
          conversationId: message.conversationId,
          event: StoredEvent.MessageStarted.make({ message }),
          entry: Conversation.MessageEntry.make({ message })
        })

        return message
      })

      const addPart = Effect.fnUntraced(function*(message: Conversation.AgentMessage, part: Conversation.AnswerPart) {
        const next = Timeline.withPart(message, part)

        if (Result.isFailure(next)) {
          return yield* Effect.logWarning("Dropped an answer part that does not apply", next.failure.reason)
        }

        yield* addEntry({
          conversationId: message.conversationId,
          event: StoredEvent.PartAdded.make({ messageId: message.id, part }),
          entry: Conversation.MessageEntry.make({ message: next.success })
        })

        const finished = Predicate.isTagged(part, "finished")
        const watched = yield* isWatched(message.conversationId)

        if (finished && !watched) yield* enqueuePushFor(next.success, answerPush)
      })

      const acceptAnswerChunk = Effect.fn("Conversations.acceptAnswerChunk")(function*(request: {
        readonly agentId: Ids.AgentId
        readonly chunk: Conversation.AnswerChunk
      }) {
        const { chunk, agentId } = request
        const outcome = yield* once({
          key: chunk.idempotencyKey,
          kind: "chunk",
          result: NoResult,
          command: Effect.gen(function*() {
            const turn = yield* store.turn(chunk.turnId).pipe(
              Effect.flatMap(Effect.fromOption),
              Effect.mapError(() => new Conversation.TurnNotFound({ turnId: chunk.turnId }))
            )

            if (turn.addressedTo !== agentId) return yield* new Conversation.UnknownAgent({ agentId })

            const message = yield* startedMessage({ agentId, turn, messageId: chunk.messageId })

            if (Timeline.isOpen(message)) yield* addPart(message, chunk.part)

            return {}
          })
        })

        return { status: outcome.status }
      })

      const targetConversation = (agentId: Ids.AgentId, conversationId: Ids.ConversationId | undefined) =>
        conversationId === undefined ? conversationOfAgent(agentId) : existing(conversationId)

      const openMessage = Effect.fn("Conversations.openMessage")(function*(request: {
        readonly agentId: Ids.AgentId
        readonly message: typeof AgentRpcs.OutgoingMessage.Type
      }) {
        const outgoing = request.message

        if (outgoing.agentId !== request.agentId) return yield* new Conversation.UnknownAgent({ agentId: outgoing.agentId })

        const outcome = yield* once({
          key: outgoing.idempotencyKey,
          kind: "message",
          result: OpenedResult,
          command: Effect.gen(function*() {
            const owned = yield* targetConversation(request.agentId, outgoing.conversationId)
            const conversationId = owned.conversation.id
            const messageUuid = yield* uuid
            const message: Conversation.AgentMessage = {
              id: Ids.MessageId.make(messageUuid),
              conversationId,
              ...(outgoing.threadId === undefined ? {} : { threadId: outgoing.threadId }),
              agentId: request.agentId,
              title: outgoing.title,
              parts: partsOfOutgoing(outgoing),
              status: "complete",
              createdAt: yield* now
            }

            yield* ensureThread({ conversationId, threadId: outgoing.threadId, title: outgoing.title })
            yield* addEntry({
              conversationId,
              event: StoredEvent.MessageStarted.make({ message }),
              entry: Conversation.MessageEntry.make({ message })
            })

            if (outgoing.push !== undefined) yield* enqueuePushFor(message, outgoing.push)

            return { messageId: message.id, conversationId }
          })
        })

        return { ...outcome.result, status: outcome.status }
      })

      const threads = Effect.fn("Conversations.threads")(function*(conversationId: Ids.ConversationId) {
        yield* existing(conversationId)

        return yield* store.threads(conversationId)
      })

      yield* store.transaction(conversationOfAgent(config.mainAgent))

      return Conversations.of({
        subscribe,
        snapshot,
        acceptTurn,
        acceptReply,
        acceptDecision,
        acceptThread,
        messageById,
        acceptAnswerChunk,
        openMessage,
        list: store.conversations,
        threads,
        message: store.message
      })
    })
  )
}
