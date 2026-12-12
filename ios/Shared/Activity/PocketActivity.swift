import ActivityKit
import Foundation

extension PocketActivityAttributes: ActivityAttributes {
  typealias ContentState = ActivityState
}

extension PocketActivityAttributes {
  static func of(_ id: ActivityId, title: String) -> PocketActivityAttributes {
    PocketActivityAttributes(schemaVersion: PocketProtocol.activitySchemaVersion, id: id, title: title)
  }
}

enum ActivityDismissal: Hashable, Sendable {
  case immediate
  case byDefault
  case after(seconds: Int)

  static func parse(_ text: String) -> ActivityDismissal? {
    switch text {
    case "immediate": return .immediate
    case "default": return .byDefault
    default: return afterText(text)
    }
  }

  private static func afterText(_ text: String) -> ActivityDismissal? {
    guard text.hasPrefix("after-"), let unit = text.last else { return nil }
    guard let amount = Int(text.dropFirst("after-".count).dropLast()) else { return nil }
    switch unit {
    case "m": return .after(seconds: amount * 60)
    case "h": return .after(seconds: amount * 3600)
    default: return nil
    }
  }
}

struct ServerActivity: Hashable, Sendable {
  let id: ActivityId
  let title: String
  let state: ActivityState
  let staleAt: EpochMillis?
}

enum ServerActivityChange: Hashable, Sendable {
  case snapshot([ServerActivity])
  case start(ActivityId, title: String, state: ActivityState, staleAt: EpochMillis?)
  case update(ActivityId, state: ActivityState, staleAt: EpochMillis?)
  case end(ActivityId, state: ActivityState, dismissal: ActivityDismissal)
}

extension ServerActivityChange: Decodable {
  private enum Keys: String, CodingKey { case id, start, update, end, snapshot }

  private struct StartFields: Decodable {
    let title: String
    let state: ActivityState
    let staleAt: EpochMillis?
  }

  private struct SnapshotEntry: Decodable {
    let id: ActivityId
    let start: StartFields

    var activity: ServerActivity {
      ServerActivity(id: id, title: start.title, state: start.state, staleAt: start.staleAt)
    }
  }

  private struct UpdateFields: Decodable {
    let state: ActivityState
    let staleAt: EpochMillis?
  }

  private struct EndFields: Decodable {
    let state: ActivityState
    let dismiss: String?
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: Keys.self)
    if let snapshot = try container.decodeIfPresent([SnapshotEntry].self, forKey: .snapshot) {
      self = .snapshot(snapshot.map(\.activity))
      return
    }
    let id = try container.decode(ActivityId.self, forKey: .id)
    if let start = try container.decodeIfPresent(StartFields.self, forKey: .start) {
      self = .start(id, title: start.title, state: start.state, staleAt: start.staleAt)
      return
    }
    if let update = try container.decodeIfPresent(UpdateFields.self, forKey: .update) {
      self = .update(id, state: update.state, staleAt: update.staleAt)
      return
    }
    let end = try container.decode(EndFields.self, forKey: .end)
    self = .end(id, state: end.state, dismissal: end.dismiss.flatMap(ActivityDismissal.parse) ?? .byDefault)
  }
}

enum RouteMode: Hashable, Sendable {
  case walk
  case transit
  case drive

  init(_ mode: RouteTravelMode) {
    switch mode {
    case .drive: self = .drive
    case .transit: self = .transit
    case .walk, .unknown: self = .walk
    }
  }

  var symbol: String {
    switch self {
    case .walk: "figure.walk"
    case .transit: "tram.fill"
    case .drive: "car.fill"
    }
  }
}

extension EpochMillis {
  var date: Date { Date(timeIntervalSince1970: Double(rawValue) / 1000) }

  static func of(_ date: Date) -> EpochMillis { EpochMillis(Int((date.timeIntervalSince1970 * 1000).rounded())) }

  func adding(seconds: Double) -> EpochMillis { EpochMillis(rawValue + Int((seconds * 1000).rounded())) }

  func seconds(since earlier: EpochMillis) -> Double { Double(rawValue - earlier.rawValue) / 1000 }
}

enum MapSnapshots {
  static let folderName = "activity-maps"

  static func folder(in root: URL) -> URL {
    root.appendingPathComponent(folderName, isDirectory: true)
  }

  static func file(_ ref: MapSnapshotRef, in root: URL) -> URL {
    folder(in: root).appendingPathComponent(ref.rawValue).appendingPathExtension("png")
  }

  static func ref(_ id: ActivityId, number: Int) -> MapSnapshotRef {
    MapSnapshotRef("\(id.rawValue)-\(number)")
  }
}
