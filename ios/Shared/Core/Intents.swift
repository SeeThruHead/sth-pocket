import Foundation

let assistantAgent = AgentId("assistant")

struct ViewIntent: Hashable, Sendable {
  let messageId: MessageId
  let viewId: ViewId
  let nodeId: NodeId
  let action: Action
  let input: String?
}

struct MessageContext: Hashable, Sendable {
  let conversationId: ConversationId
  let messageId: MessageId
  let threadId: ThreadId?
  let agentId: AgentId

  init(_ message: AgentMessage) {
    self.init(conversationId: message.conversationId, messageId: message.id, threadId: message.threadId, agentId: message.agentId)
  }

  init(conversationId: ConversationId, messageId: MessageId, threadId: ThreadId?, agentId: AgentId) {
    self.conversationId = conversationId
    self.messageId = messageId
    self.threadId = threadId
    self.agentId = agentId
  }

  var target: TurnTarget {
    TurnTarget(conversationId: conversationId, threadId: threadId, addressedTo: agentId == assistantAgent ? nil : agentId)
  }
}

struct TurnTarget: Hashable, Sendable {
  let conversationId: ConversationId
  let threadId: ThreadId?
  let addressedTo: AgentId?
}

struct Stamp: Hashable, Sendable {
  let key: IdempotencyKey
  let at: EpochMillis
}

enum IntentOutcome: Hashable, Sendable {
  case send(OutboxItem)
  case open([URL])
  case setLocal(ViewId, key: String, value: String)
  case nothing
}

enum Intents {
  static func outcome(_ intent: ViewIntent, in context: MessageContext, stamp: Stamp, location: Location?) -> IntentOutcome {
    switch intent.action {
    case let .sendTurn(send):
      let text = intent.input.flatMap { $0.isEmpty ? nil : $0 } ?? send.text
      return .send(.turn(turn(text: text, to: context.target, stamp: stamp, location: location)))
    case let .openUrl(open):
      return .open(([open.url] + open.fallbacks).compactMap { URL(string: $0.rawValue) })
    case let .setLocal(local):
      return .setLocal(intent.viewId, key: local.key, value: local.value)
    case let .reply(reply):
      return .send(.reply(self.reply(intent, action: .reply(reply), in: context, stamp: stamp)))
    case let .approve(approve):
      return .send(.decision(toolDecision(approve.toolCallId, verdict: .approve, reason: nil, in: context, stamp: stamp)))
    case let .deny(deny):
      return .send(.decision(toolDecision(deny.toolCallId, verdict: .deny, reason: deny.reason, in: context, stamp: stamp)))
    case .unknown:
      return .nothing
    }
  }

  static func serverAction(_ action: Action) -> ServerAction? {
    switch action {
    case let .reply(reply): .reply(reply)
    case let .approve(approve): .approve(approve)
    case let .deny(deny): .deny(deny)
    case .sendTurn, .openUrl, .setLocal, .unknown: nil
    }
  }

  static func turn(text: String, to target: TurnTarget, stamp: Stamp, location: Location?) -> NewTurn {
    NewTurn(
      idempotencyKey: stamp.key,
      conversationId: target.conversationId,
      threadId: target.threadId,
      content: .text(TypedText(text: text)),
      location: location,
      sentAt: stamp.at,
      addressedTo: target.addressedTo
    )
  }

  static func toolDecision(_ call: ToolCallId, verdict: ToolVerdict, reason: String?, in context: MessageContext, stamp: Stamp) -> ToolDecision {
    ToolDecision(
      idempotencyKey: stamp.key,
      conversationId: context.conversationId,
      messageId: context.messageId,
      toolCallId: call,
      verdict: verdict,
      reason: reason,
      sentAt: stamp.at
    )
  }

  static func newThread(_ id: ThreadId, in conversation: ConversationId, stamp: Stamp) -> NewThread {
    NewThread(idempotencyKey: stamp.key, conversationId: conversation, threadId: id, title: nil, createdAt: stamp.at)
  }

  static func toolCallNode(_ call: ToolCallId) -> NodeId {
    NodeId(String(call.rawValue.prefix(64)))
  }

  private static func reply(_ intent: ViewIntent, action: ServerAction, in context: MessageContext, stamp: Stamp) -> Reply {
    Reply(
      idempotencyKey: stamp.key,
      conversationId: context.conversationId,
      messageId: intent.messageId,
      viewId: intent.viewId,
      nodeId: intent.nodeId,
      action: action,
      input: intent.input,
      sentAt: stamp.at
    )
  }
}

enum Directions {
  static func urls(to place: Coordinate) -> [URL] {
    [
      URL(string: "comgooglemaps://?daddr=\(place.lat),\(place.lng)&directionsmode=walking"),
      URL(string: "https://www.google.com/maps/dir/?api=1&destination=\(place.lat),\(place.lng)&travelmode=walking")
    ].compactMap { $0 }
  }
}
