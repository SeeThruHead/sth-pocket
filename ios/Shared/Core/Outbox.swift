import Foundation

enum OutboxPayload: Codable, Hashable, Sendable {
  case turn(NewTurn)
  case reply(Reply)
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

  var request: PhoneRequest {
    switch payload {
    case let .turn(turn): .sendTurn(turn)
    case let .reply(reply): .sendReply(reply)
    }
  }

  var conversationId: ConversationId {
    switch payload {
    case let .turn(turn): turn.conversationId
    case let .reply(reply): reply.conversationId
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
