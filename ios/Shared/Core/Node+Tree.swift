import Foundation

extension Node {
  var id: NodeId {
    switch self {
    case let .stack(node): node.id
    case let .text(node): node.id
    case let .markdown(node): node.id
    case let .heading(node): node.id
    case let .chip(node): node.id
    case let .keyValue(node): node.id
    case let .image(node): node.id
    case let .button(node): node.id
    case let .textField(node): node.id
    case let .divider(node): node.id
    case let .spacer(node): node.id
    case let .toolCall(node): node.id
    case let .placeCard(node): node.id
    case let .map(node): node.id
    case let .placeList(node): node.id
    case let .followUps(node): node.id
    case let .chart(node): node.id
    case let .web(node): node.id
    case let .unknown(node): node.id
    }
  }

  var fallback: String {
    switch self {
    case let .stack(node): node.fallback
    case let .text(node): node.fallback
    case let .markdown(node): node.fallback
    case let .heading(node): node.fallback
    case let .chip(node): node.fallback
    case let .keyValue(node): node.fallback
    case let .image(node): node.fallback
    case let .button(node): node.fallback
    case let .textField(node): node.fallback
    case let .divider(node): node.fallback
    case let .spacer(node): node.fallback
    case let .toolCall(node): node.fallback
    case let .placeCard(node): node.fallback
    case let .map(node): node.fallback
    case let .placeList(node): node.fallback
    case let .followUps(node): node.fallback
    case let .chart(node): node.fallback
    case let .web(node): node.fallback
    case let .unknown(node): node.fallback
    }
  }

  var visibleWhen: LocalCondition? {
    switch self {
    case let .stack(node): node.visibleWhen
    case let .text(node): node.visibleWhen
    case let .markdown(node): node.visibleWhen
    case let .heading(node): node.visibleWhen
    case let .chip(node): node.visibleWhen
    case let .keyValue(node): node.visibleWhen
    case let .image(node): node.visibleWhen
    case let .button(node): node.visibleWhen
    case let .textField(node): node.visibleWhen
    case let .divider(node): node.visibleWhen
    case let .spacer(node): node.visibleWhen
    case let .toolCall(node): node.visibleWhen
    case let .placeCard(node): node.visibleWhen
    case let .map(node): node.visibleWhen
    case let .placeList(node): node.visibleWhen
    case let .followUps(node): node.visibleWhen
    case let .chart(node): node.visibleWhen
    case let .web(node): node.visibleWhen
    case let .unknown(node): node.visibleWhen
    }
  }

  var children: [Node] {
    guard case let .stack(stack) = self else { return [] }
    return stack.children
  }

  var descendants: [Node] { [self] + children.flatMap(\.descendants) }

  func isVisible(_ locals: [String: String]) -> Bool {
    guard let condition = visibleWhen else { return true }
    return locals[condition.key] == condition.equals
  }
}

extension StackNode {
  func with(children: [Node]) -> StackNode {
    StackNode(id: id, fallback: fallback, visibleWhen: visibleWhen, axis: axis, spacing: spacing, children: children)
  }
}

extension PocketView {
  var nodes: [Node] { root.descendants }

  var hasUniqueIds: Bool {
    let ids = nodes.map(\.id)
    return Set(ids).count == ids.count
  }

  var imageUrls: [URL] {
    nodes.compactMap { node -> URL? in
      switch node {
      case let .image(image): URL(string: image.url.rawValue)
      case let .placeCard(card): card.place.photoUrl.flatMap { URL(string: $0.rawValue) }
      default: nil
      }
    }
  }
}
