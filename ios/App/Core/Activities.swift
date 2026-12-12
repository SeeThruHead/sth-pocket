import Foundation

struct RouteStep: Hashable, Sendable {
  let instruction: String
  let metresToGo: Double
}

struct Travel: Hashable, Sendable {
  let seconds: Double
  let metres: Double
  let steps: [RouteStep]

  func nextStep(remainingMetres: Double) -> String? {
    steps.first { $0.metresToGo < remainingMetres - RoutePolicy.stepPassedMetres }?.instruction
  }

  static func steps(_ instructions: [(instruction: String, metres: Double)], total: Double) -> [RouteStep] {
    let coveredBefore = instructions.indices.map { index in instructions[..<index].map(\.metres).reduce(0, +) }
    return zip(instructions, coveredBefore)
      .filter { step, _ in !step.instruction.isEmpty }
      .map { step, covered in RouteStep(instruction: step.instruction, metresToGo: total - covered) }
  }
}

struct RouteDirections: Hashable, Sendable {
  let from: Coordinate
  let travel: Travel
  let path: [Coordinate]
}

struct RouteTrack: Hashable, Sendable {
  var startMetres: Double?
  var detour = 1.0
  var travel: Travel?
  var path: [Coordinate] = []
  var directionsAt: EpochMillis?
  var directionsFrom: Coordinate?
  var snapshotAt: EpochMillis?
  var snapshotFrom: Coordinate?
  var snapshotNumber = 0
}

struct LiveActivity: Hashable, Sendable {
  let id: ActivityId
  let title: String
  var state: ActivityState
  var staleAt: EpochMillis?
  var updateToken: String?
  var track = RouteTrack()

  var route: RouteActivityState? {
    guard case let .route(route) = state else { return nil }
    return route
  }

  func isStale(at now: EpochMillis) -> Bool {
    staleAt.map { $0.rawValue <= now.rawValue } ?? false
  }
}

enum LocalActivity: Hashable, Sendable {
  case starting
  case running
  case waiting
}

struct ServerEnd: Hashable, Sendable {
  let state: ActivityState
  let dismissal: ActivityDismissal
}

struct LocalNotice: Hashable, Sendable {
  let id: String
  let body: String
}

enum WaitingNotice {
  static func id(_ activity: ActivityId) -> String {
    "activity-waiting-\(activity.rawValue)"
  }

  static func of(_ activity: LiveActivity) -> LocalNotice {
    LocalNotice(id: id(activity.id), body: "\(activity.title) is waiting, open Pocket to show it")
  }
}

enum ActivityLifecycle: Hashable, Sendable {
  case active
  case stale
  case ended
  case dismissed
}

struct DirectionsRequest: Hashable, Sendable {
  let id: ActivityId
  let from: Coordinate
  let to: Coordinate
  let mode: RouteMode
}

struct SnapshotRequest: Hashable, Sendable {
  let id: ActivityId
  let ref: MapSnapshotRef
  let from: Coordinate
  let to: Coordinate
  let path: [Coordinate]

  var walkAhead: [Coordinate] {
    [from] + RouteMath.pathAhead(path, from: from) + [to]
  }
}

enum RouteMath {
  static func pathAhead(_ path: [Coordinate], from position: Coordinate) -> [Coordinate] {
    let distances = path.map { metres($0, position) }
    guard let nearest = distances.indices.min(by: { distances[$0] < distances[$1] }) else { return [] }
    return Array(path[nearest...])
  }

  static let earthRadiusMetres = 6_371_000.0

  static func metres(_ from: Coordinate, _ to: Coordinate) -> Double {
    let lat1 = from.lat * .pi / 180
    let lat2 = to.lat * .pi / 180
    let dLat = lat2 - lat1
    let dLng = (to.lng - from.lng) * .pi / 180
    let h = sin(dLat / 2) * sin(dLat / 2) + cos(lat1) * cos(lat2) * sin(dLng / 2) * sin(dLng / 2)
    return 2 * earthRadiusMetres * asin(min(1, sqrt(h)))
  }

  static func hasArrived(at position: Coordinate, _ destination: Coordinate) -> Bool {
    metres(position, destination) <= RouteArrival.radiusMetres
  }

  static func detour(routeMetres: Double, from: Coordinate, to: Coordinate) -> Double {
    let straight = metres(from, to)
    guard straight > 1 else { return 1 }
    return max(1, routeMetres / straight)
  }

  static func startMetres(remaining: Double, progress: Double) -> Double {
    guard progress < 1 else { return remaining }
    return remaining / (1 - max(0, progress))
  }

  static func progress(startMetres: Double, remainingMetres: Double) -> Double {
    guard startMetres > 0 else { return 1 }
    return min(1, max(0, 1 - remainingMetres / startMetres))
  }

  static func eta(now: EpochMillis, travel: Travel, remainingMetres: Double) -> EpochMillis {
    guard travel.metres > 0 else { return now }
    return now.adding(seconds: travel.seconds * remainingMetres / travel.metres)
  }
}

enum RoutePolicy {
  static let directionsEverySeconds = 180.0
  static let directionsAfterMetres = 150.0
  static let snapshotEverySeconds = 10.0
  static let snapshotAfterMetres = 50.0
  static let changeMetres = 10.0
  static let changeSeconds = 20.0
  static let stepPassedMetres = 15.0
  static let arrivedDismissSeconds = 120

  static func directionsDue(_ track: RouteTrack, at position: Coordinate, now: EpochMillis) -> Bool {
    guard let askedAt = track.directionsAt, let askedFrom = track.directionsFrom else { return true }
    guard now.seconds(since: askedAt) >= directionsEverySeconds else { return false }
    return RouteMath.metres(askedFrom, position) >= directionsAfterMetres
  }

  static func snapshotDue(_ track: RouteTrack, at position: Coordinate, now: EpochMillis) -> Bool {
    guard let renderedAt = track.snapshotAt, let renderedFrom = track.snapshotFrom else { return true }
    guard now.seconds(since: renderedAt) >= snapshotEverySeconds else { return false }
    return RouteMath.metres(renderedFrom, position) >= snapshotAfterMetres
  }

  static func isWorthShowing(_ old: RouteActivityState, _ new: RouteActivityState) -> Bool {
    if abs(old.remainingMetres - new.remainingMetres) >= changeMetres { return true }
    if abs(new.eta.seconds(since: old.eta)) >= changeSeconds { return true }
    return old.nextStep != new.nextStep || old.mapSnapshot != new.mapSnapshot
  }
}

extension RouteActivityState {
  func with(remainingMetres: Double, eta: EpochMillis, progress: Double, nextStep: String) -> RouteActivityState {
    RouteActivityState(destination: destination, mode: mode, remainingMetres: remainingMetres, eta: eta, progress: progress, nextStep: nextStep, mapSnapshot: mapSnapshot)
  }

  func with(mapSnapshot: MapSnapshotRef) -> RouteActivityState {
    RouteActivityState(destination: destination, mode: mode, remainingMetres: remainingMetres, eta: eta, progress: progress, nextStep: nextStep, mapSnapshot: mapSnapshot)
  }

  func arrived(at now: EpochMillis) -> RouteActivityState {
    with(remainingMetres: 0, eta: now, progress: 1, nextStep: "Arrived")
  }
}

extension Reducer {
  static func activityChanged(_ state: AppState, _ change: ServerActivityChange) -> Step {
    switch change {
    case let .snapshot(live):
      return snapshotArrived(state, live)
    case let .start(id, title, content, staleAt):
      guard state.activities[id] == nil else { return activityChanged(state, .update(id, state: content, staleAt: staleAt)) }
      let activity = LiveActivity(id: id, title: title, state: content, staleAt: staleAt)
      let known = with(state) { $0.activities[id] = activity; $0.endedOnServer[id] = nil }
      let (started, starting) = startLocally(known, activity)
      let (tracked, tracking) = followRoute(started, id)
      return (tracked, starting + tracking)
    case let .update(id, content, staleAt):
      guard let known = state.activities[id] else { return (state, []) }
      let updated = with(state) { $0.activities[id] = replacing(known, content, staleAt: staleAt) }
      return (updated, [.updateActivity(id, content, staleAt: staleAt)])
    case let .end(id, content, dismissal):
      let ended = with(state) { $0.activities[id] = nil; $0.endedOnServer[id] = ServerEnd(state: content, dismissal: dismissal) }
      let (withdrawn, withdrawal) = withdrawWaitNotice(ended, id)
      let (gone, ending) = endLocally(withdrawn, id)
      return (gone, withdrawal + ending)
    }
  }

  static func reconcile(_ state: AppState, at now: EpochMillis) -> Step {
    let waiting = state.activities.values
      .filter { state.isWaitingToStart($0, at: now) }
      .sorted { $0.id.rawValue < $1.id.rawValue }
    let (started, starting) = each(state, waiting, startLocally)
    let endedHere = started.endedOnServer.keys
      .filter { started.localActivities[$0] == .running }
      .sorted { $0.rawValue < $1.rawValue }
    let (ended, ending) = each(started, endedHere, endLocally)
    return (ended, starting + ending)
  }

  static func activityAppeared(_ state: AppState, _ id: ActivityId, title: String, _ content: ActivityState) -> Step {
    let (running, withdrawal) = withdrawWaitNotice(with(state) { $0.localActivities[id] = .running }, id)
    guard state.endedOnServer[id] == nil else {
      let (ended, ending) = endLocally(running, id)
      return (ended, withdrawal + ending)
    }
    guard state.activities[id] == nil else { return (running, withdrawal) }
    let (followed, following) = followRoute(with(running) { $0.activities[id] = LiveActivity(id: id, title: title, state: content) }, id)
    return (followed, withdrawal + following)
  }

  static func activityStartFailed(_ state: AppState, _ id: ActivityId) -> Step {
    guard state.localActivities[id] == .starting else { return (state, []) }
    let waiting = with(state) { $0.localActivities[id] = .waiting }
    guard let activity = state.activities[id], !state.waitNoticed.contains(id) else { return (waiting, []) }
    return (with(waiting) { $0.waitNoticed.insert(id) }, [.notifyLocally(WaitingNotice.of(activity))])
  }

  static func activityPushed(_ state: AppState, _ id: ActivityId, _ content: ActivityState) -> Step {
    guard let known = state.activities[id] else { return (state, []) }
    return (with(state) { $0.activities[id] = replacing(known, content, staleAt: known.staleAt) }, [])
  }

  static func activityLifecycle(_ state: AppState, _ id: ActivityId, _ lifecycle: ActivityLifecycle, _ stamp: Stamp) -> Step {
    let gone = with(state) { $0.activities[id] = nil; $0.localActivities[id] = nil }
    switch lifecycle {
    case .active, .stale:
      return (state, [])
    case .ended:
      return (gone, [])
    case .dismissed:
      guard let known = state.activities[id] else { return (gone, []) }
      return enqueue(gone, .activityEnded(ActivityEndedLocally(idempotencyKey: stamp.key, activityId: id, reason: .dismissed, state: known.state, endedAt: stamp.at)))
    }
  }

  static func activityStartTokenArrived(_ state: AppState, _ token: String, _ stamp: Stamp) -> Step {
    guard token != state.activityStartToken else { return (state, []) }
    let item = OutboxItem.activityStartToken(ActivityStartToken(deviceId: state.deviceId, token: token), stamp)
    return enqueue(with(state) { $0.activityStartToken = token }, item)
  }

  static func activityUpdateTokenArrived(_ state: AppState, _ id: ActivityId, _ token: String, _ stamp: Stamp) -> Step {
    guard let known = state.activities[id], known.updateToken != token else { return (state, []) }
    let item = OutboxItem.activityUpdateToken(ActivityUpdateToken(deviceId: state.deviceId, activityId: id, token: token), stamp)
    return enqueue(with(state) { $0.activities[id] = with(known) { $0.updateToken = token } }, item)
  }

  static func routesTracked(_ state: AppState, _ location: Location, _ stamp: Stamp) -> Step {
    let routes = state.activities.values
      .filter { $0.route != nil }
      .sorted { $0.id.rawValue < $1.id.rawValue }
    return each(state, routes) { next, activity in routeTracked(next, activity.id, location, stamp) }
  }

  static func directionsFound(_ state: AppState, _ id: ActivityId, _ directions: RouteDirections, _ stamp: Stamp) -> Step {
    guard let known = state.activities[id], let route = known.route else { return (state, []) }
    let track = with(known.track) {
      $0.travel = directions.travel
      $0.path = directions.path
      $0.detour = RouteMath.detour(routeMetres: directions.travel.metres, from: directions.from, to: route.destination.at)
      $0.snapshotAt = nil
    }
    let refreshed = with(state) { $0.activities[id] = with(known) { $0.track = track } }
    let position = state.location ?? Location(at: directions.from, accuracyMetres: nil, capturedAt: stamp.at)
    return routeTracked(refreshed, id, position, stamp)
  }

  static func snapshotRendered(_ state: AppState, _ id: ActivityId, _ ref: MapSnapshotRef) -> Step {
    guard let known = state.activities[id], let route = known.route else { return (state, []) }
    let content = ActivityState.route(route.with(mapSnapshot: ref))
    return (with(state) { $0.activities[id] = with(known) { $0.state = content } }, [.updateActivity(id, content, staleAt: known.staleAt)])
  }

  static func activitySettled(_ state: AppState, _ key: IdempotencyKey, _ settlement: Settlement) -> Step {
    guard settlement.isFinal else { return (with(state) { $0.inFlight.remove(key) }, []) }
    let next = with(state) {
      $0.outbox = Outbox.removing($0.outbox, key)
      $0.inFlight.remove(key)
    }
    return (next, [.deleteOutbox(key)])
  }

  static func routeTracking(_ before: AppState, _ after: AppState) -> [AppEffect] {
    let wasTracking = before.isTrackingRoute
    let isTracking = after.isTrackingRoute
    guard wasTracking != isTracking else { return [] }
    return [.trackRoute(isTracking)]
  }

  private static func replacing(_ known: LiveActivity, _ content: ActivityState, staleAt: EpochMillis?) -> LiveActivity {
    let sameDestination = known.route?.destination == content.route?.destination
    return with(known) {
      $0.state = content
      $0.staleAt = staleAt
      $0.track = sameDestination ? $0.track : RouteTrack()
    }
  }

  private static func snapshotArrived(_ state: AppState, _ live: [ServerActivity]) -> Step {
    let stillLive = Set(live.map(\.id))
    let goneFromServer = state.activities.values
      .filter { !stillLive.contains($0.id) }
      .sorted { $0.id.rawValue < $1.id.rawValue }
    let (pruned, ending) = each(state, goneFromServer, endedWhileAway)
    let (started, starting) = each(pruned, live) { next, activity in
      activityChanged(next, .start(activity.id, title: activity.title, state: activity.state, staleAt: activity.staleAt))
    }
    return (started, ending + starting)
  }

  private static func endedWhileAway(_ state: AppState, _ activity: LiveActivity) -> Step {
    let ended = with(state) {
      $0.activities[activity.id] = nil
      $0.endedOnServer[activity.id] = ServerEnd(state: activity.state, dismissal: .immediate)
    }
    let (withdrawn, withdrawal) = withdrawWaitNotice(ended, activity.id)
    let (gone, ending) = endLocally(withdrawn, activity.id)
    return (gone, withdrawal + ending)
  }

  private static func withdrawWaitNotice(_ state: AppState, _ id: ActivityId) -> Step {
    guard state.waitNoticed.contains(id) else { return (state, []) }
    return (with(state) { $0.waitNoticed.remove(id) }, [.withdrawLocalNotice(WaitingNotice.id(id))])
  }

  private static func startLocally(_ state: AppState, _ activity: LiveActivity) -> Step {
    guard state.localActivities[activity.id] != .running else { return (state, []) }
    let starting = with(state) { $0.localActivities[activity.id] = .starting }
    return (starting, [.startActivity(.of(activity.id, title: activity.title), activity.state, staleAt: activity.staleAt)])
  }

  private static func endLocally(_ state: AppState, _ id: ActivityId) -> Step {
    let gone = with(state) { $0.localActivities[id] = nil }
    guard let end = state.endedOnServer[id], state.localActivities[id]?.isOnScreen == true else { return (gone, []) }
    return (gone, [.endActivity(id, end.state, end.dismissal)])
  }

  private static func followRoute(_ state: AppState, _ id: ActivityId) -> Step {
    guard let location = state.location else { return (state, []) }
    return routeTracked(state, id, location, nil)
  }

  private static func routeTracked(_ state: AppState, _ id: ActivityId, _ location: Location, _ stamp: Stamp?) -> Step {
    guard let known = state.activities[id], let route = known.route else { return (state, []) }
    let now = stamp?.at ?? location.capturedAt
    guard !RouteMath.hasArrived(at: location.at, route.destination.at) else { return arrived(state, known, route, stamp) }

    let remaining = RouteMath.metres(location.at, route.destination.at) * known.track.detour
    let start = known.track.startMetres ?? RouteMath.startMetres(remaining: remaining, progress: route.progress)
    let progress = max(route.progress, RouteMath.progress(startMetres: start, remainingMetres: remaining))
    let eta = known.track.travel.map { RouteMath.eta(now: now, travel: $0, remainingMetres: remaining) } ?? route.eta
    let nextStep = known.track.travel.map { $0.nextStep(remainingMetres: remaining) ?? "" } ?? route.nextStep
    let moved = route.with(remainingMetres: remaining, eta: eta, progress: progress, nextStep: nextStep)

    let wantsDirections = RoutePolicy.directionsDue(known.track, at: location.at, now: now)
    let wantsSnapshot = RoutePolicy.snapshotDue(known.track, at: location.at, now: now)
    let track = with(known.track) {
      $0.startMetres = start
      $0.directionsAt = wantsDirections ? now : $0.directionsAt
      $0.directionsFrom = wantsDirections ? location.at : $0.directionsFrom
      $0.snapshotAt = wantsSnapshot ? now : $0.snapshotAt
      $0.snapshotFrom = wantsSnapshot ? location.at : $0.snapshotFrom
      $0.snapshotNumber = wantsSnapshot ? $0.snapshotNumber + 1 : $0.snapshotNumber
    }
    let next = with(state) { $0.activities[id] = with(known) { $0.state = .route(moved); $0.track = track } }

    let update: [AppEffect] = RoutePolicy.isWorthShowing(route, moved) ? [.updateActivity(id, .route(moved), staleAt: known.staleAt)] : []
    let directions: [AppEffect] = wantsDirections ? [.findDirections(DirectionsRequest(id: id, from: location.at, to: route.destination.at, mode: RouteMode(route.mode)))] : []
    let snapshot: [AppEffect] = wantsSnapshot ? [.renderSnapshot(SnapshotRequest(id: id, ref: MapSnapshots.ref(id, number: track.snapshotNumber), from: location.at, to: route.destination.at, path: track.path))] : []
    return (next, update + directions + snapshot)
  }

  private static func arrived(_ state: AppState, _ known: LiveActivity, _ route: RouteActivityState, _ stamp: Stamp?) -> Step {
    guard let stamp else { return (state, []) }
    let final = ActivityState.route(route.arrived(at: stamp.at))
    let gone = with(state) { $0.activities[known.id] = nil; $0.localActivities[known.id] = nil }
    let report = OutboxItem.activityEnded(ActivityEndedLocally(idempotencyKey: stamp.key, activityId: known.id, reason: .arrived, state: final, endedAt: stamp.at))
    let (reported, sending) = enqueue(gone, report)
    return (reported, [.endActivity(known.id, final, .after(seconds: RoutePolicy.arrivedDismissSeconds))] + sending)
  }
}

extension AppState {
  var isTrackingRoute: Bool {
    activities.values.contains { $0.route != nil }
  }

  func isWaitingToStart(_ activity: LiveActivity, at now: EpochMillis) -> Bool {
    localActivities[activity.id]?.isOnScreen != true && !activity.isStale(at: now)
  }
}

extension LocalActivity {
  var isOnScreen: Bool {
    switch self {
    case .starting, .running: true
    case .waiting: false
    }
  }
}

extension ActivityState {
  var route: RouteActivityState? {
    guard case let .route(route) = self else { return nil }
    return route
  }
}
