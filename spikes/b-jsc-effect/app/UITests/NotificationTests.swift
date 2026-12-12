import XCTest

final class NotificationTests: XCTestCase {
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private var banner: XCUIElement {
        springboard.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] 'homelab'")).firstMatch
    }

    func testNotificationRunsTheBundle() {
        let app = XCUIApplication()
        app.launch()
        let allow = springboard.buttons["Allow"]
        if allow.waitForExistence(timeout: 8) { allow.tap() }
        sleep(2)
        XCUIDevice.shared.press(.home)
        print("POCKET-READY-FOR-PUSH")
        XCTAssertTrue(banner.waitForExistence(timeout: 120), "no banner arrived")
        sleep(1)
        shot("banner")
        banner.press(forDuration: 1.5)
        sleep(6)
        shot("expanded")
        let approve = springboard.buttons["Approve and watch"]
        if approve.waitForExistence(timeout: 5) {
            approve.tap()
            sleep(3)
            shot("after-approve")
        }
    }
}
