import SwiftUI

extension Sheet: Identifiable {
  var id: Self { self }
}

struct RootView: View {
  let store: Store

  private var state: AppState { store.state }

  var body: some View {
    NavigationStack {
      ChatScreen(store: store)
    }
    .sheet(item: Binding(get: { state.sheet }, set: { store.send(.sheetShown($0)) })) { sheet in
      switch sheet {
      case .threads: ThreadSwitcher(store: store)
      case .messages: MessagesScreen(store: store)
      case .settings: SettingsScreen(store: store)
      }
    }
    .alert(
      "Pocket",
      isPresented: Binding(get: { state.problem != nil }, set: { if !$0 { store.send(.problemDismissed) } }),
      actions: { Button("OK") { store.send(.problemDismissed) } },
      message: { Text(state.problem ?? "") }
    )
  }
}

struct ChatScreen: View {
  let store: Store

  private var state: AppState { store.state }
  private var items: [FeedItem] { Feed.chat(state) }

  var body: some View {
    ScrollViewReader { proxy in
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          if items.isEmpty {
            EmptyChat(hasConversation: state.log != nil)
          }
          ForEach(items) { item in
            FeedRow(item: item, store: store)
          }
          Color.clear.frame(height: 1).id("bottom")
        }
        .padding(.horizontal, 14)
        .padding(.top, 8)
      }
      .defaultScrollAnchor(.bottom)
      .defaultScrollAnchor(.bottom, for: .sizeChanges)
      .scrollDismissesKeyboard(.interactively)
      .onChange(of: items.count) { proxy.scrollTo("bottom", anchor: .bottom) }
    }
    .safeAreaInset(edge: .top, spacing: 0) { LinkBar(line: Feed.linkLine(state)) }
    .safeAreaInset(edge: .bottom, spacing: 0) { Composer(store: store) }
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .principal) {
        Button { store.send(.sheetShown(.threads)) } label: {
          HStack(spacing: 4) {
            Text(Feed.threadTitle(state)).font(.headline)
            Image(systemName: "chevron.down").font(.caption.weight(.bold))
          }
          .foregroundStyle(.primary)
        }
        .accessibilityIdentifier("threadSwitcher")
      }
      ToolbarItem(placement: .topBarTrailing) {
        Button { store.send(.sheetShown(.messages)) } label: {
          Image(systemName: "tray")
            .overlay(alignment: .topTrailing) { MessagesBadge(count: Feed.agentMessages(state).count) }
        }
        .accessibilityIdentifier("messages")
      }
      ToolbarItem(placement: .topBarLeading) {
        Button { store.send(.sheetShown(.settings)) } label: { Image(systemName: "gearshape") }
          .accessibilityIdentifier("settings")
      }
    }
  }
}

private struct MessagesBadge: View {
  let count: Int

  var body: some View {
    if count > 0 {
      Text("\(count)")
        .font(.caption2.weight(.bold))
        .foregroundStyle(.white)
        .padding(.horizontal, 5)
        .background(Color.red, in: Capsule())
        .offset(x: 8, y: -6)
    }
  }
}

private struct EmptyChat: View {
  let hasConversation: Bool

  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: "bubble.left.and.text.bubble.right").font(.largeTitle).foregroundStyle(.tertiary)
      Text(hasConversation ? "Ask anything." : "Waiting for the server…").foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity)
    .padding(.top, 120)
  }
}

private struct LinkBar: View {
  let line: String?

  var body: some View {
    if let line {
      Text(line)
        .font(.caption.weight(.semibold))
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 4)
        .background(Color.orange)
        .accessibilityIdentifier("linkBar")
    }
  }
}

struct FeedRow: View {
  let item: FeedItem
  let store: Store

  var body: some View {
    switch item {
    case let .turn(turn):
      TurnBubble(content: turn.content, located: turn.location != nil, status: nil)
    case let .pending(turn, sending):
      TurnBubble(content: turn.content, located: turn.location != nil, status: sending ? "Sending…" : "Waiting to send")
    case let .message(message):
      AnswerView(message: message, store: store)
    }
  }
}

struct TurnBubble: View {
  let content: TurnContent
  let located: Bool
  let status: String?

  var body: some View {
    VStack(alignment: .trailing, spacing: 3) {
      HStack(alignment: .firstTextBaseline, spacing: 6) {
        if case .voiceNote = content { Image(systemName: "waveform") }
        Text(text).fixedSize(horizontal: false, vertical: true)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 9)
      .background(Color.accentColor, in: RoundedRectangle(cornerRadius: 18))
      .foregroundStyle(.white)
      HStack(spacing: 4) {
        if located { Image(systemName: "location.fill") }
        if let status { Text(status) }
      }
      .font(.caption2)
      .foregroundStyle(.secondary)
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
    .padding(.leading, 48)
  }

  private var text: String {
    switch content {
    case let .text(typed): typed.text
    case let .voiceNote(voice): voice.transcript
    case let .unknown(unknown): "(\(unknown.tag))"
    }
  }
}

struct AnswerView: View {
  let message: AgentMessage
  let store: Store

  var body: some View {
    MessageBody(message: message, look: MessageLooks.of(store.state, message, compact: false)) { event in
      store.send(MessageLooks.action(event, message: message, stamp: store.stamp()))
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

enum MessageLooks {
  static func of(_ state: AppState, _ message: AgentMessage, compact: Bool) -> MessageLook {
    MessageLook(
      locals: state.locals,
      fields: Feed.fields(state, message.id),
      pending: Feed.pendingNodes(state, message.id),
      expanded: state.expanded,
      origin: state.location?.at,
      compact: compact
    )
  }

  static func action(_ event: MessageEvent, message: AgentMessage, stamp: Stamp) -> AppAction {
    switch event {
    case let .node(viewId, .action(nodeId, action, input)):
      .intent(ViewIntent(messageId: message.id, viewId: viewId, nodeId: nodeId, action: action, input: input), stamp)
    case let .node(_, .field(nodeId, text)):
      .fieldChanged(FieldKey(messageId: message.id, nodeId: nodeId), text)
    case let .node(_, .directions(place)):
      .directionsTapped(place)
    case let .node(_, .toggle(call)), let .toggle(call):
      .toolCallToggled(call)
    case let .decide(call, approve):
      .toolDecided(message.id, call, approve: approve, stamp)
    }
  }
}

struct Composer: View {
  let store: Store
  @FocusState private var typing: Bool

  private var state: AppState { store.state }
  private var canSend: Bool { state.log != nil && !state.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Button { store.send(.locationToggled(!state.locationOn)) } label: {
        Label(Feed.contextLine(state), systemImage: state.locationOn ? "location.fill" : "location.slash")
          .font(.caption)
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
      .buttonStyle(.plain)
      .accessibilityIdentifier("contextHeader")
      HStack(alignment: .bottom, spacing: 8) {
        TextField("Ask Pocket", text: Binding(get: { state.draft }, set: { store.send(.draftChanged($0)) }), axis: .vertical)
          .lineLimit(1...5)
          .padding(.horizontal, 12)
          .padding(.vertical, 8)
          .background(Color.secondary.opacity(0.12), in: RoundedRectangle(cornerRadius: 18))
          .accessibilityIdentifier("composer")
          .focused($typing)
          .submitLabel(.send)
          .onSubmit(send)
        Button(action: send) {
          Image(systemName: "arrow.up.circle.fill").font(.system(size: 32))
        }
        .disabled(!canSend)
        .accessibilityIdentifier("sendTurn")
      }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .background(.bar)
  }

  private func send() {
    guard canSend else { return }
    typing = false
    store.send(.sendTapped(store.stamp()))
  }
}
