import Foundation
import os

enum ReplySource: String, Codable, Sendable {
  case app
  case notificationView = "notification-view"
  case notificationAction = "notification-action"
}

struct ReplyBody: Codable, Sendable {
  let messageId: String
  let idempotencyKey: String
  let value: String
  let text: String?
  let source: ReplySource
}

struct ReplyOutcome: Codable, Sendable {
  let status: String
  let revision: Int
}

enum PocketClient {
  static let server = URL(string: "http://localhost:8791")!
  static let messageId = "deploy-sth-encode-2.3"
  static let log = Logger(subsystem: "com.shanekeulen.pocket.ajsontree", category: "client")

  static var viewUrl: URL { server.appendingPathComponent("messages/\(messageId)/view") }

  static func document(at url: URL = viewUrl, timeout: TimeInterval = 10) async throws -> ViewDocument {
    let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
    let (data, _) = try await URLSession.shared.data(for: request)

    return try JSONDecoder().decode(ViewDocument.self, from: data)
  }

  static func reply(_ body: ReplyBody, to url: URL = server.appendingPathComponent("replies")) async throws -> ReplyOutcome {
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONEncoder().encode(body)
    let (data, _) = try await URLSession.shared.data(for: request)
    log.notice("reply \(body.value, privacy: .public) from \(body.source.rawValue, privacy: .public) sent")

    return try JSONDecoder().decode(ReplyOutcome.self, from: data)
  }

  static func replyBody(messageId: String, action: Action, fields: [String: String], source: ReplySource) -> ReplyBody? {
    guard case let .reply(value, field) = action else { return nil }

    return ReplyBody(
      messageId: messageId,
      idempotencyKey: UUID().uuidString,
      value: value,
      text: field.flatMap { fields[$0] },
      source: source
    )
  }
}

enum Telemetry {
  static func send(_ event: String) async {
    var request = URLRequest(url: PocketClient.server.appendingPathComponent("telemetry"), timeoutInterval: 3)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try? JSONEncoder().encode(["event": event])
    _ = try? await URLSession.shared.data(for: request)
  }
}
