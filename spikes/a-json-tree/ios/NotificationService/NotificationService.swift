import UniformTypeIdentifiers
import UserNotifications
import os

final class NotificationService: UNNotificationServiceExtension {
  private let log = Logger(subsystem: "com.shanekeulen.pocket.ajsontree", category: "service")
  private var finish: ((UNNotificationContent) -> Void)?
  private var original: UNNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    finish = contentHandler
    original = request.content
    let started = Date()
    let info = PushInfo.of(request.content.userInfo)
    log.notice("service: received push, inline subset \(info?.inline != nil, privacy: .public)")
    Task { await Telemetry.send("service: received push, inline subset \(info?.inline != nil)") }

    Task {
      let document = await Self.fetched(info, log: log)
      let attachments = await Self.attachments(for: document?.root, log: log)
      let buttons = document?.root.buttons ?? Categories.defaultButtons
      Categories.register(buttons: buttons)
      let content = Self.enriched(request.content, document: document, attachments: attachments)
      let elapsed = Int(Date().timeIntervalSince(started) * 1000)
      log.notice("service: full tree \(document != nil, privacy: .public), \(attachments.count, privacy: .public) attachments, \(elapsed, privacy: .public) ms")
      await Telemetry.send("service: full tree \(document != nil), \(attachments.count) attachments, \(elapsed) ms")
      contentHandler(content)
    }
  }

  override func serviceExtensionTimeWillExpire() {
    guard let finish, let original else { return }
    log.warning("service ran out of time; inline subset only")
    finish(original)
  }

  private static func fetched(_ info: PushInfo?, log: Logger) async -> ViewDocument? {
    guard let url = info.flatMap({ URL(string: $0.viewUrl) }) else { return nil }
    do {
      return try await PocketClient.document(at: url, timeout: 8)
    } catch {
      log.error("full tree fetch failed: \(error.localizedDescription, privacy: .public)")
      return nil
    }
  }

  private static func enriched(
    _ content: UNNotificationContent,
    document: ViewDocument?,
    attachments: [UNNotificationAttachment]
  ) -> UNNotificationContent {
    guard let mutable = content.mutableCopy() as? UNMutableNotificationContent else { return content }
    mutable.attachments = attachments
    if let document, let data = try? JSONEncoder().encode(document) {
      mutable.userInfo = content.userInfo.merging([PushInfo.fullKey: String(decoding: data, as: UTF8.self)]) { $1 }
      mutable.body = document.summary
      mutable.subtitle = "full view r\(document.revision) fetched by the service extension"
    }

    return mutable
  }

  private static func imageUrls(_ node: Node?) -> [URL] {
    switch node?.kind {
    case let .stack(_, _, children): return children.flatMap(imageUrls)
    case let .image(url, _, _): return URL(string: url).map { [$0] } ?? []
    default: return []
    }
  }

  private static func attachments(for root: Node?, log: Logger) async -> [UNNotificationAttachment] {
    guard let url = imageUrls(root).first else { return [] }
    guard let file = await downloaded(url, log: log) else { return [] }

    return (try? UNNotificationAttachment(identifier: "image", url: file)).map { [$0] } ?? []
  }

  private static func downloaded(_ url: URL, log: Logger) async -> URL? {
    do {
      let (data, response) = try await URLSession.shared.data(from: url)
      let type = UTType(mimeType: response.mimeType ?? "") ?? .png
      let file = FileManager.default.temporaryDirectory
        .appendingPathComponent(UUID().uuidString)
        .appendingPathExtension(type.preferredFilenameExtension ?? "png")
      try data.write(to: file)
      return file
    } catch {
      log.error("image failed: \(error.localizedDescription, privacy: .public)")
      return nil
    }
  }
}
