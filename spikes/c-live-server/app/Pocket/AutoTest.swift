import Foundation

@MainActor
enum AutoTest {
  static func run(_ scenario: String?, store: Store) async {
    guard let scenario else { return }
    await until { store.state.link == .live }
    log.info("autotest \(scenario, privacy: .public) starting")
    switch scenario {
    case "rtt": await rtt(store)
    case "reconnect": await reconnect(store)
    case "drop": await pause(25)
    case "holdReason": await holdReason(store)
    default: return
    }
    await pause(1.5)
    store.send(.reportSamples)
    log.info("autotest \(scenario, privacy: .public) done")
  }

  private static let words = "ship it after the queue drains"

  private static func rtt(_ store: Store) async {
    await round(1, of: 20, store)
    store.interaction.tap("send")
    await pause(0.5)
  }

  private static func round(_ index: Int, of total: Int, _ store: Store) async {
    guard index <= total else { return }
    store.interaction.input("reply", String(words.prefix(index)))
    await pause(0.25)
    store.interaction.tap(index.isMultiple(of: 2) ? "hold" : "approve")
    await pause(0.45)
    await round(index + 1, of: total, store)
  }

  private static func holdReason(_ store: Store) async {
    store.interaction.tap("hold")
    await pause(6)
    store.interaction.input("reply", "wait for the nightly backup")
    await pause(1)
    store.interaction.tap("send")
    await pause(6)
  }

  private static func reconnect(_ store: Store) async {
    store.send(.forceOffline(true))
    await pause(0.5)
    store.interaction.tap("approve")
    store.interaction.input("reply", "queued while offline")
    store.interaction.tap("send")
    await pause(6)
    store.send(.forceOffline(false))
    await until { store.state.link == .live && store.state.outbox.isEmpty }
    await pause(1)
    store.interaction.tap("hold")
    store.send(.dropSocket)
    await until { store.state.link == .offline }
    await until { store.state.link == .live && store.state.outbox.isEmpty }
  }

  private static func pause(_ seconds: Double) async {
    try? await Task.sleep(for: .milliseconds(Int(seconds * 1000)))
  }

  private static func until(_ condition: @MainActor () -> Bool) async {
    guard !condition() else { return }
    await pause(0.05)
    await until(condition)
  }
}
