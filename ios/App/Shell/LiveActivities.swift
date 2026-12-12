@preconcurrency import ActivityKit
import Foundation
@preconcurrency import MapKit
import UIKit

typealias PocketActivity = Activity<PocketActivityAttributes>

@MainActor
final class LiveActivityService {
  var deliver: (AppAction) -> Void = { _ in }
  private var followed: Set<String> = []

  func watch() {
    PocketActivity.activities.forEach(follow)
    Task { @MainActor in await PocketActivity.activityUpdates.each { activity in self.follow(activity) } }
    Task { @MainActor in
      await PocketActivity.pushToStartTokenUpdates.each { token in self.deliver(.activityStartTokenArrived(Hex.of(token), .now())) }
    }
  }

  func start(_ attributes: PocketActivityAttributes, _ state: ActivityState, staleAt: EpochMillis?) {
    let content = ActivityContent(state: state, staleDate: staleAt?.date)
    let started = (try? PocketActivity.request(attributes: attributes, content: content, pushType: .token))
      ?? (try? PocketActivity.request(attributes: attributes, content: content, pushType: nil))
    guard let started else {
      appLog.notice("could not start activity \(attributes.id.rawValue, privacy: .public)")
      return deliver(.activityStartFailed(attributes.id))
    }
    appLog.info("started activity \(attributes.id.rawValue, privacy: .public)")
    follow(started)
  }

  func update(_ id: ActivityId, _ state: ActivityState, staleAt: EpochMillis?) {
    let content = ActivityContent(state: state, staleDate: staleAt?.date)
    Self.running(id).forEach { activity in Task { await activity.update(content) } }
  }

  func end(_ id: ActivityId, _ state: ActivityState, _ dismissal: ActivityDismissal) {
    let content = ActivityContent(state: state, staleDate: nil)
    let policy = Self.policy(dismissal)
    Self.running(id).forEach { activity in Task { await activity.end(content, dismissalPolicy: policy) } }
  }

  private func follow(_ activity: PocketActivity) {
    let id = activity.attributes.id
    guard !followed.contains(activity.id) else { return }
    followed.insert(activity.id)
    deliver(.activityAppeared(id, title: activity.attributes.title, activity.content.state))
    Task { @MainActor in
      await activity.pushTokenUpdates.each { token in self.deliver(.activityUpdateTokenArrived(id, Hex.of(token), .now())) }
    }
    Task { @MainActor in
      await activity.contentUpdates.each { content in self.deliver(.activityPushed(id, content.state)) }
    }
    Task { @MainActor in
      await activity.activityStateUpdates.each { phase in self.deliver(.activityLifecycle(id, Self.lifecycle(phase), .now())) }
    }
  }

  private static func running(_ id: ActivityId) -> [PocketActivity] {
    PocketActivity.activities.filter { $0.attributes.id == id }
  }

  private static func policy(_ dismissal: ActivityDismissal) -> ActivityUIDismissalPolicy {
    switch dismissal {
    case .immediate: .immediate
    case .byDefault: .default
    case let .after(seconds): .after(Date().addingTimeInterval(Double(seconds)))
    }
  }

  private static func lifecycle(_ phase: ActivityKit.ActivityState) -> ActivityLifecycle {
    switch phase {
    case .ended: .ended
    case .dismissed: .dismissed
    case .stale: .stale
    default: .active
    }
  }
}

@MainActor
final class RouteService {
  var deliver: (AppAction) -> Void = { _ in }
  private static let snapshotSize = CGSize(width: 104, height: 80)
  private static let pathLimit = 160

  func directions(_ request: DirectionsRequest) {
    let query = MKDirections.Request()
    query.source = MKMapItem(location: CLLocation(latitude: request.from.lat, longitude: request.from.lng), address: nil)
    query.destination = MKMapItem(location: CLLocation(latitude: request.to.lat, longitude: request.to.lng), address: nil)
    query.transportType = Self.transport(request.mode)
    Task { @MainActor [weak self] in
      guard let route = try? await MKDirections(request: query).calculate().routes.first else {
        return appLog.notice("no directions to \(request.id.rawValue, privacy: .public)")
      }
      let directions = RouteDirections(from: request.from, travel: Self.travel(route), path: Self.path(route.polyline))
      self?.deliver(.directionsFound(request.id, directions, .now()))
    }
  }

  func snapshot(_ request: SnapshotRequest) {
    let options = MKMapSnapshotter.Options()
    options.mapRect = MapFrame.rect(request.walkAhead, aspect: Self.snapshotSize.width / Self.snapshotSize.height)
    options.size = Self.snapshotSize
    options.scale = 3
    options.traitCollection = UITraitCollection(userInterfaceStyle: .dark)
    options.pointOfInterestFilter = .excludingAll
    MKMapSnapshotter(options: options).start { [weak self] snapshot, error in
      guard let snapshot else { return appLog.notice("no snapshot: \(error?.localizedDescription ?? "none", privacy: .public)") }
      let saved = MapDrawing.png(snapshot, request).map { SnapshotFiles.save($0, request) } ?? false
      guard saved else { return }
      MainActor.assumeIsolated { self?.deliver(.snapshotRendered(request.id, request.ref)) }
    }
  }

  private static func transport(_ mode: RouteMode) -> MKDirectionsTransportType {
    switch mode {
    case .walk, .transit: .walking
    case .drive: .automobile
    }
  }

  private static func travel(_ route: MKRoute) -> Travel {
    let steps = Travel.steps(route.steps.map { (instruction: $0.instructions, metres: $0.distance) }, total: route.distance)
    return Travel(seconds: route.expectedTravelTime, metres: route.distance, steps: steps)
  }

  private static func path(_ line: MKPolyline) -> [Coordinate] {
    let count = line.pointCount
    let stride = max(1, count / pathLimit)
    let points = line.points()
    return Swift.stride(from: 0, to: count, by: stride).map { index in
      let coordinate = points[index].coordinate
      return Coordinate(lat: coordinate.latitude, lng: coordinate.longitude)
    } + (count > 0 ? [Coordinate(lat: points[count - 1].coordinate.latitude, lng: points[count - 1].coordinate.longitude)] : [])
  }
}

enum MapFrame {
  static let minimumMetres = 300.0
  static let paddingFraction = 0.18

  static func rect(_ walk: [Coordinate], aspect: Double) -> MKMapRect {
    let points = walk.map { MKMapPoint(CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lng)) }
    let xs = points.map(\.x)
    let ys = points.map(\.y)
    let bounds = MKMapRect(
      x: xs.min() ?? 0,
      y: ys.min() ?? 0,
      width: (xs.max() ?? 0) - (xs.min() ?? 0),
      height: (ys.max() ?? 0) - (ys.min() ?? 0)
    )
    let minimumSide = minimumMetres * MKMapPointsPerMeterAtLatitude(walk.first?.lat ?? 0)
    return padded(atLeast(bounds, minimum: minimumSide), aspect: aspect)
  }

  private static func atLeast(_ bounds: MKMapRect, minimum: Double) -> MKMapRect {
    bounds.insetBy(dx: -max(0, minimum - bounds.width) / 2, dy: -max(0, minimum - bounds.height) / 2)
  }

  private static func padded(_ bounds: MKMapRect, aspect: Double) -> MKMapRect {
    let width = bounds.width / (1 - 2 * paddingFraction)
    let height = bounds.height / (1 - 2 * paddingFraction)
    let framed = MKMapSize(width: max(width, height * aspect), height: max(height, width / aspect))
    return MKMapRect(
      x: bounds.midX - framed.width / 2,
      y: bounds.midY - framed.height / 2,
      width: framed.width,
      height: framed.height
    )
  }
}

enum MapDrawing {
  static func png(_ snapshot: MKMapSnapshotter.Snapshot, _ request: SnapshotRequest) -> Data? {
    let format = UIGraphicsImageRendererFormat()
    format.scale = snapshot.image.scale
    let renderer = UIGraphicsImageRenderer(size: snapshot.image.size, format: format)
    let point = { (coordinate: Coordinate) in snapshot.point(for: CLLocationCoordinate2D(latitude: coordinate.lat, longitude: coordinate.lng)) }
    return renderer.pngData { context in
      snapshot.image.draw(at: .zero)
      line(through: request.path.isEmpty ? [] : request.walkAhead.map(point), in: context.cgContext)
      dot(at: point(request.to), colour: .white, ring: UIColor(white: 0.1, alpha: 1), radius: 5, in: context.cgContext)
      dot(at: point(request.from), colour: .systemBlue, ring: .white, radius: 5, in: context.cgContext)
    }
  }

  private static func line(through points: [CGPoint], in context: CGContext) {
    guard let first = points.first else { return }
    context.setStrokeColor(UIColor.systemBlue.cgColor)
    context.setLineWidth(3.5)
    context.setLineCap(.round)
    context.setLineJoin(.round)
    context.move(to: first)
    context.addLines(between: points)
    context.strokePath()
  }

  private static func dot(at point: CGPoint, colour: UIColor, ring: UIColor, radius: CGFloat, in context: CGContext) {
    let outer = CGRect(x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2)
    context.setFillColor(ring.cgColor)
    context.fillEllipse(in: outer)
    context.setFillColor(colour.cgColor)
    context.fillEllipse(in: outer.insetBy(dx: 1.8, dy: 1.8))
  }
}

enum SnapshotFiles {
  static func save(_ png: Data, _ request: SnapshotRequest) -> Bool {
    let folder = MapSnapshots.folder(in: AppGroup.folder)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    guard (try? png.write(to: MapSnapshots.file(request.ref, in: AppGroup.folder), options: .atomic)) != nil else { return false }
    let kept = MapSnapshots.file(request.ref, in: AppGroup.folder).lastPathComponent
    let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    files
      .filter { $0.lastPathComponent.hasPrefix("\(request.id.rawValue)-") && $0.lastPathComponent != kept }
      .forEach { try? FileManager.default.removeItem(at: $0) }
    return true
  }
}

enum Hex {
  static func of(_ data: Data) -> String {
    data.map { String(format: "%02x", $0) }.joined()
  }
}

extension AsyncSequence {
  @MainActor func each(_ body: @MainActor (Element) -> Void) async {
    do {
      for try await element in self { body(element) }
    } catch {
      return
    }
  }
}
