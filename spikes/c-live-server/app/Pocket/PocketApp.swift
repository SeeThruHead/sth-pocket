import SwiftUI
import UserNotifications

@main
struct PocketApp: App {
  @State private var store = Store(settings: Settings.current())

  var body: some Scene {
    WindowGroup {
      if UserDefaults.standard.string(forKey: "preview") == "notification" {
        NotificationPreview(
          server: store.settings.server,
          socket: URL(string: UserDefaults.standard.string(forKey: "previewSocket") ?? "") ?? store.settings.server
        )
      } else {
        live
      }
    }
  }

  private var live: some View {
      LiveView(store: store)
        .task {
          store.start()
          if UserDefaults.standard.bool(forKey: "askNotifications") {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .provisional])
          }
          Notifications.registerCategory()
          await AutoTest.run(store.settings.autotest, store: store)
        }
  }
}

struct LiveView: View {
  let store: Store

  var body: some View {
    let state = store.state
    VStack(spacing: 0) {
      StatusBar(link: state.link, rev: state.tree?.rev, queued: state.outbox.count, bytes: state.lastPatchBytes)
      ScrollView {
        if let tree = state.tree {
          NodeView(
            tree: tree,
            id: tree.rootId,
            overlay: state.overlay,
            base: Endpoint.httpBase(store.settings.server),
            interaction: store.interaction
          )
          .padding()
        } else {
          ProgressView("Connecting to \(store.settings.server.host ?? "server")").padding(.top, 80)
        }
      }
    }
  }
}

struct StatusBar: View {
  let link: Link
  let rev: Int?
  let queued: Int
  let bytes: Int

  var body: some View {
    HStack(spacing: 8) {
      Circle().fill(color).frame(width: 8, height: 8)
      Text(link.rawValue).font(.caption.weight(.medium))
      Spacer()
      Text("rev \(rev.map(String.init) ?? "-")  last frame \(bytes) B  queued \(queued)")
        .font(.caption.monospacedDigit())
        .foregroundStyle(.secondary)
    }
    .padding(.horizontal).padding(.vertical, 6)
    .background(link == .live ? Color.clear : Color.orange.opacity(0.18))
    .accessibilityIdentifier("status")
  }

  private var color: Color {
    switch link {
    case .live: .green
    case .connecting: .yellow
    case .offline: .red
    }
  }
}
