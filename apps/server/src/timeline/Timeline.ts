import { Conversation, Patch, ViewTree } from "@sth-pocket/protocol"
import type { Ids } from "@sth-pocket/protocol"
import { Array, Match, Option, Predicate, Result, Schema } from "effect"

export type State = typeof Conversation.Snapshot.Type

type Message = Conversation.AgentMessage

type Part = Conversation.MessagePart

type Applied = Result.Result<Message, Patch.PatchRejected>

const isTextPart = Schema.is(Conversation.TextPart)

const upserted =
  <A>(items: ReadonlyArray<A>, matches: (item: A) => boolean) =>
  (next: A): ReadonlyArray<A> =>
    Option.match(Array.findFirstIndex(items, matches), {
      onNone: () => Array.append(items, next),
      onSome: (index) => items.map((item, at) => (at === index ? next : item))
    })

const lastText = (parts: ReadonlyArray<Part>): Option.Option<string> =>
  Array.last(parts).pipe(
    Option.filter(isTextPart),
    Option.map((part) => part.text)
  )

const withText = (parts: ReadonlyArray<Part>, text: string): ReadonlyArray<Part> =>
  Option.match(lastText(parts), {
    onNone: () => Array.append(parts, Conversation.TextPart.make({ text })),
    onSome: (before) => Array.append(Array.dropRight(parts, 1), Conversation.TextPart.make({ text: before + text }))
  })

const isToolCall = (id: Ids.ToolCallId) => (part: Part): boolean =>
  Predicate.isTagged(part, "toolCall") && part.call.id === id

const isView = (id: Ids.ViewId) => (part: Part): boolean => Predicate.isTagged(part, "view") && part.viewId === id

const viewOf = (parts: ReadonlyArray<Part>, id: Ids.ViewId) =>
  Array.findFirst(parts, (part) => (Predicate.isTagged(part, "view") && part.viewId === id ? Option.some(part) : Option.none()))

const patched = (message: Message, part: typeof Conversation.ViewPatchPart.Type): Applied =>
  Option.match(viewOf(message.parts, part.viewId), {
    onNone: () => Result.fail(new Patch.PatchRejected({ reason: "invalidView" })),
    onSome: (shown) =>
      Result.map(Patch.apply(shown.view, part.patch), (view) => ({
        ...message,
        parts: upserted(message.parts, isView(part.viewId))(Conversation.ViewPart.make({ viewId: part.viewId, view }))
      }))
  })

const statusAfter = (reason: typeof Conversation.StopReason.Type): typeof Conversation.MessageStatus.Type =>
  reason === "done" ? "complete" : "failed"

export const withPart = (message: Message, part: Conversation.AnswerPart): Applied =>
  Match.valueTags(part, {
    textDelta: ({ text }) => Result.succeed({ ...message, parts: withText(message.parts, text) }),
    toolCall: (call) => Result.succeed({ ...message, parts: upserted(message.parts, isToolCall(call.call.id))(call) }),
    view: (view) => Result.succeed({ ...message, parts: upserted(message.parts, isView(view.viewId))(view) }),
    viewPatch: (viewPatch) => patched(message, viewPatch),
    finished: ({ reason }) => Result.succeed({ ...message, status: statusAfter(reason) })
  })

export const isOpen = (message: Message): boolean => message.status === "streaming"

const callsInPart = (part: Part): ReadonlyArray<Ids.ToolCallId> =>
  Match.valueTags(part, {
    text: () => [],
    toolCall: ({ call }) => [call.id],
    view: ({ view }) =>
      ViewTree.nodesOf(view.root).flatMap((node) => (Predicate.isTagged(node, "toolCall") ? [node.call.id] : []))
  })

export const hasToolCall = (message: Message, id: Ids.ToolCallId): boolean =>
  message.parts.some((part) => callsInPart(part).includes(id))

const entryId = (entry: Conversation.Entry): string =>
  Match.valueTags(entry, {
    turn: ({ turn }) => turn.id,
    message: ({ message }) => message.id
  })

const withMessagePart = (messageId: Ids.MessageId, part: Conversation.AnswerPart) =>
  (entry: Conversation.Entry): Conversation.Entry =>
    Match.valueTags(entry, {
      turn: () => entry,
      message: ({ message }) =>
        message.id === messageId
          ? Conversation.MessageEntry.make({ message: Result.getOrElse(withPart(message, part), () => message) })
          : entry
    })

const sameEntry = (entry: Conversation.Entry) => (known: Conversation.Entry): boolean => entryId(known) === entryId(entry)

const sameThread = (thread: Conversation.Thread) => (known: Conversation.Thread): boolean => known.id === thread.id

export const apply = (state: State, event: Conversation.ConversationEvent): State =>
  Match.valueTags(event, {
    snapshot: (snapshot) => snapshot,
    entryAdded: ({ revision, entry }) => ({ ...state, revision, entries: upserted(state.entries, sameEntry(entry))(entry) }),
    answerPart: ({ revision, messageId, part }) => ({
      ...state,
      revision,
      entries: state.entries.map(withMessagePart(messageId, part))
    }),
    threadChanged: ({ revision, thread }) => ({
      ...state,
      revision,
      threads: upserted(state.threads, sameThread(thread))(thread)
    })
  })

export const replay = (events: ReadonlyArray<Conversation.ConversationEvent>): Option.Option<State> =>
  Option.map(
    Array.head(events).pipe(Option.filter(Schema.is(Conversation.Snapshot))),
    (first) => Array.reduce(Array.drop(events, 1), first, apply)
  )
