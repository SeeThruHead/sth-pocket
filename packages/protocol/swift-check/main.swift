import Foundation

struct Fixtures: Codable {
  let views: [PocketView]
  let pushes: [PushPayload]
  let events: [ConversationEvent]
  let future: [Node]
  let activities: [ActivityState]
  let attributes: [PocketActivityAttributes]
  let endings: [ActivityEndedLocally]
}

let input = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let fixtures = try JSONDecoder().decode(Fixtures.self, from: input)
let encoder = JSONEncoder()
encoder.outputFormatting = [.sortedKeys]
FileHandle.standardOutput.write(try encoder.encode(fixtures))
