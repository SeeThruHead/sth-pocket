import UserNotifications

enum Categories {
  static let decision = "POCKET_DECISION"
  static let replyAction = "reply-text"
  static let replyPrefix = "reply:"

  static let defaultButtons: [(label: String, action: Action)] = [
    ("Approve", .reply(value: "approve", field: nil)),
    ("Hold", .reply(value: "hold", field: nil))
  ]

  static func actions(for buttons: [(label: String, action: Action)]) -> [UNNotificationAction] {
    let replies = buttons.compactMap { button -> UNNotificationAction? in
      guard case let .reply(value, nil) = button.action else { return nil }

      return UNNotificationAction(identifier: replyPrefix + value, title: button.label, options: [])
    }
    let text = UNTextInputNotificationAction(
      identifier: replyAction,
      title: "Reply",
      options: [],
      textInputButtonTitle: "Send",
      textInputPlaceholder: "Reply to the agent"
    )

    return Array(replies.prefix(3)) + [text]
  }

  static func category(for buttons: [(label: String, action: Action)]) -> UNNotificationCategory {
    UNNotificationCategory(identifier: decision, actions: actions(for: buttons), intentIdentifiers: [], options: [])
  }

  static func register(buttons: [(label: String, action: Action)] = defaultButtons) {
    UNUserNotificationCenter.current().setNotificationCategories([category(for: buttons)])
  }

  static func replyValue(actionIdentifier: String) -> String? {
    guard actionIdentifier.hasPrefix(replyPrefix) else { return nil }

    return String(actionIdentifier.dropFirst(replyPrefix.count))
  }

  static func body(for response: UNNotificationResponse) -> ReplyBody? {
    let info = PushInfo.of(response.notification.request.content.userInfo)
    let messageId = info?.messageId ?? PocketClient.messageId
    let key = "\(response.notification.request.identifier)-\(response.actionIdentifier)"

    if let text = (response as? UNTextInputNotificationResponse)?.userText {
      return ReplyBody(messageId: messageId, idempotencyKey: key, value: "text", text: text, source: .notificationAction)
    }

    return replyValue(actionIdentifier: response.actionIdentifier).map {
      ReplyBody(messageId: messageId, idempotencyKey: key, value: $0, text: nil, source: .notificationAction)
    }
  }
}
