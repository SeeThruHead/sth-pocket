import SwiftUI
import UIKit
import UserNotifications
import UserNotificationsUI

@MainActor
@Observable
final class NotificationHolder {
  var state: NotificationState?
  var title = ""
  var body = ""
  var truncated = false
}

final class NotificationViewController: UIViewController, UNNotificationContentExtension {
  static let heightCap: CGFloat = 540

  private let holder = NotificationHolder()
  private var host: UIHostingController<NotificationCard>?
  private var measured = CGSize.zero

  override func viewDidLoad() {
    super.viewDidLoad()
    let card = NotificationCard(holder: holder) { [weak self] action in self?.send(action) }
    let host = UIHostingController(rootView: card)
    host.view.backgroundColor = .clear
    host.safeAreaRegions = []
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
    self.host = host
  }

  func didReceive(_ notification: UNNotification) {
    let content = notification.request.content
    holder.title = content.title
    holder.body = content.body
    guard let info = PushInfo.of(content.userInfo) else { return resizeAfterRender() }
    let (state, effects) = NotificationModel.start(info)
    holder.state = state
    effects.forEach(run)
    resizeAfterRender()
    guard info.message == nil else { return }
    fetch(info)
  }

  func didReceive(_ response: UNNotificationResponse, completionHandler completion: @escaping (UNNotificationContentExtensionResponseOption) -> Void) {
    guard let info = holder.state?.info ?? PushInfo.of(response.notification.request.content.userInfo) else { return completion(.dismissAndForwardAction) }
    let text = (response as? UNTextInputNotificationResponse)?.userText
    guard let item = NotificationActions.item(actionIdentifier: response.actionIdentifier, text: text, info: info, stamp: Self.stamp()) else {
      return completion(.dismissAndForwardAction)
    }
    OutboxStore.shared.save(item)
    Task {
      await NotificationDelivery.drain([item])
      completion(.dismiss)
    }
  }

  private func send(_ action: NotificationAction) {
    guard let state = holder.state else { return }
    let (next, effects) = NotificationModel.reduce(state, action)
    holder.state = next
    effects.forEach(run)
    resizeAfterRender()
  }

  private func run(_ effect: NotificationEffect) {
    switch effect {
    case let .deliver(item):
      OutboxStore.shared.save(item)
      Task {
        let settled = await NotificationDelivery.drain([item])
        send(.delivered(settled))
      }
    case let .open(urls):
      open(urls)
    case let .showActions(message):
      showActions(NotificationActions.actions(for: message))
    }
  }

  private func showActions(_ actions: [UNNotificationAction]) {
    guard let context = extensionContext else { return }
    guard context.notificationActions.map(\.identifier) != actions.map(\.identifier) else { return }
    context.notificationActions = actions
  }

  private func open(_ urls: [URL]) {
    guard let first = urls.first else { return }
    extensionContext?.open(first) { [weak self] opened in
      guard !opened else { return }
      DispatchQueue.main.async { self?.open(Array(urls.dropFirst())) }
    }
  }

  private func fetch(_ info: PushInfo) {
    guard let connection = SettingsStore.connection else { return send(.fetched(nil)) }
    Task {
      let message = await OneShot.message(info.push.messageId, in: info.push.conversationId, connection: connection, timeout: 4)
      send(.fetched(message))
    }
  }

  private func resizeAfterRender() {
    resize()
    DispatchQueue.main.async { [weak self] in self?.resize() }
  }

  private func resize() {
    let width = view.bounds.width > 0 ? view.bounds.width : UIScreen.main.bounds.width
    let measurer = UIHostingController(rootView: NotificationCard(holder: holder) { _ in })
    let natural = measurer.sizeThatFits(in: CGSize(width: width, height: .greatestFiniteMagnitude)).height
    measured = CGSize(width: width, height: natural)
    holder.truncated = natural > Self.heightCap
    preferredContentSize = CGSize(width: width, height: min(natural, Self.heightCap))
  }

  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    guard view.bounds.width > 0 else { return }
    guard abs(view.bounds.width - measured.width) < 1 else { return resize() }
    let naturalHeight = measured.height
    let granted = view.bounds.height
    guard granted > 0 else { return }
    let truncated = naturalHeight > granted + 1
    guard truncated != holder.truncated else { return }
    holder.truncated = truncated
  }

  static func stamp() -> Stamp {
    Stamp(key: IdempotencyKey(UUID().uuidString), at: EpochMillis(Int(Date().timeIntervalSince1970 * 1000)))
  }
}

struct NotificationCard: View {
  let holder: NotificationHolder
  let send: (NotificationAction) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      header
      content
      if let status = holder.state?.status {
        Text(status).font(.caption2).foregroundStyle(.secondary)
      }
    }
    .padding(14)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .clipped()
    .overlay(alignment: .bottom) { if holder.truncated { more } }
    .ignoresSafeArea()
  }

  private var header: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(agentName).font(.caption.weight(.bold)).foregroundStyle(Color.accentColor)
      if !holder.title.isEmpty { Text(holder.title).font(.headline) }
    }
  }

  @ViewBuilder private var content: some View {
    if let state = holder.state, let message = state.message {
      MessageBody(message: message, look: look(state)) { event in Self.action(event, message: message).map(send) }
    } else if let inline = holder.state?.info.push.inline {
      if !holder.body.isEmpty { Text(holder.body).font(.subheadline) }
      NodeView(node: inline, context: RenderContext(locals: [:], fields: [:], pending: [], expanded: [], origin: nil, compact: true, send: { _ in }))
    } else if !holder.body.isEmpty {
      Text(holder.body).font(.subheadline)
    }
  }

  private var more: some View {
    Text("Open Pocket for the rest")
      .font(.caption.weight(.semibold))
      .foregroundStyle(.secondary)
      .frame(maxWidth: .infinity)
      .padding(.top, 28)
      .padding(.bottom, 8)
      .background(LinearGradient(colors: [.clear, Color(uiColor: .systemBackground)], startPoint: .top, endPoint: .center))
  }

  private var agentName: String {
    (holder.state?.message?.agentId.rawValue ?? "pocket").capitalized
  }

  private func look(_ state: NotificationState) -> MessageLook {
    MessageLook(locals: state.locals, fields: [:], pending: state.pending, expanded: state.expanded, origin: nil, compact: true)
  }

  static func action(_ event: MessageEvent, message: AgentMessage) -> NotificationAction? {
    let stamp = NotificationViewController.stamp()
    switch event {
    case let .node(viewId, .action(nodeId, action, input)):
      return .intent(ViewIntent(messageId: message.id, viewId: viewId, nodeId: nodeId, action: action, input: input), stamp)
    case let .node(_, .directions(place)):
      return .directions(place)
    case let .node(_, .toggle(call)), let .toggle(call):
      return .toggled(call)
    case .node(_, .field):
      return nil
    case let .decide(call, approve):
      return .decided(call, approve: approve, stamp)
    }
  }
}
