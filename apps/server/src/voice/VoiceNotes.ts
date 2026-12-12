import { Ids } from "@sth-pocket/protocol"
import { Array, Clock, Context, Effect, Layer, Schema, Stream } from "effect"
import { Digest } from "effect/crypto"
import { SqlClient, SqlSchema } from "effect/sql"
import { ServerConfig } from "../config/ServerConfig.ts"
import { Conversations } from "../conversations/Conversations.ts"
import * as RingNote from "./RingNote.ts"
import { RingNotes } from "./RingNotes.ts"

const pollEvery = "15 seconds"

const encoder = new TextEncoder()

const variants = "89ab"

const uuidOfHex = (hex: string) =>
  [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variants.charAt(Number.parseInt(hex.charAt(16), 16) % 4)}${hex.slice(17, 20)}`,
    hex.slice(20, 32)
  ].join("-")

export class VoiceNotes extends Context.Service<VoiceNotes, {
  readonly follow: Effect.Effect<{ readonly accepted: number; readonly duplicate: number }>
}>()("sth-pocket/server/voice/VoiceNotes") {
  static readonly layer = (options: { readonly route: RingNote.VoiceRoute }) =>
    Layer.effect(
      VoiceNotes,
      Effect.gen(function*() {
        const sql = yield* SqlClient.SqlClient
        const digest = yield* Digest.Digest
        const ringNotes = yield* RingNotes
        const conversations = yield* Conversations
        const config = yield* ServerConfig

        const followingSince = SqlSchema.findOne({
          Request: Schema.Void,
          Result: Schema.Struct({ since: Schema.Int }),
          execute: () => sql`SELECT since FROM voice_following WHERE id = 1`
        })

        const since = Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis

          yield* sql`INSERT INTO voice_following (id, since) VALUES (1, ${now}) ON CONFLICT (id) DO NOTHING`

          const row = yield* followingSince(undefined)

          return row.since
        }).pipe(Effect.orDie)

        const keyOf = (note: RingNote.RingNote) =>
          digest.digestHex(Digest.sha256, encoder.encode(RingNote.idempotencyName(note))).pipe(
            Effect.map((hex) => Ids.IdempotencyKey.make(uuidOfHex(hex)))
          )

        const accept = Effect.fnUntraced(function*(note: RingNote.RingNote) {
          const key = yield* keyOf(note)
          const turn = RingNote.toTurn({
            note,
            key,
            conversationId: config.mainConversation,
            addressedTo: config.mainAgent
          })
          const accepted = yield* conversations.acceptTurn(turn)

          return accepted.status
        })

        const follow = Effect.gen(function*() {
          const cutoff = yield* since
          const recent = yield* ringNotes.recent
          const onTheRoute = Array.filter(recent, RingNote.isForTheAssistant({ route: options.route, since: cutoff }))
          const statuses = yield* Effect.forEach(Array.reverse(onTheRoute), accept)
          const accepted = Array.filter(statuses, (status) => status === "accepted").length

          yield* Effect.annotateCurrentSpan({ "voice.notes.listed": recent.length, "voice.notes.accepted": accepted })

          return { accepted, duplicate: statuses.length - accepted }
        }).pipe(
          Effect.catchCause((cause) =>
            Effect.as(Effect.logWarning("ring voice notes were not followed this time; trying again shortly", cause), {
              accepted: 0,
              duplicate: 0
            })
          ),
          Effect.withSpan("VoiceNotes.follow")
        )

        return VoiceNotes.of({ follow })
      })
    )

  static readonly following = Layer.effectDiscard(Effect.gen(function*() {
    const voiceNotes = yield* VoiceNotes

    yield* Stream.tick(pollEvery).pipe(
      Stream.runForEach(() => voiceNotes.follow),
      Effect.forkScoped
    )
  }))
}
