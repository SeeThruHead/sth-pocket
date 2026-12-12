import SwiftUI
import UIKit
@preconcurrency import UserNotifications

@main
struct PocketApp: App {
  @UIApplicationDelegateAdaptor(Delegate.self) private var delegate
  @Environment(\.scenePhase) private var phase

  var body: some Scene {
    WindowGroup {
      RootView(store: delegate.store)
        .onOpenURL { url in
          guard let connection = Connection.fromSetupLink(url) else { return }
          delegate.store.send(.connectionSet(connection))
        }
    }
    .onChange(of: phase) { _, now in
      guard now == .active else { return }
      delegate.store.foregrounded()
    }
  }
}

final class Delegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
  @MainActor let store = Store()

  func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    let center = UNUserNotificationCenter.current()
    center.delegate = self
    center.setNotificationCategories([NotificationActions.category(for: nil)])
    MainActor.assumeIsolated { store.start() }
    center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
      guard granted else { return }
      DispatchQueue.main.async { application.registerForRemoteNotifications() }
    }
    return true
  }

  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
    let hex = token.map { String(format: "%02x", $0) }.joined()
    MainActor.assumeIsolated { store.send(.pushTokenArrived(hex)) }
  }

  func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    appLog.notice("push unavailable: \(error.localizedDescription, privacy: .public)")
  }

  nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
    [.banner, .list, .sound]
  }

  nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
    guard let info = PushInfo.of(response.notification.request.content.userInfo) else { return }
    let stamp = Stamp(key: IdempotencyKey(UUID().uuidString), at: EpochMillis(Int(Date().timeIntervalSince1970 * 1000)))
    let text = (response as? UNTextInputNotificationResponse)?.userText
    let item = NotificationActions.item(actionIdentifier: response.actionIdentifier, text: text, info: info, stamp: stamp)

    guard let item else {
      await MainActor.run { store.send(.sheetShown(info.context.agentId == assistantAgent ? nil : .messages)) }
      return
    }
    OutboxStore.shared.save(item)
    await NotificationDelivery.drain([item])
    await MainActor.run { store.foregrounded() }
  }
}
