import SwiftUI

struct ToolCallCard: View {
  let call: ToolCall
  let expanded: Bool
  let pending: Bool
  let onToggle: () -> Void
  let onDecide: (Bool) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Button(action: onToggle) { header }
        .buttonStyle(.plain)
        .disabled(call.detail == nil)
        .accessibilityIdentifier("toolCall-\(call.id.rawValue)")
      if expanded, let detail = call.detail {
        Text(detail)
          .font(.caption.monospaced())
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(8)
          .background(Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
          .textSelection(.enabled)
      }
      if call.status == .needsApproval {
        decision
      }
    }
    .padding(10)
    .background(call.status.tint.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
  }

  private var header: some View {
    HStack(alignment: .top, spacing: 10) {
      StatusIcon(status: call.status)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 6) {
          Text(call.name).font(.footnote.monospaced().weight(.semibold))
          Text(call.status.label).font(.caption2.weight(.semibold)).foregroundStyle(call.status.tint)
        }
        Text(call.summary).font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
      }
      Spacer(minLength: 0)
      if call.detail != nil {
        Image(systemName: "chevron.right")
          .font(.caption.weight(.semibold))
          .foregroundStyle(.tertiary)
          .rotationEffect(.degrees(expanded ? 90 : 0))
      }
    }
    .contentShape(Rectangle())
  }

  private var decision: some View {
    HStack(spacing: 10) {
      Button { onDecide(true) } label: { Text(pending ? "Sending…" : "Approve").frame(maxWidth: .infinity) }
        .buttonStyle(.borderedProminent)
        .accessibilityIdentifier("approve-\(call.id.rawValue)")
      Button(role: .destructive) { onDecide(false) } label: { Text("Deny").frame(maxWidth: .infinity) }
        .buttonStyle(.bordered)
        .accessibilityIdentifier("deny-\(call.id.rawValue)")
    }
    .disabled(pending)
  }
}

private struct StatusIcon: View {
  let status: ToolCallStatus

  var body: some View {
    switch status {
    case .running:
      ProgressView().controlSize(.small).frame(width: 20, height: 20)
    default:
      Image(systemName: status.symbol).foregroundStyle(status.tint).frame(width: 20, height: 20)
    }
  }
}

extension ToolCallStatus {
  var label: String {
    switch self {
    case .running: "running"
    case .done: "done"
    case .failed: "failed"
    case .needsApproval: "needs approval"
    case let .unknown(raw): raw
    }
  }

  var symbol: String {
    switch self {
    case .running: "gearshape"
    case .done: "checkmark.circle.fill"
    case .failed: "xmark.octagon.fill"
    case .needsApproval: "hand.raised.fill"
    case .unknown: "questionmark.circle"
    }
  }

  var tint: Color {
    switch self {
    case .running: .blue
    case .done: .green
    case .failed: .red
    case .needsApproval: .orange
    case .unknown: .secondary
    }
  }
}
