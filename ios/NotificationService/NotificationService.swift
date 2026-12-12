import UniformTypeIdentifiers
import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
  private var deliver: ((UNNotificationContent) -> Void)?
  private var original: UNNotificationContent?

  override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    deliver = contentHandler
    original = request.content
    guard let info = PushInfo.of(request.content.userInfo), let connection = SettingsStore.connection else {
      return contentHandler(request.content)
    }

    Task {
      let message = await OneShot.message(info.push.messageId, in: info.push.conversationId, connection: connection, timeout: 6)
      let attachment = await Self.attachment(message?.views.lazy.flatMap(\.view.imageUrls).first)
      UNUserNotificationCenter.current().setNotificationCategories([NotificationActions.category(for: message)])
      contentHandler(Self.enriched(request.content, message: message, attachment: attachment))
    }
  }

  override func serviceExtensionTimeWillExpire() {
    guard let deliver, let original else { return }
    deliver(original)
  }

  private static func enriched(_ content: UNNotificationContent, message: AgentMessage?, attachment: UNNotificationAttachment?) -> UNNotificationContent {
    guard let message, let mutable = content.mutableCopy() as? UNMutableNotificationContent else { return content }
    mutable.attachments = attachment.map { [$0] } ?? []
    mutable.userInfo = content.userInfo.merging([PushInfo.messageKey: PushInfo.encoded(message) ?? ""]) { $1 }
    mutable.body = content.body.isEmpty ? String(message.text.prefix(300)) : content.body
    return mutable
  }

  private static func attachment(_ url: URL?) async -> UNNotificationAttachment? {
    guard let url, let (data, response) = try? await URLSession.shared.data(from: url) else { return nil }
    let type = UTType(mimeType: response.mimeType ?? "") ?? .png
    let file = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(type.preferredFilenameExtension ?? "png")
    guard (try? data.write(to: file)) != nil else { return nil }
    return try? UNNotificationAttachment(identifier: "image", url: file)
  }
}
