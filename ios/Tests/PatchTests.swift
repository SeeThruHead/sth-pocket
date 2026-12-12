import Foundation
import Testing

private final class BundleToken {}

struct PatchCase: Decodable, CustomTestStringConvertible {
  let name: String
  let view: PocketView
  let patch: Patch
  let outcome: Outcome

  struct Outcome: Decodable {
    let applied: PocketView?
    let rejected: PatchRejection?
  }

  var testDescription: String { name }

  static func all() -> [PatchCase] {
    let bundle = Bundle(for: BundleToken.self)
    guard let url = bundle.url(forResource: "patches", withExtension: "json"), let data = try? Data(contentsOf: url) else { return [] }
    return (try? JSONDecoder().decode([PatchCase].self, from: data)) ?? []
  }
}

@Suite("Patches agree with the protocol package")
struct PatchTests {
  @Test func theFixturesLoaded() {
    #expect(PatchCase.all().count >= 50)
  }

  @Test(arguments: PatchCase.all())
  func applyingMatchesTypeScript(_ fixture: PatchCase) {
    let result = Patching.apply(fixture.view, fixture.patch)

    switch result {
    case let .success(view):
      #expect(fixture.outcome.applied == view)
      #expect(fixture.outcome.rejected == nil)
    case let .failure(rejection):
      #expect(fixture.outcome.rejected == rejection)
      #expect(fixture.outcome.applied == nil)
    }
  }

  @Test func aViewPatchUpdatesTheMessageView() throws {
    let patch = Patch(ops: [.setProp(SetPropOp(id: NodeId("follow"), prop: PropName("items"), value: .array([.string("open late")])))])
    let message = Samples.message().applying(.viewPatch(ViewPatchPart(viewId: Samples.viewId, patch: patch)))
    let follow = try #require(message.view(Samples.viewId)?.nodes.first { $0.id == NodeId("follow") })

    #expect(follow == .followUps(FollowUpsNode(id: NodeId("follow"), fallback: "cheaper", visibleWhen: nil, items: ["open late"])))
  }

  @Test func anUnknownComponentKeepsItsFallback() throws {
    let json = #"{"schemaVersion":1,"root":{"_tag":"stack","id":"r","fallback":"","axis":"vertical","spacing":4,"children":[{"_tag":"hologram","id":"h","fallback":"A 3D model of the Pantheon"}]}}"#
    let view = try JSONDecoder().decode(PocketView.self, from: Data(json.utf8))

    #expect(view.root.children.first?.fallback == "A 3D model of the Pantheon")
    #expect(view.root.children.first.map { if case .unknown = $0 { true } else { false } } == true)
  }
}

@Suite("Wire frames")
struct WireTests {
  @Test func aRequestWithoutPayloadSendsNull() throws {
    let data = try #require(PhoneWire.encode(.listConversations))
    let text = String(decoding: data, as: UTF8.self)

    #expect(text.contains(#""payload":null"#))
    #expect(text.contains(#""tag":"ListConversations""#))
  }

  @Test func aTurnIsSentUnderItsIdempotencyKey() {
    let turn = NewTurn(idempotencyKey: Samples.stamp(1).key, conversationId: Samples.conversationId, threadId: nil, content: .text(TypedText(text: "hi")), location: nil, sentAt: EpochMillis(1), addressedTo: nil)

    #expect(PhoneRequest.sendTurn(turn).id == "turn:\(Samples.stamp(1).key.rawValue)")
  }

  @Test func decodesTheFramesTheServerSends() {
    let accepted = #"{"_tag":"Exit","requestId":"turn:00000000-0000-4000-8000-000000000001","exit":{"_tag":"Success","value":{"turnId":"6cd23e4e-d64b-4028-a6f8-f7bc2e6183b2","status":"duplicate"}}}"#
    let refused = #"{"_tag":"Exit","requestId":"reply:00000000-0000-4000-8000-000000000002","exit":{"_tag":"Failure","cause":[{"_tag":"Fail","error":{"_tag":"ConversationNotFound","conversationId":"f312e2c7-388d-4d3b-8aae-14279d621a9a"}}]}}"#
    let died = #"{"_tag":"Exit","requestId":"turn:00000000-0000-4000-8000-000000000003","exit":{"_tag":"Failure","cause":[{"_tag":"Die","defect":"boom"}]}}"#
    let listed = #"{"_tag":"Exit","requestId":"list","exit":{"_tag":"Success","value":[{"id":"00000000-0000-4000-8000-00000000c001","title":"Main","createdAt":1,"updatedAt":2}]}}"#
    let gone = #"{"_tag":"Exit","requestId":"subscribe","exit":{"_tag":"Failure","cause":[{"_tag":"Fail","error":{"_tag":"ConversationNotFound","conversationId":"x"}}]}}"#
    let chunk = #"{"_tag":"Chunk","requestId":"subscribe","values":[{"_tag":"answerPart","revision":7,"messageId":"00000000-0000-4000-8000-0000000000e1","part":{"_tag":"textDelta","text":"good "}}]}"#
    let decode = { (text: String) in PhoneWire.decode(Data(text.utf8)) }

    #expect(decode(accepted) == .exit(.turnSettled(IdempotencyKey("00000000-0000-4000-8000-000000000001"), .accepted(.duplicate))))
    #expect(decode(refused) == .exit(.replySettled(IdempotencyKey("00000000-0000-4000-8000-000000000002"), .rejected("ConversationNotFound"))))
    #expect(decode(died) == .exit(.turnSettled(IdempotencyKey("00000000-0000-4000-8000-000000000003"), .failed("Die"))))
    #expect(decode(listed) == .exit(.listed([Samples.conversation])))
    #expect(decode(gone) == .exit(.subscriptionEnded(.conversationNotFound)))
    #expect(decode(chunk) == .chunk(requestId: "subscribe", .events([
      .answerPart(AnswerPartEvent(revision: Revision(7), messageId: Samples.messageId, part: .textDelta(TextDelta(text: "good "))))
    ])))
    #expect(decode(#"{"_tag":"Pong"}"#) == .pong)
  }

  @Test func decodesDecisionThreadAndMessageExits() {
    let decided = #"{"_tag":"Exit","requestId":"decision:00000000-0000-4000-8000-000000000004","exit":{"_tag":"Success","value":{"status":"accepted"}}}"#
    let unknownCall = #"{"_tag":"Exit","requestId":"decision:00000000-0000-4000-8000-000000000005","exit":{"_tag":"Failure","cause":[{"_tag":"Fail","error":{"_tag":"ToolCallNotFound","messageId":"00000000-0000-4000-8000-0000000000e1","toolCallId":"x"}}]}}"#
    let thread = #"{"_tag":"Exit","requestId":"thread:00000000-0000-4000-8000-000000000006","exit":{"_tag":"Success","value":{"thread":{"id":"00000000-0000-4000-8000-0000000000f1","conversationId":"00000000-0000-4000-8000-00000000c001","title":"","createdAt":1,"updatedAt":1},"status":"accepted"}}}"#
    let missing = #"{"_tag":"Exit","requestId":"message:00000000-0000-4000-8000-0000000000e1","exit":{"_tag":"Failure","cause":[{"_tag":"Fail","error":{"_tag":"MessageNotFound","messageId":"00000000-0000-4000-8000-0000000000e1"}}]}}"#
    let decode = { (text: String) in PhoneWire.decode(Data(text.utf8)) }

    #expect(decode(decided) == .exit(.decisionSettled(IdempotencyKey("00000000-0000-4000-8000-000000000004"), .accepted(.accepted))))
    #expect(decode(unknownCall) == .exit(.decisionSettled(IdempotencyKey("00000000-0000-4000-8000-000000000005"), .rejected("ToolCallNotFound"))))
    #expect(decode(thread) == .exit(.threadSettled(IdempotencyKey("00000000-0000-4000-8000-000000000006"), .accepted(.accepted))))
    #expect(decode(missing) == .exit(.messageFetched(Samples.messageId, nil)))
  }

  @Test func theAppSocketSaysItIsTheApp() {
    let connection = Connection(server: Samples.url("http://pocket.example:8795/rpc/phone"), token: "abc")

    #expect(connection.request(as: .app).value(forHTTPHeaderField: "X-Pocket-Client") == "app")
    #expect(connection.request(as: .notification).value(forHTTPHeaderField: "X-Pocket-Client") == "notification")
    #expect(connection.messageURL(Samples.messageId)?.absoluteString == "http://pocket.example:8795/messages/00000000-0000-4000-8000-0000000000e1")
  }
}

@Suite("Notifications")
struct NotificationTests {
  private func info(_ message: AgentMessage?) -> PushInfo {
    PushInfo(push: PocketPush(v: 1, conversationId: Samples.conversationId, messageId: Samples.messageId, threadId: nil, inline: nil), title: "Deploy?", body: "", message: message)
  }

  @Test func actionsComeFromTheViewsButtons() {
    let buttons = NotificationActions.buttons(for: Samples.message(agent: Samples.homelab))

    #expect(buttons.map(\.title) == ["Approve"])
  }

  @Test func aButtonActionBecomesAReply() {
    let message = Samples.message(agent: Samples.homelab)
    let identifier = NotificationActions.buttons(for: message).first?.identifier ?? ""
    let item = NotificationActions.item(actionIdentifier: identifier, text: nil, info: info(message), stamp: Samples.stamp(1))

    #expect(item?.reply?.action == .reply(ReplyAction(value: "approve")))
    #expect(item?.reply?.viewId == Samples.viewId)
    #expect(item?.key == Samples.stamp(1).key)
  }

  @Test func typedTextGoesToTheViewsField() {
    let item = NotificationActions.item(actionIdentifier: PushInfo.replyAction, text: "after the backup", info: info(Samples.message(agent: Samples.homelab)), stamp: Samples.stamp(2))

    #expect(item?.reply?.nodeId == NodeId("note"))
    #expect(item?.reply?.input == "after the backup")
  }

  @Test func typedTextWithoutAFieldIsATurnToThatAgent() {
    let plain = Samples.message(agent: Samples.homelab, parts: [.text(TextPart(text: "Backup done."))])
    let item = NotificationActions.item(actionIdentifier: PushInfo.replyAction, text: "thanks", info: info(plain), stamp: Samples.stamp(3))

    #expect(item?.turn?.addressedTo == Samples.homelab)
    #expect(item?.turn?.content == .text(TypedText(text: "thanks")))
  }

  @Test func approvalCardsOfferApproveAndDeny() {
    let call = ToolCall(id: ToolCallId("deploy-1"), name: "homelab.deploy", status: .needsApproval, summary: "Deploy", detail: nil)
    let message = Samples.message(parts: [.toolCall(ToolCallPart(call: call))])
    let buttons = NotificationActions.buttons(for: message)
    let deny = NotificationActions.item(actionIdentifier: buttons.last?.identifier ?? "", text: nil, info: info(message), stamp: Samples.stamp(4))

    #expect(buttons.map(\.title) == ["Approve", "Deny"])
    #expect(deny?.decision?.toolCallId == ToolCallId("deploy-1"))
    #expect(deny?.decision?.verdict == .deny)
    #expect(deny?.reply == nil)
  }

  @Test func theExpandedCardSendsThroughTheOutboxAndSettles() {
    let (started, effects) = NotificationModel.start(info(Samples.message(agent: Samples.homelab)))
    let intent = ViewIntent(messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("approve"), action: .reply(ReplyAction(value: "approve")), input: nil)
    let (sending, sent) = NotificationModel.reduce(started, .intent(intent, Samples.stamp(5)))
    let (settled, _) = NotificationModel.reduce(sending, .delivered([Samples.stamp(5).key]))

    #expect(effects.count == 1)
    #expect(sending.pending == [NodeId("approve")])
    #expect(sent.count == 1)
    #expect(settled.pending.isEmpty)
    #expect(settled.status == "Sent.")
  }

  @Test func theInlineSubsetIsReplacedByTheFetchedTree() {
    let (started, startEffects) = NotificationModel.start(info(nil))
    let (fetched, effects) = NotificationModel.reduce(started, .fetched(Samples.message()))

    #expect(started.message == nil)
    #expect(startEffects.isEmpty)
    #expect(fetched.message == Samples.message())
    #expect(effects == [.showActions(Samples.message())])
  }
}
