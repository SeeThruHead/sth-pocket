import Foundation
import Observation
import QuartzCore
import os

let log = Logger(subsystem: "com.shanekeulen.pocket.clive", category: "store")

func now() -> Double { ProcessInfo.processInfo.systemUptime * 1000 }

struct Settings {
  let server: URL
  let network: String
  let autotest: String?
  let sessionId: String
  let messageId = "msg-deploy-23"

  static func current() -> Settings {
    let defaults = UserDefaults.standard
    let sessionId = defaults.string(forKey: "pocket.sessionId") ?? UUID().uuidString
    defaults.set(sessionId, forKey: "pocket.sessionId")
    return Settings(
      server: URL(string: defaults.string(forKey: "server") ?? "ws://localhost:8793/rpc")!,
      network: defaults.string(forKey: "network") ?? "localhost",
      autotest: defaults.string(forKey: "autotest"),
      sessionId: sessionId
    )
  }
}

@MainActor
@Observable
final class Store {
  private(set) var state: AppState
  let settings: Settings
  @ObservationIgnored private var socket: RpcSocket?
  @ObservationIgnored private var generation = 0
  @ObservationIgnored private var keepAlive: Timer?

  init(settings: Settings) {
    self.settings = settings
    let saved = UserDefaults.standard.data(forKey: "pocket.outbox")
      .flatMap { try? JSONDecoder().decode([OutboxEvent].self, from: $0) } ?? []
    self.state = AppState(outbox: saved)
  }

  func start() {
    run(.connect)
    keepAlive = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.socket?.ping() }
    }
  }

  func send(_ action: Action) {
    let (next, effects) = reduce(state, action, network: settings.network)
    state = next
    effects.forEach(run)
  }

  var interaction: Interaction {
    Interaction(
      tap: { [weak self] nodeId in self?.send(.tapped(nodeId: nodeId, key: UUID().uuidString, at: now())) },
      input: { [weak self] nodeId, value in
        self?.send(.typed(nodeId: nodeId, value: value, key: UUID().uuidString, at: now()))
      }
    )
  }

  private func receive(_ incoming: RpcIncoming, generation: Int) {
    guard generation == self.generation else { return }
    switch incoming {
    case .opened:
      send(.socketOpened)
    case let .frames(_, frames, bytes):
      send(.frames(frames, bytes: bytes, at: now()))
    case let .exit(requestId, status):
      guard requestId != "open", !requestId.hasPrefix("report") else { return }
      send(.outcome(key: requestId, status: status ?? "unknown", at: now()))
    case let .closed(reason):
      log.info("socket closed: \(reason, privacy: .public)")
      send(.socketClosed(reason: reason, at: now()))
    }
  }

  private func run(_ effect: Effect) {
    switch effect {
    case .connect:
      socket?.close()
      generation += 1
      let current = generation
      let next = RpcSocket(url: settings.server) { incoming in
        DispatchQueue.main.async { [weak self] in self?.receive(incoming, generation: current) }
      }
      socket = next
      next.connect()
      next.request(id: "open", tag: "OpenView", payload: ViewAddress(sessionId: settings.sessionId, messageId: settings.messageId))
    case let .send(event, queuedMs):
      socket?.request(id: event.key, tag: "SendEvent", payload: UiEvent(
        sessionId: settings.sessionId,
        messageId: settings.messageId,
        key: event.key,
        nodeId: event.nodeId,
        event: event.event,
        payload: ValuePayload(value: event.value),
        queuedMs: queuedMs
      ))
    case let .persist(outbox):
      UserDefaults.standard.set(try? JSONEncoder().encode(outbox), forKey: "pocket.outbox")
    case .closeSocket:
      socket?.close()
    case let .reconnectAfter(seconds):
      DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in self?.send(.reconnectDue) }
    case let .settleAfter(key, seconds):
      DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [weak self] in self?.send(.settleDue(key: key)) }
    case let .measureDraw(kind, since, detail):
      let network = settings.network
      NextFrame.after { [weak self] in
        self?.send(.drawn(Sample(kind: kind, ms: now() - since, network: network, detail: detail)))
      }
    case let .report(samples):
      socket?.request(id: "report-\(UUID().uuidString)", tag: "ReportSamples", payload: SamplesPayload(samples: samples))
    }
  }
}

@MainActor
final class NextFrame: NSObject {
  private static var live: Set<NextFrame> = []
  private var link: CADisplayLink?
  private let done: () -> Void
  private var ticks = 0

  private init(done: @escaping () -> Void) { self.done = done }

  static func after(_ done: @escaping () -> Void) {
    let probe = NextFrame(done: done)
    live.insert(probe)
    probe.link = CADisplayLink(target: probe, selector: #selector(tick))
    probe.link?.add(to: .main, forMode: .common)
  }

  @objc private func tick() {
    ticks += 1
    guard ticks >= 2 else { return }
    link?.invalidate()
    NextFrame.live.remove(self)
    done()
  }
}
