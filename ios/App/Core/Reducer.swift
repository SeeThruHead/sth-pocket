import Foundation

typealias Step = (AppState, [AppEffect])

enum Reducer {
  static func reduce(_ state: AppState, _ action: AppAction) -> Step {
    let (next, effects) = step(state, action)
    return (next, effects + routeTracking(state, next))
  }

  private static func step(_ state: AppState, _ action: AppAction) -> Step {
    switch action {
    case let .launched(outbox, log):
      let loaded = with(state) { $0.outbox = Outbox.merging($0.outbox, outbox); $0.log = log }
      let (connected, effects) = connect(loaded)
      return (connected, effects + [.startLocation, .watchActivities])
    case let .foregrounded(outbox):
      return foregrounded(state, outbox)
    case let .becameActive(now):
      return reconcile(state, at: now)
    case let .connectionSet(connection):
      return connectionSet(state, connection)
    case let .socketOpened(generation, now):
      guard generation == state.generation else { return (state, []) }
      let (live, opening) = opened(state)
      let (reconciled, reconciling) = reconcile(live, at: now)
      return (reconciled, opening + reconciling)
    case let .socketClosed(generation, _):
      guard generation == state.generation else { return (state, []) }
      return closed(state)
    case let .rpc(generation, event):
      guard generation == state.generation else { return (state, []) }
      return received(state, event)
    case .reconnectDue:
      guard case .waiting = state.link else { return (state, []) }
      return connect(state)
    case let .draftChanged(text):
      return (with(state) { $0.draft = text }, [])
    case let .sendTapped(stamp):
      return sendDraft(state, stamp)
    case let .intent(intent, stamp):
      return intended(state, intent, stamp)
    case let .fieldChanged(key, text):
      return (with(state) { $0.fields[key] = text }, [])
    case let .toolCallToggled(id):
      return (with(state) { $0.expanded = $0.expanded.symmetricDifference([id]) }, [])
    case let .toolDecided(messageId, call, approve, stamp):
      guard let message = state.log?.message(messageId) else { return (state, []) }
      return enqueue(state, .decision(Intents.toolDecision(call, verdict: approve ? .approve : .deny, reason: nil, in: MessageContext(message), stamp: stamp)))
    case let .directionsTapped(place):
      return (state, [.openFirst(Directions.urls(to: place))])
    case let .threadSelected(thread):
      return (with(state) { $0.selectedThread = thread; $0.sheet = nil }, [])
    case let .newThreadTapped(id, stamp):
      return newThread(state, id, stamp)
    case let .sheetShown(sheet):
      return (with(state) { $0.sheet = sheet; $0.settingsDraft = sheet == .settings ? .of($0.connection) : $0.settingsDraft }, [])
    case let .settingsEdited(draft):
      return (with(state) { $0.settingsDraft = draft }, [])
    case .settingsSaved:
      guard let connection = state.settingsDraft.connection else {
        return (with(state) { $0.problem = "That server address is not a full URL." }, [])
      }
      return connectionSet(with(state) { $0.sheet = nil }, connection)
    case let .locationAccessChanged(access):
      return (with(state) { $0.locationAccess = access }, [])
    case let .locationUpdated(location, stamp):
      let (placed, naming) = located(state, location)
      let (tracked, tracking) = routesTracked(placed, location, stamp)
      return (tracked, naming + tracking)
    case let .placeNamed(name):
      return (with(state) { $0.placeName = name }, [])
    case let .locationToggled(on):
      return (with(state) { $0.locationOn = on }, [])
    case let .pushTokenArrived(token):
      return register(with(state) { $0.pushToken = token })
    case let .activityAppeared(id, title, content):
      return activityAppeared(state, id, title: title, content)
    case let .activityStartFailed(id):
      return activityStartFailed(state, id)
    case let .activityPushed(id, content):
      return activityPushed(state, id, content)
    case let .activityLifecycle(id, lifecycle, stamp):
      return activityLifecycle(state, id, lifecycle, stamp)
    case let .activityStartTokenArrived(token, stamp):
      return activityStartTokenArrived(state, token, stamp)
    case let .activityUpdateTokenArrived(id, token, stamp):
      return activityUpdateTokenArrived(state, id, token, stamp)
    case let .directionsFound(id, directions, stamp):
      return directionsFound(state, id, directions, stamp)
    case let .snapshotRendered(id, ref):
      return snapshotRendered(state, id, ref)
    case .problemDismissed:
      return (with(state) { $0.problem = nil }, [])
    }
  }

  static func reduce(_ state: AppState, _ actions: [AppAction]) -> Step {
    each(state, actions, reduce)
  }

  static func each<Item>(_ state: AppState, _ items: [Item], _ step: (AppState, Item) -> Step) -> Step {
    items.reduce((state, [AppEffect]())) { done, item in
      let (next, effects) = step(done.0, item)
      return (next, done.1 + effects)
    }
  }

  private static func connect(_ state: AppState) -> Step {
    guard let connection = state.connection else { return (with(state) { $0.link = .idle }, []) }
    let next = with(state) { $0.generation += 1; $0.link = .connecting; $0.inFlight = [] }
    return (next, [.connect(connection, generation: next.generation)])
  }

  private static func connectionSet(_ state: AppState, _ connection: Connection) -> Step {
    let sameServer = state.connection?.server == connection.server
    let next = with(state) {
      $0.connection = connection
      $0.settingsDraft = .of(connection)
      $0.log = sameServer ? $0.log : nil
      $0.registeredToken = nil
    }
    let (connected, effects) = connect(next)
    return (connected, [.saveConnection(connection), .closeSocket] + effects)
  }

  private static func foregrounded(_ state: AppState, _ found: [OutboxItem]) -> Step {
    let known = Set(state.outbox.map(\.key))
    let arrived = found.filter { !known.contains($0.key) }
    let merged = with(state) { $0.outbox = Outbox.merging($0.outbox, arrived) }

    switch state.link {
    case .live:
      return (with(merged) { $0.inFlight.formUnion(arrived.map(\.key)) }, arrived.map { .send($0.request) })
    case .waiting, .idle:
      return connect(merged)
    case .connecting:
      return (merged, [])
    }
  }

  private static func opened(_ state: AppState) -> Step {
    let next = with(state) {
      $0.link = .live
      $0.attempts = 0
      $0.inFlight = Set($0.outbox.map(\.key))
    }
    let (registered, registering) = register(next)
    let activities = AppEffect.send(.subscribeActivities(ActivitySubscription(deviceId: state.deviceId)))
    return (registered, [subscribeOrList(state.log), activities] + state.outbox.map { .send($0.request) } + registering)
  }

  private static func subscribeOrList(_ log: ConversationLog?) -> AppEffect {
    guard let log else { return .send(.listConversations) }
    return .send(.subscribe(SubscribeRequest(conversationId: log.conversation.id, sinceRevision: log.revision)))
  }

  private static func closed(_ state: AppState) -> Step {
    let next = with(state) {
      $0.attempts += 1
      $0.link = .waiting(attempt: $0.attempts)
      $0.inFlight = []
    }
    return (next, [.reconnectAfter(seconds: Backoff.delay(attempt: next.attempts))])
  }

  private static func received(_ state: AppState, _ event: RpcEvent) -> Step {
    switch event {
    case let .events(events):
      return logged(state, events)
    case let .listed(conversations):
      return listed(state, conversations)
    case let .turnSettled(key, settlement), let .replySettled(key, settlement),
         let .decisionSettled(key, settlement), let .threadSettled(key, settlement):
      return settled(state, key, settlement)
    case .messageFetched:
      return (state, [])
    case .registered:
      return (with(state) { $0.registeredToken = $0.pushToken }, [])
    case .subscriptionEnded(.conversationNotFound):
      return (with(state) { $0.log = nil }, [.send(.listConversations)])
    case .subscriptionEnded:
      return (state, [.closeSocket])
    case let .activityChanged(changes):
      return each(state, changes, activityChanged)
    case let .activitySettled(key, settlement):
      return activitySettled(state, key, settlement)
    case .activitiesEnded:
      return (state, [])
    }
  }

  private static func logged(_ state: AppState, _ events: [ConversationEvent]) -> Step {
    guard let base = state.log ?? events.lazy.compactMap(ConversationLog.snapshotLog).first else { return (state, []) }
    let log = base.applying(events)
    let next = with(state) {
      $0.log = log
      $0.draftThreads = $0.draftThreads.filter { draft in !log.threads.contains { $0.id == draft.id } }
    }
    return (next, events.contains(where: \.isDurable) ? [.saveLog(log)] : [])
  }

  private static func listed(_ state: AppState, _ conversations: [Conversation]) -> Step {
    guard let latest = conversations.max(by: { $0.updatedAt.rawValue < $1.updatedAt.rawValue }) else {
      return (with(state) { $0.problem = "The server has no conversation yet." }, [])
    }
    let log = state.log?.conversation.id == latest.id ? state.log : .empty(latest)
    return (with(state) { $0.log = log }, [subscribeOrList(log)])
  }

  private static func settled(_ state: AppState, _ key: IdempotencyKey, _ settlement: Settlement) -> Step {
    guard settlement.isFinal else { return (with(state) { $0.inFlight.remove(key) }, []) }
    let next = with(state) {
      $0.outbox = Outbox.removing($0.outbox, key)
      $0.inFlight.remove(key)
      $0.problem = settlement.refusal ?? $0.problem
    }
    return (next, [.deleteOutbox(key)])
  }

  static func enqueue(_ state: AppState, _ item: OutboxItem) -> Step {
    let live = state.link == .live
    let next = with(state) {
      $0.outbox = $0.outbox + [item]
      $0.inFlight = live ? $0.inFlight.union([item.key]) : $0.inFlight
    }
    return (next, [.saveOutbox(item)] + (live ? [.send(item.request)] : []))
  }

  private static func sendDraft(_ state: AppState, _ stamp: Stamp) -> Step {
    let text = state.draft.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty, let log = state.log else { return (state, []) }
    let target = TurnTarget(conversationId: log.conversation.id, threadId: state.selectedThread, addressedTo: nil)
    let turn = Intents.turn(text: text, to: target, stamp: stamp, location: Feed.sharedLocation(state))
    return enqueue(with(state) { $0.draft = "" }, .turn(turn))
  }

  private static func intended(_ state: AppState, _ intent: ViewIntent, _ stamp: Stamp) -> Step {
    guard let message = state.log?.message(intent.messageId) else { return (state, []) }
    let field = FieldKey(messageId: intent.messageId, nodeId: intent.nodeId)

    switch Intents.outcome(intent, in: MessageContext(message), stamp: stamp, location: Feed.sharedLocation(state)) {
    case let .send(item):
      return enqueue(with(state) { $0.fields[field] = nil }, item)
    case let .open(urls):
      return (state, [.openFirst(urls)])
    case let .setLocal(viewId, key, value):
      return (with(state) { $0.locals[viewId, default: [:]][key] = value }, [])
    case .nothing:
      return (state, [])
    }
  }

  private static func newThread(_ state: AppState, _ id: ThreadId, _ stamp: Stamp) -> Step {
    guard let log = state.log else { return (state, []) }
    let thread = TopicThread(id: id, conversationId: log.conversation.id, title: "", createdAt: stamp.at, updatedAt: stamp.at)
    let drafted = with(state) { $0.draftThreads = $0.draftThreads + [thread]; $0.selectedThread = id; $0.sheet = nil }
    return enqueue(drafted, .thread(Intents.newThread(id, in: log.conversation.id, stamp: stamp)))
  }

  private static func located(_ state: AppState, _ location: Location) -> Step {
    let next = with(state) { $0.location = location; $0.locationAccess = .allowed }
    guard Feed.needsNaming(state, location.at) else { return (next, []) }
    return (with(next) { $0.namedAt = location.at }, [.nameLocation(location.at)])
  }

  private static func register(_ state: AppState) -> Step {
    guard state.link == .live, let token = state.pushToken, token != state.registeredToken else { return (state, []) }
    let registration = DeviceRegistration(deviceId: state.deviceId, token: token, environment: PushEnvironment.current, bundleId: "com.shanekeulen.pocket")
    return (state, [.send(.register(registration))])
  }
}

enum Backoff {
  static func delay(attempt: Int) -> Double {
    min(30, 0.5 * pow(2, Double(max(0, attempt - 1))))
  }
}

extension Settlement {
  var refusal: String? {
    guard case let .rejected(reason) = self else { return nil }
    return "The server refused it: \(reason)."
  }
}

extension ConversationLog {
  static func snapshotLog(_ event: ConversationEvent) -> ConversationLog? {
    guard case let .snapshot(snapshot) = event else { return nil }
    return ConversationLog(revision: snapshot.revision, conversation: snapshot.conversation, threads: snapshot.threads, entries: snapshot.entries)
  }
}

extension ConversationEvent {
  var isDurable: Bool {
    switch self {
    case .snapshot, .entryAdded, .threadChanged: true
    case let .answerPart(answer): answer.part.isFinishing
    case .unknown: false
    }
  }
}

extension AnswerPart {
  var isFinishing: Bool {
    switch self {
    case .finished, .toolCall, .view, .viewPatch: true
    case .textDelta, .unknown: false
    }
  }
}

extension PushEnvironment {
  static var current: PushEnvironment {
    #if targetEnvironment(simulator)
      .simulator
    #elseif DEBUG
      .sandbox
    #else
      .production
    #endif
  }
}

func with<Value>(_ value: Value, _ change: (inout Value) -> Void) -> Value {
  var copy = value
  change(&copy)
  return copy
}
