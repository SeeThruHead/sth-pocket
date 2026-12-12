import XCTest

final class NotificationTests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  private func shot(_ name: String) {
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    attachment.name = name
    attachment.lifetime = .keepAlways
    add(attachment)
  }

  private func allowNotificationsIfAsked() {
    let allow = springboard.buttons["Allow"]
    if allow.waitForExistence(timeout: 5) { allow.tap() }
  }

  private var banner: XCUIElement {
    springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'homelab'")).firstMatch
  }

  func testAppView() {
    let app = XCUIApplication()
    app.launch()
    allowNotificationsIfAsked()
    XCTAssertTrue(app.staticTexts["Deploy sth-encode 2.3 to STHBAZZ?"].waitForExistence(timeout: 15))
    sleep(3)
    shot("app")
  }

  private func admin(_ path: String, _ body: String) {
    var request = URLRequest(url: URL(string: "http://localhost:8791/admin/\(path)")!)
    request.httpMethod = "POST"
    request.httpBody = Data(body.utf8)
    let done = expectation(description: path)
    URLSession.shared.dataTask(with: request) { _, _, _ in done.fulfill() }.resume()
    wait(for: [done], timeout: 10)
  }

  func testRepliesAndMalleability() {
    admin("reset", "{}")
    let app = XCUIApplication()
    app.launch()
    allowNotificationsIfAsked()
    XCTAssertTrue(app.buttons["Approve"].waitForExistence(timeout: 15))

    app.buttons["Approve"].tap()
    XCTAssertTrue(app.staticTexts["approved"].waitForExistence(timeout: 10))
    let field = app.textFields["Reply to homelab"]
    field.tap()
    field.typeText("Go after the 2am encode finishes")
    app.buttons["Send"].tap()
    sleep(2)
    shot("after-replies")

    let changed = Date()
    admin("version", "{\"version\":2}")
    XCTAssertTrue(app.buttons["Approve and watch"].waitForExistence(timeout: 15))
    let seconds = Date().timeIntervalSince(changed)
    print("POCKET-CHANGE-TO-SCREEN \(Int(seconds * 1000)) ms")
    let timing = XCTAttachment(string: "server change to screen: \(Int(seconds * 1000)) ms")
    timing.name = "timing"
    timing.lifetime = .keepAlways
    add(timing)
    sleep(2)
    shot("v2")

    app.buttons["Hold"].tap()
    let reason = app.textFields["Reason for holding"]
    XCTAssertTrue(reason.waitForExistence(timeout: 5))
    reason.tap()
    reason.typeText("Wait for the backup")
    shot("v2-hold-asks-reason")
    app.buttons.matching(identifier: "Hold").element(boundBy: 1).tap()
    XCTAssertTrue(app.staticTexts["held"].waitForExistence(timeout: 10))
    sleep(1)
    shot("v2-held")
  }

  private func expandArrivingNotification() {
    let app = XCUIApplication()
    app.launch()
    allowNotificationsIfAsked()
    XCUIDevice.shared.press(.home)
    print("POCKET-READY-FOR-PUSH")

    XCTAssertTrue(banner.waitForExistence(timeout: 90), "no banner arrived")
    sleep(1)
    shot("banner")

    banner.press(forDuration: 1.5)
    sleep(5)
    shot("expanded")
    let tree = XCUIApplication(bundleIdentifier: "com.apple.springboard").debugDescription
    let hierarchy = XCTAttachment(string: tree)
    hierarchy.name = "expanded-hierarchy"
    hierarchy.lifetime = .keepAlways
    add(hierarchy)
  }

  func testNotificationExpanded() {
    expandArrivingNotification()

    let reply = springboard.buttons["Reply"]
    XCTAssertTrue(reply.waitForExistence(timeout: 5))
    reply.tap()
    sleep(1)
    let tip = springboard.buttons["Continue"]
    if tip.waitForExistence(timeout: 3) { tip.tap(); sleep(1) }
    springboard.typeText("Ship it after the 2am encode")
    shot("reply-typing")
    springboard.buttons["Send"].firstMatch.tap()
    sleep(3)
    shot("after-reply")
  }

  func testNotificationV2() {
    expandArrivingNotification()

    let hold = springboard.buttons["Hold"].firstMatch
    if hold.waitForExistence(timeout: 5) {
      hold.tap()
      sleep(2)
      shot("v2-hold-tapped")
    }

    let watch = springboard.buttons["Approve and watch"].firstMatch
    XCTAssertTrue(watch.waitForExistence(timeout: 5))
    watch.tap()
    sleep(3)
    shot("v2-after-watch")
  }

  func testChatPlaces() {
    let app = XCUIApplication()
    app.launch()
    allowNotificationsIfAsked()
    app.tabBars.buttons["Ask"].tap()
    let allowLocation = springboard.buttons["Allow While Using App"]
    if allowLocation.waitForExistence(timeout: 5) { allowLocation.tap() }
    sleep(2)

    let field = app.textFields["Ask about Rome"]
    XCTAssertTrue(field.waitForExistence(timeout: 10))
    field.tap()
    field.typeText("Where should I eat near the Pantheon?\n")
    XCTAssertTrue(app.staticTexts["Osteria del Sostegno"].waitForExistence(timeout: 10))
    sleep(4)
    shot("chat-answer")

    app.swipeUp()
    sleep(3)
    shot("chat-card")

    let cheaper = app.buttons["somewhere cheaper"].firstMatch
    XCTAssertTrue(cheaper.waitForExistence(timeout: 5))
    cheaper.tap()
    XCTAssertTrue(app.staticTexts["Supplizio"].waitForExistence(timeout: 10))
    sleep(4)
    shot("chat-followup")

    let directions = app.buttons["Directions in Google Maps"].firstMatch
    if directions.waitForExistence(timeout: 5) {
      directions.tap()
      sleep(5)
      shot("directions-opened")
    }
  }
}
