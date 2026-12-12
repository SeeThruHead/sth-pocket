import Foundation

struct OutboxEvent: Codable, Equatable, Sendable {
  let key: String
  let nodeId: String
  let event: String
  let value: String?
  let createdAt: Double
}

struct Unsettled: Equatable, Sendable {
  let nodeId: String
  let event: String
  let at: Double
}

enum Link: String, Equatable, Sendable {
  case connecting
  case live
  case offline
}

struct AppState: Equatable {
  var tree: Tree?
  var link: Link = .connecting
  var outbox: [OutboxEvent] = []
  var unsettled: [String: Unsettled] = [:]
  var drafts: [String: String] = [:]
  var forcedOffline = false
  var closedAt: Double?
  var samples: [Sample] = []
  var lastPatchBytes = 0

  var overlay: Overlay {
    Overlay(
      drafts: drafts.filter { node, _ in unsettled.values.contains { $0.nodeId == node && $0.event == "input" } },
      pendingNodes: Set(unsettled.values.filter { $0.event == "tap" }.map(\.nodeId))
    )
  }
}

enum Action: Equatable, Sendable {
  case tapped(nodeId: String, key: String, at: Double)
  case typed(nodeId: String, value: String, key: String, at: Double)
  case socketOpened
  case socketClosed(reason: String, at: Double)
  case frames([Frame], bytes: Int, at: Double)
  case outcome(key: String, status: String, at: Double)
  case settleDue(key: String)
  case forceOffline(Bool)
  case dropSocket
  case reconnectDue
  case drawn(Sample)
  case reportSamples
}

enum Effect: Equatable, Sendable {
  case connect
  case send(OutboxEvent, queuedMs: Double)
  case persist([OutboxEvent])
  case closeSocket
  case reconnectAfter(seconds: Double)
  case settleAfter(key: String, seconds: Double)
  case measureDraw(kind: String, since: Double, detail: String)
  case report([Sample])
}

func reduce(_ state: AppState, _ action: Action, network: String) -> (AppState, [Effect]) {
  switch action {
  case let .tapped(nodeId, key, at):
    return enqueue(state, OutboxEvent(key: key, nodeId: nodeId, event: "tap", value: nil, createdAt: at))
  case let .typed(nodeId, value, key, at):
    let (next, effects) = enqueue(state, OutboxEvent(key: key, nodeId: nodeId, event: "input", value: value, createdAt: at))
    return (with(next) { $0.drafts[nodeId] = value }, effects)
  case .socketOpened:
    return (with(state) { $0.link = .connecting }, [])
  case let .socketClosed(_, at):
    let next = with(state) { $0.link = .offline; $0.closedAt = $0.closedAt ?? at }
    return (next, state.forcedOffline ? [] : [.reconnectAfter(seconds: 0.5)])
  case let .frames(frames, bytes, at):
    return frames.reduce((with(state) { $0.lastPatchBytes = bytes }, [Effect]())) { result, frame in
      let (next, effects) = apply(result.0, frame, at: at, network: network)
      return (next, result.1 + effects)
    }
  case let .outcome(key, status, _):
    let next = with(state) { $0.outbox = $0.outbox.filter { $0.key != key } }
    let settle: [Effect] = status == "accepted" ? [.settleAfter(key: key, seconds: 1.0)] : []
    let cleared = status == "accepted" ? next : with(next) { $0.unsettled[key] = nil }
    return (cleared, [.persist(cleared.outbox)] + settle)
  case let .settleDue(key):
    return (with(state) { $0.unsettled[key] = nil }, [])
  case let .forceOffline(offline):
    let next = with(state) { $0.forcedOffline = offline }
    return (next, offline ? [.closeSocket] : [.connect])
  case .dropSocket:
    return (state, [.closeSocket])
  case .reconnectDue:
    return (state, state.forcedOffline || state.link == .live ? [] : [.connect])
  case let .drawn(sample):
    return (with(state) { $0.samples.append(sample) }, [])
  case .reportSamples:
    return (with(state) { $0.samples = [] }, state.samples.isEmpty ? [] : [.report(state.samples)])
  }
}

private func enqueue(_ state: AppState, _ event: OutboxEvent) -> (AppState, [Effect]) {
  let next = with(state) {
    $0.outbox.append(event)
    $0.unsettled[event.key] = Unsettled(nodeId: event.nodeId, event: event.event, at: event.createdAt)
  }
  let send: [Effect] = state.link == .live ? [.send(event, queuedMs: 0)] : []
  return (next, [.persist(next.outbox)] + send)
}

private func apply(_ state: AppState, _ frame: Frame, at: Double, network: String) -> (AppState, [Effect]) {
  switch frame {
  case .tree:
    let reconnect: [Effect] = state.closedAt.map {
      [.measureDraw(kind: "reconnect", since: $0, detail: "resent \(state.outbox.count)")]
    } ?? []
    let next = with(state) {
      $0.tree = Tree.of(rootOf(frame), rev: frame.rev)
      $0.link = .live
      $0.closedAt = nil
    }
    let resend = state.outbox.map { Effect.send($0, queuedMs: at - $0.createdAt) }
    return (next, reconnect + resend)
  case let .patch(_, causes, _):
    guard let patched = state.tree?.applying(frame) else {
      return (state, [.closeSocket])
    }
    let caused = causes.compactMap { key in
      state.unsettled[key].map { Effect.measureDraw(kind: $0.event, since: $0.at, detail: "\(state.lastPatchBytes)B") }
    }
    let pushed: [Effect] = causes.isEmpty ? [.measureDraw(kind: "push", since: at, detail: "\(state.lastPatchBytes)B")] : []
    let measured = caused + pushed
    let next = with(state) { draft in
      draft.tree = patched
      causes.forEach { draft.unsettled[$0] = nil }
    }
    return (next, measured)
  }
}

private func rootOf(_ frame: Frame) -> UiNode {
  if case let .tree(_, root) = frame { root } else { UiNode(id: "", type: "", props: [:], events: [], children: []) }
}

private func with(_ state: AppState, _ change: (inout AppState) -> Void) -> AppState {
  var next = state
  change(&next)
  return next
}
