import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
    private var deliver: ((UNNotificationContent) -> Void)?
    private var best: UNMutableNotificationContent?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        let content = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
        deliver = contentHandler
        best = content
        let messageId = content.userInfo["messageId"] as? String ?? "msg-deploy-encode-23"
        let originalBody = content.body
        Task { @MainActor in
            let summary = await Self.measure(messageId: messageId)
            content.body = "\(originalBody)\n\(summary)"
            contentHandler(content)
        }
    }

    override func serviceExtensionTimeWillExpire() {
        guard let deliver, let best else { return }
        deliver(best)
    }

    @MainActor
    private static func measure(messageId: String) async -> String {
        let server = ServerClient.local
        let runtime = PocketRuntime(server: server) { _ in }
        do {
            let message = try await server.message(messageId)
            let bundle = try await server.currentBundle()
            let source = try await server.bundle(bundle.version)
            let report = await runtime.load(source: source, props: "{\"message\":\(message)}", snapshot: nil)
            runtime.stop()
            let line = "NSE ran JS \(report.version): eval \(Int(report.evaluateMs)) ms, first frame \(Int(report.startToFrameMs)) ms, footprint \(String(format: "%.1f", report.footprintBeforeMB))→\(String(format: "%.1f", report.footprintAfterMB)) MB"
            pocketLog.info("\(line, privacy: .public)")
            return line
        } catch {
            return "NSE failed: \(error.localizedDescription)"
        }
    }
}
