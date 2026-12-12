import type { Conversation, Push, ViewTree } from "@sth-pocket/protocol"
import { Array, Match, Option, Predicate } from "effect"

const textOf = (message: Conversation.AgentMessage): string =>
  message.parts.flatMap((part) => (Predicate.isTagged(part, "text") ? [part.text] : [])).join("").trim()

const viewOf = (message: Conversation.AgentMessage): Option.Option<ViewTree.View> =>
  Array.findFirst(message.parts, (part) => (Predicate.isTagged(part, "view") ? Option.some(part.view) : Option.none()))

const viewFallback = (message: Conversation.AgentMessage): string =>
  Option.match(viewOf(message), { onNone: () => "", onSome: (view) => view.root.fallback })

const bodyOf = (message: Conversation.AgentMessage): string => {
  const text = textOf(message)

  return text === "" ? viewFallback(message) : text
}

export const pushContentOf = (
  message: Conversation.AgentMessage,
  options: { readonly interruption: Push.Interruption; readonly sound: boolean }
): Push.PushContent => ({
  title: message.title ?? message.agentId,
  body: bodyOf(message),
  conversationId: message.conversationId,
  messageId: message.id,
  ...(message.threadId === undefined ? {} : { threadId: message.threadId }),
  ...Option.match(viewOf(message), { onNone: () => ({}), onSome: (view) => ({ view }) }),
  interruption: options.interruption,
  sound: options.sound
})

export const turnText = (content: Conversation.TurnContent): string =>
  Match.valueTags(content, {
    text: ({ text }) => text,
    voiceNote: ({ transcript }) => transcript
  })

export const threadTitle = (text: string): string => {
  const words = text.trim().split(/\s+/)
  const title = Array.take(words, 8).join(" ")

  return words.length > 8 ? `${title}…` : title
}
