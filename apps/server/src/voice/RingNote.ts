import { Conversation, Ids } from "@sth-pocket/protocol"
import { Option, Schema } from "effect"

export const VoiceRoute = Schema.NonEmptyString.pipe(Schema.brand("VoiceRoute"))
export type VoiceRoute = typeof VoiceRoute.Type

export const RingNote = Schema.Struct({
  delivery: Schema.NonEmptyString,
  recordedAt: Schema.Int,
  test: Schema.Boolean,
  transcript: Schema.String,
  route: Schema.String,
  audio: Schema.String
})
export type RingNote = typeof RingNote.Type

export const RecentNotes = Schema.fromJsonString(Schema.Struct({ recordings: Schema.Array(RingNote) }))

const rehearsalPrefix = "agent-test-"

const isRehearsal = (note: RingNote) => note.test || note.delivery.startsWith(rehearsalPrefix)

export const isForTheAssistant = (following: { readonly route: VoiceRoute; readonly since: number }) =>
(note: RingNote): boolean => {
  if (isRehearsal(note)) return false
  if (note.recordedAt < following.since) return false

  return note.route === following.route
}

export const idempotencyName = (note: RingNote) => `ring-voice-note:${note.delivery}`

const audioOf = (note: RingNote): { readonly audioUrl?: Ids.Url } =>
  Option.match(Schema.decodeOption(Ids.Url)(note.audio), {
    onNone: () => ({}),
    onSome: (audioUrl) => ({ audioUrl })
  })

export const toTurn = (request: {
  readonly note: RingNote
  readonly key: Ids.IdempotencyKey
  readonly conversationId: Ids.ConversationId
  readonly addressedTo: Ids.AgentId
}): Conversation.NewTurn => ({
  idempotencyKey: request.key,
  conversationId: request.conversationId,
  addressedTo: request.addressedTo,
  content: Conversation.VoiceNote.make({ transcript: request.note.transcript, durationMs: 0, ...audioOf(request.note) }),
  sentAt: Ids.EpochMillis.make(Math.max(request.note.recordedAt, 0))
})
