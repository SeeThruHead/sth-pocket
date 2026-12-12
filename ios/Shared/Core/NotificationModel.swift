import Foundation

struct NotificationState: Hashable, Sendable {
  let info: PushInfo
  var locals: [ViewId: [String: String]] = [:]
  var pending: Set<NodeId> = []
  var expanded: Set<ToolCallId> = []
  var sent: [OutboxItem] = []
  var status: String?

  init(info: PushInfo) {
    self.info = info
  }

  var message: AgentMessage? { info.message }
}

enum NotificationAction: Hashable, Sendable {
  case fetched(AgentMessage?)
  case intent(ViewIntent, Stamp)
  case decided(ToolCallId, approve: Bool, Stamp)
  case toggled(ToolCallId)
  case directions(Coordinate)
  case delivered(Set<IdempotencyKey>)
}

enum NotificationEffect: Hashable, Sendable {
  case deliver(OutboxItem)
  case open([URL])
  case showActions(AgentMessage)
}

enum NotificationModel {
  static func start(_ info: PushInfo) -> (NotificationState, [NotificationEffect]) {
    (NotificationState(info: info), info.message.map { [.showActions($0)] } ?? [])
  }

  static func reduce(_ state: NotificationState, _ action: NotificationAction) -> (NotificationState, [NotificationEffect]) {
    switch action {
    case let .fetched(message):
      guard let message else { return (with(state) { $0.status = "Showing the short version; the full view did not load." }, []) }
      return (rebased(state, state.info.with(message: message)), [.showActions(message)])
    case let .intent(intent, stamp):
      return intended(state, intent, stamp)
    case let .decided(call, approve, stamp):
      guard let message = state.message else { return (state, []) }
      let item = OutboxItem.decision(Intents.toolDecision(call, verdict: approve ? .approve : .deny, reason: nil, in: MessageContext(message), stamp: stamp))
      return sending(state, item, node: Intents.toolCallNode(call))
    case let .directions(place):
      return (state, [.open(Directions.urls(to: place))])
    case let .toggled(call):
      return (with(state) { $0.expanded = $0.expanded.symmetricDifference([call]) }, [])
    case let .delivered(keys):
      let delivered = state.sent.filter { keys.contains($0.key) }
      let nodes = Set(delivered.compactMap(\.pendingNode).map(\.1))
      let next = with(state) {
        $0.pending.subtract(nodes)
        $0.sent = $0.sent.filter { !keys.contains($0.key) }
        $0.status = delivered.isEmpty ? "Saved; Pocket will send it when it can." : "Sent."
      }
      return (next, [])
    }
  }

  private static func intended(_ state: NotificationState, _ intent: ViewIntent, _ stamp: Stamp) -> (NotificationState, [NotificationEffect]) {
    switch Intents.outcome(intent, in: state.info.context, stamp: stamp, location: nil) {
    case let .send(item):
      return sending(state, item, node: intent.nodeId)
    case let .open(urls):
      return (state, [.open(urls)])
    case let .setLocal(viewId, key, value):
      return (with(state) { $0.locals[viewId, default: [:]][key] = value }, [])
    case .nothing:
      return (state, [])
    }
  }

  private static func sending(_ state: NotificationState, _ item: OutboxItem, node: NodeId) -> (NotificationState, [NotificationEffect]) {
    let next = with(state) {
      $0.pending.insert(node)
      $0.sent = $0.sent + [item]
      $0.status = "Sending…"
    }
    return (next, [.deliver(item)])
  }

  private static func rebased(_ state: NotificationState, _ info: PushInfo) -> NotificationState {
    with(NotificationState(info: info)) {
      $0.locals = state.locals
      $0.pending = state.pending
      $0.expanded = state.expanded
      $0.sent = state.sent
      $0.status = state.status
    }
  }

  private static func with<Value>(_ value: Value, _ change: (inout Value) -> Void) -> Value {
    var copy = value
    change(&copy)
    return copy
  }
}
