import SwiftUI

struct MessageLook {
  let locals: [ViewId: [String: String]]
  let fields: [NodeId: String]
  let pending: Set<NodeId>
  let expanded: Set<ToolCallId>
  let origin: Coordinate?
  let compact: Bool
}

enum MessageEvent {
  case node(ViewId, NodeEvent)
  case decide(ToolCallId, approve: Bool)
  case toggle(ToolCallId)
}

struct MessageBody: View {
  let message: AgentMessage
  let look: MessageLook
  let send: (MessageEvent) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      ForEach(Array(message.parts.enumerated()), id: \.offset) { index, part in
        partView(part, isLast: index == message.parts.count - 1)
      }
      if message.parts.isEmpty, message.status == .streaming {
        TypingDots()
      }
      if message.status == .failed {
        Label("The answer stopped early", systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange)
      }
    }
  }

  @ViewBuilder private func partView(_ part: MessagePart, isLast: Bool) -> some View {
    switch part {
    case let .text(text):
      MarkdownText(markdown: text.text + (isLast && message.status == .streaming ? " ▍" : ""))
    case let .toolCall(call):
      ToolCallCard(
        call: call.call,
        expanded: look.expanded.contains(call.call.id),
        pending: look.pending.contains(Intents.toolCallNode(call.call.id)),
        onToggle: { send(.toggle(call.call.id)) },
        onDecide: { send(.decide(call.call.id, approve: $0)) }
      )
    case let .view(view):
      NodeView(node: view.view.root, context: context(for: view.viewId))
    case let .unknown(unknown):
      FallbackText(text: "Needs a newer app: \(unknown.tag)")
    }
  }

  private func context(for viewId: ViewId) -> RenderContext {
    RenderContext(
      locals: look.locals[viewId] ?? [:],
      fields: look.fields,
      pending: look.pending,
      expanded: look.expanded,
      origin: look.origin,
      compact: look.compact,
      send: { event in send(.node(viewId, event)) }
    )
  }
}

struct TypingDots: View {
  var body: some View {
    HStack(spacing: 4) {
      ForEach(0..<3, id: \.self) { index in
        Circle().fill(Color.secondary).frame(width: 7, height: 7).opacity(0.3 + Double(index) * 0.25)
      }
    }
    .padding(.vertical, 6)
    .accessibilityLabel("Thinking")
  }
}
