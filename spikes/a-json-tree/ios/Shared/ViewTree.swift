import Foundation

enum ViewTree {
  static let schemaVersion = 1
}

enum Tint: String, Codable, Sendable {
  case amber, green, red, blue, gray
}

struct LocalCondition: Codable, Hashable, Sendable {
  let key: String
  let equals: String
}

struct KeyValueRow: Codable, Hashable, Sendable {
  let key: String
  let value: String
}

enum Action: Codable, Hashable, Sendable {
  case reply(value: String, field: String?)
  case openUrl(url: String)
  case setLocal(key: String, value: String)
  case say(text: String)
  case unknown(tag: String)

  private enum Keys: String, CodingKey { case _tag, value, field, url, key, text }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    let tag = try c.decode(String.self, forKey: ._tag)
    switch tag {
    case "reply":
      self = .reply(value: try c.decode(String.self, forKey: .value), field: try c.decodeIfPresent(String.self, forKey: .field))
    case "openUrl":
      self = .openUrl(url: try c.decode(String.self, forKey: .url))
    case "say":
      self = .say(text: try c.decode(String.self, forKey: .text))
    case "setLocal":
      self = .setLocal(key: try c.decode(String.self, forKey: .key), value: try c.decode(String.self, forKey: .value))
    default:
      self = .unknown(tag: tag)
    }
  }

  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    switch self {
    case let .reply(value, field):
      try c.encode("reply", forKey: ._tag)
      try c.encode(value, forKey: .value)
      try c.encodeIfPresent(field, forKey: .field)
    case let .openUrl(url):
      try c.encode("openUrl", forKey: ._tag)
      try c.encode(url, forKey: .url)
    case let .say(text):
      try c.encode("say", forKey: ._tag)
      try c.encode(text, forKey: .text)
    case let .setLocal(key, value):
      try c.encode("setLocal", forKey: ._tag)
      try c.encode(key, forKey: .key)
      try c.encode(value, forKey: .value)
    case let .unknown(tag):
      try c.encode(tag, forKey: ._tag)
    }
  }
}

enum TextStyle: String, Codable, Sendable { case title, headline, body, caption }
enum ButtonRole: String, Codable, Sendable { case primary, secondary, destructive }
enum Axis: String, Codable, Sendable { case vertical, horizontal }

indirect enum Kind: Hashable, Sendable {
  case stack(axis: Axis, spacing: Double, children: [Node])
  case text(text: String, style: TextStyle, tint: Tint?)
  case markdown(String)
  case chip(label: String, tint: Tint)
  case keyvalue([KeyValueRow])
  case image(url: String, alt: String, height: Double)
  case button(label: String, role: ButtonRole, action: Action)
  case textfield(id: String, placeholder: String, submitLabel: String, action: Action)
  case spacer
  case divider
  case web(html: String, height: Double)
  case placeCard(place: PlaceSummary, category: String, address: String, hours: String)
  case map(height: Double, pins: [MapPin])
  case placeList([PlaceSummary])
  case followUps([String])
  case unknown(tag: String)
}

struct Node: Codable, Hashable, Sendable {
  let id: String?
  let visibleWhen: LocalCondition?
  let kind: Kind

  private enum Keys: String, CodingKey {
    case _tag, id, visibleWhen, axis, spacing, children, text, style, tint, markdown, label, rows, url, alt, height
    case role, action, placeholder, submitLabel, html, place, category, address, hours, pins, places, items
  }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    let tag = try c.decode(String.self, forKey: ._tag)
    id = try c.decodeIfPresent(String.self, forKey: .id)
    visibleWhen = try c.decodeIfPresent(LocalCondition.self, forKey: .visibleWhen)
    kind = try Self.kind(tag: tag, c)
  }

  private static func kind(tag: String, _ c: KeyedDecodingContainer<Keys>) throws -> Kind {
    switch tag {
    case "stack":
      return .stack(
        axis: try c.decode(Axis.self, forKey: .axis),
        spacing: try c.decode(Double.self, forKey: .spacing),
        children: try c.decode([Node].self, forKey: .children)
      )
    case "text":
      return .text(
        text: try c.decode(String.self, forKey: .text),
        style: try c.decode(TextStyle.self, forKey: .style),
        tint: try c.decodeIfPresent(Tint.self, forKey: .tint)
      )
    case "markdown": return .markdown(try c.decode(String.self, forKey: .markdown))
    case "chip": return .chip(label: try c.decode(String.self, forKey: .label), tint: try c.decode(Tint.self, forKey: .tint))
    case "keyvalue": return .keyvalue(try c.decode([KeyValueRow].self, forKey: .rows))
    case "image":
      return .image(
        url: try c.decode(String.self, forKey: .url),
        alt: try c.decode(String.self, forKey: .alt),
        height: try c.decode(Double.self, forKey: .height)
      )
    case "button":
      return .button(
        label: try c.decode(String.self, forKey: .label),
        role: try c.decode(ButtonRole.self, forKey: .role),
        action: try c.decode(Action.self, forKey: .action)
      )
    case "textfield":
      return .textfield(
        id: try c.decode(String.self, forKey: .id),
        placeholder: try c.decode(String.self, forKey: .placeholder),
        submitLabel: try c.decode(String.self, forKey: .submitLabel),
        action: try c.decode(Action.self, forKey: .action)
      )
    case "spacer": return .spacer
    case "divider": return .divider
    case "web": return .web(html: try c.decode(String.self, forKey: .html), height: try c.decode(Double.self, forKey: .height))
    case "placeCard":
      return .placeCard(
        place: try c.decode(PlaceSummary.self, forKey: .place),
        category: try c.decode(String.self, forKey: .category),
        address: try c.decode(String.self, forKey: .address),
        hours: try c.decode(String.self, forKey: .hours)
      )
    case "map": return .map(height: try c.decode(Double.self, forKey: .height), pins: try c.decode([MapPin].self, forKey: .pins))
    case "placeList": return .placeList(try c.decode([PlaceSummary].self, forKey: .places))
    case "followUps": return .followUps(try c.decode([String].self, forKey: .items))
    default: return .unknown(tag: tag)
    }
  }

  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: Keys.self)
    try c.encodeIfPresent(id, forKey: .id)
    try c.encodeIfPresent(visibleWhen, forKey: .visibleWhen)
    switch kind {
    case let .stack(axis, spacing, children):
      try c.encode("stack", forKey: ._tag)
      try c.encode(axis, forKey: .axis)
      try c.encode(spacing, forKey: .spacing)
      try c.encode(children, forKey: .children)
    case let .text(text, style, tint):
      try c.encode("text", forKey: ._tag)
      try c.encode(text, forKey: .text)
      try c.encode(style, forKey: .style)
      try c.encodeIfPresent(tint, forKey: .tint)
    case let .markdown(markdown):
      try c.encode("markdown", forKey: ._tag)
      try c.encode(markdown, forKey: .markdown)
    case let .chip(label, tint):
      try c.encode("chip", forKey: ._tag)
      try c.encode(label, forKey: .label)
      try c.encode(tint, forKey: .tint)
    case let .keyvalue(rows):
      try c.encode("keyvalue", forKey: ._tag)
      try c.encode(rows, forKey: .rows)
    case let .image(url, alt, height):
      try c.encode("image", forKey: ._tag)
      try c.encode(url, forKey: .url)
      try c.encode(alt, forKey: .alt)
      try c.encode(height, forKey: .height)
    case let .button(label, role, action):
      try c.encode("button", forKey: ._tag)
      try c.encode(label, forKey: .label)
      try c.encode(role, forKey: .role)
      try c.encode(action, forKey: .action)
    case let .textfield(id, placeholder, submitLabel, action):
      try c.encode("textfield", forKey: ._tag)
      try c.encode(id, forKey: .id)
      try c.encode(placeholder, forKey: .placeholder)
      try c.encode(submitLabel, forKey: .submitLabel)
      try c.encode(action, forKey: .action)
    case .spacer: try c.encode("spacer", forKey: ._tag)
    case .divider: try c.encode("divider", forKey: ._tag)
    case let .web(html, height):
      try c.encode("web", forKey: ._tag)
      try c.encode(html, forKey: .html)
      try c.encode(height, forKey: .height)
    case let .placeCard(place, category, address, hours):
      try c.encode("placeCard", forKey: ._tag)
      try c.encode(place, forKey: .place)
      try c.encode(category, forKey: .category)
      try c.encode(address, forKey: .address)
      try c.encode(hours, forKey: .hours)
    case let .map(height, pins):
      try c.encode("map", forKey: ._tag)
      try c.encode(height, forKey: .height)
      try c.encode(pins, forKey: .pins)
    case let .placeList(places):
      try c.encode("placeList", forKey: ._tag)
      try c.encode(places, forKey: .places)
    case let .followUps(items):
      try c.encode("followUps", forKey: ._tag)
      try c.encode(items, forKey: .items)
    case let .unknown(tag): try c.encode(tag, forKey: ._tag)
    }
  }

  var buttons: [(label: String, action: Action)] {
    switch kind {
    case let .stack(_, _, children): return children.flatMap(\.buttons)
    case let .button(label, _, action): return [(label, action)]
    default: return []
    }
  }
}

struct ViewDocument: Codable, Hashable, Sendable {
  let schemaVersion: Int
  let messageId: String
  let revision: Int
  let title: String
  let summary: String
  let root: Node
}

struct PushInfo: Codable, Sendable {
  let v: Int
  let messageId: String
  let revision: Int
  let viewUrl: String
  let replyUrl: String
  let inline: Node?

  static let userInfoKey = "pocket"
  static let fullKey = "pocketFull"

  static func of(_ userInfo: [AnyHashable: Any]) -> PushInfo? {
    guard let raw = userInfo[userInfoKey] else { return nil }
    guard let data = try? JSONSerialization.data(withJSONObject: raw) else { return nil }

    return try? JSONDecoder().decode(PushInfo.self, from: data)
  }

  static func fullDocument(_ userInfo: [AnyHashable: Any]) -> ViewDocument? {
    guard let raw = userInfo[fullKey] as? String else { return nil }

    return try? JSONDecoder().decode(ViewDocument.self, from: Data(raw.utf8))
  }
}

struct Coordinate: Codable, Hashable, Sendable {
  let lat: Double
  let lng: Double
}

struct PlaceSummary: Codable, Hashable, Sendable {
  let id: String
  let name: String
  let photoUrl: String
  let rating: Double
  let distanceMeters: Double
  let openNow: Bool
  let at: Coordinate
}

struct MapPin: Codable, Hashable, Sendable {
  let id: String
  let name: String
  let at: Coordinate
}
