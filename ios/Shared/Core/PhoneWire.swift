import Foundation

enum PhoneRequest: Hashable, Sendable {
  case subscribe(SubscribeRequest)
  case listConversations
  case sendTurn(NewTurn)
  case sendReply(Reply)
  case decideToolCall(ToolDecision)
  case createThread(NewThread)
  case getMessage(MessageRequest)
  case register(DeviceRegistration)
  case subscribeActivities(ActivitySubscription)
  case registerActivityStartToken(IdempotencyKey, ActivityStartToken)
  case registerActivityUpdateToken(IdempotencyKey, ActivityUpdateToken)
  case reportActivityEnded(ActivityEndedLocally)

  var id: String {
    switch self {
    case .subscribe: "subscribe"
    case .listConversations: "list"
    case let .sendTurn(turn): "turn:\(turn.idempotencyKey.rawValue)"
    case let .sendReply(reply): "reply:\(reply.idempotencyKey.rawValue)"
    case let .decideToolCall(decision): "decision:\(decision.idempotencyKey.rawValue)"
    case let .createThread(thread): "thread:\(thread.idempotencyKey.rawValue)"
    case let .getMessage(request): "message:\(request.messageId.rawValue)"
    case let .register(device): "register:\(device.token.prefix(12))"
    case .subscribeActivities: "activities"
    case let .registerActivityStartToken(key, _): "activity-start-token:\(key.rawValue)"
    case let .registerActivityUpdateToken(key, _): "activity-token:\(key.rawValue)"
    case let .reportActivityEnded(ended): "activity-ended:\(ended.idempotencyKey.rawValue)"
    }
  }

  var tag: String {
    switch self {
    case .subscribe: "Subscribe"
    case .listConversations: "ListConversations"
    case .sendTurn: "SendTurn"
    case .sendReply: "SendReply"
    case .decideToolCall: "DecideToolCall"
    case .createThread: "CreateThread"
    case .getMessage: "GetMessage"
    case .register: "RegisterDevice"
    case .subscribeActivities: "SubscribeActivities"
    case .registerActivityStartToken: "RegisterActivityStartToken"
    case .registerActivityUpdateToken: "RegisterActivityUpdateToken"
    case .reportActivityEnded: "ReportActivityEnded"
    }
  }
}

struct ActivitySubscription: Codable, Hashable, Sendable {
  let deviceId: DeviceId
}

enum Settlement: Hashable, Sendable {
  case accepted(Acceptance)
  case rejected(String)
  case failed(String)
}

enum SubscriptionEnd: Hashable, Sendable {
  case conversationNotFound
  case ended
  case failed(String)
}

enum RpcEvent: Hashable, Sendable {
  case events([ConversationEvent])
  case listed([Conversation])
  case turnSettled(IdempotencyKey, Settlement)
  case replySettled(IdempotencyKey, Settlement)
  case decisionSettled(IdempotencyKey, Settlement)
  case threadSettled(IdempotencyKey, Settlement)
  case messageFetched(MessageId, AgentMessage?)
  case registered
  case subscriptionEnded(SubscriptionEnd)
  case activityChanged([ServerActivityChange])
  case activitySettled(IdempotencyKey, Settlement)
  case activitiesEnded
}

enum Incoming: Hashable, Sendable {
  case chunk(requestId: String, RpcEvent)
  case exit(RpcEvent)
  case pong
  case defect(String)
}

enum PhoneWire {
  static func encode(_ request: PhoneRequest) -> Data? {
    switch request {
    case let .subscribe(payload): envelope(request, payload)
    case .listConversations: envelope(request, Optional<Int>.none)
    case let .sendTurn(payload): envelope(request, payload)
    case let .sendReply(payload): envelope(request, payload)
    case let .decideToolCall(payload): envelope(request, payload)
    case let .createThread(payload): envelope(request, payload)
    case let .getMessage(payload): envelope(request, payload)
    case let .register(payload): envelope(request, payload)
    case let .subscribeActivities(payload): envelope(request, payload)
    case let .registerActivityStartToken(_, payload): envelope(request, payload)
    case let .registerActivityUpdateToken(_, payload): envelope(request, payload)
    case let .reportActivityEnded(payload): envelope(request, payload)
    }
  }

  static func ack(_ requestId: String) -> Data? {
    try? JSONCoding.encoder.encode(["_tag": "Ack", "requestId": requestId])
  }

  static let ping: Data? = try? JSONCoding.encoder.encode(["_tag": "Ping"])

  static func decode(_ data: Data) -> Incoming? {
    guard let head = try? JSONDecoder().decode(Head.self, from: data) else { return nil }

    switch head._tag {
    case "Chunk":
      return head.requestId.flatMap { chunk(requestId: $0, data) }
    case "Exit":
      return head.requestId.flatMap { exit(requestId: $0, data) }
    case "Pong":
      return .pong
    case "Defect":
      return .defect(String(decoding: data, as: UTF8.self))
    default:
      return nil
    }
  }

  private static func chunk(requestId: String, _ data: Data) -> Incoming? {
    switch requestId {
    case "subscribe":
      return (try? JSONDecoder().decode(Chunk<ConversationEvent>.self, from: data)).map { .chunk(requestId: requestId, .events($0.values)) }
    case "activities":
      return (try? JSONDecoder().decode(Chunk<Lenient<ServerActivityChange>>.self, from: data))
        .map { .chunk(requestId: requestId, .activityChanged($0.values.compactMap(\.value))) }
    default:
      return nil
    }
  }

  private static func exit(requestId: String, _ data: Data) -> Incoming? {
    let (kind, key) = split(requestId)

    switch kind {
    case "activities":
      return .exit(.activitiesEnded)
    case "activity-start-token", "activity-token":
      return outcome(Empty.self, data).map { .exit(.activitySettled(IdempotencyKey(key), settlement($0.map { _ in .accepted }))) }
    case "activity-ended":
      return outcome(ActivityEndAccepted.self, data).map { .exit(.activitySettled(IdempotencyKey(key), settlement($0.map(\.status)))) }
    case "list":
      return outcome([Conversation].self, data).map { outcome in
        .exit(.listed((try? outcome.get()) ?? []))
      }
    case "turn":
      return outcome(TurnAccepted.self, data).map { .exit(.turnSettled(IdempotencyKey(key), settlement($0.map(\.status)))) }
    case "reply":
      return outcome(ReplyAccepted.self, data).map { .exit(.replySettled(IdempotencyKey(key), settlement($0.map(\.status)))) }
    case "decision":
      return outcome(DecisionAccepted.self, data).map { .exit(.decisionSettled(IdempotencyKey(key), settlement($0.map(\.status)))) }
    case "thread":
      return outcome(ThreadAccepted.self, data).map { .exit(.threadSettled(IdempotencyKey(key), settlement($0.map(\.status)))) }
    case "message":
      return outcome(AgentMessage.self, data).map { .exit(.messageFetched(MessageId(key), try? $0.get())) }
    case "register":
      return .exit(.registered)
    case "subscribe":
      return outcome(Empty.self, data).map { .exit(.subscriptionEnded(ending($0))) }
    default:
      return nil
    }
  }

  private static func split(_ requestId: String) -> (String, String) {
    let parts = requestId.split(separator: ":", maxSplits: 1).map(String.init)
    return (parts.first ?? requestId, parts.count > 1 ? parts[1] : "")
  }

  private static func settlement(_ outcome: Result<Acceptance, Failure>) -> Settlement {
    switch outcome {
    case let .success(status): .accepted(status)
    case let .failure(failure) where failure.isTyped: .rejected(failure.description)
    case let .failure(failure): .failed(failure.description)
    }
  }

  private static func ending(_ outcome: Result<Empty, Failure>) -> SubscriptionEnd {
    switch outcome {
    case .success: .ended
    case let .failure(failure) where failure.description == "ConversationNotFound": .conversationNotFound
    case let .failure(failure): .failed(failure.description)
    }
  }

  private static func outcome<Value: ExitValue>(_ type: Value.Type, _ data: Data) -> Result<Value, Failure>? {
    guard let frame = try? JSONDecoder().decode(ExitFrame<Value>.self, from: data) else { return nil }
    return frame.exit.result
  }

  private static func envelope<Payload: Encodable>(_ request: PhoneRequest, _ payload: Payload) -> Data? {
    try? JSONCoding.encoder.encode(Envelope(id: request.id, tag: request.tag, payload: payload))
  }

  private struct Envelope<Payload: Encodable>: Encodable {
    let id: String
    let tag: String
    let payload: Payload

    private enum Keys: String, CodingKey { case _tag, id, tag, payload, headers }

    func encode(to encoder: Encoder) throws {
      var container = encoder.container(keyedBy: Keys.self)
      try container.encode("Request", forKey: ._tag)
      try container.encode(id, forKey: .id)
      try container.encode(tag, forKey: .tag)
      try container.encode(payload, forKey: .payload)
      try container.encode([[String]](), forKey: .headers)
    }
  }

  private struct Head: Decodable {
    let _tag: String
    let requestId: String?

    private enum Keys: String, CodingKey { case _tag, requestId }

    init(from decoder: Decoder) throws {
      let container = try decoder.container(keyedBy: Keys.self)
      _tag = try container.decode(String.self, forKey: ._tag)
      requestId = (try? container.decodeIfPresent(String.self, forKey: .requestId))
        ?? (try? container.decodeIfPresent(Int.self, forKey: .requestId)).flatMap { $0.map(String.init) }
    }
  }

  private struct Chunk<Value: Decodable>: Decodable {
    let values: [Value]
  }

  private struct Lenient<Value: Decodable>: Decodable {
    let value: Value?

    init(from decoder: Decoder) throws {
      value = try? Value(from: decoder)
    }
  }

  struct Empty: ExitValue {
    static var whenAbsent: Empty? { Empty() }
  }

  struct Failure: Error, Hashable {
    let description: String
    let isTyped: Bool
  }

  private struct ExitFrame<Value: ExitValue>: Decodable {
    let exit: ExitBody<Value>
  }

  private struct ExitBody<Value: ExitValue>: Decodable {
    let result: Result<Value, Failure>

    private enum Keys: String, CodingKey { case _tag, value, cause }

    init(from decoder: Decoder) throws {
      let container = try decoder.container(keyedBy: Keys.self)
      let tag = try container.decode(String.self, forKey: ._tag)
      guard tag == "Success" else {
        let causes = (try? container.decode([Cause].self, forKey: .cause)) ?? []
        let typed = causes.first { $0._tag == "Fail" }
        result = .failure(Failure(description: typed?.error?._tag ?? causes.first?._tag ?? tag, isTyped: typed != nil))
        return
      }
      let value = ((try? container.decodeIfPresent(Value.self, forKey: .value)) ?? nil) ?? Value.whenAbsent
      result = value.map { .success($0) } ?? .failure(Failure(description: "undecodable success", isTyped: false))
    }
  }

  private struct Cause: Decodable {
    let _tag: String
    let error: Tagged?
  }

  private struct Tagged: Decodable {
    let _tag: String?
  }
}

protocol ExitValue: Decodable {
  static var whenAbsent: Self? { get }
}

extension ExitValue {
  static var whenAbsent: Self? { nil }
}

extension Array: ExitValue where Element: Decodable {}
extension TurnAccepted: ExitValue {}
extension ReplyAccepted: ExitValue {}
extension DecisionAccepted: ExitValue {}
extension ThreadAccepted: ExitValue {}
extension AgentMessage: ExitValue {}
extension ActivityEndAccepted: ExitValue {}
