import { Conversation, Ids } from "@sth-pocket/protocol"
import { Match, Option, Schema } from "effect"

export const ConversationOpened = Schema.TaggedStruct("conversationOpened", {
  conversation: Conversation.Conversation,
  agentId: Ids.AgentId
})

export const ThreadOpened = Schema.TaggedStruct("threadOpened", { thread: Conversation.Thread })

export const ThreadRetitled = Schema.TaggedStruct("threadRetitled", { thread: Conversation.Thread })

export const TurnAccepted = Schema.TaggedStruct("turnAccepted", { turn: Conversation.Turn })

export const MessageStarted = Schema.TaggedStruct("messageStarted", { message: Conversation.AgentMessage })

export const PartAdded = Schema.TaggedStruct("partAdded", { messageId: Ids.MessageId, part: Conversation.AnswerPart })

export const ReplyAccepted = Schema.TaggedStruct("replyAccepted", { reply: Conversation.Reply })

export const ToolDecided = Schema.TaggedStruct("toolDecided", { decision: Conversation.ToolDecision })

export const StoredEvent = Schema.Union([
  ConversationOpened,
  ThreadOpened,
  ThreadRetitled,
  TurnAccepted,
  MessageStarted,
  PartAdded,
  ReplyAccepted,
  ToolDecided
])
export type StoredEvent = typeof StoredEvent.Type

export const StoredEventJson = Schema.fromJsonString(StoredEvent)

export const phoneEventOf = (
  event: StoredEvent,
  revision: Ids.Revision
): Option.Option<Conversation.ConversationEvent> =>
  Match.valueTags(event, {
    conversationOpened: () => Option.none(),
    threadOpened: ({ thread }) => Option.some(Conversation.ThreadChanged.make({ revision, thread })),
    threadRetitled: ({ thread }) => Option.some(Conversation.ThreadChanged.make({ revision, thread })),
    turnAccepted: ({ turn }) =>
      Option.some(Conversation.EntryAdded.make({ revision, entry: Conversation.TurnEntry.make({ turn }) })),
    messageStarted: ({ message }) =>
      Option.some(Conversation.EntryAdded.make({ revision, entry: Conversation.MessageEntry.make({ message }) })),
    partAdded: ({ messageId, part }) => Option.some(Conversation.AnswerPartAdded.make({ revision, messageId, part })),
    replyAccepted: () => Option.none(),
    toolDecided: () => Option.none()
  })
