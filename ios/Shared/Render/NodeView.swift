import SwiftUI

enum NodeEvent {
  case action(NodeId, Action, input: String?)
  case field(NodeId, String)
  case directions(Coordinate)
  case toggle(ToolCallId)
}

struct RenderContext {
  let locals: [String: String]
  let fields: [NodeId: String]
  let pending: Set<NodeId>
  let expanded: Set<ToolCallId>
  let origin: Coordinate?
  let compact: Bool
  let send: (NodeEvent) -> Void
}

struct NodeView: View {
  let node: Node
  let context: RenderContext

  var body: some View {
    if node.isVisible(context.locals) {
      content
    }
  }

  @ViewBuilder private var content: some View {
    switch node {
    case let .stack(stack):
      StackView(stack: stack, context: context)
    case let .text(text):
      Text(text.text)
        .font(text.style.font)
        .foregroundStyle(text.tone.map(\.color) ?? .primary)
        .fixedSize(horizontal: false, vertical: true)
    case let .markdown(markdown):
      MarkdownText(markdown: markdown.markdown)
    case let .heading(heading):
      Text(heading.text).font(heading.level.font).fixedSize(horizontal: false, vertical: true)
    case let .chip(chip):
      ChipView(chip: chip, context: context)
    case let .keyValue(keyValue):
      KeyValueView(rows: keyValue.rows)
    case let .image(image):
      RemoteImage(url: image.url, aspectRatio: image.aspectRatio).accessibilityLabel(image.alt)
    case let .button(button):
      ActionButton(button: button, pending: context.pending.contains(button.id)) {
        context.send(.action(button.id, button.action, input: nil))
      }
    case let .textField(field):
      if !context.compact {
        FieldView(field: field, context: context)
      }
    case .divider:
      Divider()
    case let .spacer(spacer):
      Spacer(minLength: spacer.size ?? 8).frame(height: spacer.size ?? 8)
    case let .toolCall(call):
      ToolCallCard(
        call: call.call,
        expanded: context.expanded.contains(call.call.id),
        pending: context.pending.contains(call.id) || context.pending.contains(Intents.toolCallNode(call.call.id)),
        onToggle: { context.send(.toggle(call.call.id)) },
        onDecide: { approve in context.send(.action(call.id, Self.decision(call.call.id, approve), input: nil)) }
      )
    case let .placeCard(card):
      PlaceCardView(card: card, context: context)
    case let .map(map):
      PinsMap(pins: map.pins, origin: context.origin, context: context, nodeId: map.id)
        .frame(height: map.height ?? 200)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    case let .placeList(list):
      PlaceListView(places: list.places, context: context, nodeId: list.id)
    case let .followUps(followUps):
      FollowUpsView(items: followUps.items, compact: context.compact) { item in
        context.send(.action(followUps.id, .sendTurn(SendTurnAction(text: item)), input: nil))
      }
    case let .chart(chart):
      ChartView(chart: chart)
    case let .web(web):
      if context.compact {
        FallbackText(text: web.fallback)
      } else {
        WebIsland(source: web.source).frame(height: web.height).clipShape(RoundedRectangle(cornerRadius: 10))
      }
    case let .unknown(unknown):
      FallbackText(text: unknown.fallback)
    }
  }

  private static func decision(_ call: ToolCallId, _ approve: Bool) -> Action {
    approve ? .approve(ApproveAction(toolCallId: call)) : .deny(DenyAction(toolCallId: call, reason: nil))
  }
}

private struct StackView: View {
  let stack: StackNode
  let context: RenderContext

  var body: some View {
    switch stack.axis {
    case .horizontal:
      HStack(alignment: .center, spacing: stack.spacing) { children }
    case .vertical, .unknown:
      VStack(alignment: .leading, spacing: stack.spacing) { children }
    }
  }

  private var children: some View {
    ForEach(stack.children, id: \.id) { child in
      NodeView(node: child, context: context)
    }
  }
}

struct FallbackText: View {
  let text: String

  var body: some View {
    Text(text).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
  }
}

struct MarkdownText: View {
  let markdown: String

  var body: some View {
    Text(Self.attributed(markdown))
      .font(.body)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .textSelection(.enabled)
  }

  static func attributed(_ markdown: String) -> AttributedString {
    let options = AttributedString.MarkdownParsingOptions(interpretedSyntax: .inlineOnlyPreservingWhitespace)
    return (try? AttributedString(markdown: markdown, options: options)) ?? AttributedString(markdown)
  }
}

private struct ChipView: View {
  let chip: ChipNode
  let context: RenderContext

  var body: some View {
    if let action = chip.action {
      Button { context.send(.action(chip.id, action, input: nil)) } label: { label }.buttonStyle(.plain)
    } else {
      label
    }
  }

  private var label: some View {
    Text(chip.label)
      .font(.caption.weight(.semibold))
      .padding(.horizontal, 10)
      .padding(.vertical, 4)
      .background(chip.tone.color.opacity(0.16), in: Capsule())
      .foregroundStyle(chip.tone.color)
  }
}

private struct KeyValueView: View {
  let rows: [KeyValueRow]

  var body: some View {
    VStack(spacing: 6) {
      ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
        HStack(alignment: .firstTextBaseline) {
          Text(row.key).foregroundStyle(.secondary)
          Spacer(minLength: 12)
          Text(row.value).monospacedDigit().multilineTextAlignment(.trailing)
        }
        .font(.subheadline)
      }
    }
    .padding(12)
    .background(Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
  }
}

struct RemoteImage: View {
  let url: Url
  let aspectRatio: Double?

  var body: some View {
    AsyncImage(url: URL(string: url.rawValue)) { image in
      image.resizable().scaledToFill()
    } placeholder: {
      Rectangle().fill(Color.secondary.opacity(0.12))
    }
    .frame(maxWidth: .infinity)
    .aspectRatio(aspectRatio ?? 1.6, contentMode: .fit)
    .clipShape(RoundedRectangle(cornerRadius: 10))
  }
}

private struct ActionButton: View {
  let button: ButtonNode
  let pending: Bool
  let tap: () -> Void

  var body: some View {
    styled
      .disabled(pending)
      .accessibilityIdentifier("node-\(button.id.rawValue)")
  }

  private var label: some View {
    HStack(spacing: 6) {
      if pending { ProgressView().controlSize(.mini) }
      Text(pending ? "Sending…" : button.label)
    }
  }

  @ViewBuilder private var styled: some View {
    switch button.role {
    case .primary:
      Button(action: tap) { label }.buttonStyle(.borderedProminent)
    case .destructive:
      Button(role: .destructive, action: tap) { label }.buttonStyle(.bordered)
    case .secondary, .unknown:
      Button(action: tap) { label }.buttonStyle(.bordered)
    }
  }
}

private struct FieldView: View {
  let field: TextFieldNode
  let context: RenderContext

  private var text: String { context.fields[field.id] ?? "" }

  var body: some View {
    HStack(alignment: .bottom) {
      TextField(field.placeholder, text: Binding(get: { text }, set: { context.send(.field(field.id, $0)) }), axis: field.multiline ? .vertical : .horizontal)
        .textFieldStyle(.roundedBorder)
        .onSubmit(submit)
        .accessibilityIdentifier("field-\(field.id.rawValue)")
      Button(context.pending.contains(field.id) ? "Sending…" : field.submitLabel, action: submit)
        .buttonStyle(.bordered)
        .disabled(text.isEmpty || context.pending.contains(field.id))
        .accessibilityIdentifier("submit-\(field.id.rawValue)")
    }
  }

  private func submit() {
    guard !text.isEmpty else { return }
    context.send(.action(field.id, field.action, input: text))
  }
}

struct FollowUpsView: View {
  let items: [String]
  let compact: Bool
  let tap: (String) -> Void

  var body: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 8) {
        ForEach(items, id: \.self) { item in
          Button(item) { tap(item) }
            .buttonStyle(.bordered)
            .buttonBorderShape(.capsule)
            .font(.subheadline)
            .accessibilityIdentifier("followUp-\(item)")
        }
      }
    }
    .scrollDisabled(compact)
  }
}

extension TextStyle {
  var font: Font {
    switch self {
    case .callout: .callout
    case .caption: .caption
    case .footnote: .footnote
    case .body, .unknown: .body
    }
  }
}

extension HeadingLevel {
  var font: Font {
    switch self {
    case .title: .title2.weight(.semibold)
    case .headline: .headline
    case .subheadline, .unknown: .subheadline.weight(.semibold)
    }
  }
}

extension Tone {
  var color: Color {
    switch self {
    case .info: .blue
    case .success: .green
    case .warning: .orange
    case .danger: .red
    case .neutral, .unknown: .secondary
    }
  }
}
