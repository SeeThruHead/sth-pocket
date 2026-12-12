import CoreLocation
import XCTest

final class PocketLiveTests: XCTestCase {
  private let server = ProcessInfo.processInfo.environment["POCKET_LIVE_SERVER"] ?? "http://localhost:8796"
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  private let pantheon = CLLocation(latitude: 41.8986, longitude: 12.4769)
  private let piazzaVenezia = CLLocation(latitude: 41.8958, longitude: 12.4826)
  private let viaDeiFori = CLLocation(latitude: 41.8925, longitude: 12.4878)
  private let colosseum = CLLocation(latitude: 41.89035, longitude: 12.4921)

  override func setUp() {
    continueAfterFailure = false
  }

  func testLiveActivities() {
    _ = call("POST", "/admin/reset", body: nil)
    XCUIDevice.shared.location = XCUILocation(location: pantheon)
    let app = XCUIApplication()
    app.launchArguments = ["-pocketServer", server, "-pocketToken", "dev", "-pocketReset", "YES"]
    app.launch()
    allowAlerts()
    sleep(4)

    _ = change(["id": "deploy-42", "start": ["title": "Deploy sth-encode 2.3", "state": deploy(fraction: 0.35, step: "Building image", status: "running", etaMinutes: 6)]])
    sleep(3)
    lockAndWake()
    shot("live-lock-progress")
    _ = change(["id": "deploy-42", "update": ["state": deploy(fraction: 1, step: "Live on STHBAZZ", status: "done", etaMinutes: nil)]])
    sleep(3)
    shot("live-lock-progress-done")
    _ = change(["id": "deploy-42", "end": ["state": deploy(fraction: 1, step: "Live on STHBAZZ", status: "done", etaMinutes: nil), "dismiss": "immediate"]])
    unlock(app)

    XCUIDevice.shared.press(.home)
    sleep(2)
    _ = change(["id": "deploy-43", "start": ["title": "Deploy sth-encode 2.4", "state": deploy(fraction: 0.2, step: "Started while away", status: "running", etaMinutes: 8)]])
    let waitingNotice = springboard.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "is waiting, open Pocket")).firstMatch
    XCTAssertTrue(waitingNotice.waitForExistence(timeout: 10), "no waiting notice for a start sent while the app was in the background")
    shot("live-waiting-notice")
    sleep(5)
    app.activate()
    sleep(4)
    lockAndWake()
    XCTAssertTrue(springboard.staticTexts["Started while away"].waitForExistence(timeout: 8), "the start sent while the app was in the background never reached the lock screen")
    shot("live-lock-started-after-background")
    _ = change(["id": "deploy-43", "end": ["state": deploy(fraction: 1, step: "Started while away", status: "done", etaMinutes: nil), "dismiss": "immediate"]])
    unlock(app)

    _ = change(["id": "train-florence", "start": ["title": "Frecciarossa 9531 to Firenze Santa Maria Novella", "state": ["_tag": "countdown", "title": "Frecciarossa 9531 to Firenze Santa Maria Novella", "target": millis(inMinutes: 42)]]])
    sleep(3)
    lockAndWake()
    shot("live-lock-countdown")
    _ = change(["id": "train-florence", "end": ["state": ["_tag": "countdown", "title": "Frecciarossa 9531 to Firenze Santa Maria Novella", "target": millis(inMinutes: 42)], "dismiss": "immediate"]])
    unlock(app)

    _ = change(["id": "trip-colosseum", "start": ["title": "To the Colosseum", "state": route(remaining: 2100, progress: 0, etaMinutes: 26, nextStep: "Head south on Via della Rotonda")]])
    allowAlerts()
    sleep(10)
    XCUIDevice.shared.press(.home)
    sleep(3)
    shot("live-island-compact")
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.028)).press(forDuration: 1.2)
    sleep(2)
    shot("live-island-expanded")
    springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).tap()
    sleep(1)

    lockAndWake()
    shot("live-lock-route-start")
    XCUIDevice.shared.location = XCUILocation(location: piazzaVenezia)
    sleep(12)
    lockAndWake()
    shot("live-lock-route-venezia")
    XCUIDevice.shared.location = XCUILocation(location: viaDeiFori)
    sleep(12)
    lockAndWake()
    shot("live-lock-route-fori")
    XCUIDevice.shared.location = XCUILocation(location: colosseum)
    sleep(8)
    lockAndWake()
    shot("live-lock-route-arrived")

    XCTAssertTrue(waitUntil(15) { self.reports().contains("arrived") }, "the arrival was not reported: \(reports())")
  }

  private func change(_ body: [String: Any]) -> Data {
    call("POST", "/admin/activity", body: body)
  }

  private func reports() -> String {
    String(decoding: call("GET", "/admin/activity-reports", body: nil), as: UTF8.self)
  }

  private func millis(inMinutes minutes: Double) -> Int {
    Int((Date().timeIntervalSince1970 + minutes * 60) * 1000)
  }

  private func deploy(fraction: Double, step: String, status: String, etaMinutes: Double?) -> [String: Any] {
    let base: [String: Any] = [
      "_tag": "progress",
      "title": "Deploy sth-encode 2.3",
      "subtitle": "STHBAZZ · build 412",
      "progress": ["_tag": "fraction", "value": fraction],
      "step": step,
      "status": status
    ]
    return etaMinutes.map { base.merging(["eta": millis(inMinutes: $0)]) { _, new in new } } ?? base
  }

  private func route(remaining: Double, progress: Double, etaMinutes: Double, nextStep: String) -> [String: Any] {
    [
      "_tag": "route",
      "destination": ["name": "Colosseum", "at": ["lat": 41.8902, "lng": 12.4922]],
      "mode": "walk",
      "remainingMetres": remaining,
      "eta": millis(inMinutes: etaMinutes),
      "progress": progress,
      "nextStep": nextStep
    ]
  }

  private func allowAlerts() {
    ["Allow While Using App", "Allow"].forEach { label in
      let button = springboard.buttons[label]
      if button.waitForExistence(timeout: 4) { button.tap() }
    }
  }

  private func allowLiveActivities() {
    ["Allow", "Always Allow"].forEach { label in
      let button = springboard.buttons[label]
      if button.waitForExistence(timeout: 2) { button.tap() }
    }
    sleep(1)
  }

  private func lockAndWake() {
    pressLock()
    pressLock()
    allowLiveActivities()
  }

  private func pressLock() {
    XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
    sleep(2)
  }

  private func unlock(_ app: XCUIApplication) {
    XCUIDevice.shared.press(.home)
    sleep(1)
    XCUIDevice.shared.press(.home)
    sleep(1)
    app.activate()
    sleep(2)
  }

  private func shot(_ name: String) {
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    attachment.name = name
    attachment.lifetime = .keepAlways
    add(attachment)
  }

  private func call(_ method: String, _ path: String, body: [String: Any]?) -> Data {
    var request = URLRequest(url: URL(string: server + path) ?? URL(fileURLWithPath: "/"))
    request.httpMethod = method
    request.httpBody = body.flatMap { try? JSONSerialization.data(withJSONObject: $0) }
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    let done = expectation(description: path)
    let box = LiveDataBox()
    URLSession.shared.dataTask(with: request) { data, _, _ in
      box.data = data ?? Data()
      done.fulfill()
    }.resume()
    wait(for: [done], timeout: 10)
    return box.data
  }

  private func waitUntil(_ timeout: TimeInterval, _ condition: @escaping () -> Bool) -> Bool {
    let predicate = NSPredicate { _, _ in condition() }
    return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: timeout) == .completed
  }
}

private final class LiveDataBox: @unchecked Sendable {
  var data = Data()
}
