import SwiftUI
import UIKit
import UserNotifications
import UserNotificationsUI
import os

@MainActor
@Observable
final class Expanded {
  var node: Node?
  var source = "none"
  var messageId = PocketClient.messageId
  var local: [String: String] = [:]
  var status = ""
}

final class NotificationViewController: UIViewController, UNNotificationContentExtension {
  private let model = Expanded()
  private let log = Logger(subsystem: "com.shanekeulen.pocket.ajsontree", category: "content")

  override func viewDidLoad() {
    super.viewDidLoad()
    Task { await Telemetry.send("content: viewDidLoad") }
    let host = UIHostingController(rootView: ExpandedView(model: model, onAction: { [weak self] in self?.perform($0) }))
    host.sizingOptions = .preferredContentSize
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
  }

  override func preferredContentSizeDidChange(forChildContentContainer container: UIContentContainer) {
    super.preferredContentSizeDidChange(forChildContentContainer: container)
    preferredContentSize = container.preferredContentSize
  }

  func didReceive(_ notification: UNNotification) {
    let userInfo = notification.request.content.userInfo
    let full = PushInfo.fullDocument(userInfo)
    let info = PushInfo.of(userInfo)
    model.messageId = full?.messageId ?? info?.messageId ?? PocketClient.messageId
    show(full?.root ?? info?.inline, source: full != nil ? "full tree from service extension (r\(full?.revision ?? 0))" : "inline subset")

    guard full == nil, let url = info.flatMap({ URL(string: $0.viewUrl) }) else { return }
    let started = Date()
    Task {
      guard let fetched = try? await PocketClient.document(at: url, timeout: 3) else {
        await Telemetry.send("content: fetch failed, staying on inline subset")
        return
      }
      let elapsed = Int(Date().timeIntervalSince(started) * 1000)
      show(fetched.root, source: "full tree fetched by content extension (r\(fetched.revision), \(elapsed) ms)")
    }
  }

  private func show(_ node: Node?, source: String) {
    model.node = node
    model.source = source
    let buttons = node?.buttons ?? []
    extensionContext?.notificationActions = Categories.actions(for: buttons.isEmpty ? Categories.defaultButtons : buttons)
    log.notice("content: showing \(source, privacy: .public)")
    Task {
      try? await Task.sleep(for: .seconds(3))
      await Telemetry.send("content: showing \(source); footprint \(String(format: "%.1f", Footprint.megabytes)) MB after 3 s")
    }
  }

  func didReceive(
    _ response: UNNotificationResponse,
    completionHandler completion: @escaping (UNNotificationContentExtensionResponseOption) -> Void
  ) {
    guard let body = Categories.body(for: response) else { return completion(.dismissAndForwardAction) }
    Task {
      let outcome = try? await PocketClient.reply(body)
      model.status = "Sent \(body.value): \(outcome?.status ?? "failed")"
      completion(.dismiss)
    }
  }

  private func perform(_ action: Action) {
    switch action {
    case let .setLocal(key, value):
      model.local[key] = value
    case .reply:
      guard let body = PocketClient.replyBody(messageId: model.messageId, action: action, fields: [:], source: .notificationView) else { return }
      Task {
        let outcome = try? await PocketClient.reply(body)
        model.status = "Sent \(body.value): \(outcome?.status ?? "failed")"
      }
    case let .openUrl(url):
      URL(string: url).map { extensionContext?.open($0) }
    case .unknown, .say:
      break
    }
  }
}

struct ExpandedView: View {
  let model: Expanded
  let onAction: (Action) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let node = model.node {
        NodeView(
          node: node,
          context: TreeContext(local: model.local, fields: [:], compact: true, onAction: onAction, onField: { _, _ in })
        )
      }
      Text([model.source, model.status].filter { !$0.isEmpty }.joined(separator: " · "))
        .font(.caption2)
        .foregroundStyle(.secondary)
    }
    .padding()
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

enum Footprint {
  static var megabytes: Double {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
    let result = withUnsafeMutablePointer(to: &info) {
      $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) }
    }
    return result == KERN_SUCCESS ? Double(info.phys_footprint) / 1_048_576 : -1
  }
}
