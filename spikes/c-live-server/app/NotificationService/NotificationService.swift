import Foundation
import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
  private var handler: ((UNNotificationContent) -> Void)?
  private var best: UNMutableNotificationContent?

  override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    handler = contentHandler
    let content = (request.content.mutableCopy() as? UNMutableNotificationContent) ?? UNMutableNotificationContent()
    best = content
    guard let pushed = PushedView.of(content.userInfo), let base = Endpoint.httpBase(pushed.server),
          let url = URL(string: "tree/\(pushed.messageId)", relativeTo: base) else {
      contentHandler(content)
      return
    }
    let started = Date()
    URLSession.shared.dataTask(with: url) { data, _, _ in
      let tree = data.flatMap { try? JSONSerialization.jsonObject(with: $0) }
      var info = content.userInfo
      info["tree"] = tree ?? info["tree"]
      info["fetchedBy"] = "service-extension \(Int(Date().timeIntervalSince(started) * 1000))ms \(data?.count ?? 0)B"
      content.userInfo = info
      contentHandler(content)
    }.resume()
  }

  override func serviceExtensionTimeWillExpire() {
    if let handler, let best { handler(best) }
  }
}
