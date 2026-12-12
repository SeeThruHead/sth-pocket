import Foundation

enum Card: Hashable, Sendable {
  case route(RouteCard)
  case progress(ProgressCard)
  case countdown(CountdownCard)

  static func of(_ attributes: PocketActivityAttributes, _ state: ActivityState) -> Card {
    switch state {
    case let .route(route): .route(RouteCard(route))
    case let .progress(progress): .progress(ProgressCard(progress))
    case let .countdown(countdown): .countdown(CountdownCard(title: countdown.title, target: countdown.target.date))
    case .unknown: .progress(ProgressCard(title: attributes.title, subtitle: "", step: "", fraction: nil, status: .running, eta: nil))
    }
  }
}

struct RouteCard: Hashable, Sendable {
  let destination: String
  let mode: RouteMode
  let eta: Date
  let distance: String
  let nextStep: String
  let progress: Double
  let snapshot: MapSnapshotRef?
  let arrived: Bool

  init(_ route: RouteActivityState) {
    destination = route.destination.name
    mode = RouteMode(route.mode)
    eta = route.eta.date
    distance = Distance.text(route.remainingMetres)
    nextStep = route.nextStep
    progress = min(1, max(0, route.progress))
    snapshot = route.mapSnapshot
    arrived = route.progress >= 1 && route.remainingMetres <= RouteArrival.radiusMetres
  }
}

enum RouteArrival {
  static let radiusMetres = 40.0
}

enum ProgressStatus: Hashable, Sendable {
  case running
  case done
  case failed

  init(_ status: ActivityStatus) {
    switch status {
    case .done: self = .done
    case .failed: self = .failed
    case .running, .unknown: self = .running
    }
  }
}

struct ProgressCard: Hashable, Sendable {
  let title: String
  let subtitle: String
  let step: String
  let fraction: Double?
  let status: ProgressStatus
  let eta: Date?

  init(title: String, subtitle: String, step: String, fraction: Double?, status: ProgressStatus, eta: Date?) {
    self.title = title
    self.subtitle = subtitle
    self.step = step
    self.fraction = fraction
    self.status = status
    self.eta = eta
  }

  init(_ progress: ProgressActivityState) {
    self.init(
      title: progress.title,
      subtitle: progress.subtitle,
      step: progress.step,
      fraction: Self.fraction(progress.progress),
      status: ProgressStatus(progress.status),
      eta: progress.eta?.date
    )
  }

  private static func fraction(_ completion: ProgressCompletion) -> Double? {
    guard case let .fraction(known) = completion else { return nil }
    return min(1, max(0, known.value))
  }
}

struct CountdownCard: Hashable, Sendable {
  let title: String
  let target: Date
}

enum Distance {
  static func text(_ metres: Double) -> String {
    guard metres >= 1000 else { return "\(Int((metres / 10).rounded()) * 10) m" }
    return String(format: "%.1f km", metres / 1000)
  }
}
