import { Conversation, Ids } from "@sth-pocket/protocol"
import { Array, Clock, Context, Effect, Layer, Match, Option, PubSub, Schema, Semaphore } from "effect"
import type { Scope } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { phoneEventOf, type StoredEvent, StoredEventJson } from "./StoredEvent.ts"

export type Change = {
  readonly conversationId: Ids.ConversationId
  readonly event: Conversation.ConversationEvent
}

export type OwnedConversation = {
  readonly conversation: Conversation.Conversation
  readonly agentId: Ids.AgentId
}

const ConversationJson = Schema.fromJsonString(Conversation.Conversation)

const ThreadJson = Schema.fromJsonString(Conversation.Thread)

const EntryJson = Schema.fromJsonString(Conversation.Entry)

const ConversationRow = Schema.Struct({ agent_id: Ids.AgentId, body: ConversationJson })

const encodeEvent = Schema.encodeEffect(StoredEventJson)

const encodeConversation = Schema.encodeEffect(ConversationJson)

const encodeThread = Schema.encodeEffect(ThreadJson)

const encodeEntry = Schema.encodeEffect(EntryJson)

const owned = (row: typeof ConversationRow.Type): OwnedConversation => ({ conversation: row.body, agentId: row.agent_id })

const entryKey = (entry: Conversation.Entry): { readonly id: string; readonly kind: string } =>
  Match.valueTags(entry, {
    turn: ({ turn }) => ({ id: turn.id, kind: "turn" }),
    message: ({ message }) => ({ id: message.id, kind: "message" })
  })

const turnOf = (entry: Conversation.Entry): Option.Option<Conversation.Turn> =>
  Match.valueTags(entry, { turn: ({ turn }) => Option.some(turn), message: () => Option.none() })

const messageOf = (entry: Conversation.Entry): Option.Option<Conversation.AgentMessage> =>
  Match.valueTags(entry, { turn: () => Option.none(), message: ({ message }) => Option.some(message) })

export class ConversationStore extends Context.Service<ConversationStore, {
  transaction<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R>
  exclusive<A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R>
  append(request: { readonly conversationId: Ids.ConversationId; readonly event: StoredEvent }): Effect.Effect<Ids.Revision>
  readonly changes: Effect.Effect<PubSub.Subscription<Change>, never, Scope.Scope>
  conversation(id: Ids.ConversationId): Effect.Effect<Option.Option<OwnedConversation>>
  conversationOfAgent(agentId: Ids.AgentId): Effect.Effect<Option.Option<OwnedConversation>>
  putConversation(owned: OwnedConversation): Effect.Effect<void>
  readonly conversations: Effect.Effect<ReadonlyArray<Conversation.Conversation>>
  threads(conversationId: Ids.ConversationId): Effect.Effect<ReadonlyArray<Conversation.Thread>>
  thread(threadId: Ids.ThreadId): Effect.Effect<Option.Option<Conversation.Thread>>
  putThread(thread: Conversation.Thread): Effect.Effect<void>
  entries(conversationId: Ids.ConversationId): Effect.Effect<ReadonlyArray<Conversation.Entry>>
  turn(turnId: Ids.TurnId): Effect.Effect<Option.Option<Conversation.Turn>>
  message(messageId: Ids.MessageId): Effect.Effect<Option.Option<Conversation.AgentMessage>>
  putEntry(request: {
    readonly conversationId: Ids.ConversationId
    readonly revision: Ids.Revision
    readonly entry: Conversation.Entry
  }): Effect.Effect<void>
  revisionOf(conversationId: Ids.ConversationId): Effect.Effect<Ids.Revision>
  once<A, E, R>(request: {
    readonly key: Ids.IdempotencyKey
    readonly kind: string
    readonly result: Schema.Codec<A, string>
    readonly command: Effect.Effect<A, E, R>
  }): Effect.Effect<{ readonly result: A; readonly status: Conversation.Acceptance }, E, R>
}>()("sth-pocket/server/conversations/ConversationStore") {
  static readonly layer = Layer.effect(
    ConversationStore,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const writes = yield* Semaphore.make(1)
      const changes = yield* PubSub.unbounded<Change>()

      const insertEvent = SqlSchema.findOne({
        Request: Schema.Struct({ conversationId: Schema.String, kind: Schema.String, at: Schema.Int, body: Schema.String }),
        Result: Schema.Struct({ seq: Ids.Revision }),
        execute: (row) =>
          sql`INSERT INTO events (conversation_id, kind, at, body)
              VALUES (${row.conversationId}, ${row.kind}, ${row.at}, ${row.body}) RETURNING seq`
      })

      const conversationById = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: ConversationRow,
        execute: (id) => sql`SELECT agent_id, body FROM conversations WHERE id = ${id}`
      })

      const conversationByAgent = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: ConversationRow,
        execute: (agentId) => sql`SELECT agent_id, body FROM conversations WHERE agent_id = ${agentId}`
      })

      const allConversations = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Schema.Struct({ body: ConversationJson }),
        execute: () => sql`SELECT body FROM conversations ORDER BY rowid`
      })

      const threadsOf = SqlSchema.findAll({
        Request: Schema.String,
        Result: Schema.Struct({ body: ThreadJson }),
        execute: (conversationId) => sql`SELECT body FROM threads WHERE conversation_id = ${conversationId} ORDER BY rowid`
      })

      const threadById = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: Schema.Struct({ body: ThreadJson }),
        execute: (id) => sql`SELECT body FROM threads WHERE id = ${id}`
      })

      const entriesOf = SqlSchema.findAll({
        Request: Schema.String,
        Result: Schema.Struct({ body: EntryJson }),
        execute: (conversationId) => sql`SELECT body FROM entries WHERE conversation_id = ${conversationId} ORDER BY seq`
      })

      const entryById = SqlSchema.findOneOption({
        Request: Schema.Struct({ id: Schema.String, kind: Schema.String }),
        Result: Schema.Struct({ body: EntryJson }),
        execute: (request) => sql`SELECT body FROM entries WHERE id = ${request.id} AND kind = ${request.kind}`
      })

      const latestRevision = SqlSchema.findOne({
        Request: Schema.String,
        Result: Schema.Struct({ revision: Ids.Revision }),
        execute: (conversationId) =>
          sql`SELECT COALESCE(MAX(seq), 0) AS revision FROM events WHERE conversation_id = ${conversationId}`
      })

      const resultOfKey = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: Schema.Struct({ result: Schema.String }),
        execute: (key) => sql`SELECT result FROM idempotency_keys WHERE key = ${key}`
      })

      const transaction = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        writes.withPermits(1)(sql.withTransaction(effect)).pipe(Effect.catchTag("SqlError", Effect.die))

      const exclusive = <A, E, R>(effect: Effect.Effect<A, E, R>) => writes.withPermits(1)(effect)

      const publish = (conversationId: Ids.ConversationId, revision: Ids.Revision, event: StoredEvent) =>
        Option.match(phoneEventOf(event, revision), {
          onNone: () => Effect.void,
          onSome: (phoneEvent) =>
            sql.afterCommit(PubSub.publish(changes, { conversationId, event: phoneEvent }).pipe(Effect.asVoid))
        })

      const append = Effect.fn("ConversationStore.append")(
        function*(request: { readonly conversationId: Ids.ConversationId; readonly event: StoredEvent }) {
          const at = yield* Clock.currentTimeMillis
          const body = yield* encodeEvent(request.event)
          const { seq } = yield* insertEvent({ conversationId: request.conversationId, kind: request.event._tag, at, body })

          yield* publish(request.conversationId, seq, request.event)

          return seq
        },
        Effect.orDie
      )

      const conversation = (id: Ids.ConversationId) =>
        conversationById(id).pipe(Effect.map(Option.map(owned)), Effect.orDie)

      const conversationOfAgent = (agentId: Ids.AgentId) =>
        conversationByAgent(agentId).pipe(Effect.map(Option.map(owned)), Effect.orDie)

      const putConversation = Effect.fn("ConversationStore.putConversation")(
        function*(request: OwnedConversation) {
          const body = yield* encodeConversation(request.conversation)

          yield* sql`INSERT INTO conversations ${
            sql.insert({ id: request.conversation.id, agent_id: request.agentId, body })
          } ON CONFLICT (id) DO UPDATE SET body = excluded.body`
        },
        Effect.orDie
      )

      const conversations = allConversations(undefined).pipe(
        Effect.map(Array.map((row) => row.body)),
        Effect.orDie
      )

      const threads = (conversationId: Ids.ConversationId) =>
        threadsOf(conversationId).pipe(Effect.map(Array.map((row) => row.body)), Effect.orDie)

      const thread = (threadId: Ids.ThreadId) =>
        threadById(threadId).pipe(Effect.map(Option.map((row) => row.body)), Effect.orDie)

      const putThread = Effect.fn("ConversationStore.putThread")(
        function*(request: Conversation.Thread) {
          const body = yield* encodeThread(request)

          yield* sql`INSERT INTO threads ${
            sql.insert({ id: request.id, conversation_id: request.conversationId, body })
          } ON CONFLICT (id) DO UPDATE SET body = excluded.body`
        },
        Effect.orDie
      )

      const entries = (conversationId: Ids.ConversationId) =>
        entriesOf(conversationId).pipe(Effect.map(Array.map((row) => row.body)), Effect.orDie)

      const turn = (turnId: Ids.TurnId) =>
        entryById({ id: turnId, kind: "turn" }).pipe(
          Effect.map(Option.flatMap((row) => turnOf(row.body))),
          Effect.orDie
        )

      const message = (messageId: Ids.MessageId) =>
        entryById({ id: messageId, kind: "message" }).pipe(
          Effect.map(Option.flatMap((row) => messageOf(row.body))),
          Effect.orDie
        )

      const putEntry = Effect.fn("ConversationStore.putEntry")(
        function*(request: {
          readonly conversationId: Ids.ConversationId
          readonly revision: Ids.Revision
          readonly entry: Conversation.Entry
        }) {
          const body = yield* encodeEntry(request.entry)
          const key = entryKey(request.entry)

          yield* sql`INSERT INTO entries ${
            sql.insert({ id: key.id, kind: key.kind, conversation_id: request.conversationId, seq: request.revision, body })
          } ON CONFLICT (id) DO UPDATE SET body = excluded.body`
        },
        Effect.orDie
      )

      const revisionOf = (conversationId: Ids.ConversationId) =>
        latestRevision(conversationId).pipe(Effect.map((row) => row.revision), Effect.orDie)

      const rememberedResult = (key: Ids.IdempotencyKey) =>
        resultOfKey(key).pipe(Effect.map(Option.map((row) => row.result)), Effect.orDie)

      const remember = Effect.fn("ConversationStore.remember")(
        function*(request: { readonly key: Ids.IdempotencyKey; readonly kind: string; readonly result: string }) {
          const at = yield* Clock.currentTimeMillis

          yield* sql`INSERT INTO idempotency_keys ${
            sql.insert({ key: request.key, kind: request.kind, result: request.result, at })
          }`
        },
        Effect.orDie
      )

      const once = <A, E, R>(request: {
        readonly key: Ids.IdempotencyKey
        readonly kind: string
        readonly result: Schema.Codec<A, string>
        readonly command: Effect.Effect<A, E, R>
      }) =>
        transaction(Effect.gen(function*() {
          const remembered = yield* rememberedResult(request.key)

          if (Option.isSome(remembered)) {
            const result = yield* Schema.decodeEffect(request.result)(remembered.value).pipe(Effect.orDie)

            return { result, status: "duplicate" as Conversation.Acceptance }
          }

          const result = yield* request.command
          const encoded = yield* Schema.encodeEffect(request.result)(result).pipe(Effect.orDie)

          yield* remember({ key: request.key, kind: request.kind, result: encoded })

          return { result, status: "accepted" as Conversation.Acceptance }
        }))

      return ConversationStore.of({
        transaction,
        exclusive,
        append,
        changes: PubSub.subscribe(changes),
        conversation,
        conversationOfAgent,
        putConversation,
        conversations,
        threads,
        thread,
        putThread,
        entries,
        turn,
        message,
        putEntry,
        revisionOf,
        once
      })
    })
  )
}
