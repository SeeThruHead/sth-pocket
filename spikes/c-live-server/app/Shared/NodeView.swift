import SwiftUI

struct Overlay: Equatable {
  var drafts: [String: String] = [:]
  var pendingNodes: Set<String> = []
}

struct Interaction {
  let tap: (String) -> Void
  let input: (String, String) -> Void
}

struct NodeView: View {
  let tree: Tree
  let id: String
  let overlay: Overlay
  let base: URL?
  let interaction: Interaction

  var body: some View {
    if let node = tree.node(id) {
      content(node)
    }
  }

  private func child(_ id: String) -> NodeView {
    NodeView(tree: tree, id: id, overlay: overlay, base: base, interaction: interaction)
  }

  private func text(_ node: FlatNode) -> String { node.props["text"]?.string ?? "" }

  @ViewBuilder
  private func content(_ node: FlatNode) -> some View {
    switch node.type {
    case "stack", "root":
      if node.props["axis"]?.string == "horizontal" {
        HStack(spacing: 10) { ForEach(node.childIds, id: \.self) { child($0) } }
      } else {
        VStack(alignment: .leading, spacing: 14) { ForEach(node.childIds, id: \.self) { child($0) } }
      }
    case "text":
      Text(text(node)).font(Self.font(node.props["style"]?.string)).frame(maxWidth: .infinity, alignment: .leading)
    case "markdown":
      Text(Markdown.rendered(text(node))).font(.body)
    case "chip":
      Text(text(node))
        .font(.caption.weight(.semibold))
        .padding(.horizontal, 10).padding(.vertical, 4)
        .background(Self.tone(node.props["tone"]?.string).opacity(0.22), in: Capsule())
        .foregroundStyle(Self.tone(node.props["tone"]?.string))
    case "keyvalue":
      Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 6) {
        ForEach(Array((node.props["items"]?.array ?? []).enumerated()), id: \.offset) { _, item in
          GridRow {
            Text(item.object?["key"]?.string ?? "").foregroundStyle(.secondary)
            Text(item.object?["value"]?.string ?? "").monospacedDigit()
          }
        }
      }
      .font(.callout)
    case "image":
      AsyncImage(url: Self.resolve(node.props["src"]?.string, base)) { image in
        image.resizable().scaledToFit()
      } placeholder: {
        Color.secondary.opacity(0.15)
      }
      .aspectRatio(node.props["aspect"]?.number ?? 1.5, contentMode: .fit)
      .clipShape(RoundedRectangle(cornerRadius: 10))
    case "button":
      button(node)
    case "field":
      TextField(
        node.props["placeholder"]?.string ?? "",
        text: Binding(
          get: { overlay.drafts[node.id] ?? node.props["value"]?.string ?? "" },
          set: { interaction.input(node.id, $0) }
        )
      )
      .textFieldStyle(.roundedBorder)
      .accessibilityIdentifier(node.id)
    default:
      Text("unsupported: \(node.type)").font(.caption).foregroundStyle(.red)
    }
  }

  @ViewBuilder
  private func button(_ node: FlatNode) -> some View {
    let pending = overlay.pendingNodes.contains(node.id)
    let label = pending ? node.props["pendingLabel"]?.string ?? text(node) : text(node)
    let action = { interaction.tap(node.id) }
    if node.props["role"]?.string == "primary" {
      Button(label, action: action).buttonStyle(.borderedProminent).disabled(pending || !node.events.contains("tap"))
        .accessibilityIdentifier(node.id)
    } else {
      Button(label, action: action).buttonStyle(.bordered).disabled(pending || !node.events.contains("tap"))
        .accessibilityIdentifier(node.id)
    }
  }

  private static func font(_ style: String?) -> Font {
    switch style {
    case "headline": .headline
    case "title": .title3.weight(.semibold)
    case "caption": .caption
    default: .body
    }
  }

  private static func tone(_ name: String?) -> Color {
    switch name {
    case "amber": .orange
    case "green": .green
    case "red": .red
    case "purple": .purple
    case "teal": .teal
    default: .gray
    }
  }

  private static func resolve(_ src: String?, _ base: URL?) -> URL? {
    guard let src else { return nil }
    return URL(string: src, relativeTo: base)?.absoluteURL
  }
}
