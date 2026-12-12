import Foundation
import UserNotifications

struct PushInfo: Hashable, Sendable {
  let push: PocketPush
  let title: String
  let body: String
  let message: AgentMessage?

  static let category = "POCKET_MESSAGE"
  static let messageKey = "pocketMessage"
  static let replyAction = "reply-text"
  static let openAction = "open-pocket"

  static func of(_ userInfo: [AnyHashable: Any]) -> PushInfo? {
    guard let pocket = userInfo["pocket"], JSONSerialization.isValidJSONObject(pocket) else { return nil }
    guard let data = try? JSONSerialization.data(withJSONObject: pocket) else { return nil }
    guard let push = try? JSONDecoder().decode(PocketPush.self, from: data) else { return nil }
    let alert = ((userInfo["aps"] as? [String: Any])?["alert"] as? [String: Any]) ?? [:]
    let message = (userInfo[messageKey] as? String).flatMap { try? JSONDecoder().decode(AgentMessage.self, from: Data($0.utf8)) }

    return PushInfo(push: push, title: alert["title"] as? String ?? "", body: alert["body"] as? String ?? "", message: message)
  }

  static func encoded(_ message: AgentMessage) -> String? {
    (try? JSONCoding.encoder.encode(message)).map { String(decoding: $0, as: UTF8.self) }
  }

  var context: MessageContext {
    message.map(MessageContext.init) ?? MessageContext(conversationId: push.conversationId, messageId: push.messageId, threadId: push.threadId, agentId: assistantAgent)
  }

  func with(message: AgentMessage) -> PushInfo {
    PushInfo(push: push, title: title, body: body, message: message)
  }
}

struct NotificationButton: Hashable, Sendable {
  let identifier: String
  let title: String
  let destructive: Bool
}

enum NotificationActions {
  static let limit = 3

  static func buttons(for message: AgentMessage?) -> [NotificationButton] {
    guard let message else { return [] }
    let fromViews = message.views.flatMap { part in part.view.nodes.flatMap { buttons(for: $0, in: part.viewId) } }
    let fromCalls = message.parts.flatMap { part -> [NotificationButton] in
      guard case let .toolCall(call) = part else { return [] }
      return decisionButtons(call.call, viewId: ViewId(message.id.rawValue), nodeId: Intents.toolCallNode(call.call.id))
    }
    return Array((fromViews + fromCalls).prefix(limit))
  }

  static func actions(for message: AgentMessage?) -> [UNNotificationAction] {
    let tapped = buttons(for: message).map { button in
      UNNotificationAction(identifier: button.identifier, title: button.title, options: button.destructive ? [.destructive] : [])
    }
    let reply = UNTextInputNotificationAction(identifier: PushInfo.replyAction, title: "Reply", options: [], textInputButtonTitle: "Send", textInputPlaceholder: "Reply")
    let open = UNNotificationAction(identifier: PushInfo.openAction, title: "Open Pocket", options: [.foreground])
    return (tapped.isEmpty ? [open] : tapped) + [reply]
  }

  static func category(for message: AgentMessage?) -> UNNotificationCategory {
    UNNotificationCategory(identifier: PushInfo.category, actions: actions(for: message), intentIdentifiers: [], options: [])
  }

  static func item(actionIdentifier: String, text: String?, info: PushInfo, stamp: Stamp) -> OutboxItem? {
    if actionIdentifier == PushInfo.replyAction { return text.flatMap { typedReply($0, info: info, stamp: stamp) } }
    guard let target = Target.parse(actionIdentifier) else { return nil }

    if target.viewId.rawValue == info.push.messageId.rawValue {
      return info.message.flatMap { decision(target, message: $0, stamp: stamp) }
    }
    guard let node = info.message?.view(target.viewId)?.nodes.first(where: { $0.id == target.nodeId }) else { return nil }
    guard let action = action(of: node, approve: target.approve) else { return nil }
    let intent = ViewIntent(messageId: info.push.messageId, viewId: target.viewId, nodeId: target.nodeId, action: action, input: nil)
    guard case let .send(item) = Intents.outcome(intent, in: info.context, stamp: stamp, location: nil) else { return nil }
    return item
  }

  private static func typedReply(_ text: String, info: PushInfo, stamp: Stamp) -> OutboxItem? {
    guard !text.isEmpty else { return nil }
    let field = info.message?.views.lazy.compactMap { part in
      part.view.nodes.lazy.compactMap { node -> (ViewId, TextFieldNode)? in
        guard case let .textField(field) = node, Intents.serverAction(field.action) != nil else { return nil }
        return (part.viewId, field)
      }.first
    }.first

    guard let (viewId, node) = field else { return .turn(Intents.turn(text: text, to: info.context.target, stamp: stamp, location: nil)) }
    let intent = ViewIntent(messageId: info.push.messageId, viewId: viewId, nodeId: node.id, action: node.action, input: text)
    guard case let .send(item) = Intents.outcome(intent, in: info.context, stamp: stamp, location: nil) else { return nil }
    return item
  }

  private static func decision(_ target: Target, message: AgentMessage, stamp: Stamp) -> OutboxItem? {
    let call = message.parts.lazy.compactMap { part -> ToolCall? in
      guard case let .toolCall(call) = part, Intents.toolCallNode(call.call.id) == target.nodeId else { return nil }
      return call.call
    }.first
    return call.map { .reply(Intents.toolDecision($0.id, approve: target.approve, in: MessageContext(message), stamp: stamp)) }
  }

  private static func buttons(for node: Node, in viewId: ViewId) -> [NotificationButton] {
    switch node {
    case let .button(button):
      guard Intents.serverAction(button.action) != nil else { return [] }
      return [NotificationButton(identifier: Target(viewId: viewId, nodeId: button.id, approve: true).identifier, title: button.label, destructive: button.role == .destructive)]
    case let .toolCall(call):
      return decisionButtons(call.call, viewId: viewId, nodeId: call.id)
    default:
      return []
    }
  }

  private static func decisionButtons(_ call: ToolCall, viewId: ViewId, nodeId: NodeId) -> [NotificationButton] {
    guard call.status == .needsApproval else { return [] }
    return [
      NotificationButton(identifier: Target(viewId: viewId, nodeId: nodeId, approve: true).identifier, title: "Approve", destructive: false),
      NotificationButton(identifier: Target(viewId: viewId, nodeId: nodeId, approve: false).identifier, title: "Deny", destructive: true)
    ]
  }

  private static func action(of node: Node, approve: Bool) -> Action? {
    switch node {
    case let .button(button): button.action
    case let .toolCall(call): approve ? .approve(ApproveAction(toolCallId: call.call.id)) : .deny(DenyAction(toolCallId: call.call.id, reason: nil))
    default: nil
    }
  }

  private struct Target {
    let viewId: ViewId
    let nodeId: NodeId
    let approve: Bool

    var identifier: String { "node|\(approve ? "yes" : "no")|\(viewId.rawValue)|\(nodeId.rawValue)" }

    static func parse(_ identifier: String) -> Target? {
      let parts = identifier.split(separator: "|", maxSplits: 3).map(String.init)
      guard parts.count == 4, parts[0] == "node" else { return nil }
      return Target(viewId: ViewId(parts[2]), nodeId: NodeId(parts[3]), approve: parts[1] == "yes")
    }
  }
}
