import SwiftUI
import WebKit

struct TreeContext {
  let local: [String: String]
  let fields: [String: String]
  let compact: Bool
  let onAction: (Action) -> Void
  let onField: (String, String) -> Void
  var origin: Coordinate? = nil
  var openDirections: (Coordinate) -> Void = { _ in }
}

struct NodeView: View {
  let node: Node
  let context: TreeContext

  var body: some View {
    if isVisible {
      content
    }
  }

  private var isVisible: Bool {
    guard let condition = node.visibleWhen else { return true }

    return context.local[condition.key] == condition.equals
  }

  @ViewBuilder private var content: some View {
    switch node.kind {
    case let .stack(axis, spacing, children):
      StackView(axis: axis, spacing: spacing, children: children, context: context)
    case let .text(text, style, tint):
      Text(text).font(style.font).foregroundStyle(tint?.color ?? .primary)
    case let .markdown(markdown):
      Text((try? AttributedString(markdown: markdown, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace))) ?? AttributedString(markdown))
        .font(.body)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
    case let .chip(label, tint):
      Text(label)
        .font(.caption.weight(.semibold))
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(tint.color.opacity(0.18), in: Capsule())
        .foregroundStyle(tint.color)
    case let .keyvalue(rows):
      KeyValueView(rows: rows)
    case let .image(url, alt, height):
      AsyncImage(url: URL(string: url)) { image in
        image.resizable().scaledToFit()
      } placeholder: {
        RoundedRectangle(cornerRadius: 8).fill(.quaternary)
      }
      .frame(maxWidth: .infinity)
      .frame(height: height)
      .clipShape(RoundedRectangle(cornerRadius: 8))
      .accessibilityLabel(alt)
    case let .button(label, role, action):
      ActionButton(label: label, role: role, action: action, context: context)
    case let .textfield(id, placeholder, submitLabel, action):
      if context.compact {
        EmptyView()
      } else {
        FieldView(id: id, placeholder: placeholder, submitLabel: submitLabel, action: action, context: context)
      }
    case .spacer:
      Spacer(minLength: 0)
    case .divider:
      Divider()
    case let .web(html, height):
      WebIsland(html: html).frame(height: height)
    case let .placeCard(place, category, address, hours):
      PlaceCardView(place: place, category: category, address: address, hours: hours, context: context)
    case let .map(height, pins):
      PinsMap(pins: pins, origin: context.origin, context: context).frame(height: height).clipShape(RoundedRectangle(cornerRadius: 12))
    case let .placeList(places):
      PlaceListView(places: places, context: context)
    case let .followUps(items):
      FollowUpsView(items: items, context: context)
    case let .unknown(tag):
      Text("Needs a newer app: \(tag)").font(.caption).foregroundStyle(.secondary)
    }
  }
}

private struct StackView: View {
  let axis: Axis
  let spacing: Double
  let children: [Node]
  let context: TreeContext

  var body: some View {
    switch axis {
    case .vertical:
      VStack(alignment: .leading, spacing: spacing) { rows }
    case .horizontal:
      HStack(alignment: .center, spacing: spacing) { rows }
    }
  }

  private var rows: some View {
    ForEach(Array(children.enumerated()), id: \.offset) { _, child in
      NodeView(node: child, context: context)
    }
  }
}

private struct KeyValueView: View {
  let rows: [KeyValueRow]

  var body: some View {
    VStack(spacing: 6) {
      ForEach(rows, id: \.key) { row in
        HStack {
          Text(row.key).foregroundStyle(.secondary)
          Spacer()
          Text(row.value).monospacedDigit()
        }
        .font(.subheadline)
      }
    }
    .padding(12)
    .background(.quaternary.opacity(0.5), in: RoundedRectangle(cornerRadius: 10))
  }
}

private struct ActionButton: View {
  let label: String
  let role: ButtonRole
  let action: Action
  let context: TreeContext

  var body: some View {
    switch role {
    case .primary:
      Button(label) { context.onAction(action) }.buttonStyle(.borderedProminent)
    case .secondary:
      Button(label) { context.onAction(action) }.buttonStyle(.bordered)
    case .destructive:
      Button(label, role: .destructive) { context.onAction(action) }.buttonStyle(.bordered)
    }
  }
}

private struct FieldView: View {
  let id: String
  let placeholder: String
  let submitLabel: String
  let action: Action
  let context: TreeContext

  var body: some View {
    HStack {
      TextField(placeholder, text: Binding(get: { context.fields[id] ?? "" }, set: { context.onField(id, $0) }))
        .textFieldStyle(.roundedBorder)
        .onSubmit { context.onAction(action) }
      Button(submitLabel) { context.onAction(action) }
        .buttonStyle(.bordered)
        .disabled((context.fields[id] ?? "").isEmpty)
    }
  }
}

struct WebIsland: UIViewRepresentable {
  let html: String

  func makeUIView(context: Context) -> WKWebView {
    let view = WKWebView(frame: .zero)
    view.isOpaque = false
    view.scrollView.isScrollEnabled = false
    view.loadHTMLString(Self.page(html), baseURL: nil)

    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {
    view.loadHTMLString(Self.page(html), baseURL: nil)
  }

  private static func page(_ body: String) -> String {
    "<html><head><meta name=viewport content='width=device-width,initial-scale=1'></head><body style='margin:0;background:transparent'>\(body)</body></html>"
  }
}

extension TextStyle {
  var font: Font {
    switch self {
    case .title: .title2.weight(.semibold)
    case .headline: .headline
    case .body: .body
    case .caption: .caption
    }
  }
}

extension Tint {
  var color: Color {
    switch self {
    case .amber: .orange
    case .green: .green
    case .red: .red
    case .blue: .blue
    case .gray: .gray
    }
  }
}
