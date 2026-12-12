import Foundation

struct ConversationLog: Codable, Hashable, Sendable {
  let revision: Revision?
  let conversation: Conversation
  let threads: [TopicThread]
  let entries: [ConversationEntry]

  static func empty(_ conversation: Conversation) -> ConversationLog {
    ConversationLog(revision: nil, conversation: conversation, threads: [], entries: [])
  }

  func applying(_ event: ConversationEvent) -> ConversationLog {
    switch event {
    case let .snapshot(snapshot):
      return ConversationLog(revision: snapshot.revision, conversation: snapshot.conversation, threads: snapshot.threads, entries: snapshot.entries)
    case let .entryAdded(added):
      guard isNew(added.revision) else { return self }
      return with(revision: added.revision, entries: upserting(added.entry))
    case let .answerPart(answer):
      guard isNew(answer.revision) else { return self }
      return with(revision: answer.revision, entries: entries.map { $0.applying(answer.part, to: answer.messageId) })
    case let .threadChanged(changed):
      guard isNew(changed.revision) else { return self }
      return ConversationLog(revision: changed.revision, conversation: conversation, threads: upserting(changed.thread), entries: entries)
    case .unknown:
      return self
    }
  }

  func applying(_ events: [ConversationEvent]) -> ConversationLog {
    events.reduce(self) { log, event in log.applying(event) }
  }

  var messages: [AgentMessage] { entries.compactMap(\.message) }

  func message(_ id: MessageId) -> AgentMessage? { messages.first { $0.id == id } }

  func contains(turnKey: IdempotencyKey) -> Bool { entries.contains { $0.turn?.idempotencyKey == turnKey } }

  private func isNew(_ incoming: Revision) -> Bool {
    guard let revision else { return true }
    return incoming.rawValue > revision.rawValue
  }

  private func with(revision: Revision, entries: [ConversationEntry]) -> ConversationLog {
    ConversationLog(revision: revision, conversation: conversation, threads: threads, entries: entries)
  }

  private func upserting(_ entry: ConversationEntry) -> [ConversationEntry] {
    guard entries.contains(where: { $0.key == entry.key }) else { return entries + [entry] }
    return entries.map { $0.key == entry.key ? entry : $0 }
  }

  private func upserting(_ thread: TopicThread) -> [TopicThread] {
    guard threads.contains(where: { $0.id == thread.id }) else { return threads + [thread] }
    return threads.map { $0.id == thread.id ? thread : $0 }
  }
}

extension ConversationEntry {
  var message: AgentMessage? {
    guard case let .message(entry) = self else { return nil }
    return entry.message
  }

  var turn: Turn? {
    guard case let .turn(entry) = self else { return nil }
    return entry.turn
  }

  var key: String {
    switch self {
    case let .turn(entry): "turn:\(entry.turn.id.rawValue)"
    case let .message(entry): "message:\(entry.message.id.rawValue)"
    case let .unknown(entry): "unknown:\(entry.tag)"
    }
  }

  func applying(_ part: AnswerPart, to messageId: MessageId) -> ConversationEntry {
    guard case let .message(entry) = self, entry.message.id == messageId else { return self }
    return .message(MessageEntry(message: entry.message.applying(part)))
  }
}

extension AgentMessage {
  func applying(_ part: AnswerPart) -> AgentMessage {
    switch part {
    case let .textDelta(delta): with(parts: Parts.appendingText(parts, delta.text))
    case let .toolCall(call): with(parts: Parts.upserting(parts, call))
    case let .view(view): with(parts: Parts.upserting(parts, view))
    case let .viewPatch(patch): with(parts: Parts.patching(parts, patch))
    case let .finished(finished): with(status: finished.reason == .done ? .complete : .failed)
    case .unknown: self
    }
  }

  func with(parts: [MessagePart]) -> AgentMessage {
    AgentMessage(id: id, conversationId: conversationId, threadId: threadId, agentId: agentId, inReplyTo: inReplyTo, title: title, parts: parts, status: status, createdAt: createdAt)
  }

  func with(status: MessageStatus) -> AgentMessage {
    AgentMessage(id: id, conversationId: conversationId, threadId: threadId, agentId: agentId, inReplyTo: inReplyTo, title: title, parts: parts, status: status, createdAt: createdAt)
  }

  var text: String {
    parts.compactMap { part -> String? in
      guard case let .text(text) = part else { return nil }
      return text.text
    }.joined(separator: "\n")
  }

  var views: [ViewPart] {
    parts.compactMap { part -> ViewPart? in
      guard case let .view(view) = part else { return nil }
      return view
    }
  }

  func view(_ id: ViewId) -> PocketView? { views.first { $0.viewId == id }?.view }
}

enum Parts {
  static func appendingText(_ parts: [MessagePart], _ text: String) -> [MessagePart] {
    guard case let .text(last)? = parts.last else { return parts + [.text(TextPart(text: text))] }
    return parts.dropLast() + [.text(TextPart(text: last.text + text))]
  }

  static func upserting(_ parts: [MessagePart], _ call: ToolCallPart) -> [MessagePart] {
    let matches: (MessagePart) -> Bool = { part in
      guard case let .toolCall(existing) = part else { return false }
      return existing.call.id == call.call.id
    }
    guard parts.contains(where: matches) else { return parts + [.toolCall(call)] }
    return parts.map { matches($0) ? .toolCall(call) : $0 }
  }

  static func upserting(_ parts: [MessagePart], _ view: ViewPart) -> [MessagePart] {
    let matches: (MessagePart) -> Bool = { part in
      guard case let .view(existing) = part else { return false }
      return existing.viewId == view.viewId
    }
    guard parts.contains(where: matches) else { return parts + [.view(view)] }
    return parts.map { matches($0) ? .view(view) : $0 }
  }

  static func patching(_ parts: [MessagePart], _ patch: ViewPatchPart) -> [MessagePart] {
    parts.map { part in
      guard case let .view(existing) = part, existing.viewId == patch.viewId else { return part }
      guard case let .success(view) = Patching.apply(existing.view, patch.patch) else { return part }
      return .view(ViewPart(viewId: existing.viewId, view: view))
    }
  }
}
