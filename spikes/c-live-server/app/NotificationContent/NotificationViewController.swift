import SwiftUI
import UIKit
import UserNotifications
import UserNotificationsUI

final class NotificationViewController: UIViewController, UNNotificationContentExtension {
  private let model = NotificationModel()

  override func viewDidLoad() {
    super.viewDidLoad()
    let host = UIHostingController(rootView: NotificationLiveView(model: model))
    addChild(host)
    host.view.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(host.view)
    NSLayoutConstraint.activate([
      host.view.topAnchor.constraint(equalTo: view.topAnchor),
      host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)
    ])
    host.didMove(toParent: self)
    preferredContentSize = CGSize(width: view.bounds.width, height: 640)
  }

  func didReceive(_ notification: UNNotification) {
    let userInfo = notification.request.content.userInfo
    model.source = (userInfo["fetchedBy"] as? String) ?? "payload"
    guard let pushed = PushedView.of(userInfo) else { return }
    model.start(pushed)
  }
}

@MainActor
@Observable
final class NotificationModel {
  var tree: Tree?
  var base: URL?
  var source = ""
  var live = false
  var pending: Set<String> = []
  @ObservationIgnored private var socket: RpcSocket?
  @ObservationIgnored private var pushed: PushedView?

  var sessionId: String { "notification-\(pushed?.messageId ?? "")" }

  func start(_ pushed: PushedView) {
    self.pushed = pushed
    base = Endpoint.httpBase(pushed.server)
    tree = pushed.tree.map { Tree.of($0, rev: -1) }
    let next = RpcSocket(url: pushed.server) { incoming in
      DispatchQueue.main.async { [weak self] in self?.receive(incoming) }
    }
    socket = next
    next.connect()
    next.request(id: "open", tag: "OpenView", payload: ViewAddress(sessionId: sessionId, messageId: pushed.messageId))
  }

  var interaction: Interaction {
    Interaction(
      tap: { [weak self] nodeId in self?.fire(nodeId, event: "tap", value: nil) },
      input: { [weak self] nodeId, value in self?.fire(nodeId, event: "input", value: value) }
    )
  }

  private func fire(_ nodeId: String, event: String, value: String?) {
    guard let pushed else { return }
    let key = UUID().uuidString
    if event == "tap" { pending.insert(nodeId) }
    socket?.request(id: key, tag: "SendEvent", payload: UiEvent(
      sessionId: sessionId, messageId: pushed.messageId, key: key, nodeId: nodeId, event: event,
      payload: ValuePayload(value: value), queuedMs: 0
    ))
  }

  private func receive(_ incoming: RpcIncoming) {
    switch incoming {
    case let .frames(_, frames, _):
      live = true
      tree = frames.reduce(tree) { current, frame in
        switch frame {
        case let .tree(rev, root): Tree.of(root, rev: rev)
        case .patch: current?.applying(frame) ?? current
        }
      }
      pending = []
    case .closed:
      live = false
    default:
      return
    }
  }
}

struct NotificationLiveView: View {
  let model: NotificationModel

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        Text(model.live ? "live" : "snapshot (\(model.source))").font(.caption2).foregroundStyle(.secondary)
        if let tree = model.tree {
          NodeView(tree: tree, id: tree.rootId, overlay: Overlay(pendingNodes: model.pending), base: model.base, interaction: model.interaction)
        } else {
          Text("Open the app to see this view.")
        }
      }
      .padding()
    }
  }
}
