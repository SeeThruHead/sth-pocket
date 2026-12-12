import Foundation

struct PushedView {
  let messageId: String
  let server: URL
  let tree: UiNode?

  static func of(_ userInfo: [AnyHashable: Any]) -> PushedView? {
    guard let messageId = userInfo["messageId"] as? String,
          let server = (userInfo["server"] as? String).flatMap(URL.init(string:)) else { return nil }
    let tree = (userInfo["tree"] as? [String: Any])
      .flatMap { try? JSONSerialization.data(withJSONObject: $0) }
      .flatMap { try? JSONDecoder().decode(UiNode.self, from: $0) }
    return PushedView(messageId: messageId, server: server, tree: tree)
  }
}
