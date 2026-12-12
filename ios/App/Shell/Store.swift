import CoreLocation
import Foundation
import Observation
import UIKit
@preconcurrency import UserNotifications
import os

let appLog = Logger(subsystem: "com.shanekeulen.pocket", category: "app")

@MainActor
@Observable
final class Store {
  private(set) var state: AppState
  @ObservationIgnored private var socket: RpcSocket?
  @ObservationIgnored private var keepAlive: Timer?
  @ObservationIgnored private let location = LocationService()
  @ObservationIgnored private let liveActivities = LiveActivityService()
  @ObservationIgnored private let routes = RouteService()
  @ObservationIgnored private let outbox = OutboxStore.shared

  init() {
    if UserDefaults.standard.bool(forKey: "pocketReset") {
      OutboxStore.shared.clear()
      LogStore.clear()
    }
    let settings = SettingsStore.load()
    state = AppState(connection: settings.connection, deviceId: settings.deviceId)
  }

  func start() {
    location.deliver = { [weak self] action in self?.send(action) }
    liveActivities.deliver = { [weak self] action in self?.send(action) }
    routes.deliver = { [weak self] action in self?.send(action) }
    send(.launched(outbox: outbox.all(), log: LogStore.load()))
    keepAlive = Timer.scheduledTimer(withTimeInterval: 15, repeats: true) { [weak self] _ in
      MainActor.assumeIsolated { self?.socket?.ping() }
    }
  }

  func send(_ action: AppAction) {
    let (next, effects) = Reducer.reduce(state, action)
    state = next
    effects.forEach(run)
  }

  func stamp() -> Stamp {
    .now()
  }

  func foregrounded() {
    send(.foregrounded(outbox: outbox.all()))
  }

  func becameActive() {
    send(.foregrounded(outbox: outbox.all()))
    send(.becameActive(at: .of(Date())))
  }

  private func run(_ effect: AppEffect) {
    switch effect {
    case let .connect(connection, generation):
      connect(connection, generation: generation)
    case .closeSocket:
      socket?.close()
    case let .send(request):
      appLog.info("send \(request.tag, privacy: .public)")
      socket?.send(request)
    case let .saveOutbox(item):
      outbox.save(item)
    case let .deleteOutbox(key):
      outbox.delete(key)
    case let .saveLog(log):
      LogStore.save(log)
    case let .saveConnection(connection):
      SettingsStore.save(StoredSettings(connection: connection, deviceId: state.deviceId))
    case let .reconnectAfter(seconds):
      Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in
        MainActor.assumeIsolated { self?.send(.reconnectDue) }
      }
    case let .openFirst(urls):
      urls.first(where: UIApplication.shared.canOpenURL).map { UIApplication.shared.open($0) }
    case .startLocation:
      location.start()
    case let .nameLocation(at):
      location.name(at)
    case .watchActivities:
      liveActivities.watch()
    case let .startActivity(attributes, content, staleAt):
      liveActivities.start(attributes, content, staleAt: staleAt)
    case let .updateActivity(id, content, staleAt):
      liveActivities.update(id, content, staleAt: staleAt)
    case let .endActivity(id, content, dismissal):
      liveActivities.end(id, content, dismissal)
    case let .notifyLocally(notice):
      LocalNotices.post(notice)
    case let .withdrawLocalNotice(id):
      UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [id])
    case let .trackRoute(on):
      location.trackRoute(on)
    case let .findDirections(request):
      routes.directions(request)
    case let .renderSnapshot(request):
      routes.snapshot(request)
    }
  }

  private func connect(_ connection: Connection, generation: Int) {
    socket?.close()
    let next = RpcSocket(connection: connection, role: .app) { [weak self] event in
      DispatchQueue.main.async {
        MainActor.assumeIsolated { self?.receive(event, generation: generation) }
      }
    }
    socket = next
    next.open()
  }

  private func receive(_ event: SocketEvent, generation: Int) {
    switch event {
    case .opened:
      appLog.info("socket open, generation \(generation)")
      send(.socketOpened(generation: generation, at: .of(Date())))
    case let .rpc(rpc):
      send(.rpc(generation: generation, rpc))
    case let .closed(reason):
      appLog.info("socket closed: \(reason, privacy: .public)")
      send(.socketClosed(generation: generation, reason: reason))
    }
  }
}

@MainActor
final class LocationService: NSObject, CLLocationManagerDelegate {
  var deliver: (AppAction) -> Void = { _ in }
  private let manager = CLLocationManager()
  private let geocoder = CLGeocoder()
  private var routeSession: CLBackgroundActivitySession?

  func trackRoute(_ on: Bool) {
    manager.distanceFilter = on ? 10 : 50
    manager.desiredAccuracy = on ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
    manager.allowsBackgroundLocationUpdates = on
    routeSession?.invalidate()
    routeSession = on ? CLBackgroundActivitySession() : nil
  }

  func start() {
    manager.delegate = self
    manager.distanceFilter = 50
    manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    manager.requestWhenInUseAuthorization()
  }

  func name(_ at: Coordinate) {
    geocoder.reverseGeocodeLocation(CLLocation(latitude: at.lat, longitude: at.lng)) { [weak self] placemarks, _ in
      let place = placemarks?.first
      let name = place?.areasOfInterest?.first ?? place?.locality ?? place?.name
      DispatchQueue.main.async { MainActor.assumeIsolated { self?.deliver(.placeNamed(name)) } }
    }
  }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let status = manager.authorizationStatus
    DispatchQueue.main.async {
      MainActor.assumeIsolated {
        self.deliver(.locationAccessChanged(Self.access(status)))
        guard Self.access(status) == .allowed else { return }
        self.manager.startUpdatingLocation()
      }
    }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let latest = locations.last else { return }
    let location = Location(
      at: Coordinate(lat: latest.coordinate.latitude, lng: latest.coordinate.longitude),
      accuracyMetres: latest.horizontalAccuracy >= 0 ? latest.horizontalAccuracy : nil,
      capturedAt: EpochMillis(Int(latest.timestamp.timeIntervalSince1970 * 1000))
    )
    DispatchQueue.main.async { MainActor.assumeIsolated { self.deliver(.locationUpdated(location, .now())) } }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

  private static func access(_ status: CLAuthorizationStatus) -> LocationAccess {
    switch status {
    case .authorizedWhenInUse, .authorizedAlways: .allowed
    case .denied, .restricted: .denied
    default: .unknown
    }
  }
}

enum LocalNotices {
  static func post(_ notice: LocalNotice) {
    let content = UNMutableNotificationContent()
    content.body = notice.body
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: notice.id, content: content, trigger: nil)) { error in
      guard let error else { return }
      appLog.notice("could not post \(notice.id, privacy: .public): \(error.localizedDescription, privacy: .public)")
    }
  }
}

extension Stamp {
  static func now() -> Stamp {
    Stamp(key: IdempotencyKey(UUID().uuidString), at: EpochMillis.of(Date()))
  }
}
