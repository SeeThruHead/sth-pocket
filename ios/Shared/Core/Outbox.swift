import Foundation

enum OutboxPayload: Codable, Hashable, Sendable {
  case turn(NewTurn)
  case reply(Reply)
  case decision(ToolDecision)
  case thread(NewThread)
  case activityStartToken(ActivityStartToken)
  case activityUpdateToken(ActivityUpdateToken)
  case activityEnded(ActivityEndedLocally)
}

struct OutboxItem: Codable, Hashable, Sendable {
  let key: IdempotencyKey
  let payload: OutboxPayload
  let createdAt: EpochMillis

  static func turn(_ turn: NewTurn) -> OutboxItem {
    OutboxItem(key: turn.idempotencyKey, payload: .turn(turn), createdAt: turn.sentAt)
  }

  static func reply(_ reply: Reply) -> OutboxItem {
    OutboxItem(key: reply.idempotencyKey, payload: .reply(reply), createdAt: reply.sentAt)
  }

  static func decision(_ decision: ToolDecision) -> OutboxItem {
    OutboxItem(key: decision.idempotencyKey, payload: .decision(decision), createdAt: decision.sentAt)
  }

  static func thread(_ thread: NewThread) -> OutboxItem {
    OutboxItem(key: thread.idempotencyKey, payload: .thread(thread), createdAt: thread.createdAt)
  }

  static func activityStartToken(_ token: ActivityStartToken, _ stamp: Stamp) -> OutboxItem {
    OutboxItem(key: stamp.key, payload: .activityStartToken(token), createdAt: stamp.at)
  }

  static func activityUpdateToken(_ token: ActivityUpdateToken, _ stamp: Stamp) -> OutboxItem {
    OutboxItem(key: stamp.key, payload: .activityUpdateToken(token), createdAt: stamp.at)
  }

  static func activityEnded(_ ended: ActivityEndedLocally) -> OutboxItem {
    OutboxItem(key: ended.idempotencyKey, payload: .activityEnded(ended), createdAt: ended.endedAt)
  }

  var request: PhoneRequest {
    switch payload {
    case let .turn(turn): .sendTurn(turn)
    case let .reply(reply): .sendReply(reply)
    case let .decision(decision): .decideToolCall(decision)
    case let .thread(thread): .createThread(thread)
    case let .activityStartToken(token): .registerActivityStartToken(key, token)
    case let .activityUpdateToken(token): .registerActivityUpdateToken(key, token)
    case let .activityEnded(ended): .reportActivityEnded(ended)
    }
  }

  var decision: ToolDecision? {
    guard case let .decision(decision) = payload else { return nil }
    return decision
  }

  var pendingNode: (MessageId, NodeId)? {
    switch payload {
    case let .reply(reply): (reply.messageId, reply.nodeId)
    case let .decision(decision): (decision.messageId, Intents.toolCallNode(decision.toolCallId))
    case .turn, .thread, .activityStartToken, .activityUpdateToken, .activityEnded: nil
    }
  }

  var turn: NewTurn? {
    guard case let .turn(turn) = payload else { return nil }
    return turn
  }

  var reply: Reply? {
    guard case let .reply(reply) = payload else { return nil }
    return reply
  }
}

enum Outbox {
  static func merging(_ outbox: [OutboxItem], _ found: [OutboxItem]) -> [OutboxItem] {
    let known = Set(outbox.map(\.key))
    return (outbox + found.filter { !known.contains($0.key) }).sorted { $0.createdAt.rawValue < $1.createdAt.rawValue }
  }

  static func removing(_ outbox: [OutboxItem], _ key: IdempotencyKey) -> [OutboxItem] {
    outbox.filter { $0.key != key }
  }
}

struct OutboxStore: Sendable {
  let folder: URL

  static var shared: OutboxStore { OutboxStore(folder: AppGroup.folder.appendingPathComponent("outbox", isDirectory: true)) }

  func save(_ item: OutboxItem) {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    guard let data = try? JSONCoding.encoder.encode(item) else { return }
    try? data.write(to: file(item.key), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  func delete(_ key: IdempotencyKey) {
    try? FileManager.default.removeItem(at: file(key))
  }

  func all() -> [OutboxItem] {
    let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return files
      .filter { $0.pathExtension == "json" }
      .compactMap { try? Data(contentsOf: $0) }
      .compactMap { try? JSONDecoder().decode(OutboxItem.self, from: $0) }
      .sorted { $0.createdAt.rawValue < $1.createdAt.rawValue }
  }

  func clear() {
    try? FileManager.default.removeItem(at: folder)
  }

  private func file(_ key: IdempotencyKey) -> URL {
    folder.appendingPathComponent(key.rawValue.lowercased()).appendingPathExtension("json")
  }
}
