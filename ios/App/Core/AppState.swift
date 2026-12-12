import Foundation

enum Link: Hashable, Sendable {
  case idle
  case connecting
  case live
  case waiting(attempt: Int)
}

enum Sheet: Hashable, Sendable {
  case threads
  case messages
  case settings
}

enum LocationAccess: Hashable, Sendable {
  case unknown
  case denied
  case allowed
}

struct FieldKey: Hashable, Sendable {
  let messageId: MessageId
  let nodeId: NodeId
}

struct SettingsDraft: Hashable, Sendable {
  let server: String
  let token: String

  static func of(_ connection: Connection?) -> SettingsDraft {
    SettingsDraft(server: connection?.server.absoluteString ?? "", token: connection?.token ?? "")
  }

  var connection: Connection? {
    guard let url = URL(string: server.trimmingCharacters(in: .whitespaces)), url.scheme != nil, url.host != nil else { return nil }
    return Connection(server: url, token: token.trimmingCharacters(in: .whitespaces))
  }
}

struct AppState: Hashable, Sendable {
  var connection: Connection?
  var deviceId: DeviceId
  var link: Link = .idle
  var generation = 0
  var attempts = 0
  var log: ConversationLog?
  var outbox: [OutboxItem] = []
  var inFlight: Set<IdempotencyKey> = []
  var selectedThread: ThreadId?
  var draftThreads: [TopicThread] = []
  var draft = ""
  var fields: [FieldKey: String] = [:]
  var locals: [ViewId: [String: String]] = [:]
  var expanded: Set<ToolCallId> = []
  var sheet: Sheet?
  var settingsDraft = SettingsDraft(server: "", token: "")
  var locationAccess: LocationAccess = .unknown
  var locationOn = true
  var location: Location?
  var placeName: String?
  var namedAt: Coordinate?
  var pushToken: String?
  var registeredToken: String?
  var activities: [ActivityId: LiveActivity] = [:]
  var localActivities: [ActivityId: LocalActivity] = [:]
  var endedOnServer: [ActivityId: ServerEnd] = [:]
  var waitNoticed: Set<ActivityId> = []
  var activityStartToken: String?
  var problem: String?

  init(connection: Connection?, deviceId: DeviceId) {
    self.connection = connection
    self.deviceId = deviceId
    self.settingsDraft = .of(connection)
  }
}

enum AppAction: Hashable, Sendable {
  case launched(outbox: [OutboxItem], log: ConversationLog?)
  case foregrounded(outbox: [OutboxItem])
  case becameActive(at: EpochMillis)
  case connectionSet(Connection)
  case socketOpened(generation: Int, at: EpochMillis)
  case socketClosed(generation: Int, reason: String)
  case rpc(generation: Int, RpcEvent)
  case reconnectDue
  case draftChanged(String)
  case sendTapped(Stamp)
  case intent(ViewIntent, Stamp)
  case fieldChanged(FieldKey, String)
  case toolCallToggled(ToolCallId)
  case toolDecided(MessageId, ToolCallId, approve: Bool, Stamp)
  case directionsTapped(Coordinate)
  case threadSelected(ThreadId?)
  case newThreadTapped(ThreadId, Stamp)
  case sheetShown(Sheet?)
  case settingsEdited(SettingsDraft)
  case settingsSaved
  case locationAccessChanged(LocationAccess)
  case locationUpdated(Location, Stamp)
  case placeNamed(String?)
  case locationToggled(Bool)
  case pushTokenArrived(String)
  case activityAppeared(ActivityId, title: String, ActivityState)
  case activityStartFailed(ActivityId)
  case activityPushed(ActivityId, ActivityState)
  case activityLifecycle(ActivityId, ActivityLifecycle, Stamp)
  case activityStartTokenArrived(String, Stamp)
  case activityUpdateTokenArrived(ActivityId, String, Stamp)
  case directionsFound(ActivityId, RouteDirections, Stamp)
  case snapshotRendered(ActivityId, MapSnapshotRef)
  case problemDismissed
}

enum AppEffect: Hashable, Sendable {
  case connect(Connection, generation: Int)
  case closeSocket
  case send(PhoneRequest)
  case saveOutbox(OutboxItem)
  case deleteOutbox(IdempotencyKey)
  case saveLog(ConversationLog)
  case saveConnection(Connection)
  case reconnectAfter(seconds: Double)
  case openFirst([URL])
  case startLocation
  case nameLocation(Coordinate)
  case watchActivities
  case startActivity(PocketActivityAttributes, ActivityState, staleAt: EpochMillis?)
  case updateActivity(ActivityId, ActivityState, staleAt: EpochMillis?)
  case endActivity(ActivityId, ActivityState, ActivityDismissal)
  case notifyLocally(LocalNotice)
  case withdrawLocalNotice(String)
  case trackRoute(Bool)
  case findDirections(DirectionsRequest)
  case renderSnapshot(SnapshotRequest)
}
