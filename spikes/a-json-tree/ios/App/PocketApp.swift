import SwiftUI
import UserNotifications
import os

@main
struct PocketApp: App {
  @UIApplicationDelegateAdaptor(NotificationDelegate.self) private var delegate
  @State private var store = Store()
  @State private var chat = ChatStore()

  var body: some Scene {
    WindowGroup {
      TabView {
        Tab("Agent", systemImage: "bolt.horizontal") { MessageScreen(store: store) }
        Tab("Ask", systemImage: "bubble.left.and.text.bubble.right") { ChatScreen(store: chat) }
      }
    }
  }
}

struct MessageScreen: View {
  let store: Store
  private let poll = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          if let document = store.state.document {
            NodeView(node: document.root, context: context)
          } else {
            ProgressView()
          }
          Text(store.state.status).font(.footnote).foregroundStyle(.secondary)
        }
        .padding()
      }
      .navigationTitle("Pocket")
      .navigationBarTitleDisplayMode(.inline)
      .refreshable { store.send(.refresh) }
    }
    .onAppear { store.send(.refresh) }
    .onReceive(poll) { _ in store.send(.refresh) }
  }

  private var context: TreeContext {
    TreeContext(
      local: store.state.local,
      fields: store.state.fields,
      compact: false,
      onAction: { store.send(.tapped($0)) },
      onField: { store.send(.fieldChanged($0, $1)) }
    )
  }
}

final class NotificationDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
  private let log = Logger(subsystem: "com.shanekeulen.pocket.ajsontree", category: "push")

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let center = UNUserNotificationCenter.current()
    center.delegate = self
    Categories.register()
    center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
      self.log.notice("notifications granted: \(granted, privacy: .public)")
    }
    application.registerForRemoteNotifications()

    return true
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification
  ) async -> UNNotificationPresentationOptions {
    [.banner, .list, .sound]
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
    guard let body = Categories.body(for: response) else { return }
    do {
      let outcome = try await PocketClient.reply(body)
      log.notice("notification reply \(body.value, privacy: .public): \(outcome.status, privacy: .public)")
    } catch {
      log.error("notification reply failed: \(error.localizedDescription, privacy: .public)")
    }
  }
}
