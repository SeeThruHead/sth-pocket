import SwiftUI
import UserNotifications

@main
struct PocketBApp: App {
    @State private var model = AppModel(launchedAt: Clock.monotonicMillis())

    var body: some Scene {
        WindowGroup {
            ContentView(model: model)
                .task { await model.start() }
                .task { await registerCategory() }
                .onOpenURL { model.handle(url: $0) }
        }
    }

    private func registerCategory() async {
        let center = UNUserNotificationCenter.current()
        center.setNotificationCategories([UNNotificationCategory(identifier: "AGENT_VIEW", actions: [], intentIdentifiers: [])])
        let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        let settings = await center.notificationSettings()
        pocketLog.info("notifications granted \(granted, privacy: .public) status \(settings.authorizationStatus.rawValue, privacy: .public) alert \(settings.alertSetting.rawValue, privacy: .public)")
    }
}

struct ContentView: View {
    let model: AppModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if let frame = model.state.frame {
                    NodeView(node: frame.tree, dispatch: model.dispatch)
                } else {
                    ProgressView(model.state.status)
                }
                MetricsView(state: model.state)
            }
            .padding()
        }
    }
}

struct MetricsView: View {
    let state: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(state.status)
            if let cold = state.coldStart {
                Text("bundle \(cold.version) \(cold.bundleBytes / 1024) KB")
                Text("eval \(format(cold.evaluateMs)) ms, start→frame \(format(cold.startToFrameMs)) ms")
                Text("launch→frame \(format(state.appLaunchToFrameMs ?? 0)) ms")
                Text("footprint \(format(cold.footprintBeforeMB)) → \(format(cold.footprintAfterMB)) MB")
            }
            if let swap = state.lastSwap {
                Text("swap \(swap.from)→\(swap.to): server→screen \(format(swap.serverToScreenMs)) ms")
                Text("swap eval \(format(swap.load.evaluateMs)) ms, frame \(format(swap.load.startToFrameMs)) ms, state kept \(swap.load.restoredState ? "yes" : "no")")
                Text("footprint now \(format(swap.load.footprintAfterMB)) MB")
            }
            Text("frames \(state.frames)")
        }
        .font(.caption2.monospaced())
        .foregroundStyle(.secondary)
    }

    private func format(_ value: Double) -> String { String(format: "%.1f", value) }
}
