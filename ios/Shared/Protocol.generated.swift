// Generated from packages/protocol by `bun run gen:swift`. Do not edit.

import Foundation

enum PocketProtocol {
  static let schemaVersion = 1
  static let activitySchemaVersion = 1
}

struct PocketView: Hashable, Sendable {
  let schemaVersion: Int
  let root: Node
}

extension PocketView: Codable {
  private enum CodingKeys: String, CodingKey {
    case schemaVersion
    case root
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    schemaVersion = try container.decode(Int.self, forKey: .schemaVersion)
    root = try container.decode(Node.self, forKey: .root)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(schemaVersion, forKey: .schemaVersion)
    try container.encode(root, forKey: .root)
  }
}

indirect enum Node: Hashable, Sendable {
  case stack(StackNode)
  case text(TextNode)
  case markdown(MarkdownNode)
  case heading(HeadingNode)
  case chip(ChipNode)
  case keyValue(KeyValueNode)
  case image(ImageNode)
  case button(ButtonNode)
  case textField(TextFieldNode)
  case divider(DividerNode)
  case spacer(SpacerNode)
  case toolCall(ToolCallNode)
  case placeCard(PlaceCardNode)
  case map(MapNode)
  case placeList(PlaceListNode)
  case followUps(FollowUpsNode)
  case chart(ChartNode)
  case web(WebNode)
  case unknown(UnknownNode)
}

extension Node: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case StackNode.tag: self = .stack(try StackNode(from: decoder))
      case TextNode.tag: self = .text(try TextNode(from: decoder))
      case MarkdownNode.tag: self = .markdown(try MarkdownNode(from: decoder))
      case HeadingNode.tag: self = .heading(try HeadingNode(from: decoder))
      case ChipNode.tag: self = .chip(try ChipNode(from: decoder))
      case KeyValueNode.tag: self = .keyValue(try KeyValueNode(from: decoder))
      case ImageNode.tag: self = .image(try ImageNode(from: decoder))
      case ButtonNode.tag: self = .button(try ButtonNode(from: decoder))
      case TextFieldNode.tag: self = .textField(try TextFieldNode(from: decoder))
      case DividerNode.tag: self = .divider(try DividerNode(from: decoder))
      case SpacerNode.tag: self = .spacer(try SpacerNode(from: decoder))
      case ToolCallNode.tag: self = .toolCall(try ToolCallNode(from: decoder))
      case PlaceCardNode.tag: self = .placeCard(try PlaceCardNode(from: decoder))
      case MapNode.tag: self = .map(try MapNode(from: decoder))
      case PlaceListNode.tag: self = .placeList(try PlaceListNode(from: decoder))
      case FollowUpsNode.tag: self = .followUps(try FollowUpsNode(from: decoder))
      case ChartNode.tag: self = .chart(try ChartNode(from: decoder))
      case WebNode.tag: self = .web(try WebNode(from: decoder))
      default: self = .unknown(try UnknownNode(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .stack(value): try value.encode(to: encoder)
      case let .text(value): try value.encode(to: encoder)
      case let .markdown(value): try value.encode(to: encoder)
      case let .heading(value): try value.encode(to: encoder)
      case let .chip(value): try value.encode(to: encoder)
      case let .keyValue(value): try value.encode(to: encoder)
      case let .image(value): try value.encode(to: encoder)
      case let .button(value): try value.encode(to: encoder)
      case let .textField(value): try value.encode(to: encoder)
      case let .divider(value): try value.encode(to: encoder)
      case let .spacer(value): try value.encode(to: encoder)
      case let .toolCall(value): try value.encode(to: encoder)
      case let .placeCard(value): try value.encode(to: encoder)
      case let .map(value): try value.encode(to: encoder)
      case let .placeList(value): try value.encode(to: encoder)
      case let .followUps(value): try value.encode(to: encoder)
      case let .chart(value): try value.encode(to: encoder)
      case let .web(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownNode: Hashable, Sendable {
  let tag: String
  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
}

extension UnknownNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
  }
}

struct StackNode: Hashable, Sendable {
  static let tag = "stack"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let axis: Axis
  let spacing: Double
  let children: [Node]
}

extension StackNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case axis
    case spacing
    case children
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    axis = try container.decode(Axis.self, forKey: .axis)
    spacing = try container.decode(Double.self, forKey: .spacing)
    children = try container.decode([Node].self, forKey: .children)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(axis, forKey: .axis)
    try container.encode(spacing, forKey: .spacing)
    try container.encode(children, forKey: .children)
  }
}

struct NodeId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct LocalCondition: Hashable, Sendable {
  let key: String
  let equals: String
}

extension LocalCondition: Codable {
  private enum CodingKeys: String, CodingKey {
    case key
    case equals
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    key = try container.decode(String.self, forKey: .key)
    equals = try container.decode(String.self, forKey: .equals)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(key, forKey: .key)
    try container.encode(equals, forKey: .equals)
  }
}

enum Axis: Hashable, Sendable {
  case vertical
  case horizontal
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "vertical": self = .vertical
      case "horizontal": self = .horizontal
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .vertical: return "vertical"
      case .horizontal: return "horizontal"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension Axis: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct TextNode: Hashable, Sendable {
  static let tag = "text"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let text: String
  let style: TextStyle
  let tone: Tone?
}

extension TextNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case text
    case style
    case tone
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    text = try container.decode(String.self, forKey: .text)
    style = try container.decode(TextStyle.self, forKey: .style)
    tone = try container.decodeIfPresent(Tone.self, forKey: .tone)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(text, forKey: .text)
    try container.encode(style, forKey: .style)
    try container.encodeIfPresent(tone, forKey: .tone)
  }
}

enum TextStyle: Hashable, Sendable {
  case body
  case callout
  case caption
  case footnote
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "body": self = .body
      case "callout": self = .callout
      case "caption": self = .caption
      case "footnote": self = .footnote
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .body: return "body"
      case .callout: return "callout"
      case .caption: return "caption"
      case .footnote: return "footnote"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension TextStyle: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

enum Tone: Hashable, Sendable {
  case neutral
  case info
  case success
  case warning
  case danger
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "neutral": self = .neutral
      case "info": self = .info
      case "success": self = .success
      case "warning": self = .warning
      case "danger": self = .danger
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .neutral: return "neutral"
      case .info: return "info"
      case .success: return "success"
      case .warning: return "warning"
      case .danger: return "danger"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension Tone: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct MarkdownNode: Hashable, Sendable {
  static let tag = "markdown"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let markdown: String
}

extension MarkdownNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case markdown
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    markdown = try container.decode(String.self, forKey: .markdown)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(markdown, forKey: .markdown)
  }
}

struct HeadingNode: Hashable, Sendable {
  static let tag = "heading"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let text: String
  let level: HeadingLevel
}

extension HeadingNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case text
    case level
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    text = try container.decode(String.self, forKey: .text)
    level = try container.decode(HeadingLevel.self, forKey: .level)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(text, forKey: .text)
    try container.encode(level, forKey: .level)
  }
}

enum HeadingLevel: Hashable, Sendable {
  case title
  case headline
  case subheadline
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "title": self = .title
      case "headline": self = .headline
      case "subheadline": self = .subheadline
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .title: return "title"
      case .headline: return "headline"
      case .subheadline: return "subheadline"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension HeadingLevel: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ChipNode: Hashable, Sendable {
  static let tag = "chip"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let label: String
  let tone: Tone
  let action: Action?
}

extension ChipNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case label
    case tone
    case action
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    label = try container.decode(String.self, forKey: .label)
    tone = try container.decode(Tone.self, forKey: .tone)
    action = try container.decodeIfPresent(Action.self, forKey: .action)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(label, forKey: .label)
    try container.encode(tone, forKey: .tone)
    try container.encodeIfPresent(action, forKey: .action)
  }
}

indirect enum Action: Hashable, Sendable {
  case reply(ReplyAction)
  case sendTurn(SendTurnAction)
  case openUrl(OpenUrlAction)
  case setLocal(SetLocalAction)
  case approve(ApproveAction)
  case deny(DenyAction)
  case unknown(UnknownAction)
}

extension Action: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case ReplyAction.tag: self = .reply(try ReplyAction(from: decoder))
      case SendTurnAction.tag: self = .sendTurn(try SendTurnAction(from: decoder))
      case OpenUrlAction.tag: self = .openUrl(try OpenUrlAction(from: decoder))
      case SetLocalAction.tag: self = .setLocal(try SetLocalAction(from: decoder))
      case ApproveAction.tag: self = .approve(try ApproveAction(from: decoder))
      case DenyAction.tag: self = .deny(try DenyAction(from: decoder))
      default: self = .unknown(try UnknownAction(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .reply(value): try value.encode(to: encoder)
      case let .sendTurn(value): try value.encode(to: encoder)
      case let .openUrl(value): try value.encode(to: encoder)
      case let .setLocal(value): try value.encode(to: encoder)
      case let .approve(value): try value.encode(to: encoder)
      case let .deny(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownAction: Hashable, Sendable {
  let tag: String
}

extension UnknownAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct ReplyAction: Hashable, Sendable {
  static let tag = "reply"

  let value: String
}

extension ReplyAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case value
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    value = try container.decode(String.self, forKey: .value)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(value, forKey: .value)
  }
}

struct SendTurnAction: Hashable, Sendable {
  static let tag = "sendTurn"

  let text: String
}

extension SendTurnAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case text
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    text = try container.decode(String.self, forKey: .text)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(text, forKey: .text)
  }
}

struct OpenUrlAction: Hashable, Sendable {
  static let tag = "openUrl"

  let url: Url
  let fallbacks: [Url]
}

extension OpenUrlAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case url
    case fallbacks
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    url = try container.decode(Url.self, forKey: .url)
    fallbacks = try container.decode([Url].self, forKey: .fallbacks)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(url, forKey: .url)
    try container.encode(fallbacks, forKey: .fallbacks)
  }
}

struct Url: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct SetLocalAction: Hashable, Sendable {
  static let tag = "setLocal"

  let key: String
  let value: String
}

extension SetLocalAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case key
    case value
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    key = try container.decode(String.self, forKey: .key)
    value = try container.decode(String.self, forKey: .value)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(key, forKey: .key)
    try container.encode(value, forKey: .value)
  }
}

struct ApproveAction: Hashable, Sendable {
  static let tag = "approve"

  let toolCallId: ToolCallId
}

extension ApproveAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case toolCallId
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    toolCallId = try container.decode(ToolCallId.self, forKey: .toolCallId)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(toolCallId, forKey: .toolCallId)
  }
}

struct ToolCallId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct DenyAction: Hashable, Sendable {
  static let tag = "deny"

  let toolCallId: ToolCallId
  let reason: String?
}

extension DenyAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case toolCallId
    case reason
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    toolCallId = try container.decode(ToolCallId.self, forKey: .toolCallId)
    reason = try container.decodeIfPresent(String.self, forKey: .reason)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(toolCallId, forKey: .toolCallId)
    try container.encodeIfPresent(reason, forKey: .reason)
  }
}

struct KeyValueNode: Hashable, Sendable {
  static let tag = "keyValue"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let rows: [KeyValueRow]
}

extension KeyValueNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case rows
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    rows = try container.decode([KeyValueRow].self, forKey: .rows)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(rows, forKey: .rows)
  }
}

struct KeyValueRow: Hashable, Sendable {
  let key: String
  let value: String
}

extension KeyValueRow: Codable {
  private enum CodingKeys: String, CodingKey {
    case key
    case value
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    key = try container.decode(String.self, forKey: .key)
    value = try container.decode(String.self, forKey: .value)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(key, forKey: .key)
    try container.encode(value, forKey: .value)
  }
}

struct ImageNode: Hashable, Sendable {
  static let tag = "image"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let url: Url
  let alt: String
  let aspectRatio: Double?
}

extension ImageNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case url
    case alt
    case aspectRatio
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    url = try container.decode(Url.self, forKey: .url)
    alt = try container.decode(String.self, forKey: .alt)
    aspectRatio = try container.decodeIfPresent(Double.self, forKey: .aspectRatio)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(url, forKey: .url)
    try container.encode(alt, forKey: .alt)
    try container.encodeIfPresent(aspectRatio, forKey: .aspectRatio)
  }
}

struct ButtonNode: Hashable, Sendable {
  static let tag = "button"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let label: String
  let role: ButtonRole
  let action: Action
}

extension ButtonNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case label
    case role
    case action
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    label = try container.decode(String.self, forKey: .label)
    role = try container.decode(ButtonRole.self, forKey: .role)
    action = try container.decode(Action.self, forKey: .action)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(label, forKey: .label)
    try container.encode(role, forKey: .role)
    try container.encode(action, forKey: .action)
  }
}

enum ButtonRole: Hashable, Sendable {
  case primary
  case secondary
  case destructive
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "primary": self = .primary
      case "secondary": self = .secondary
      case "destructive": self = .destructive
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .primary: return "primary"
      case .secondary: return "secondary"
      case .destructive: return "destructive"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ButtonRole: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct TextFieldNode: Hashable, Sendable {
  static let tag = "textField"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let placeholder: String
  let submitLabel: String
  let multiline: Bool
  let action: Action
}

extension TextFieldNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case placeholder
    case submitLabel
    case multiline
    case action
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    placeholder = try container.decode(String.self, forKey: .placeholder)
    submitLabel = try container.decode(String.self, forKey: .submitLabel)
    multiline = try container.decode(Bool.self, forKey: .multiline)
    action = try container.decode(Action.self, forKey: .action)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(placeholder, forKey: .placeholder)
    try container.encode(submitLabel, forKey: .submitLabel)
    try container.encode(multiline, forKey: .multiline)
    try container.encode(action, forKey: .action)
  }
}

struct DividerNode: Hashable, Sendable {
  static let tag = "divider"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
}

extension DividerNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
  }
}

struct SpacerNode: Hashable, Sendable {
  static let tag = "spacer"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let size: Double?
}

extension SpacerNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case size
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    size = try container.decodeIfPresent(Double.self, forKey: .size)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encodeIfPresent(size, forKey: .size)
  }
}

struct ToolCallNode: Hashable, Sendable {
  static let tag = "toolCall"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let call: ToolCall
}

extension ToolCallNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case call
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    call = try container.decode(ToolCall.self, forKey: .call)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(call, forKey: .call)
  }
}

struct ToolCall: Hashable, Sendable {
  let id: ToolCallId
  let name: String
  let status: ToolCallStatus
  let summary: String
  let detail: String?
}

extension ToolCall: Codable {
  private enum CodingKeys: String, CodingKey {
    case id
    case name
    case status
    case summary
    case detail
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(ToolCallId.self, forKey: .id)
    name = try container.decode(String.self, forKey: .name)
    status = try container.decode(ToolCallStatus.self, forKey: .status)
    summary = try container.decode(String.self, forKey: .summary)
    detail = try container.decodeIfPresent(String.self, forKey: .detail)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(id, forKey: .id)
    try container.encode(name, forKey: .name)
    try container.encode(status, forKey: .status)
    try container.encode(summary, forKey: .summary)
    try container.encodeIfPresent(detail, forKey: .detail)
  }
}

enum ToolCallStatus: Hashable, Sendable {
  case running
  case done
  case failed
  case needsApproval
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "running": self = .running
      case "done": self = .done
      case "failed": self = .failed
      case "needsApproval": self = .needsApproval
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .running: return "running"
      case .done: return "done"
      case .failed: return "failed"
      case .needsApproval: return "needsApproval"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ToolCallStatus: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct PlaceCardNode: Hashable, Sendable {
  static let tag = "placeCard"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let place: Place
  let route: RoutePreview?
  let action: Action?
}

extension PlaceCardNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case place
    case route
    case action
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    place = try container.decode(Place.self, forKey: .place)
    route = try container.decodeIfPresent(RoutePreview.self, forKey: .route)
    action = try container.decodeIfPresent(Action.self, forKey: .action)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(place, forKey: .place)
    try container.encodeIfPresent(route, forKey: .route)
    try container.encodeIfPresent(action, forKey: .action)
  }
}

struct Place: Hashable, Sendable {
  let name: String
  let category: String
  let address: String
  let at: Coordinate
  let photoUrl: Url?
  let rating: Double?
  let distanceMetres: Double?
  let openNow: Bool?
}

extension Place: Codable {
  private enum CodingKeys: String, CodingKey {
    case name
    case category
    case address
    case at
    case photoUrl
    case rating
    case distanceMetres
    case openNow
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    name = try container.decode(String.self, forKey: .name)
    category = try container.decode(String.self, forKey: .category)
    address = try container.decode(String.self, forKey: .address)
    at = try container.decode(Coordinate.self, forKey: .at)
    photoUrl = try container.decodeIfPresent(Url.self, forKey: .photoUrl)
    rating = try container.decodeIfPresent(Double.self, forKey: .rating)
    distanceMetres = try container.decodeIfPresent(Double.self, forKey: .distanceMetres)
    openNow = try container.decodeIfPresent(Bool.self, forKey: .openNow)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(name, forKey: .name)
    try container.encode(category, forKey: .category)
    try container.encode(address, forKey: .address)
    try container.encode(at, forKey: .at)
    try container.encodeIfPresent(photoUrl, forKey: .photoUrl)
    try container.encodeIfPresent(rating, forKey: .rating)
    try container.encodeIfPresent(distanceMetres, forKey: .distanceMetres)
    try container.encodeIfPresent(openNow, forKey: .openNow)
  }
}

struct Coordinate: Hashable, Sendable {
  let lat: Double
  let lng: Double
}

extension Coordinate: Codable {
  private enum CodingKeys: String, CodingKey {
    case lat
    case lng
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    lat = try container.decode(Double.self, forKey: .lat)
    lng = try container.decode(Double.self, forKey: .lng)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(lat, forKey: .lat)
    try container.encode(lng, forKey: .lng)
  }
}

struct RoutePreview: Hashable, Sendable {
  let mode: TravelMode
  let durationSeconds: Int?
  let distanceMetres: Double?
  let path: [Coordinate]
}

extension RoutePreview: Codable {
  private enum CodingKeys: String, CodingKey {
    case mode
    case durationSeconds
    case distanceMetres
    case path
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    mode = try container.decode(TravelMode.self, forKey: .mode)
    durationSeconds = try container.decodeIfPresent(Int.self, forKey: .durationSeconds)
    distanceMetres = try container.decodeIfPresent(Double.self, forKey: .distanceMetres)
    path = try container.decode([Coordinate].self, forKey: .path)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(mode, forKey: .mode)
    try container.encodeIfPresent(durationSeconds, forKey: .durationSeconds)
    try container.encodeIfPresent(distanceMetres, forKey: .distanceMetres)
    try container.encode(path, forKey: .path)
  }
}

enum TravelMode: Hashable, Sendable {
  case walking
  case driving
  case transit
  case cycling
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "walking": self = .walking
      case "driving": self = .driving
      case "transit": self = .transit
      case "cycling": self = .cycling
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .walking: return "walking"
      case .driving: return "driving"
      case .transit: return "transit"
      case .cycling: return "cycling"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension TravelMode: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct MapNode: Hashable, Sendable {
  static let tag = "map"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let pins: [MapPin]
  let height: Double?
}

extension MapNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case pins
    case height
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    pins = try container.decode([MapPin].self, forKey: .pins)
    height = try container.decodeIfPresent(Double.self, forKey: .height)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(pins, forKey: .pins)
    try container.encodeIfPresent(height, forKey: .height)
  }
}

struct MapPin: Hashable, Sendable {
  let label: String
  let at: Coordinate
  let action: Action?
}

extension MapPin: Codable {
  private enum CodingKeys: String, CodingKey {
    case label
    case at
    case action
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    label = try container.decode(String.self, forKey: .label)
    at = try container.decode(Coordinate.self, forKey: .at)
    action = try container.decodeIfPresent(Action.self, forKey: .action)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(label, forKey: .label)
    try container.encode(at, forKey: .at)
    try container.encodeIfPresent(action, forKey: .action)
  }
}

struct PlaceListNode: Hashable, Sendable {
  static let tag = "placeList"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let places: [Place]
}

extension PlaceListNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case places
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    places = try container.decode([Place].self, forKey: .places)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(places, forKey: .places)
  }
}

struct FollowUpsNode: Hashable, Sendable {
  static let tag = "followUps"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let items: [String]
}

extension FollowUpsNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case items
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    items = try container.decode([String].self, forKey: .items)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(items, forKey: .items)
  }
}

struct ChartNode: Hashable, Sendable {
  static let tag = "chart"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let kind: ChartKind
  let series: [ChartSeries]
  let unit: String?
}

extension ChartNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case kind
    case series
    case unit
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    kind = try container.decode(ChartKind.self, forKey: .kind)
    series = try container.decode([ChartSeries].self, forKey: .series)
    unit = try container.decodeIfPresent(String.self, forKey: .unit)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(kind, forKey: .kind)
    try container.encode(series, forKey: .series)
    try container.encodeIfPresent(unit, forKey: .unit)
  }
}

enum ChartKind: Hashable, Sendable {
  case line
  case bar
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "line": self = .line
      case "bar": self = .bar
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .line: return "line"
      case .bar: return "bar"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ChartKind: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ChartSeries: Hashable, Sendable {
  let name: String
  let points: [ChartPoint]
}

extension ChartSeries: Codable {
  private enum CodingKeys: String, CodingKey {
    case name
    case points
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    name = try container.decode(String.self, forKey: .name)
    points = try container.decode([ChartPoint].self, forKey: .points)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(name, forKey: .name)
    try container.encode(points, forKey: .points)
  }
}

struct ChartPoint: Hashable, Sendable {
  let x: String
  let y: Double
}

extension ChartPoint: Codable {
  private enum CodingKeys: String, CodingKey {
    case x
    case y
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    x = try container.decode(String.self, forKey: .x)
    y = try container.decode(Double.self, forKey: .y)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(x, forKey: .x)
    try container.encode(y, forKey: .y)
  }
}

struct WebNode: Hashable, Sendable {
  static let tag = "web"

  let id: NodeId
  let fallback: String
  let visibleWhen: LocalCondition?
  let source: WebSource
  let resourceUri: String?
  let height: Double
}

extension WebNode: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case fallback
    case visibleWhen
    case source
    case resourceUri
    case height
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    fallback = try container.decode(String.self, forKey: .fallback)
    visibleWhen = try container.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    source = try container.decode(WebSource.self, forKey: .source)
    resourceUri = try container.decodeIfPresent(String.self, forKey: .resourceUri)
    height = try container.decode(Double.self, forKey: .height)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(fallback, forKey: .fallback)
    try container.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    try container.encode(source, forKey: .source)
    try container.encodeIfPresent(resourceUri, forKey: .resourceUri)
    try container.encode(height, forKey: .height)
  }
}

indirect enum WebSource: Hashable, Sendable {
  case html(WebHtml)
  case url(WebUrl)
  case unknown(UnknownWebSource)
}

extension WebSource: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case WebHtml.tag: self = .html(try WebHtml(from: decoder))
      case WebUrl.tag: self = .url(try WebUrl(from: decoder))
      default: self = .unknown(try UnknownWebSource(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .html(value): try value.encode(to: encoder)
      case let .url(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownWebSource: Hashable, Sendable {
  let tag: String
}

extension UnknownWebSource: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct WebHtml: Hashable, Sendable {
  static let tag = "html"

  let html: String
}

extension WebHtml: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case html
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    html = try container.decode(String.self, forKey: .html)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(html, forKey: .html)
  }
}

struct WebUrl: Hashable, Sendable {
  static let tag = "url"

  let url: Url
}

extension WebUrl: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case url
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    url = try container.decode(Url.self, forKey: .url)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(url, forKey: .url)
  }
}

struct Patch: Hashable, Sendable {
  let ops: [PatchOp]
}

extension Patch: Codable {
  private enum CodingKeys: String, CodingKey {
    case ops
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    ops = try container.decode([PatchOp].self, forKey: .ops)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(ops, forKey: .ops)
  }
}

indirect enum PatchOp: Hashable, Sendable {
  case replaceNode(ReplaceNodeOp)
  case insertChild(InsertChildOp)
  case removeChild(RemoveChildOp)
  case setProp(SetPropOp)
  case removeProp(RemovePropOp)
  case unknown(UnknownPatchOp)
}

extension PatchOp: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case ReplaceNodeOp.tag: self = .replaceNode(try ReplaceNodeOp(from: decoder))
      case InsertChildOp.tag: self = .insertChild(try InsertChildOp(from: decoder))
      case RemoveChildOp.tag: self = .removeChild(try RemoveChildOp(from: decoder))
      case SetPropOp.tag: self = .setProp(try SetPropOp(from: decoder))
      case RemovePropOp.tag: self = .removeProp(try RemovePropOp(from: decoder))
      default: self = .unknown(try UnknownPatchOp(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .replaceNode(value): try value.encode(to: encoder)
      case let .insertChild(value): try value.encode(to: encoder)
      case let .removeChild(value): try value.encode(to: encoder)
      case let .setProp(value): try value.encode(to: encoder)
      case let .removeProp(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownPatchOp: Hashable, Sendable {
  let tag: String
}

extension UnknownPatchOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct ReplaceNodeOp: Hashable, Sendable {
  static let tag = "replaceNode"

  let id: NodeId
  let node: Node
}

extension ReplaceNodeOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case node
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    node = try container.decode(Node.self, forKey: .node)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(node, forKey: .node)
  }
}

struct InsertChildOp: Hashable, Sendable {
  static let tag = "insertChild"

  let parent: NodeId
  let index: Int
  let node: Node
}

extension InsertChildOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case parent
    case index
    case node
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    parent = try container.decode(NodeId.self, forKey: .parent)
    index = try container.decode(Int.self, forKey: .index)
    node = try container.decode(Node.self, forKey: .node)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(parent, forKey: .parent)
    try container.encode(index, forKey: .index)
    try container.encode(node, forKey: .node)
  }
}

struct RemoveChildOp: Hashable, Sendable {
  static let tag = "removeChild"

  let parent: NodeId
  let id: NodeId
}

extension RemoveChildOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case parent
    case id
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    parent = try container.decode(NodeId.self, forKey: .parent)
    id = try container.decode(NodeId.self, forKey: .id)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(parent, forKey: .parent)
    try container.encode(id, forKey: .id)
  }
}

struct SetPropOp: Hashable, Sendable {
  static let tag = "setProp"

  let id: NodeId
  let prop: PropName
  let value: JSONValue
}

extension SetPropOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case prop
    case value
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    prop = try container.decode(PropName.self, forKey: .prop)
    value = try container.decode(JSONValue.self, forKey: .value)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(prop, forKey: .prop)
    try container.encode(value, forKey: .value)
  }
}

struct PropName: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

indirect enum JSONValue: Hashable, Sendable {
  case null
  case bool(Bool)
  case number(Double)
  case string(String)
  case array([JSONValue])
  case object([String: JSONValue])
}

extension JSONValue: Codable {
  init(from decoder: Decoder) throws {
    let container = try decoder.singleValueContainer()
    if container.decodeNil() {
      self = .null
    }
    else if let value = try? container.decode(Bool.self) {
      self = .bool(value)
    }
    else if let value = try? container.decode(Double.self) {
      self = .number(value)
    }
    else if let value = try? container.decode(String.self) {
      self = .string(value)
    }
    else if let value = try? container.decode([JSONValue].self) {
      self = .array(value)
    }
    else {
      self = .object(try container.decode([String: JSONValue].self))
    }
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    switch self {
      case .null: try container.encodeNil()
      case let .bool(value): try container.encode(value)
      case let .number(value): try container.encode(value)
      case let .string(value): try container.encode(value)
      case let .array(value): try container.encode(value)
      case let .object(value): try container.encode(value)
    }
  }
}

struct RemovePropOp: Hashable, Sendable {
  static let tag = "removeProp"

  let id: NodeId
  let prop: PropName
}

extension RemovePropOp: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case id
    case prop
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(NodeId.self, forKey: .id)
    prop = try container.decode(PropName.self, forKey: .prop)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(id, forKey: .id)
    try container.encode(prop, forKey: .prop)
  }
}

struct Conversation: Hashable, Sendable {
  let id: ConversationId
  let title: String
  let createdAt: EpochMillis
  let updatedAt: EpochMillis
}

extension Conversation: Codable {
  private enum CodingKeys: String, CodingKey {
    case id
    case title
    case createdAt
    case updatedAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(ConversationId.self, forKey: .id)
    title = try container.decode(String.self, forKey: .title)
    createdAt = try container.decode(EpochMillis.self, forKey: .createdAt)
    updatedAt = try container.decode(EpochMillis.self, forKey: .updatedAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(id, forKey: .id)
    try container.encode(title, forKey: .title)
    try container.encode(createdAt, forKey: .createdAt)
    try container.encode(updatedAt, forKey: .updatedAt)
  }
}

struct ConversationId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct EpochMillis: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: Int

  init(rawValue: Int) { self.rawValue = rawValue }

  init(_ rawValue: Int) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(Int.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct TopicThread: Hashable, Sendable {
  let id: ThreadId
  let conversationId: ConversationId
  let title: String
  let createdAt: EpochMillis
  let updatedAt: EpochMillis
}

extension TopicThread: Codable {
  private enum CodingKeys: String, CodingKey {
    case id
    case conversationId
    case title
    case createdAt
    case updatedAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(ThreadId.self, forKey: .id)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    title = try container.decode(String.self, forKey: .title)
    createdAt = try container.decode(EpochMillis.self, forKey: .createdAt)
    updatedAt = try container.decode(EpochMillis.self, forKey: .updatedAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(id, forKey: .id)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encode(title, forKey: .title)
    try container.encode(createdAt, forKey: .createdAt)
    try container.encode(updatedAt, forKey: .updatedAt)
  }
}

struct ThreadId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

indirect enum ConversationEvent: Hashable, Sendable {
  case snapshot(SnapshotEvent)
  case entryAdded(EntryAddedEvent)
  case answerPart(AnswerPartEvent)
  case threadChanged(ThreadChangedEvent)
  case unknown(UnknownConversationEvent)
}

extension ConversationEvent: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case SnapshotEvent.tag: self = .snapshot(try SnapshotEvent(from: decoder))
      case EntryAddedEvent.tag: self = .entryAdded(try EntryAddedEvent(from: decoder))
      case AnswerPartEvent.tag: self = .answerPart(try AnswerPartEvent(from: decoder))
      case ThreadChangedEvent.tag: self = .threadChanged(try ThreadChangedEvent(from: decoder))
      default: self = .unknown(try UnknownConversationEvent(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .snapshot(value): try value.encode(to: encoder)
      case let .entryAdded(value): try value.encode(to: encoder)
      case let .answerPart(value): try value.encode(to: encoder)
      case let .threadChanged(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownConversationEvent: Hashable, Sendable {
  let tag: String
  let revision: Revision
}

extension UnknownConversationEvent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case revision
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
    revision = try container.decode(Revision.self, forKey: .revision)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
    try container.encode(revision, forKey: .revision)
  }
}

struct SnapshotEvent: Hashable, Sendable {
  static let tag = "snapshot"

  let revision: Revision
  let conversation: Conversation
  let threads: [TopicThread]
  let entries: [ConversationEntry]
}

extension SnapshotEvent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case revision
    case conversation
    case threads
    case entries
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    revision = try container.decode(Revision.self, forKey: .revision)
    conversation = try container.decode(Conversation.self, forKey: .conversation)
    threads = try container.decode([TopicThread].self, forKey: .threads)
    entries = try container.decode([ConversationEntry].self, forKey: .entries)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(revision, forKey: .revision)
    try container.encode(conversation, forKey: .conversation)
    try container.encode(threads, forKey: .threads)
    try container.encode(entries, forKey: .entries)
  }
}

struct Revision: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: Int

  init(rawValue: Int) { self.rawValue = rawValue }

  init(_ rawValue: Int) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(Int.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

indirect enum ConversationEntry: Hashable, Sendable {
  case turn(TurnEntry)
  case message(MessageEntry)
  case unknown(UnknownConversationEntry)
}

extension ConversationEntry: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case TurnEntry.tag: self = .turn(try TurnEntry(from: decoder))
      case MessageEntry.tag: self = .message(try MessageEntry(from: decoder))
      default: self = .unknown(try UnknownConversationEntry(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .turn(value): try value.encode(to: encoder)
      case let .message(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownConversationEntry: Hashable, Sendable {
  let tag: String
}

extension UnknownConversationEntry: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct TurnEntry: Hashable, Sendable {
  static let tag = "turn"

  let turn: Turn
}

extension TurnEntry: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case turn
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    turn = try container.decode(Turn.self, forKey: .turn)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(turn, forKey: .turn)
  }
}

struct Turn: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let conversationId: ConversationId
  let threadId: ThreadId?
  let content: TurnContent
  let location: Location?
  let sentAt: EpochMillis
  let id: TurnId
  let addressedTo: AgentId
}

extension Turn: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case conversationId
    case threadId
    case content
    case location
    case sentAt
    case id
    case addressedTo
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    threadId = try container.decodeIfPresent(ThreadId.self, forKey: .threadId)
    content = try container.decode(TurnContent.self, forKey: .content)
    location = try container.decodeIfPresent(Location.self, forKey: .location)
    sentAt = try container.decode(EpochMillis.self, forKey: .sentAt)
    id = try container.decode(TurnId.self, forKey: .id)
    addressedTo = try container.decode(AgentId.self, forKey: .addressedTo)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encodeIfPresent(threadId, forKey: .threadId)
    try container.encode(content, forKey: .content)
    try container.encodeIfPresent(location, forKey: .location)
    try container.encode(sentAt, forKey: .sentAt)
    try container.encode(id, forKey: .id)
    try container.encode(addressedTo, forKey: .addressedTo)
  }
}

struct IdempotencyKey: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

indirect enum TurnContent: Hashable, Sendable {
  case text(TypedText)
  case voiceNote(VoiceNote)
  case unknown(UnknownTurnContent)
}

extension TurnContent: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case TypedText.tag: self = .text(try TypedText(from: decoder))
      case VoiceNote.tag: self = .voiceNote(try VoiceNote(from: decoder))
      default: self = .unknown(try UnknownTurnContent(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .text(value): try value.encode(to: encoder)
      case let .voiceNote(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownTurnContent: Hashable, Sendable {
  let tag: String
}

extension UnknownTurnContent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct TypedText: Hashable, Sendable {
  static let tag = "text"

  let text: String
}

extension TypedText: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case text
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    text = try container.decode(String.self, forKey: .text)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(text, forKey: .text)
  }
}

struct VoiceNote: Hashable, Sendable {
  static let tag = "voiceNote"

  let transcript: String
  let durationMs: Int
  let audioUrl: Url?
}

extension VoiceNote: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case transcript
    case durationMs
    case audioUrl
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    transcript = try container.decode(String.self, forKey: .transcript)
    durationMs = try container.decode(Int.self, forKey: .durationMs)
    audioUrl = try container.decodeIfPresent(Url.self, forKey: .audioUrl)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(transcript, forKey: .transcript)
    try container.encode(durationMs, forKey: .durationMs)
    try container.encodeIfPresent(audioUrl, forKey: .audioUrl)
  }
}

struct Location: Hashable, Sendable {
  let at: Coordinate
  let accuracyMetres: Double?
  let capturedAt: EpochMillis
}

extension Location: Codable {
  private enum CodingKeys: String, CodingKey {
    case at
    case accuracyMetres
    case capturedAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    at = try container.decode(Coordinate.self, forKey: .at)
    accuracyMetres = try container.decodeIfPresent(Double.self, forKey: .accuracyMetres)
    capturedAt = try container.decode(EpochMillis.self, forKey: .capturedAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(at, forKey: .at)
    try container.encodeIfPresent(accuracyMetres, forKey: .accuracyMetres)
    try container.encode(capturedAt, forKey: .capturedAt)
  }
}

struct TurnId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct AgentId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct MessageEntry: Hashable, Sendable {
  static let tag = "message"

  let message: AgentMessage
}

extension MessageEntry: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case message
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    message = try container.decode(AgentMessage.self, forKey: .message)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(message, forKey: .message)
  }
}

struct AgentMessage: Hashable, Sendable {
  let id: MessageId
  let conversationId: ConversationId
  let threadId: ThreadId?
  let agentId: AgentId
  let inReplyTo: TurnId?
  let title: String?
  let parts: [MessagePart]
  let status: MessageStatus
  let createdAt: EpochMillis
}

extension AgentMessage: Codable {
  private enum CodingKeys: String, CodingKey {
    case id
    case conversationId
    case threadId
    case agentId
    case inReplyTo
    case title
    case parts
    case status
    case createdAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    id = try container.decode(MessageId.self, forKey: .id)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    threadId = try container.decodeIfPresent(ThreadId.self, forKey: .threadId)
    agentId = try container.decode(AgentId.self, forKey: .agentId)
    inReplyTo = try container.decodeIfPresent(TurnId.self, forKey: .inReplyTo)
    title = try container.decodeIfPresent(String.self, forKey: .title)
    parts = try container.decode([MessagePart].self, forKey: .parts)
    status = try container.decode(MessageStatus.self, forKey: .status)
    createdAt = try container.decode(EpochMillis.self, forKey: .createdAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(id, forKey: .id)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encodeIfPresent(threadId, forKey: .threadId)
    try container.encode(agentId, forKey: .agentId)
    try container.encodeIfPresent(inReplyTo, forKey: .inReplyTo)
    try container.encodeIfPresent(title, forKey: .title)
    try container.encode(parts, forKey: .parts)
    try container.encode(status, forKey: .status)
    try container.encode(createdAt, forKey: .createdAt)
  }
}

struct MessageId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

indirect enum MessagePart: Hashable, Sendable {
  case text(TextPart)
  case toolCall(ToolCallPart)
  case view(ViewPart)
  case unknown(UnknownMessagePart)
}

extension MessagePart: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case TextPart.tag: self = .text(try TextPart(from: decoder))
      case ToolCallPart.tag: self = .toolCall(try ToolCallPart(from: decoder))
      case ViewPart.tag: self = .view(try ViewPart(from: decoder))
      default: self = .unknown(try UnknownMessagePart(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .text(value): try value.encode(to: encoder)
      case let .toolCall(value): try value.encode(to: encoder)
      case let .view(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownMessagePart: Hashable, Sendable {
  let tag: String
}

extension UnknownMessagePart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct TextPart: Hashable, Sendable {
  static let tag = "text"

  let text: String
}

extension TextPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case text
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    text = try container.decode(String.self, forKey: .text)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(text, forKey: .text)
  }
}

struct ToolCallPart: Hashable, Sendable {
  static let tag = "toolCall"

  let call: ToolCall
}

extension ToolCallPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case call
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    call = try container.decode(ToolCall.self, forKey: .call)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(call, forKey: .call)
  }
}

struct ViewPart: Hashable, Sendable {
  static let tag = "view"

  let viewId: ViewId
  let view: PocketView
}

extension ViewPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case viewId
    case view
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    viewId = try container.decode(ViewId.self, forKey: .viewId)
    view = try container.decode(PocketView.self, forKey: .view)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(viewId, forKey: .viewId)
    try container.encode(view, forKey: .view)
  }
}

struct ViewId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

enum MessageStatus: Hashable, Sendable {
  case streaming
  case complete
  case failed
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "streaming": self = .streaming
      case "complete": self = .complete
      case "failed": self = .failed
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .streaming: return "streaming"
      case .complete: return "complete"
      case .failed: return "failed"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension MessageStatus: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct EntryAddedEvent: Hashable, Sendable {
  static let tag = "entryAdded"

  let revision: Revision
  let entry: ConversationEntry
}

extension EntryAddedEvent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case revision
    case entry
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    revision = try container.decode(Revision.self, forKey: .revision)
    entry = try container.decode(ConversationEntry.self, forKey: .entry)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(revision, forKey: .revision)
    try container.encode(entry, forKey: .entry)
  }
}

struct AnswerPartEvent: Hashable, Sendable {
  static let tag = "answerPart"

  let revision: Revision
  let messageId: MessageId
  let part: AnswerPart
}

extension AnswerPartEvent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case revision
    case messageId
    case part
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    revision = try container.decode(Revision.self, forKey: .revision)
    messageId = try container.decode(MessageId.self, forKey: .messageId)
    part = try container.decode(AnswerPart.self, forKey: .part)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(revision, forKey: .revision)
    try container.encode(messageId, forKey: .messageId)
    try container.encode(part, forKey: .part)
  }
}

indirect enum AnswerPart: Hashable, Sendable {
  case textDelta(TextDelta)
  case toolCall(ToolCallPart)
  case view(ViewPart)
  case viewPatch(ViewPatchPart)
  case finished(FinishedPart)
  case unknown(UnknownAnswerPart)
}

extension AnswerPart: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case TextDelta.tag: self = .textDelta(try TextDelta(from: decoder))
      case ToolCallPart.tag: self = .toolCall(try ToolCallPart(from: decoder))
      case ViewPart.tag: self = .view(try ViewPart(from: decoder))
      case ViewPatchPart.tag: self = .viewPatch(try ViewPatchPart(from: decoder))
      case FinishedPart.tag: self = .finished(try FinishedPart(from: decoder))
      default: self = .unknown(try UnknownAnswerPart(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .textDelta(value): try value.encode(to: encoder)
      case let .toolCall(value): try value.encode(to: encoder)
      case let .view(value): try value.encode(to: encoder)
      case let .viewPatch(value): try value.encode(to: encoder)
      case let .finished(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownAnswerPart: Hashable, Sendable {
  let tag: String
}

extension UnknownAnswerPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct TextDelta: Hashable, Sendable {
  static let tag = "textDelta"

  let text: String
}

extension TextDelta: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case text
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    text = try container.decode(String.self, forKey: .text)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(text, forKey: .text)
  }
}

struct ViewPatchPart: Hashable, Sendable {
  static let tag = "viewPatch"

  let viewId: ViewId
  let patch: Patch
}

extension ViewPatchPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case viewId
    case patch
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    viewId = try container.decode(ViewId.self, forKey: .viewId)
    patch = try container.decode(Patch.self, forKey: .patch)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(viewId, forKey: .viewId)
    try container.encode(patch, forKey: .patch)
  }
}

struct FinishedPart: Hashable, Sendable {
  static let tag = "finished"

  let reason: StopReason
}

extension FinishedPart: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case reason
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    reason = try container.decode(StopReason.self, forKey: .reason)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(reason, forKey: .reason)
  }
}

enum StopReason: Hashable, Sendable {
  case done
  case failed
  case cancelled
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "done": self = .done
      case "failed": self = .failed
      case "cancelled": self = .cancelled
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .done: return "done"
      case .failed: return "failed"
      case .cancelled: return "cancelled"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension StopReason: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ThreadChangedEvent: Hashable, Sendable {
  static let tag = "threadChanged"

  let revision: Revision
  let thread: TopicThread
}

extension ThreadChangedEvent: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case revision
    case thread
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    revision = try container.decode(Revision.self, forKey: .revision)
    thread = try container.decode(TopicThread.self, forKey: .thread)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(revision, forKey: .revision)
    try container.encode(thread, forKey: .thread)
  }
}

struct NewTurn: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let conversationId: ConversationId
  let threadId: ThreadId?
  let content: TurnContent
  let location: Location?
  let sentAt: EpochMillis
  let addressedTo: AgentId?
}

extension NewTurn: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case conversationId
    case threadId
    case content
    case location
    case sentAt
    case addressedTo
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    threadId = try container.decodeIfPresent(ThreadId.self, forKey: .threadId)
    content = try container.decode(TurnContent.self, forKey: .content)
    location = try container.decodeIfPresent(Location.self, forKey: .location)
    sentAt = try container.decode(EpochMillis.self, forKey: .sentAt)
    addressedTo = try container.decodeIfPresent(AgentId.self, forKey: .addressedTo)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encodeIfPresent(threadId, forKey: .threadId)
    try container.encode(content, forKey: .content)
    try container.encodeIfPresent(location, forKey: .location)
    try container.encode(sentAt, forKey: .sentAt)
    try container.encodeIfPresent(addressedTo, forKey: .addressedTo)
  }
}

struct Reply: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let conversationId: ConversationId
  let messageId: MessageId
  let viewId: ViewId
  let nodeId: NodeId
  let action: ServerAction
  let input: String?
  let sentAt: EpochMillis
}

extension Reply: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case conversationId
    case messageId
    case viewId
    case nodeId
    case action
    case input
    case sentAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    messageId = try container.decode(MessageId.self, forKey: .messageId)
    viewId = try container.decode(ViewId.self, forKey: .viewId)
    nodeId = try container.decode(NodeId.self, forKey: .nodeId)
    action = try container.decode(ServerAction.self, forKey: .action)
    input = try container.decodeIfPresent(String.self, forKey: .input)
    sentAt = try container.decode(EpochMillis.self, forKey: .sentAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encode(messageId, forKey: .messageId)
    try container.encode(viewId, forKey: .viewId)
    try container.encode(nodeId, forKey: .nodeId)
    try container.encode(action, forKey: .action)
    try container.encodeIfPresent(input, forKey: .input)
    try container.encode(sentAt, forKey: .sentAt)
  }
}

indirect enum ServerAction: Hashable, Sendable {
  case reply(ReplyAction)
  case approve(ApproveAction)
  case deny(DenyAction)
  case unknown(UnknownServerAction)
}

extension ServerAction: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case ReplyAction.tag: self = .reply(try ReplyAction(from: decoder))
      case ApproveAction.tag: self = .approve(try ApproveAction(from: decoder))
      case DenyAction.tag: self = .deny(try DenyAction(from: decoder))
      default: self = .unknown(try UnknownServerAction(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .reply(value): try value.encode(to: encoder)
      case let .approve(value): try value.encode(to: encoder)
      case let .deny(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownServerAction: Hashable, Sendable {
  let tag: String
}

extension UnknownServerAction: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct ToolDecision: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let conversationId: ConversationId
  let messageId: MessageId
  let toolCallId: ToolCallId
  let verdict: ToolVerdict
  let reason: String?
  let sentAt: EpochMillis
}

extension ToolDecision: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case conversationId
    case messageId
    case toolCallId
    case verdict
    case reason
    case sentAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    messageId = try container.decode(MessageId.self, forKey: .messageId)
    toolCallId = try container.decode(ToolCallId.self, forKey: .toolCallId)
    verdict = try container.decode(ToolVerdict.self, forKey: .verdict)
    reason = try container.decodeIfPresent(String.self, forKey: .reason)
    sentAt = try container.decode(EpochMillis.self, forKey: .sentAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encode(messageId, forKey: .messageId)
    try container.encode(toolCallId, forKey: .toolCallId)
    try container.encode(verdict, forKey: .verdict)
    try container.encodeIfPresent(reason, forKey: .reason)
    try container.encode(sentAt, forKey: .sentAt)
  }
}

enum ToolVerdict: Hashable, Sendable {
  case approve
  case deny
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "approve": self = .approve
      case "deny": self = .deny
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .approve: return "approve"
      case .deny: return "deny"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ToolVerdict: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct NewThread: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let conversationId: ConversationId
  let threadId: ThreadId
  let title: String?
  let createdAt: EpochMillis
}

extension NewThread: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case conversationId
    case threadId
    case title
    case createdAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    threadId = try container.decode(ThreadId.self, forKey: .threadId)
    title = try container.decodeIfPresent(String.self, forKey: .title)
    createdAt = try container.decode(EpochMillis.self, forKey: .createdAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encode(threadId, forKey: .threadId)
    try container.encodeIfPresent(title, forKey: .title)
    try container.encode(createdAt, forKey: .createdAt)
  }
}

struct SubscribeRequest: Hashable, Sendable {
  let conversationId: ConversationId
  let sinceRevision: Revision?
}

extension SubscribeRequest: Codable {
  private enum CodingKeys: String, CodingKey {
    case conversationId
    case sinceRevision
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    sinceRevision = try container.decodeIfPresent(Revision.self, forKey: .sinceRevision)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encodeIfPresent(sinceRevision, forKey: .sinceRevision)
  }
}

struct TurnAccepted: Hashable, Sendable {
  let turnId: TurnId
  let status: Acceptance
}

extension TurnAccepted: Codable {
  private enum CodingKeys: String, CodingKey {
    case turnId
    case status
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    turnId = try container.decode(TurnId.self, forKey: .turnId)
    status = try container.decode(Acceptance.self, forKey: .status)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(turnId, forKey: .turnId)
    try container.encode(status, forKey: .status)
  }
}

enum Acceptance: Hashable, Sendable {
  case accepted
  case duplicate
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "accepted": self = .accepted
      case "duplicate": self = .duplicate
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .accepted: return "accepted"
      case .duplicate: return "duplicate"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension Acceptance: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ReplyAccepted: Hashable, Sendable {
  let status: Acceptance
}

extension ReplyAccepted: Codable {
  private enum CodingKeys: String, CodingKey {
    case status
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    status = try container.decode(Acceptance.self, forKey: .status)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(status, forKey: .status)
  }
}

struct DecisionAccepted: Hashable, Sendable {
  let status: Acceptance
}

extension DecisionAccepted: Codable {
  private enum CodingKeys: String, CodingKey {
    case status
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    status = try container.decode(Acceptance.self, forKey: .status)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(status, forKey: .status)
  }
}

struct ThreadAccepted: Hashable, Sendable {
  let thread: TopicThread
  let status: Acceptance
}

extension ThreadAccepted: Codable {
  private enum CodingKeys: String, CodingKey {
    case thread
    case status
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    thread = try container.decode(TopicThread.self, forKey: .thread)
    status = try container.decode(Acceptance.self, forKey: .status)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(thread, forKey: .thread)
    try container.encode(status, forKey: .status)
  }
}

struct MessageRequest: Hashable, Sendable {
  let messageId: MessageId
}

extension MessageRequest: Codable {
  private enum CodingKeys: String, CodingKey {
    case messageId
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    messageId = try container.decode(MessageId.self, forKey: .messageId)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(messageId, forKey: .messageId)
  }
}

struct DeviceRegistration: Hashable, Sendable {
  let deviceId: DeviceId
  let token: String
  let environment: PushEnvironment
  let bundleId: String
}

extension DeviceRegistration: Codable {
  private enum CodingKeys: String, CodingKey {
    case deviceId
    case token
    case environment
    case bundleId
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    deviceId = try container.decode(DeviceId.self, forKey: .deviceId)
    token = try container.decode(String.self, forKey: .token)
    environment = try container.decode(PushEnvironment.self, forKey: .environment)
    bundleId = try container.decode(String.self, forKey: .bundleId)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(deviceId, forKey: .deviceId)
    try container.encode(token, forKey: .token)
    try container.encode(environment, forKey: .environment)
    try container.encode(bundleId, forKey: .bundleId)
  }
}

struct DeviceId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

enum PushEnvironment: Hashable, Sendable {
  case production
  case sandbox
  case simulator
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "production": self = .production
      case "sandbox": self = .sandbox
      case "simulator": self = .simulator
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .production: return "production"
      case .sandbox: return "sandbox"
      case .simulator: return "simulator"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension PushEnvironment: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ThreadsRequest: Hashable, Sendable {
  let conversationId: ConversationId
}

extension ThreadsRequest: Codable {
  private enum CodingKeys: String, CodingKey {
    case conversationId
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(conversationId, forKey: .conversationId)
  }
}

struct PushPayload: Hashable, Sendable {
  let aps: Aps
  let pocket: PocketPush
}

extension PushPayload: Codable {
  private enum CodingKeys: String, CodingKey {
    case aps
    case pocket
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    aps = try container.decode(Aps.self, forKey: .aps)
    pocket = try container.decode(PocketPush.self, forKey: .pocket)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(aps, forKey: .aps)
    try container.encode(pocket, forKey: .pocket)
  }
}

struct Aps: Hashable, Sendable {
  let alert: PushAlert
  let category: String
  let mutableContent: Int
  let threadId: String
  let interruptionLevel: PushInterruption
  let sound: String?
}

extension Aps: Codable {
  private enum CodingKeys: String, CodingKey {
    case alert
    case category
    case mutableContent = "mutable-content"
    case threadId = "thread-id"
    case interruptionLevel = "interruption-level"
    case sound
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    alert = try container.decode(PushAlert.self, forKey: .alert)
    category = try container.decode(String.self, forKey: .category)
    mutableContent = try container.decode(Int.self, forKey: .mutableContent)
    threadId = try container.decode(String.self, forKey: .threadId)
    interruptionLevel = try container.decode(PushInterruption.self, forKey: .interruptionLevel)
    sound = try container.decodeIfPresent(String.self, forKey: .sound)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(alert, forKey: .alert)
    try container.encode(category, forKey: .category)
    try container.encode(mutableContent, forKey: .mutableContent)
    try container.encode(threadId, forKey: .threadId)
    try container.encode(interruptionLevel, forKey: .interruptionLevel)
    try container.encodeIfPresent(sound, forKey: .sound)
  }
}

struct PushAlert: Hashable, Sendable {
  let title: String
  let body: String
}

extension PushAlert: Codable {
  private enum CodingKeys: String, CodingKey {
    case title
    case body
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    title = try container.decode(String.self, forKey: .title)
    body = try container.decode(String.self, forKey: .body)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(title, forKey: .title)
    try container.encode(body, forKey: .body)
  }
}

enum PushInterruption: Hashable, Sendable {
  case passive
  case active
  case timeSensitive
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "passive": self = .passive
      case "active": self = .active
      case "time-sensitive": self = .timeSensitive
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .passive: return "passive"
      case .active: return "active"
      case .timeSensitive: return "time-sensitive"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension PushInterruption: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct PocketPush: Hashable, Sendable {
  let v: Int
  let conversationId: ConversationId
  let messageId: MessageId
  let threadId: ThreadId?
  let inline: Node?
}

extension PocketPush: Codable {
  private enum CodingKeys: String, CodingKey {
    case v
    case conversationId
    case messageId
    case threadId
    case inline
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    v = try container.decode(Int.self, forKey: .v)
    conversationId = try container.decode(ConversationId.self, forKey: .conversationId)
    messageId = try container.decode(MessageId.self, forKey: .messageId)
    threadId = try container.decodeIfPresent(ThreadId.self, forKey: .threadId)
    inline = try container.decodeIfPresent(Node.self, forKey: .inline)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(v, forKey: .v)
    try container.encode(conversationId, forKey: .conversationId)
    try container.encode(messageId, forKey: .messageId)
    try container.encodeIfPresent(threadId, forKey: .threadId)
    try container.encodeIfPresent(inline, forKey: .inline)
  }
}

indirect enum ActivityState: Hashable, Sendable {
  case route(RouteActivityState)
  case progress(ProgressActivityState)
  case countdown(CountdownActivityState)
  case unknown(UnknownActivityState)
}

extension ActivityState: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case RouteActivityState.tag: self = .route(try RouteActivityState(from: decoder))
      case ProgressActivityState.tag: self = .progress(try ProgressActivityState(from: decoder))
      case CountdownActivityState.tag: self = .countdown(try CountdownActivityState(from: decoder))
      default: self = .unknown(try UnknownActivityState(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .route(value): try value.encode(to: encoder)
      case let .progress(value): try value.encode(to: encoder)
      case let .countdown(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownActivityState: Hashable, Sendable {
  let tag: String
}

extension UnknownActivityState: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct RouteActivityState: Hashable, Sendable {
  static let tag = "route"

  let destination: RouteDestination
  let mode: RouteTravelMode
  let remainingMetres: Double
  let eta: EpochMillis
  let progress: Double
  let nextStep: String
  let mapSnapshot: MapSnapshotRef?
}

extension RouteActivityState: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case destination
    case mode
    case remainingMetres
    case eta
    case progress
    case nextStep
    case mapSnapshot
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    destination = try container.decode(RouteDestination.self, forKey: .destination)
    mode = try container.decode(RouteTravelMode.self, forKey: .mode)
    remainingMetres = try container.decode(Double.self, forKey: .remainingMetres)
    eta = try container.decode(EpochMillis.self, forKey: .eta)
    progress = try container.decode(Double.self, forKey: .progress)
    nextStep = try container.decode(String.self, forKey: .nextStep)
    mapSnapshot = try container.decodeIfPresent(MapSnapshotRef.self, forKey: .mapSnapshot)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(destination, forKey: .destination)
    try container.encode(mode, forKey: .mode)
    try container.encode(remainingMetres, forKey: .remainingMetres)
    try container.encode(eta, forKey: .eta)
    try container.encode(progress, forKey: .progress)
    try container.encode(nextStep, forKey: .nextStep)
    try container.encodeIfPresent(mapSnapshot, forKey: .mapSnapshot)
  }
}

struct RouteDestination: Hashable, Sendable {
  let name: String
  let at: Coordinate
}

extension RouteDestination: Codable {
  private enum CodingKeys: String, CodingKey {
    case name
    case at
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    name = try container.decode(String.self, forKey: .name)
    at = try container.decode(Coordinate.self, forKey: .at)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(name, forKey: .name)
    try container.encode(at, forKey: .at)
  }
}

enum RouteTravelMode: Hashable, Sendable {
  case walk
  case transit
  case drive
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "walk": self = .walk
      case "transit": self = .transit
      case "drive": self = .drive
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .walk: return "walk"
      case .transit: return "transit"
      case .drive: return "drive"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension RouteTravelMode: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct MapSnapshotRef: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ProgressActivityState: Hashable, Sendable {
  static let tag = "progress"

  let title: String
  let subtitle: String
  let progress: ProgressCompletion
  let step: String
  let status: ActivityStatus
  let eta: EpochMillis?
}

extension ProgressActivityState: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case title
    case subtitle
    case progress
    case step
    case status
    case eta
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    title = try container.decode(String.self, forKey: .title)
    subtitle = try container.decode(String.self, forKey: .subtitle)
    progress = try container.decode(ProgressCompletion.self, forKey: .progress)
    step = try container.decode(String.self, forKey: .step)
    status = try container.decode(ActivityStatus.self, forKey: .status)
    eta = try container.decodeIfPresent(EpochMillis.self, forKey: .eta)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(title, forKey: .title)
    try container.encode(subtitle, forKey: .subtitle)
    try container.encode(progress, forKey: .progress)
    try container.encode(step, forKey: .step)
    try container.encode(status, forKey: .status)
    try container.encodeIfPresent(eta, forKey: .eta)
  }
}

indirect enum ProgressCompletion: Hashable, Sendable {
  case fraction(KnownProgress)
  case indeterminate(IndeterminateProgress)
  case unknown(UnknownProgressCompletion)
}

extension ProgressCompletion: Codable {
  private enum TagKey: String, CodingKey { case _tag }

  init(from decoder: Decoder) throws {
    let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)
    switch tag {
      case KnownProgress.tag: self = .fraction(try KnownProgress(from: decoder))
      case IndeterminateProgress.tag: self = .indeterminate(try IndeterminateProgress(from: decoder))
      default: self = .unknown(try UnknownProgressCompletion(from: decoder))
    }
  }

  func encode(to encoder: Encoder) throws {
    switch self {
      case let .fraction(value): try value.encode(to: encoder)
      case let .indeterminate(value): try value.encode(to: encoder)
      case let .unknown(value): try value.encode(to: encoder)
    }
  }
}

struct UnknownProgressCompletion: Hashable, Sendable {
  let tag: String
}

extension UnknownProgressCompletion: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tag = try container.decode(String.self, forKey: ._tag)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(tag, forKey: ._tag)
  }
}

struct KnownProgress: Hashable, Sendable {
  static let tag = "fraction"

  let value: Double
}

extension KnownProgress: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case value
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    value = try container.decode(Double.self, forKey: .value)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(value, forKey: .value)
  }
}

struct IndeterminateProgress: Hashable, Sendable {
  static let tag = "indeterminate"
}

extension IndeterminateProgress: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
  }

  init(from decoder: Decoder) throws {
    _ = try decoder.container(keyedBy: CodingKeys.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
  }
}

enum ActivityStatus: Hashable, Sendable {
  case running
  case done
  case failed
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "running": self = .running
      case "done": self = .done
      case "failed": self = .failed
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .running: return "running"
      case .done: return "done"
      case .failed: return "failed"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ActivityStatus: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct CountdownActivityState: Hashable, Sendable {
  static let tag = "countdown"

  let title: String
  let target: EpochMillis
}

extension CountdownActivityState: Codable {
  private enum CodingKeys: String, CodingKey {
    case _tag
    case title
    case target
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    title = try container.decode(String.self, forKey: .title)
    target = try container.decode(EpochMillis.self, forKey: .target)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(Self.tag, forKey: ._tag)
    try container.encode(title, forKey: .title)
    try container.encode(target, forKey: .target)
  }
}

struct PocketActivityAttributes: Hashable, Sendable {
  let schemaVersion: Int
  let id: ActivityId
  let title: String
}

extension PocketActivityAttributes: Codable {
  private enum CodingKeys: String, CodingKey {
    case schemaVersion
    case id
    case title
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    schemaVersion = try container.decode(Int.self, forKey: .schemaVersion)
    id = try container.decode(ActivityId.self, forKey: .id)
    title = try container.decode(String.self, forKey: .title)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(schemaVersion, forKey: .schemaVersion)
    try container.encode(id, forKey: .id)
    try container.encode(title, forKey: .title)
  }
}

struct ActivityId: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) { self.rawValue = rawValue }

  init(_ rawValue: String) { self.rawValue = rawValue }

  init(from decoder: Decoder) throws {
    rawValue = try decoder.singleValueContainer().decode(String.self)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ActivityStartToken: Hashable, Sendable {
  let deviceId: DeviceId
  let token: String
}

extension ActivityStartToken: Codable {
  private enum CodingKeys: String, CodingKey {
    case deviceId
    case token
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    deviceId = try container.decode(DeviceId.self, forKey: .deviceId)
    token = try container.decode(String.self, forKey: .token)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(deviceId, forKey: .deviceId)
    try container.encode(token, forKey: .token)
  }
}

struct ActivityUpdateToken: Hashable, Sendable {
  let deviceId: DeviceId
  let activityId: ActivityId
  let token: String
}

extension ActivityUpdateToken: Codable {
  private enum CodingKeys: String, CodingKey {
    case deviceId
    case activityId
    case token
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    deviceId = try container.decode(DeviceId.self, forKey: .deviceId)
    activityId = try container.decode(ActivityId.self, forKey: .activityId)
    token = try container.decode(String.self, forKey: .token)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(deviceId, forKey: .deviceId)
    try container.encode(activityId, forKey: .activityId)
    try container.encode(token, forKey: .token)
  }
}

struct ActivityEndedLocally: Hashable, Sendable {
  let idempotencyKey: IdempotencyKey
  let activityId: ActivityId
  let reason: ActivityEndReason
  let state: ActivityState
  let endedAt: EpochMillis
}

extension ActivityEndedLocally: Codable {
  private enum CodingKeys: String, CodingKey {
    case idempotencyKey
    case activityId
    case reason
    case state
    case endedAt
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    idempotencyKey = try container.decode(IdempotencyKey.self, forKey: .idempotencyKey)
    activityId = try container.decode(ActivityId.self, forKey: .activityId)
    reason = try container.decode(ActivityEndReason.self, forKey: .reason)
    state = try container.decode(ActivityState.self, forKey: .state)
    endedAt = try container.decode(EpochMillis.self, forKey: .endedAt)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(idempotencyKey, forKey: .idempotencyKey)
    try container.encode(activityId, forKey: .activityId)
    try container.encode(reason, forKey: .reason)
    try container.encode(state, forKey: .state)
    try container.encode(endedAt, forKey: .endedAt)
  }
}

enum ActivityEndReason: Hashable, Sendable {
  case arrived
  case dismissed
  case unknown(String)

  init(rawValue: String) {
    switch rawValue {
      case "arrived": self = .arrived
      case "dismissed": self = .dismissed
      default: self = .unknown(rawValue)
    }
  }

  var rawValue: String {
    switch self {
      case .arrived: return "arrived"
      case .dismissed: return "dismissed"
      case let .unknown(rawValue): return rawValue
    }
  }
}

extension ActivityEndReason: Codable {
  init(from decoder: Decoder) throws {
    self.init(rawValue: try decoder.singleValueContainer().decode(String.self))
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.singleValueContainer()
    try container.encode(rawValue)
  }
}

struct ActivityEndAccepted: Hashable, Sendable {
  let status: Acceptance
}

extension ActivityEndAccepted: Codable {
  private enum CodingKeys: String, CodingKey {
    case status
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    status = try container.decode(Acceptance.self, forKey: .status)
  }

  func encode(to encoder: Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(status, forKey: .status)
  }
}
