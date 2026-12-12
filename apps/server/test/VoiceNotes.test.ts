import { assert, describe, it } from "@effect/vitest"
import { Conversation, Ids } from "@sth-pocket/protocol"
import { Array, ConfigProvider, Context, Effect, Layer, Match, Option, Ref } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { Conversations } from "../src/conversations/Conversations.ts"
import { Outbox } from "../src/outbox/Outbox.ts"
import { type RingNote, VoiceRoute } from "../src/voice/RingNote.ts"
import { RingNotes } from "../src/voice/RingNotes.ts"
import { VoiceNotes } from "../src/voice/VoiceNotes.ts"
import { voiceNotesFromEnvironment } from "../src/voice/VoiceNotesLive.ts"
import { key, mainAgent, mainConversation, servicesOn } from "./support/TestServer.ts"

class Ring extends Context.Service<Ring, {
  record(note: RingNote): Effect.Effect<void>
}>()("sth-pocket/server/test/Ring") {}

const fakeRing = Layer.effectContext(Effect.gen(function*() {
  const notes = yield* Ref.make<ReadonlyArray<RingNote>>([])

  return Context.make(RingNotes, RingNotes.of({ recent: Ref.get(notes) })).pipe(
    Context.add(Ring, Ring.of({ record: (note) => Ref.update(notes, Array.prepend(note)) }))
  )
}))

const assistantRoute = VoiceRoute.make("pocket-assistant")

const voiceLayer = VoiceNotes.layer({ route: assistantRoute }).pipe(
  Layer.provideMerge(fakeRing),
  Layer.provideMerge(servicesOn(":memory:")),
  Layer.provide(Digest.layerWebCrypto)
)

const note = (overrides: Partial<RingNote>): RingNote => ({
  delivery: "ring_AE52BC63-8280-40c89fed-8ee9-484a-a99d-909a416a3dbe",
  recordedAt: 5_000,
  test: false,
  transcript: "What's left in the eating out budget?",
  route: assistantRoute,
  audio: "https://voice.example/voice/audio/ring_AE52BC63-8280",
  ...overrides
})

const turnsOf = (entries: ReadonlyArray<Conversation.Entry>) =>
  Array.getSomes(Array.map(entries, (entry) =>
    Match.valueTags(entry, { turn: ({ turn }) => Option.some(turn), message: () => Option.none() })))

const messagesOf = (entries: ReadonlyArray<Conversation.Entry>) =>
  Array.getSomes(Array.map(entries, (entry) =>
    Match.valueTags(entry, { turn: () => Option.none(), message: ({ message }) => Option.some(message) })))

const follow = VoiceNotes.use((voiceNotes) => voiceNotes.follow)

const record = (recorded: RingNote) => Ring.use((ring) => ring.record(recorded))

const snapshot = Conversations.use((conversations) => conversations.snapshot(mainConversation))

const pending = Outbox.use((outbox) => outbox.pending(mainAgent))

const environment = (env: Record<string, string>) => ConfigProvider.layer(ConfigProvider.fromEnvRecord(env))

describe("ring voice notes", () => {
  it.effect("a note on the configured route becomes Shane's turn to the assistant, and a resend is not doubled", () =>
    Effect.gen(function*() {
      yield* follow
      yield* TestClock.setTime(10_000)
      yield* record(note({}))

      const first = yield* follow
      const again = yield* follow
      const after = yield* snapshot
      const turns = turnsOf(after.entries)
      const deliveries = yield* pending

      assert.deepStrictEqual(first, { accepted: 1, duplicate: 0 })
      assert.deepStrictEqual(again, { accepted: 0, duplicate: 1 })
      assert.strictEqual(turns.length, 1)
      assert.strictEqual(deliveries.length, 1)
      assert.strictEqual(turns[0]?.addressedTo, mainAgent)
      assert.deepStrictEqual(turns[0]?.content, Conversation.VoiceNote.make({
        transcript: "What's left in the eating out budget?",
        durationMs: 0,
        audioUrl: Ids.Url.make("https://voice.example/voice/audio/ring_AE52BC63-8280")
      }))
    }).pipe(Effect.provide(voiceLayer)))

  it.effect("the assistant's answer lands in reply to the voice note's turn", () =>
    Effect.gen(function*() {
      const conversations = yield* Conversations

      yield* record(note({}))
      yield* follow

      const turn = yield* Effect.fromOption(Array.head(turnsOf((yield* snapshot).entries)))
      const messageId = Ids.MessageId.make("77777777-7777-4777-8777-777777777777")
      const answer = (part: Conversation.AnswerPart, sequence: number) =>
        conversations.acceptAnswerChunk({
          agentId: mainAgent,
          chunk: { idempotencyKey: key(500 + sequence), turnId: turn.id, messageId, sequence, part }
        })

      yield* Effect.forEach(
        [Conversation.TextDelta.make({ text: "About $120 left." }), Conversation.FinishedPart.make({ reason: "done" })],
        answer
      )

      const messages = messagesOf((yield* snapshot).entries)

      assert.strictEqual(messages.length, 1)
      assert.strictEqual(messages[0]?.inReplyTo, turn.id)
      assert.deepStrictEqual(messages[0]?.parts, [Conversation.TextPart.make({ text: "About $120 left." })])
    }).pipe(Effect.provide(voiceLayer)))

  it.effect("notes on any other route, chief-of-staff's included, are not the assistant's", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(10_000)
      yield* follow
      yield* record(note({ delivery: "for-chief-of-staff", recordedAt: 11_000, route: "chief-of-staff" }))
      yield* record(note({ delivery: "kept-for-home", recordedAt: 11_000, route: "home" }))
      yield* record(note({ delivery: "for-review", recordedAt: 11_000, route: "review" }))
      yield* record(note({ delivery: "not-routed-yet", recordedAt: 11_000, route: "" }))

      const followed = yield* follow
      const turns = turnsOf((yield* snapshot).entries)

      assert.deepStrictEqual(followed, { accepted: 0, duplicate: 0 })
      assert.strictEqual(turns.length, 0)
    }).pipe(Effect.provide(voiceLayer)))

  it.effect("rehearsals, test notes and notes from before following are skipped", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(10_000)
      yield* follow
      yield* record(note({ delivery: "older", recordedAt: 9_000 }))
      yield* record(note({ delivery: "agent-test-1", recordedAt: 11_000 }))
      yield* record(note({ delivery: "flagged-test", recordedAt: 11_000, test: true }))

      const followed = yield* follow
      const turns = turnsOf((yield* snapshot).entries)

      assert.deepStrictEqual(followed, { accepted: 0, duplicate: 0 })
      assert.strictEqual(turns.length, 0)
    }).pipe(Effect.provide(voiceLayer)))

  it.effect("following through the router without POCKET_VOICE_ROUTE fails at start and says what is missing", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Layer.build(voiceNotesFromEnvironment))

      assert.strictEqual(error._tag, "VoiceRouteMissing")
      assert.include(error.message, "POCKET_VOICE_ROUTE")
    }).pipe(Effect.provide(Layer.merge(servicesOn(":memory:"), environment({ POCKET_VOICE_NOTES: "router" })))))
})
