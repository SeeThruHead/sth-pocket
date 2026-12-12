import Foundation
import Testing

private final class FixtureBundle {}

struct ActivityFixtures: Decodable, Sendable {
  let states: [Named<StateFixture>]
  let changes: [Named<ChangeFixture>]
  let snapshots: [Named<SnapshotFixture>]
  let pushes: [Named<PushFixture>]

  struct Named<Body: Decodable & Sendable>: Decodable, Sendable, CustomTestStringConvertible {
    let name: String
    let body: Body

    var testDescription: String { name }

    init(from decoder: Decoder) throws {
      name = try decoder.container(keyedBy: NameKey.self).decode(String.self, forKey: .name)
      body = try Body(from: decoder)
    }

    private enum NameKey: String, CodingKey { case name }
  }

  struct StateFixture: Decodable, Sendable {
    let state: ActivityState
  }

  struct ChangeFixture: Decodable, Sendable {
    let change: ServerActivityChange
    let raw: Data

    private enum Keys: String, CodingKey { case change }

    init(from decoder: Decoder) throws {
      let container = try decoder.container(keyedBy: Keys.self)
      change = try container.decode(ServerActivityChange.self, forKey: .change)
      raw = try JSONCoding.encoder.encode(try container.decode(JSONValue.self, forKey: .change))
    }
  }

  struct SnapshotFixture: Decodable, Sendable {
    let raw: Data

    private enum Keys: String, CodingKey { case event }

    init(from decoder: Decoder) throws {
      raw = try JSONCoding.encoder.encode(try decoder.container(keyedBy: Keys.self).decode(JSONValue.self, forKey: .event))
    }
  }

  struct PushFixture: Decodable, Sendable {
    let payload: Payload

    struct Payload: Decodable, Sendable {
      let aps: Aps
    }

    struct Aps: Decodable, Sendable {
      let event: String
      let contentState: ActivityState
      let attributesType: String?
      let attributes: PocketActivityAttributes?

      private enum Keys: String, CodingKey {
        case event
        case contentState = "content-state"
        case attributesType = "attributes-type"
        case attributes
      }

      init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: Keys.self)
        event = try container.decode(String.self, forKey: .event)
        contentState = try container.decode(ActivityState.self, forKey: .contentState)
        attributesType = try container.decodeIfPresent(String.self, forKey: .attributesType)
        attributes = try container.decodeIfPresent(PocketActivityAttributes.self, forKey: .attributes)
      }
    }
  }

  static func load() -> ActivityFixtures? {
    let bundle = Bundle(for: FixtureBundle.self)
    guard let url = bundle.url(forResource: "activities", withExtension: "json"), let data = try? Data(contentsOf: url) else { return nil }
    return try? JSONDecoder().decode(ActivityFixtures.self, from: data)
  }
}

@Suite("Activity fixtures from the protocol package")
struct ActivityFixtureTests {
  static let fixtures = ActivityFixtures.load()
  static let attributes = PocketActivityAttributes.of(ActivityId("fixture"), title: "From the attributes")

  @Test func theFixturesLoaded() {
    #expect((Self.fixtures?.states.count ?? 0) >= 9)
    #expect((Self.fixtures?.changes.count ?? 0) >= 7)
    #expect((Self.fixtures?.pushes.count ?? 0) >= 7)
  }

  @Test(arguments: fixtures?.states ?? [])
  func theWidgetShowsEveryState(_ fixture: ActivityFixtures.Named<ActivityFixtures.StateFixture>) throws {
    let card = Card.of(Self.attributes, fixture.body.state)
    let reencoded = try JSONDecoder().decode(ActivityState.self, from: JSONCoding.encoder.encode(fixture.body.state))

    #expect(reencoded == fixture.body.state)
    switch (fixture.body.state, card) {
    case (.route, .route), (.progress, .progress), (.countdown, .countdown): break
    case (.unknown, let .progress(progress)): #expect(progress.title == "From the attributes")
    default: Issue.record("\(fixture.name) became \(card)")
    }
  }

  @Test func aNewerKindShowsAsProgressWithItsTitle() {
    let newer = Self.fixtures?.states.first { $0.name == "a kind newer than the app" }

    #expect(newer?.body.state == .unknown(UnknownActivityState(tag: "delivery")))
  }

  @Test func arrivedAndDoneStatesReadAsFinished() {
    let cards = (Self.fixtures?.states ?? []).map { ($0.name, Card.of(Self.attributes, $0.body.state)) }
    let arrived = cards.first { $0.0 == "route arrived" }?.1
    let failed = cards.first { $0.0 == "deploy failed" }?.1

    #expect(arrived.map { if case let .route(route) = $0 { route.arrived } else { false } } == true)
    #expect(failed.map { if case let .progress(progress) = $0 { progress.status == .failed } else { false } } == true)
  }

  @Test(arguments: fixtures?.changes ?? [])
  func everySocketChangeDecodes(_ fixture: ActivityFixtures.Named<ActivityFixtures.ChangeFixture>) {
    let frame = Data(#"{"_tag":"Chunk","requestId":"activities","values":["#.utf8) + fixture.body.raw + Data("]}".utf8)

    #expect(PhoneWire.decode(frame) == .chunk(requestId: "activities", .activityChanged([fixture.body.change])))
    #expect(fixture.body.change.changedId == ActivityId("trip-colosseum"))
  }

  @Test func aSnapshotDecodesWithEveryLiveActivity() {
    let snapshots = (Self.fixtures?.snapshots ?? []).map { fixture -> [ActivityId]? in
      let frame = Data(#"{"_tag":"Chunk","requestId":"activities","values":["#.utf8) + fixture.body.raw + Data("]}".utf8)
      guard case let .chunk(_, .activityChanged(changes)) = PhoneWire.decode(frame), case let .snapshot(live) = changes.first else { return nil }
      return live.map(\.id)
    }

    #expect(snapshots == [[], [ActivityId("trip-colosseum"), ActivityId("deploy-42")]])
  }

  @Test func dismissalsCarryOver() {
    let dismissals = (Self.fixtures?.changes ?? []).compactMap { fixture -> ActivityDismissal? in
      guard case let .end(_, _, dismissal) = fixture.body.change else { return nil }
      return dismissal
    }

    #expect(dismissals == [.byDefault, .immediate, .after(seconds: 1800), .after(seconds: 7200)])
  }

  @Test(arguments: fixtures?.pushes ?? [])
  func everyLiveActivityPushDecodes(_ fixture: ActivityFixtures.Named<ActivityFixtures.PushFixture>) {
    let aps = fixture.body.payload.aps

    #expect(["start", "update", "end"].contains(aps.event))
    #expect(aps.event != "start" || aps.attributesType == "PocketActivityAttributes")
    #expect(aps.event != "start" || aps.attributes?.schemaVersion == PocketProtocol.activitySchemaVersion)
  }
}

private extension ServerActivityChange {
  var changedId: ActivityId? {
    switch self {
    case .snapshot: nil
    case let .start(id, _, _, _), let .update(id, _, _), let .end(id, _, _): id
    }
  }
}
