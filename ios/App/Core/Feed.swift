import CoreLocation
import Foundation

enum FeedItem: Hashable, Identifiable {
  case turn(Turn)
  case pending(NewTurn, sending: Bool)
  case message(AgentMessage)

  var id: String {
    switch self {
    case let .turn(turn): "turn:\(turn.idempotencyKey.rawValue.lowercased())"
    case let .pending(turn, _): "turn:\(turn.idempotencyKey.rawValue.lowercased())"
    case let .message(message): "message:\(message.id.rawValue)"
    }
  }
}

enum Feed {
  static func chat(_ state: AppState) -> [FeedItem] {
    let logged = (state.log?.entries ?? []).compactMap { entry -> FeedItem? in
      switch entry {
      case let .turn(turn) where turn.turn.threadId == state.selectedThread && turn.turn.addressedTo == assistantAgent:
        .turn(turn.turn)
      case let .message(message) where message.message.threadId == state.selectedThread && message.message.agentId == assistantAgent:
        .message(message.message)
      default:
        nil
      }
    }
    let pending = state.outbox.compactMap(\.turn)
      .filter { $0.threadId == state.selectedThread && $0.addressedTo == nil }
      .filter { !(state.log?.contains(turnKey: $0.idempotencyKey) ?? false) }
      .map { FeedItem.pending($0, sending: state.inFlight.contains($0.idempotencyKey)) }
    return logged + pending
  }

  static func agentMessages(_ state: AppState) -> [AgentMessage] {
    (state.log?.messages ?? []).filter { $0.agentId != assistantAgent }.reversed()
  }

  static func threads(_ state: AppState) -> [TopicThread] {
    let known = state.log?.threads ?? []
    return (known + state.draftThreads.filter { draft in !known.contains { $0.id == draft.id } })
      .sorted { $0.updatedAt.rawValue > $1.updatedAt.rawValue }
  }

  static func threadTitle(_ state: AppState) -> String {
    guard let selected = state.selectedThread else { return "Pocket" }
    return threads(state).first { $0.id == selected }?.shownTitle ?? "Thread"
  }

  static func pendingNodes(_ state: AppState, _ messageId: MessageId) -> Set<NodeId> {
    Set(state.outbox.compactMap(\.pendingNode).filter { $0.0 == messageId }.map(\.1))
  }

  static func fields(_ state: AppState, _ messageId: MessageId) -> [NodeId: String] {
    Dictionary(uniqueKeysWithValues: state.fields.filter { $0.key.messageId == messageId }.map { ($0.key.nodeId, $0.value) })
  }

  static func sharedLocation(_ state: AppState) -> Location? {
    guard state.locationOn, state.locationAccess == .allowed else { return nil }
    return state.location
  }

  static func contextLine(_ state: AppState) -> String {
    let place: String = switch (state.locationOn, state.locationAccess, state.location) {
    case (false, _, _): "Location off"
    case (true, .denied, _): "Location not allowed"
    case (true, _, nil): "Finding where you are…"
    case (true, _, .some): state.placeName.map { "Near \($0)" } ?? "Location on"
    }
    return [state.selectedThread == nil ? nil : threadTitle(state), place].compactMap { $0 }.joined(separator: " · ")
  }

  static func linkLine(_ state: AppState) -> String? {
    let queued = state.outbox.isEmpty ? "" : ", \(state.outbox.count) waiting to send"
    switch state.link {
    case .live: return nil
    case .connecting: return "Connecting\(queued)"
    case .waiting: return "Offline, retrying\(queued)"
    case .idle: return state.connection == nil ? "Not set up: add a server in Settings" : "Offline\(queued)"
    }
  }

  static func needsNaming(_ state: AppState, _ at: Coordinate) -> Bool {
    guard let named = state.namedAt else { return true }
    return distance(named, at) > 500
  }

  static func distance(_ from: Coordinate, _ to: Coordinate) -> Double {
    CLLocation(latitude: from.lat, longitude: from.lng).distance(from: CLLocation(latitude: to.lat, longitude: to.lng))
  }
}

extension TopicThread {
  var shownTitle: String { title.isEmpty ? "New thread" : title }
}
