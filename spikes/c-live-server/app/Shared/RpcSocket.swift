import Foundation

enum RpcIncoming: Sendable {
  case opened
  case frames(requestId: String, [Frame], bytes: Int)
  case exit(requestId: String, status: String?)
  case closed(String)
}

private struct ServerMessage: Decodable {
  let _tag: String
  let requestId: String?
  let values: [Frame]?
  let exit: ExitEncoded?

  struct ExitEncoded: Decodable {
    let _tag: String
    let value: Outcome?
  }

  struct Outcome: Decodable {
    let status: String?
  }

  private enum Keys: String, CodingKey { case _tag, requestId, values, exit }

  init(from decoder: Decoder) throws {
    let keyed = try decoder.container(keyedBy: Keys.self)
    _tag = try keyed.decode(String.self, forKey: ._tag)
    requestId = (try? keyed.decodeIfPresent(String.self, forKey: .requestId))
      ?? (try? keyed.decodeIfPresent(Int.self, forKey: .requestId)).flatMap { $0.map(String.init) }
    values = _tag == "Chunk" ? try keyed.decodeIfPresent([Frame].self, forKey: .values) : nil
    exit = try? keyed.decodeIfPresent(ExitEncoded.self, forKey: .exit)
  }
}

private struct RequestEnvelope<Payload: Encodable>: Encodable {
  let _tag = "Request"
  let id: String
  let tag: String
  let payload: Payload
  let headers: [[String]] = []
}

private struct AckEnvelope: Encodable {
  let _tag = "Ack"
  let requestId: String
}

private struct PingEnvelope: Encodable {
  let _tag = "Ping"
}

final class RpcSocket: @unchecked Sendable {
  private let task: URLSessionWebSocketTask
  private let deliver: @Sendable (RpcIncoming) -> Void
  private let encoder = JSONEncoder()
  private let lock = NSLock()
  private var finished = false

  init(url: URL, deliver: @escaping @Sendable (RpcIncoming) -> Void) {
    self.task = URLSession.shared.webSocketTask(with: url)
    self.deliver = deliver
  }

  func connect() {
    task.resume()
    receive()
    task.sendPing { [weak self] error in
      guard let self else { return }
      if let error { self.finish(error.localizedDescription) } else { self.deliver(.opened) }
    }
  }

  func request<Payload: Encodable>(id: String, tag: String, payload: Payload) {
    write(RequestEnvelope(id: id, tag: tag, payload: payload))
  }

  func ping() { write(PingEnvelope()) }

  func close() {
    task.cancel(with: .goingAway, reason: nil)
    finish("closed by client")
  }

  private func write<Message: Encodable>(_ message: Message) {
    guard let data = try? encoder.encode(message), let text = String(data: data, encoding: .utf8) else { return }
    task.send(.string(text)) { [weak self] error in
      if let error { self?.finish(error.localizedDescription) }
    }
  }

  private func finish(_ reason: String) {
    let first = lock.withLock { () -> Bool in
      defer { finished = true }
      return !finished
    }
    if first { deliver(.closed(reason)) }
  }

  private func receive() {
    task.receive { [weak self] result in
      guard let self else { return }
      switch result {
      case let .failure(error):
        self.finish(error.localizedDescription)
      case let .success(message):
        self.handle(message)
        self.receive()
      }
    }
  }

  private func handle(_ message: URLSessionWebSocketTask.Message) {
    let data: Data? = switch message {
    case let .string(text): text.data(using: .utf8)
    case let .data(bytes): bytes
    @unknown default: nil
    }
    guard let data, let decoded = try? JSONDecoder().decode(ServerMessage.self, from: data) else { return }
    switch decoded._tag {
    case "Chunk":
      guard let requestId = decoded.requestId else { return }
      write(AckEnvelope(requestId: requestId))
      deliver(.frames(requestId: requestId, decoded.values ?? [], bytes: data.count))
    case "Exit":
      guard let requestId = decoded.requestId else { return }
      deliver(.exit(requestId: requestId, status: decoded.exit?.value?.status ?? decoded.exit?._tag))
    default:
      return
    }
  }
}
