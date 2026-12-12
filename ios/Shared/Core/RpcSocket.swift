import Foundation

enum SocketEvent: Hashable, Sendable {
  case opened
  case rpc(RpcEvent)
  case closed(String)
}

final class RpcSocket: @unchecked Sendable {
  private let task: URLSessionWebSocketTask
  private let deliver: @Sendable (SocketEvent) -> Void
  private let finished = Latch()

  init(connection: Connection, role: ClientRole, deliver: @escaping @Sendable (SocketEvent) -> Void) {
    self.task = URLSession.shared.webSocketTask(with: connection.request(as: role))
    self.deliver = deliver
  }

  func open() {
    task.resume()
    receive()
    task.sendPing { [weak self] error in
      guard let self else { return }
      guard let error else { return self.deliver(.opened) }
      self.finish(error.localizedDescription)
    }
  }

  func send(_ request: PhoneRequest) {
    PhoneWire.encode(request).map(write)
  }

  func ping() {
    PhoneWire.ping.map(write)
    task.sendPing { [weak self] error in
      error.map { self?.finish($0.localizedDescription) }
    }
  }

  func close() {
    task.cancel(with: .goingAway, reason: nil)
    finish("closed by the app")
  }

  private func write(_ data: Data) {
    task.send(.string(String(decoding: data, as: UTF8.self))) { [weak self] error in
      error.map { self?.finish($0.localizedDescription) }
    }
  }

  private func finish(_ reason: String) {
    guard finished.trip() else { return }
    deliver(.closed(reason))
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
    case let .string(text): Data(text.utf8)
    case let .data(bytes): bytes
    @unknown default: nil
    }
    guard let incoming = data.flatMap(PhoneWire.decode) else { return }

    switch incoming {
    case let .chunk(requestId, event):
      PhoneWire.ack(requestId).map(write)
      deliver(.rpc(event))
    case let .exit(event):
      deliver(.rpc(event))
    case .pong:
      return
    case let .defect(reason):
      task.cancel(with: .protocolError, reason: nil)
      finish(reason)
    }
  }
}

final class Latch: @unchecked Sendable {
  private let lock = NSLock()
  private var tripped = false

  func trip() -> Bool {
    lock.withLock {
      defer { tripped = true }
      return !tripped
    }
  }
}

enum SocketStream {
  static func open(_ connection: Connection) -> (AsyncStream<SocketEvent>, RpcSocket) {
    let (stream, continuation) = AsyncStream.makeStream(of: SocketEvent.self)
    let socket = RpcSocket(connection: connection, role: .notification) { event in
      continuation.yield(event)
      if case .closed = event { continuation.finish() }
    }
    socket.open()
    return (stream, socket)
  }
}

enum OneShot {
  static func message(_ id: MessageId, connection: Connection, timeout: Double) async -> AgentMessage? {
    let (stream, socket) = SocketStream.open(connection)
    let deadline = Task { try? await Task.sleep(for: .seconds(timeout)); socket.close() }
    defer { deadline.cancel(); socket.close() }

    let found = await stream
      .compactMap { event -> AgentMessage?? in
        switch event {
        case .opened:
          socket.send(.getMessage(MessageRequest(messageId: id)))
          return nil
        case let .rpc(.messageFetched(fetched, message)) where fetched == id:
          return .some(message)
        case .closed:
          return .some(nil)
        case .rpc:
          return nil
        }
      }
      .first { _ in true }

    return found ?? nil
  }

  static func fetchMessage(_ id: MessageId, connection: Connection, timeout: Double) async -> AgentMessage? {
    guard let url = connection.messageURL(id) else { return nil }
    var request = URLRequest(url: url)
    request.timeoutInterval = timeout
    request.setValue("Bearer \(connection.token)", forHTTPHeaderField: "Authorization")
    guard let (data, response) = try? await URLSession.shared.data(for: request) else { return nil }
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
    return try? JSONDecoder().decode(AgentMessage.self, from: data)
  }

  static func drain(_ items: [OutboxItem], connection: Connection, timeout: Double) async -> Set<IdempotencyKey> {
    guard !items.isEmpty else { return [] }
    let (stream, socket) = SocketStream.open(connection)
    let deadline = Task { try? await Task.sleep(for: .seconds(timeout)); socket.close() }
    defer { deadline.cancel(); socket.close() }

    var iterator = stream.makeAsyncIterator()
    return await settled(&iterator, socket: socket, items: items, done: [])
  }

  private static func settled(
    _ iterator: inout AsyncStream<SocketEvent>.Iterator,
    socket: RpcSocket,
    items: [OutboxItem],
    done: Set<IdempotencyKey>
  ) async -> Set<IdempotencyKey> {
    guard done.count < items.count, let event = await iterator.next() else { return done }

    switch event {
    case .opened:
      items.forEach { socket.send($0.request) }
      return await settled(&iterator, socket: socket, items: items, done: done)
    case let .rpc(.turnSettled(key, settlement)), let .rpc(.replySettled(key, settlement)),
         let .rpc(.decisionSettled(key, settlement)), let .rpc(.threadSettled(key, settlement)):
      let next = settlement.isFinal ? done.union([key]) : done
      return await settled(&iterator, socket: socket, items: items, done: next)
    case .rpc:
      return await settled(&iterator, socket: socket, items: items, done: done)
    case .closed:
      return done
    }
  }
}

extension Settlement {
  var isFinal: Bool {
    guard case .failed = self else { return true }
    return false
  }
}

enum NotificationDelivery {
  @discardableResult
  static func drain(_ items: [OutboxItem]) async -> Set<IdempotencyKey> {
    guard let connection = SettingsStore.connection else { return [] }
    let settled = await OneShot.drain(items, connection: connection, timeout: 8)
    settled.forEach(OutboxStore.shared.delete)
    return settled
  }
}
