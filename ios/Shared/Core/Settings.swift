import Foundation

enum AppGroup {
  static let identifier = "group.com.shanekeulen.pocket"

  static var folder: URL {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier)
      ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Pocket", isDirectory: true)
  }

  static var isShared: Bool {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: identifier) != nil
  }
}

enum ClientRole: String, Codable, Hashable, Sendable {
  case app
  case notification
}

struct Connection: Codable, Hashable, Sendable {
  let server: URL
  let token: String

  func messageURL(_ id: MessageId) -> URL? {
    var parts = URLComponents(url: server, resolvingAgainstBaseURL: false)
    parts?.scheme = server.scheme == "wss" || server.scheme == "https" ? "https" : "http"
    parts?.path = "/messages/\(id.rawValue)"
    parts?.query = nil
    return parts?.url
  }

  var socketURL: URL {
    var parts = URLComponents(url: server, resolvingAgainstBaseURL: false) ?? URLComponents()
    parts.scheme = Self.socketScheme(server.scheme)
    parts.path = parts.path.isEmpty || parts.path == "/" ? "/rpc" : parts.path
    return parts.url ?? server
  }

  func request(as role: ClientRole) -> URLRequest {
    var request = URLRequest(url: socketURL)
    request.timeoutInterval = 15
    if !token.isEmpty { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
    request.setValue(role.rawValue, forHTTPHeaderField: "X-Pocket-Client")
    return request
  }

  static func fromSetupLink(_ url: URL) -> Connection? {
    guard url.scheme == "pocket", url.host == "setup" else { return nil }
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    let value: (String) -> String? = { name in items.first { $0.name == name }?.value }
    guard let server = value("server").flatMap(URL.init(string:)), server.scheme != nil else { return nil }

    return Connection(server: server, token: value("token") ?? "")
  }

  private static func socketScheme(_ scheme: String?) -> String {
    switch scheme {
    case "https", "wss": "wss"
    default: "ws"
    }
  }
}

struct StoredSettings: Codable, Hashable, Sendable {
  let connection: Connection?
  let deviceId: DeviceId
}

enum SettingsStore {
  private static var file: URL { AppGroup.folder.appendingPathComponent("settings.json") }

  static func load() -> StoredSettings {
    let stored = (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(StoredSettings.self, from: $0) }
    let launched = launchConnection()
    let settings = StoredSettings(
      connection: launched ?? stored?.connection,
      deviceId: stored?.deviceId ?? DeviceId(UUID().uuidString)
    )
    if stored != settings { save(settings) }
    return settings
  }

  static func save(_ settings: StoredSettings) {
    try? FileManager.default.createDirectory(at: AppGroup.folder, withIntermediateDirectories: true)
    try? JSONCoding.encoder.encode(settings).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }

  static var connection: Connection? { load().connection }

  private static func launchConnection() -> Connection? {
    let defaults = UserDefaults.standard
    guard let server = defaults.string(forKey: "pocketServer").flatMap(URL.init(string:)) else { return nil }
    return Connection(server: server, token: defaults.string(forKey: "pocketToken") ?? "")
  }
}

enum LogStore {
  private static var file: URL { AppGroup.folder.appendingPathComponent("conversation.json") }

  static func load() -> ConversationLog? {
    (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(ConversationLog.self, from: $0) }
  }

  static func save(_ log: ConversationLog) {
    try? FileManager.default.createDirectory(at: AppGroup.folder, withIntermediateDirectories: true)
    try? JSONCoding.encoder.encode(log).write(to: file, options: [.atomic])
  }

  static func clear() {
    try? FileManager.default.removeItem(at: file)
  }
}
