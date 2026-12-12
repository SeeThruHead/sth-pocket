import XCTest

final class PocketUITests: XCTestCase {
  private let server = "http://localhost:8795"
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  override func setUp() {
    continueAfterFailure = false
  }

  private func launch() -> XCUIApplication {
    let app = XCUIApplication()
    app.launchArguments = ["-pocketServer", server, "-pocketToken", "dev", "-pocketReset", "YES"]
    app.launch()
    allowAlerts()
    return app
  }

  private func allowAlerts() {
    ["Allow", "Allow While Using App"].forEach { label in
      let button = springboard.buttons[label]
      if button.waitForExistence(timeout: 4) { button.tap() }
    }
  }

  private func shot(_ name: String) {
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    attachment.name = name
    attachment.lifetime = .keepAlways
    add(attachment)
  }

  private func call(_ method: String, _ path: String) -> Data {
    var request = URLRequest(url: URL(string: server + path) ?? URL(fileURLWithPath: "/"))
    request.httpMethod = method
    let done = expectation(description: path)
    let box = DataBox()
    URLSession.shared.dataTask(with: request) { data, _, _ in
      box.data = data ?? Data()
      done.fulfill()
    }.resume()
    wait(for: [done], timeout: 10)
    return box.data
  }

  private func received() -> String {
    String(decoding: call("GET", "/admin/received"), as: UTF8.self)
  }

  private func text(containing fragment: String, in app: XCUIApplication) -> XCUIElement {
    app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", fragment)).firstMatch
  }

  private func waitUntil(_ timeout: TimeInterval, _ condition: @escaping () -> Bool) -> Bool {
    let predicate = NSPredicate { _, _ in condition() }
    return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: timeout) == .completed
  }

  func testChatJourney() {
    _ = call("POST", "/admin/reset")
    let app = launch()

    let composer = app.descendants(matching: .any).matching(identifier: "composer").firstMatch
    XCTAssertTrue(composer.waitForExistence(timeout: 20))
    XCTAssertTrue(text(containing: "€182", in: app).waitForExistence(timeout: 20), "history did not load")
    composer.tap()
    composer.typeText("Where should I eat near the Pantheon?")
    app.buttons["sendTurn"].tap()

    XCTAssertTrue(text(containing: "Three good", in: app).waitForExistence(timeout: 15), "no streamed text")
    XCTAssertTrue(app.staticTexts["Armando al Pantheon"].firstMatch.waitForExistence(timeout: 15), "no place card")
    XCTAssertTrue(waitUntil(10) { self.received().contains("Where should I eat near the Pantheon?") })
    sleep(3)
    shot("app-chat")

    let card = app.buttons["Directions in Google Maps"].firstMatch
    XCTAssertTrue(card.waitForExistence(timeout: 5))
    app.scrollViews.firstMatch.swipeDown(velocity: .slow)
    sleep(2)
    shot("app-place-card")

    let cheaper = app.buttons["followUp-somewhere cheaper"].firstMatch
    XCTAssertTrue(cheaper.waitForExistence(timeout: 5))
    cheaper.tap()
    XCTAssertTrue(app.staticTexts["Supplizio"].firstMatch.waitForExistence(timeout: 15), "follow-up answer did not arrive")
    XCTAssertTrue(waitUntil(10) { self.received().contains("\"text\":\"somewhere cheaper\"") }, "server did not get the follow-up")

    composer.tap()
    composer.typeText("Can you deploy sth-encode 2.3?")
    app.buttons["sendTurn"].tap()
    let approve = app.buttons["approve-deploy-1"]
    XCTAssertTrue(approve.waitForExistence(timeout: 15), "no approval card")
    app.buttons["toolCall-deploy-1"].tap()
    sleep(2)
    shot("app-tool-card")
    approve.tap()
    XCTAssertTrue(waitUntil(10) { self.received().contains("\"_tag\":\"approve\"") }, "server did not get the approval")
    XCTAssertTrue(text(containing: "back up", in: app).waitForExistence(timeout: 10))

    app.buttons["threadSwitcher"].tap()
    XCTAssertTrue(app.buttons["thread-Rome trip"].waitForExistence(timeout: 5))
    sleep(1)
    shot("app-thread-switcher")
    app.buttons["thread-Rome trip"].tap()
    XCTAssertTrue(text(containing: "Roscioli has a table", in: app).waitForExistence(timeout: 5))
    shot("app-thread")

    app.buttons["messages"].tap()
    XCTAssertTrue(app.staticTexts["Deploy sth-encode 2.3?"].firstMatch.waitForExistence(timeout: 5))
    sleep(1)
    shot("app-messages")
  }

  func testNotificationExpanded() {
    let app = launch()
    XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "composer").firstMatch.waitForExistence(timeout: 20))
    sleep(2)
    XCUIDevice.shared.press(.home)
    print("POCKET-READY-FOR-PUSH")

    let banner = springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'sth-encode'")).firstMatch
    XCTAssertTrue(banner.waitForExistence(timeout: 90), "no banner arrived")
    sleep(1)
    shot("app-notification-banner")
    banner.press(forDuration: 1.5)
    sleep(6)
    shot("app-notification-expanded")
    let tree = XCTAttachment(string: springboard.debugDescription)
    tree.name = "expanded-hierarchy"
    tree.lifetime = .keepAlways
    add(tree)

    let approve = springboard.buttons["Approve"].firstMatch
    XCTAssertTrue(approve.waitForExistence(timeout: 5), "no Approve action")
    approve.tap()
    XCTAssertTrue(waitUntil(15) { self.received().contains("\"value\":\"approve\"") }, "server did not get the notification reply")
    sleep(2)
    shot("app-notification-after-approve")
  }
}

private final class DataBox: @unchecked Sendable {
  var data = Data()
}
