import { Conversation, Ids } from "@sth-pocket/protocol"
import { Option, Schema } from "effect"

export const RingNote = Schema.Struct({
  delivery: Schema.NonEmptyString,
  recordedAt: Schema.Int,
  test: Schema.Boolean,
  transcript: Schema.String,
  status: Schema.String,
  audio: Schema.String
})
export type RingNote = typeof RingNote.Type

export const RecentNotes = Schema.fromJsonString(Schema.Struct({ recordings: Schema.Array(RingNote) }))

const statusesForTheAssistant: ReadonlyArray<string> = ["sending", "delivered"]

const rehearsalPrefix = "agent-test-"

const isRehearsal = (note: RingNote) => note.test || note.delivery.startsWith(rehearsalPrefix)

export const isForTheAssistant = (since: number) => (note: RingNote): boolean => {
  if (isRehearsal(note)) return false
  if (note.recordedAt < since) return false

  return statusesForTheAssistant.includes(note.status)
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
