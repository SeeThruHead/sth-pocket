import Foundation

enum PatchRejection: String, Error, Equatable, Codable, Sendable {
  case nodeNotFound
  case childNotFound
  case notAContainer
  case indexOutOfRange
  case invalidNode
  case invalidView
}

enum Patching {
  typealias Applied = Result<Node, PatchRejection>

  static func apply(_ view: PocketView, _ patch: Patch) -> Result<PocketView, PatchRejection> {
    let patched = patch.ops.reduce(Applied.success(view.root)) { root, op in root.flatMap(applying(op)) }

    return patched.flatMap { root in
      let candidate = PocketView(schemaVersion: view.schemaVersion, root: root)
      return candidate.hasUniqueIds ? .success(candidate) : .failure(.invalidView)
    }
  }

  private static func applying(_ op: PatchOp) -> (Node) -> Applied {
    { root in
      switch op {
      case let .replaceNode(replace): rewrite(root, at: replace.id) { _ in .success(replace.node) }
      case let .insertChild(insert): rewrite(root, at: insert.parent, inserting(insert))
      case let .removeChild(remove): rewrite(root, at: remove.parent, removing(remove))
      case let .setProp(set): rewrite(root, at: set.id) { node in props(of: node, set.id) { $0.merging([set.prop.rawValue: set.value]) { $1 } } }
      case let .removeProp(remove): rewrite(root, at: remove.id) { node in props(of: node, remove.id) { $0.filter { $0.key != remove.prop.rawValue } } }
      case .unknown: .success(root)
      }
    }
  }

  private static func rewrite(_ root: Node, at id: NodeId, _ change: @escaping (Node) -> Applied) -> Applied {
    rewritten(root, at: id, change) ?? .failure(.nodeNotFound)
  }

  private static func rewritten(_ node: Node, at id: NodeId, _ change: @escaping (Node) -> Applied) -> Applied? {
    if node.id == id { return change(node) }
    guard case let .stack(stack) = node else { return nil }

    let found = stack.children.indices.lazy
      .compactMap { index in rewritten(stack.children[index], at: id, change).map { (index, $0) } }
      .first

    return found.map { index, applied in
      applied.map { replaced in
        .stack(stack.with(children: stack.children.enumerated().map { $0.offset == index ? replaced : $0.element }))
      }
    }
  }

  private static func inserting(_ op: InsertChildOp) -> (Node) -> Applied {
    { parent in
      guard case let .stack(stack) = parent else { return .failure(.notAContainer) }
      guard op.index >= 0, op.index <= stack.children.count else { return .failure(.indexOutOfRange) }

      return .success(.stack(stack.with(children: Array(stack.children[..<op.index]) + [op.node] + Array(stack.children[op.index...]))))
    }
  }

  private static func removing(_ op: RemoveChildOp) -> (Node) -> Applied {
    { parent in
      guard case let .stack(stack) = parent else { return .failure(.notAContainer) }
      guard let index = stack.children.firstIndex(where: { $0.id == op.id }) else { return .failure(.childNotFound) }

      return .success(.stack(stack.with(children: stack.children.enumerated().filter { $0.offset != index }.map(\.element))))
    }
  }

  private static func props(of node: Node, _ id: NodeId, _ change: ([String: JSONValue]) -> [String: JSONValue]) -> Applied {
    guard case let .object(fields)? = try? JSONCoding.value(of: node) else { return .failure(.invalidNode) }
    guard let changed = try? JSONCoding.decode(Node.self, from: .object(change(fields))) else { return .failure(.invalidNode) }
    guard case .unknown = changed else { return .success(changed) }

    return .failure(.invalidNode)
  }
}

enum JSONCoding {
  static let encoder: JSONEncoder = {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    return encoder
  }()

  static func value<Value: Encodable>(of value: Value) throws -> JSONValue {
    try JSONDecoder().decode(JSONValue.self, from: encoder.encode(value))
  }

  static func decode<Value: Decodable>(_ type: Value.Type, from value: JSONValue) throws -> Value {
    try JSONDecoder().decode(type, from: encoder.encode(value))
  }
}
