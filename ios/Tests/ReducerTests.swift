import Foundation
import Testing

@Suite("Store reducer")
struct ReducerTests {
  @Test func launchingConnectsAndAsksForLocation() {
    let (state, effects) = Reducer.reduce(Samples.state(), .launched(outbox: [], log: nil))

    #expect(state.link == .connecting)
    #expect(effects == [.connect(Samples.connection, generation: 1), .startLocation, .watchActivities])
  }

  @Test func launchingWithoutAServerStaysIdle() {
    let (state, effects) = Reducer.reduce(Samples.state(connection: nil), .launched(outbox: [], log: nil))

    #expect(state.link == .idle)
    #expect(effects == [.startLocation, .watchActivities])
  }

  @Test func openingWithoutAConversationListsThem() {
    let (launched, _) = Reducer.reduce(Samples.state(), .launched(outbox: [], log: nil))
    let (state, effects) = Reducer.reduce(launched, .socketOpened(generation: 1, at: EpochMillis(0)))

    #expect(state.link == .live)
    #expect(effects == [.send(.listConversations), Samples.subscribeActivities])
  }

  @Test func listingPicksTheLatestAndSubscribes() {
    let older = Conversation(id: ConversationId("00000000-0000-4000-8000-0000000000c2"), title: "Old", createdAt: EpochMillis(1), updatedAt: EpochMillis(1))
    let (state, effects) = Reducer.reduce(Samples.live(log: nil), .rpc(generation: 1, .listed([older, Samples.conversation])))

    #expect(state.log?.conversation.id == Samples.conversationId)
    #expect(effects == [.send(.subscribe(SubscribeRequest(conversationId: Samples.conversationId, sinceRevision: nil)))])
  }

  @Test func reopeningSubscribesFromTheKnownRevision() {
    let (launched, _) = Reducer.reduce(Samples.state(), .launched(outbox: [], log: Samples.log()))
    let (_, effects) = Reducer.reduce(launched, .socketOpened(generation: 1, at: EpochMillis(0)))

    #expect(effects == [.send(.subscribe(SubscribeRequest(conversationId: Samples.conversationId, sinceRevision: Revision(1)))), Samples.subscribeActivities])
  }

  @Test func eventsFromAnOldSocketAreIgnored() {
    let live = Samples.live()
    let (state, effects) = Reducer.reduce(live, .rpc(generation: 0, .events([Samples.snapshot(revision: 9)])))

    #expect(state == live)
    #expect(effects.isEmpty)
  }

  @Test func aClosedSocketWaitsWithBackoffThenReconnects() {
    let (waiting, effects) = Reducer.reduce(Samples.live(), .socketClosed(generation: 1, reason: "gone"))
    let (again, _) = Reducer.reduce(waiting, .socketClosed(generation: 1, reason: "gone"))
    let (reconnecting, reconnect) = Reducer.reduce(waiting, .reconnectDue)

    #expect(waiting.link == .waiting(attempt: 1))
    #expect(effects == [.reconnectAfter(seconds: 0.5)])
    #expect(again.attempts == 2)
    #expect(reconnect == [.connect(Samples.connection, generation: 2)])
    #expect(reconnecting.link == .connecting)
  }

  @Test func backoffDoublesAndCaps() {
    #expect([1, 2, 3, 4, 8, 20].map { Backoff.delay(attempt: $0) } == [0.5, 1, 2, 4, 30, 30])
  }

  @Test func snapshotThenStreamedDeltasBuildTheAnswer() {
    let streaming = Samples.message(parts: [], status: .streaming)
    let events: [ConversationEvent] = [
      Samples.snapshot(revision: 3, entries: [.message(MessageEntry(message: streaming))]),
      .answerPart(AnswerPartEvent(revision: Revision(4), messageId: Samples.messageId, part: .textDelta(TextDelta(text: "Three ")))),
      .answerPart(AnswerPartEvent(revision: Revision(5), messageId: Samples.messageId, part: .textDelta(TextDelta(text: "spots.")))),
      .answerPart(AnswerPartEvent(revision: Revision(5), messageId: Samples.messageId, part: .textDelta(TextDelta(text: " again")))),
      .answerPart(AnswerPartEvent(revision: Revision(6), messageId: Samples.messageId, part: .finished(FinishedPart(reason: .done))))
    ]
    let (state, effects) = Reducer.reduce(Samples.live(log: nil), .rpc(generation: 1, .events(events)))
    let message = state.log?.message(Samples.messageId)

    #expect(message?.text == "Three spots.")
    #expect(message?.status == .complete)
    #expect(state.log?.revision == Revision(6))
    #expect(effects.count == 1)
  }

  @Test func aToolCallPartIsReplacedInPlace() {
    let running = ToolCall(id: ToolCallId("t1"), name: "places.search", status: .running, summary: "searching", detail: nil)
    let done = ToolCall(id: ToolCallId("t1"), name: "places.search", status: .done, summary: "3 found", detail: "{}")
    let message = Samples.message(parts: [], status: .streaming).applying(.toolCall(ToolCallPart(call: running))).applying(.toolCall(ToolCallPart(call: done)))

    #expect(message.parts == [.toolCall(ToolCallPart(call: done))])
  }
}

@Suite("Outbox")
struct OutboxTests {
  @Test func aTurnIsSavedBeforeItIsSent() throws {
    let live = with(Samples.live()) { $0.draft = "Where should I eat?" }
    let (state, effects) = Reducer.reduce(live, .sendTapped(Samples.stamp(1)))
    let item = try #require(state.outbox.first)

    #expect(state.outbox.count == 1)
    #expect(state.draft.isEmpty)
    #expect(effects == [.saveOutbox(item), .send(item.request)])
  }

  @Test func offlineTurnsAreSavedAndNotSent() {
    let offline = with(Samples.state()) { $0.log = Samples.log(); $0.draft = "Hello" }
    let (state, effects) = Reducer.reduce(offline, .sendTapped(Samples.stamp(1)))

    #expect(state.outbox.count == 1)
    #expect(effects.count == 1)
    #expect(effects.first.map { if case .saveOutbox = $0 { true } else { false } } == true)
  }

  @Test func reconnectingResendsEachWaitingItemOnce() {
    let offline = with(Samples.state()) { $0.log = Samples.log() }
    let (queued, _) = Reducer.reduce(offline, [
      .draftChanged("one"), .sendTapped(Samples.stamp(1)),
      .draftChanged("two"), .sendTapped(Samples.stamp(2)),
      .launched(outbox: [], log: Samples.log())
    ])
    let (live, opened) = Reducer.reduce(queued, .socketOpened(generation: queued.generation, at: EpochMillis(0)))
    let (_, foregrounded) = Reducer.reduce(live, .foregrounded(outbox: live.outbox))
    let sends = opened.filter { if case .send(.sendTurn) = $0 { true } else { false } }

    #expect(sends.count == 2)
    #expect(Set(sends).count == 2)
    #expect(foregrounded.isEmpty)
    #expect(live.inFlight == Set(queued.outbox.map(\.key)))
  }

  @Test func anAcknowledgementDropsTheItem() {
    let (sent, _) = Reducer.reduce(with(Samples.live()) { $0.draft = "Hi" }, .sendTapped(Samples.stamp(1)))
    let key = Samples.stamp(1).key
    let (state, effects) = Reducer.reduce(sent, .rpc(generation: 1, .turnSettled(key, .accepted(.accepted))))

    #expect(state.outbox.isEmpty)
    #expect(state.inFlight.isEmpty)
    #expect(effects == [.deleteOutbox(key)])
  }

  @Test func aDuplicateAcknowledgementAlsoDropsTheItem() {
    let (sent, _) = Reducer.reduce(with(Samples.live()) { $0.draft = "Hi" }, .sendTapped(Samples.stamp(1)))
    let (state, _) = Reducer.reduce(sent, .rpc(generation: 1, .turnSettled(Samples.stamp(1).key, .accepted(.duplicate))))

    #expect(state.outbox.isEmpty)
  }

  @Test func aFailedSendStaysForTheNextConnection() {
    let (sent, _) = Reducer.reduce(with(Samples.live()) { $0.draft = "Hi" }, .sendTapped(Samples.stamp(1)))
    let (failed, effects) = Reducer.reduce(sent, .rpc(generation: 1, .turnSettled(Samples.stamp(1).key, .failed("Die"))))
    let (closed, _) = Reducer.reduce(failed, .socketClosed(generation: 1, reason: "x"))
    let (reconnecting, _) = Reducer.reduce(closed, .reconnectDue)
    let (_, resent) = Reducer.reduce(reconnecting, .socketOpened(generation: reconnecting.generation, at: EpochMillis(0)))

    #expect(failed.outbox.count == 1)
    #expect(effects.isEmpty)
    #expect(resent.contains(.send(sent.outbox[0].request)))
  }

  @Test func aRefusedSendIsDroppedAndShown() {
    let (sent, _) = Reducer.reduce(with(Samples.live()) { $0.draft = "Hi" }, .sendTapped(Samples.stamp(1)))
    let (state, _) = Reducer.reduce(sent, .rpc(generation: 1, .turnSettled(Samples.stamp(1).key, .rejected("ConversationNotFound"))))

    #expect(state.outbox.isEmpty)
    #expect(state.problem?.contains("ConversationNotFound") == true)
  }

  @Test func itemsSavedByAnExtensionAreSentWhenTheAppComesBack() {
    let reply = Reply(idempotencyKey: Samples.stamp(7).key, conversationId: Samples.conversationId, messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("approve"), action: .reply(ReplyAction(value: "approve")), input: nil, sentAt: EpochMillis(9))
    let (state, effects) = Reducer.reduce(Samples.live(), .foregrounded(outbox: [.reply(reply)]))

    #expect(state.outbox.count == 1)
    #expect(effects == [.send(.sendReply(reply))])
  }

  @Test func thePendingTurnShowsUntilTheLogHasIt() throws {
    let (sent, _) = Reducer.reduce(with(Samples.live()) { $0.draft = "Hi" }, .sendTapped(Samples.stamp(1)))
    let turn = Turn(idempotencyKey: Samples.stamp(1).key, conversationId: Samples.conversationId, threadId: nil, content: .text(TypedText(text: "Hi")), location: nil, sentAt: EpochMillis(1), id: TurnId("00000000-0000-4000-8000-0000000000b1"), addressedTo: assistantAgent)
    let added = ConversationEvent.entryAdded(EntryAddedEvent(revision: Revision(2), entry: .turn(TurnEntry(turn: turn))))
    let (logged, _) = Reducer.reduce(sent, .rpc(generation: 1, .events([added])))

    #expect(Feed.chat(sent).last == .pending(try #require(sent.outbox.first?.turn), sending: true))
    #expect(Feed.chat(logged).last == .turn(turn))
    #expect(Feed.chat(logged).count == 2)
  }

  @Test func theFileStoreKeepsItemsUntilDeleted() throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    let store = OutboxStore(folder: folder)
    let reply = Reply(idempotencyKey: Samples.stamp(3).key, conversationId: Samples.conversationId, messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("n"), action: .reply(ReplyAction(value: "x")), input: nil, sentAt: EpochMillis(3))
    let turn = NewTurn(idempotencyKey: Samples.stamp(2).key, conversationId: Samples.conversationId, threadId: nil, content: .text(TypedText(text: "t")), location: nil, sentAt: EpochMillis(2), addressedTo: nil)

    store.save(.reply(reply))
    store.save(.turn(turn))
    store.save(.turn(turn))
    let saved = store.all()
    store.delete(turn.idempotencyKey)

    #expect(saved == [.turn(turn), .reply(reply)])
    #expect(store.all() == [.reply(reply)])
  }
}

@Suite("Views in the chat")
struct IntentTests {
  @Test func aFollowUpSendsATurnInTheSameThreadWithLocation() {
    let message = Samples.message(thread: Samples.threadId)
    let located = with(Samples.live(log: Samples.log(entries: [.message(MessageEntry(message: message))]))) {
      $0.location = Location(at: Coordinate(lat: 41.9, lng: 12.47), accuracyMetres: 10, capturedAt: EpochMillis(1))
      $0.locationAccess = .allowed
    }
    let intent = ViewIntent(messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("follow"), action: .sendTurn(SendTurnAction(text: "somewhere cheaper")), input: nil)
    let (state, _) = Reducer.reduce(located, .intent(intent, Samples.stamp(4)))
    let turn = state.outbox.first?.turn

    #expect(turn?.content == .text(TypedText(text: "somewhere cheaper")))
    #expect(turn?.threadId == Samples.threadId)
    #expect(turn?.location?.at == Coordinate(lat: 41.9, lng: 12.47))
    #expect(turn?.addressedTo == nil)
  }

  @Test func aTypedReplyCarriesTheFieldAndClearsIt() {
    let typed = with(Samples.live()) { $0.fields[FieldKey(messageId: Samples.messageId, nodeId: NodeId("note"))] = "after 2am" }
    let intent = ViewIntent(messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("note"), action: .reply(ReplyAction(value: "note")), input: "after 2am")
    let (state, _) = Reducer.reduce(typed, .intent(intent, Samples.stamp(5)))

    #expect(state.outbox.first?.reply?.input == "after 2am")
    #expect(state.outbox.first?.reply?.nodeId == NodeId("note"))
    #expect(state.fields.isEmpty)
    #expect(Feed.pendingNodes(state, Samples.messageId) == [NodeId("note")])
  }

  @Test func aToolDecisionNamesTheToolCallAndItsVerdict() {
    let (state, effects) = Reducer.reduce(Samples.live(), .toolDecided(Samples.messageId, ToolCallId("deploy-1"), approve: true, Samples.stamp(6)))
    let decision = state.outbox.first?.decision

    #expect(decision?.toolCallId == ToolCallId("deploy-1"))
    #expect(decision?.verdict == .approve)
    #expect(decision?.messageId == Samples.messageId)
    #expect(effects.contains(.send(.decideToolCall(decision ?? Intents.toolDecision(ToolCallId("x"), verdict: .deny, reason: nil, in: MessageContext(Samples.message()), stamp: Samples.stamp(0))))))
    #expect(Feed.pendingNodes(state, Samples.messageId) == [Intents.toolCallNode(ToolCallId("deploy-1"))])
  }

  @Test func aNewThreadIsCreatedOnTheServerThroughTheOutbox() {
    let thread = ThreadId("00000000-0000-4000-8000-0000000000f1")
    let (state, effects) = Reducer.reduce(Samples.live(), .newThreadTapped(thread, Samples.stamp(8)))
    let created = NewThread(idempotencyKey: Samples.stamp(8).key, conversationId: Samples.conversationId, threadId: thread, title: nil, createdAt: Samples.stamp(8).at)

    #expect(state.selectedThread == thread)
    #expect(state.outbox == [.thread(created)])
    #expect(effects == [.saveOutbox(.thread(created)), .send(.createThread(created))])
    #expect(Feed.threadTitle(state) == "New thread")
  }

  @Test func setLocalRevealsWithoutTheServer() {
    let intent = ViewIntent(messageId: Samples.messageId, viewId: Samples.viewId, nodeId: NodeId("hold"), action: .setLocal(SetLocalAction(key: "ask", value: "yes")), input: nil)
    let (state, effects) = Reducer.reduce(Samples.live(), .intent(intent, Samples.stamp(7)))

    #expect(state.locals[Samples.viewId] == ["ask": "yes"])
    #expect(effects.isEmpty)
  }

  @Test func directionsPreferTheGoogleMapsApp() {
    let (_, effects) = Reducer.reduce(Samples.live(), .directionsTapped(Coordinate(lat: 41.8989, lng: 12.476)))

    #expect(effects == [.openFirst([
      Samples.url("comgooglemaps://?daddr=41.8989,12.476&directionsmode=walking"),
      Samples.url("https://www.google.com/maps/dir/?api=1&destination=41.8989,12.476&travelmode=walking")
    ])])
  }

  @Test func aSetupLinkGivesAConnection() {
    let connection = Connection.fromSetupLink(Samples.url("pocket://setup?server=https://pocket.example&token=abc"))

    #expect(connection == Connection(server: Samples.url("https://pocket.example"), token: "abc"))
    #expect(connection?.socketURL.absoluteString == "wss://pocket.example/rpc")
  }
}
