import Foundation

enum JSONValue: Codable, Equatable, Sendable {
  case string(String)
  case number(Double)
  case bool(Bool)
  case array([JSONValue])
  case object([String: JSONValue])
  case null

  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    if container.decodeNil() { self = .null }
    else if let value = try? container.decode(Bool.self) { self = .bool(value) }
    else if let value = try? container.decode(Double.self) { self = .number(value) }
    else if let value = try? container.decode(String.self) { self = .string(value) }
    else if let value = try? container.decode([JSONValue].self) { self = .array(value) }
    else { self = .object(try container.decode([String: JSONValue].self)) }
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
    case let .string(value): try container.encode(value)
    case let .number(value): try container.encode(value)
    case let .bool(value): try container.encode(value)
    case let .array(value): try container.encode(value)
    case let .object(value): try container.encode(value)
    case .null: try container.encodeNil()
    }
  }

  var string: String? { if case let .string(value) = self { value } else { nil } }
  var number: Double? { if case let .number(value) = self { value } else { nil } }
  var array: [JSONValue]? { if case let .array(value) = self { value } else { nil } }
  var object: [String: JSONValue]? { if case let .object(value) = self { value } else { nil } }
}

struct UiNode: Codable, Equatable, Sendable {
  let id: String
  let type: String
  let props: [String: JSONValue]
  let events: [String]
  let children: [UiNode]
}

enum PlacedChild: Decodable, Equatable, Sendable {
  case ref(String)
  case node(UiNode)

  private enum Keys: String, CodingKey { case ref }

  init(from decoder: Decoder) throws {
    let keyed = try decoder.container(keyedBy: Keys.self)
    if let ref = try keyed.decodeIfPresent(String.self, forKey: .ref) { self = .ref(ref) }
    else { self = .node(try UiNode(from: decoder)) }
  }
}

enum Op: Decodable, Equatable, Sendable {
  case set(id: String, props: [String: JSONValue], events: [String])
  case place(id: String, children: [PlacedChild])
  case root(UiNode)

  private enum Keys: String, CodingKey { case _tag, id, props, events, children, root }

  init(from decoder: Decoder) throws {
    let keyed = try decoder.container(keyedBy: Keys.self)
    switch try keyed.decode(String.self, forKey: ._tag) {
    case "Set":
      self = .set(
        id: try keyed.decode(String.self, forKey: .id),
        props: try keyed.decode([String: JSONValue].self, forKey: .props),
        events: try keyed.decode([String].self, forKey: .events)
      )
    case "Place":
      self = .place(id: try keyed.decode(String.self, forKey: .id), children: try keyed.decode([PlacedChild].self, forKey: .children))
    default:
      self = .root(try keyed.decode(UiNode.self, forKey: .root))
    }
  }
}

enum Frame: Decodable, Equatable, Sendable {
  case tree(rev: Int, root: UiNode)
  case patch(rev: Int, causes: [String], ops: [Op])

  private enum Keys: String, CodingKey { case _tag, rev, root, causes, ops }

  init(from decoder: Decoder) throws {
    let keyed = try decoder.container(keyedBy: Keys.self)
    let rev = try keyed.decode(Int.self, forKey: .rev)
    if try keyed.decode(String.self, forKey: ._tag) == "Tree" {
      self = .tree(rev: rev, root: try keyed.decode(UiNode.self, forKey: .root))
    } else {
      self = .patch(rev: rev, causes: try keyed.decode([String].self, forKey: .causes), ops: try keyed.decode([Op].self, forKey: .ops))
    }
  }

  var rev: Int {
    switch self {
    case let .tree(rev, _): rev
    case let .patch(rev, _, _): rev
    }
  }
}

struct FlatNode: Equatable, Sendable {
  let id: String
  let type: String
  let props: [String: JSONValue]
  let events: [String]
  let childIds: [String]
}

struct Tree: Equatable, Sendable {
  let rootId: String
  let rev: Int
  let nodes: [String: FlatNode]

  static func of(_ root: UiNode, rev: Int) -> Tree {
    Tree(rootId: root.id, rev: rev, nodes: flatten(root))
  }

  static func flatten(_ node: UiNode) -> [String: FlatNode] {
    let own = FlatNode(id: node.id, type: node.type, props: node.props, events: node.events, childIds: node.children.map(\.id))
    return node.children.map(flatten).reduce([node.id: own]) { $0.merging($1) { _, new in new } }
  }

  func node(_ id: String) -> FlatNode? { nodes[id] }

  func applying(_ op: Op) -> Tree {
    switch op {
    case let .root(root):
      return Tree.of(root, rev: rev)
    case let .set(id, props, events):
      guard let before = nodes[id] else { return self }
      let after = FlatNode(id: id, type: before.type, props: props, events: events, childIds: before.childIds)
      return Tree(rootId: rootId, rev: rev, nodes: nodes.merging([id: after]) { _, new in new })
    case let .place(id, children):
      guard let before = nodes[id] else { return self }
      let added = children.compactMap { child -> [String: FlatNode]? in
        if case let .node(node) = child { Tree.flatten(node) } else { nil }
      }.reduce([String: FlatNode]()) { $0.merging($1) { _, new in new } }
      let ids = children.map { child in
        switch child {
        case let .ref(ref): ref
        case let .node(node): node.id
        }
      }
      let after = FlatNode(id: id, type: before.type, props: before.props, events: before.events, childIds: ids)
      return Tree(rootId: rootId, rev: rev, nodes: nodes.merging(added) { _, new in new }.merging([id: after]) { _, new in new })
    }
  }

  func applying(_ frame: Frame) -> Tree? {
    switch frame {
    case let .tree(rev, root):
      return Tree.of(root, rev: rev)
    case let .patch(next, _, ops):
      guard next == rev + 1 else { return nil }
      let patched = ops.reduce(self) { $0.applying($1) }
      return Tree(rootId: patched.rootId, rev: next, nodes: patched.reachable())
    }
  }

  private func reachable() -> [String: FlatNode] {
    func collect(_ id: String) -> [String: FlatNode] {
      guard let node = nodes[id] else { return [:] }
      return node.childIds.map(collect).reduce([id: node]) { $0.merging($1) { _, new in new } }
    }
    return collect(rootId)
  }
}

enum Markdown {
  static func rendered(_ text: String) -> AttributedString {
    (try? AttributedString(
      markdown: text,
      options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace, failurePolicy: .returnPartiallyParsedIfPossible)
    )) ?? AttributedString(text)
  }
}
