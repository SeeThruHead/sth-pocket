import SwiftUI
import UIKit
import UserNotifications
import UserNotificationsUI

@MainActor
@Observable
final class ExtensionModel {
    var frame: WireFrame?
    var report: LoadReport?
    var status = "loading view"
}

struct ExtensionView: View {
    let model: ExtensionModel
    let dispatch: Dispatch

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let frame = model.frame {
                NodeView(node: frame.tree, dispatch: dispatch)
            } else {
                ProgressView(model.status)
            }
            if let report = model.report {
                Text("extension: \(report.version) eval \(Int(report.evaluateMs)) ms, frame \(Int(report.startToFrameMs)) ms, footprint \(Int(report.footprintAfterMB)) MB")
                    .font(.caption2.monospaced())
                    .foregroundStyle(.secondary)
            }
        }
        .padding()
    }
}

final class NotificationViewController: UIViewController, UNNotificationContentExtension {
    private let model = ExtensionModel()
    private var runtime: PocketRuntime?

    override func viewDidLoad() {
        super.viewDidLoad()
        let host = UIHostingController(rootView: ExtensionView(model: model) { [weak self] node, event, payload in
            self?.runtime?.dispatch(node: node, event: event, payload: payload)
        })
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        host.didMove(toParent: self)
        preferredContentSize = CGSize(width: view.bounds.width, height: 640)
    }

    func didReceive(_ notification: UNNotification) {
        let messageId = notification.request.content.userInfo["messageId"] as? String ?? "msg-deploy-encode-23"
        Task { @MainActor in await load(messageId: messageId) }
    }

    private func load(messageId: String) async {
        let server = ServerClient.local
        let runtime = PocketRuntime(server: server) { [weak self] frame in self?.model.frame = frame }
        self.runtime = runtime
        do {
            let message = try await server.message(messageId)
            let bundle = try await server.currentBundle()
            let source = try await server.bundle(bundle.version)
            model.report = await runtime.load(source: source, props: "{\"message\":\(message)}", snapshot: nil)
        } catch {
            model.status = "failed: \(error.localizedDescription)"
        }
    }
}
