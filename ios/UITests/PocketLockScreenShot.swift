import XCTest

final class PocketLockScreenShot: XCTestCase {
  private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  func testLockScreenAsItIs() {
    pressLock()
    pressLock()
    ["Allow", "Always Allow"].forEach { label in
      let button = springboard.buttons[label]
      if button.waitForExistence(timeout: 2) { button.tap() }
    }
    sleep(2)
    let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    attachment.name = "live-lock-now"
    attachment.lifetime = .keepAlways
    add(attachment)
  }

  private func pressLock() {
    XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
    sleep(2)
  }
}
