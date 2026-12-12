import XCTest

final class PocketE2ETests: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let typedReply = "après 6pm, ça va ✓"
  private let question = "what's on my habits today?"

  private var harness: String {
    ProcessInfo.processInfo.environment["POCKET_HARNESS"] ?? "http://sthdev.chestnut-tegus.ts.net:8796"
  }

  override func setUp() {
    continueAfterFailure = false
  }

  func testAgentAndPhoneRoundTrips() throws {
    let app = XCUIApplication()
    app.launchArguments = ["-pocketReset", "YES"]
    app.launch()
    allowAlerts()

    let setup = try XCTUnwrap(URL(string: String(decoding: call("GET", "/e2e/setup"), as: UTF8.self)), "the harness gave no setup link")
    app.open(setup)

    let composer = app.descendants(matching: .any).matching(identifier: "composer").firstMatch
    XCTAssertTrue(composer.waitForExistence(timeout: 30), "the app did not open the chat")
    XCTAssertTrue(app.staticTexts["Ask anything."].waitForExistence(timeout: 30), "the app did not reach the server's conversation")

    composer.tap()
    composer.typeText(question)
    app.buttons["sendTurn"].tap()

    XCTAssertTrue(text(containing: "Let me look", in: app).waitForExistence(timeout: 20), "the answer did not start streaming")
    XCTAssertTrue(app.buttons["toolCall-habits-1"].waitForExistence(timeout: 20), "no tool-call card")
    XCTAssertTrue(text(containing: "two habits left", in: app).waitForExistence(timeout: 20), "the streamed text did not arrive")
    XCTAssertTrue(app.staticTexts["Meditate"].firstMatch.waitForExistence(timeout: 20), "the answer's view did not render")
    XCTAssertEqual(received().turnTexts.map { Data($0.utf8) }, [Data(question.utf8)], "the agent did not get the turn byte for byte")
    sleep(1)
    shot("e2e-chat-answer")

    let field = app.textFields["field-note"].firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 10), "the view has no text field")
    field.tap()
    field.typeText(typedReply)
    app.buttons["submit-note"].firstMatch.tap()
    XCTAssertTrue(waitUntil(20) { self.received().replyInputs.count == 1 }, "the agent did not get the typed reply")
    sleep(5)
    XCTAssertEqual(received().replyInputs.map { Data($0.utf8) }, [Data(typedReply.utf8)], "the typed reply did not come back byte for byte, once")
    shot("e2e-typed-reply")

    XCUIDevice.shared.press(.home)
    sleep(2)
    _ = call("POST", "/e2e/push")

    let banner = springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'sth-encode'")).firstMatch
    XCTAssertTrue(banner.waitForExistence(timeout: 90), "no notification arrived")
    shot("e2e-notification-banner")
    banner.press(forDuration: 1.5)

    let rendered = springboard.staticTexts.matching(NSPredicate(format: "label CONTAINS 'STHBAZZ'")).firstMatch
    XCTAssertTrue(rendered.waitForExistence(timeout: 15), "the expanded notification did not render the view")
    sleep(3)
    shot("e2e-notification-expanded")

    let approve = springboard.buttons["Approve"].firstMatch
    XCTAssertTrue(approve.waitForExistence(timeout: 10), "the notification has no Approve")
    approve.tap()
    XCTAssertTrue(waitUntil(20) { self.received().decisions.count == 1 }, "the agent did not get the approval")
    sleep(5)
    XCTAssertEqual(received().decisions, [Decision(toolCallId: "deploy-1", verdict: "approve")], "the approval did not come back once")
    shot("e2e-after-approve")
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
    var request = URLRequest(url: URL(string: harness + path) ?? URL(fileURLWithPath: "/"))
    request.httpMethod = method
    let done = expectation(description: path)
    let box = DataBox()
    URLSession.shared.dataTask(with: request) { data, _, _ in
      box.data = data ?? Data()
      done.fulfill()
    }.resume()
    wait(for: [done], timeout: 15)
    return box.data
  }

  private func received() -> Received {
    (try? JSONDecoder().decode(Received.self, from: call("GET", "/e2e/received"))) ?? Received(replies: [], decisions: [], turns: [])
  }

  private func text(containing fragment: String, in app: XCUIApplication) -> XCUIElement {
    app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", fragment)).firstMatch
  }

  private func waitUntil(_ timeout: TimeInterval, _ condition: @escaping () -> Bool) -> Bool {
    let predicate = NSPredicate { _, _ in condition() }
    return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: timeout) == .completed
  }
}

private struct Received: Decodable {
  let replies: [Reply]
  let decisions: [Decision]
  let turns: [Turn]

  var replyInputs: [String] { replies.compactMap(\.input) }
  var turnTexts: [String] { turns.compactMap(\.content.text) }

  struct Reply: Decodable { let input: String? }
  struct Turn: Decodable { let content: Content }
  struct Content: Decodable { let text: String? }
}

private struct Decision: Decodable, Equatable {
  let toolCallId: String
  let verdict: String
}

private final class DataBox: @unchecked Sendable {
  var data = Data()
}
