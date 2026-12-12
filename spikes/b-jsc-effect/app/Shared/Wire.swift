import Foundation

enum JSONValue: Codable, Hashable, Sendable {
    case string(String)
    case number(Double)
    case bool(Bool)
    case array([JSONValue])
    case object([String: JSONValue])
    case null

    init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        if container.decodeNil() { self = .null; return }
        if let value = try? container.decode(Bool.self) { self = .bool(value); return }
        if let value = try? container.decode(Double.self) { self = .number(value); return }
        if let value = try? container.decode(String.self) { self = .string(value); return }
        if let value = try? container.decode([JSONValue].self) { self = .array(value); return }
        self = .object(try container.decode([String: JSONValue].self))
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .number(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .array(let value): try container.encode(value)
        case .object(let value): try container.encode(value)
        case .null: try container.encodeNil()
        }
    }

    var string: String? { if case .string(let value) = self { value } else { nil } }
    var number: Double? { if case .number(let value) = self { value } else { nil } }
    var bool: Bool? { if case .bool(let value) = self { value } else { nil } }
    var array: [JSONValue]? { if case .array(let value) = self { value } else { nil } }
    subscript(key: String) -> JSONValue? { if case .object(let value) = self { value[key] } else { nil } }
}

struct WireNode: Codable, Hashable, Identifiable, Sendable {
    let id: Int
    let tag: String
    let props: [String: JSONValue]
    let text: String?
    let children: [WireNode]?

    func string(_ key: String) -> String? { props[key]?.string }
    func number(_ key: String) -> Double? { props[key]?.number }

    func first(where matches: (WireNode) -> Bool) -> WireNode? {
        if matches(self) { return self }
        return (children ?? []).reduce(nil) { found, child in found ?? child.first(where: matches) }
    }

    var count: Int { 1 + (children ?? []).map(\.count).reduce(0, +) }
}

struct WireFrame: Codable, Sendable {
    let version: String
    let tree: WireNode
}
