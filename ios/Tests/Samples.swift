import Foundation

enum Samples {
  static let conversationId = ConversationId("00000000-0000-4000-8000-00000000c001")
  static let threadId = ThreadId("00000000-0000-4000-8000-00000000a001")
  static let connection = Connection(server: url("http://localhost:8795"), token: "dev")

  static func url(_ text: String) -> URL { URL(string: text) ?? URL(fileURLWithPath: text) }
  static let conversation = Conversation(id: conversationId, title: "Main", createdAt: EpochMillis(1), updatedAt: EpochMillis(2))
  static let messageId = MessageId("00000000-0000-4000-8000-0000000000e1")
  static let viewId = ViewId("00000000-0000-4000-8000-0000000000f1")
  static let homelab = AgentId("homelab")

  static func stamp(_ n: Int) -> Stamp {
    Stamp(key: IdempotencyKey(String(format: "00000000-0000-4000-8000-%012d", n)), at: EpochMillis(1_000 + n))
  }

  static func state(connection: Connection? = Samples.connection) -> AppState {
    AppState(connection: connection, deviceId: DeviceId("00000000-0000-4000-8000-0000000000d1"))
  }

  static let followUps = Node.followUps(FollowUpsNode(id: NodeId("follow"), fallback: "cheaper", visibleWhen: nil, items: ["somewhere cheaper"]))

  static let approve = Node.button(ButtonNode(id: NodeId("approve"), fallback: "Approve", visibleWhen: nil, label: "Approve", role: .primary, action: .reply(ReplyAction(value: "approve"))))

  static let note = Node.textField(TextFieldNode(id: NodeId("note"), fallback: "Reply", visibleWhen: nil, placeholder: "Reply", submitLabel: "Send", multiline: false, action: .reply(ReplyAction(value: "note"))))

  static let view = PocketView(
    schemaVersion: 1,
    root: .stack(StackNode(id: NodeId("root"), fallback: "", visibleWhen: nil, axis: .vertical, spacing: 8, children: [followUps, approve, note]))
  )

  static func message(agent: AgentId = assistantAgent, thread: ThreadId? = nil, parts: [MessagePart] = [.view(ViewPart(viewId: viewId, view: view))], status: MessageStatus = .complete) -> AgentMessage {
    AgentMessage(id: messageId, conversationId: conversationId, threadId: thread, agentId: agent, inReplyTo: nil, title: "Title", parts: parts, status: status, createdAt: EpochMillis(5))
  }

  static func snapshot(revision: Int = 1, entries: [ConversationEntry] = []) -> ConversationEvent {
    .snapshot(SnapshotEvent(revision: Revision(revision), conversation: conversation, threads: [], entries: entries))
  }

  static func log(entries: [ConversationEntry] = [.message(MessageEntry(message: message()))]) -> ConversationLog {
    ConversationLog(revision: Revision(1), conversation: conversation, threads: [], entries: entries)
  }

  static func live(_ state: AppState = Samples.state(), log: ConversationLog? = Samples.log()) -> AppState {
    let (launched, _) = Reducer.reduce(state, .launched(outbox: [], log: log))
    return Reducer.reduce(launched, .socketOpened(generation: launched.generation)).0
  }
}
