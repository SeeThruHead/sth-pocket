import Foundation

struct ViewAddress: Encodable, Sendable {
  let sessionId: String
  let messageId: String
}

struct ValuePayload: Codable, Equatable, Sendable {
  let value: String?
}

struct UiEvent: Encodable, Sendable {
  let sessionId: String
  let messageId: String
  let key: String
  let nodeId: String
  let event: String
  let payload: ValuePayload
  let queuedMs: Double
}

struct Sample: Codable, Equatable, Sendable {
  let kind: String
  let ms: Double
  let network: String
  let detail: String?
}

struct SamplesPayload: Encodable, Sendable {
  let samples: [Sample]
}

enum Endpoint {
  static func httpBase(_ socket: URL) -> URL? {
    var parts = URLComponents(url: socket, resolvingAgainstBaseURL: false)
    parts?.scheme = socket.scheme == "wss" ? "https" : "http"
    parts?.path = "/"
    return parts?.url
  }
}
