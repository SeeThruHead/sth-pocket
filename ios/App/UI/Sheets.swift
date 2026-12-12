import SwiftUI

struct ThreadSwitcher: View {
  let store: Store

  private var state: AppState { store.state }

  var body: some View {
    NavigationStack {
      List {
        Section {
          row(title: "Main conversation", subtitle: state.log?.conversation.title, thread: nil)
        }
        Section("Topic threads") {
          ForEach(Feed.threads(state), id: \.id) { thread in
            row(title: thread.title, subtitle: Self.when(thread.updatedAt), thread: thread.id)
          }
          Button {
            store.send(.newThreadTapped(ThreadId(UUID().uuidString), at: store.stamp().at))
          } label: {
            Label("New thread", systemImage: "plus.bubble")
          }
          .disabled(state.log == nil)
          .accessibilityIdentifier("newThread")
        }
      }
      .navigationTitle("Threads")
      .navigationBarTitleDisplayMode(.inline)
    }
    .presentationDetents([.medium, .large])
  }

  private func row(title: String, subtitle: String?, thread: ThreadId?) -> some View {
    Button { store.send(.threadSelected(thread)) } label: {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(title).foregroundStyle(.primary)
          if let subtitle { Text(subtitle).font(.caption).foregroundStyle(.secondary) }
        }
        Spacer()
        if state.selectedThread == thread { Image(systemName: "checkmark").foregroundStyle(Color.accentColor) }
      }
    }
    .accessibilityIdentifier("thread-\(title)")
  }

  static func when(_ at: EpochMillis) -> String {
    Date(timeIntervalSince1970: Double(at.rawValue) / 1000).formatted(.relative(presentation: .named))
  }
}

struct MessagesScreen: View {
  let store: Store

  private var messages: [AgentMessage] { Feed.agentMessages(store.state) }

  var body: some View {
    NavigationStack {
      ScrollView {
        LazyVStack(alignment: .leading, spacing: 18) {
          if messages.isEmpty {
            Text("No messages from other agents.").foregroundStyle(.secondary).padding(.top, 60).frame(maxWidth: .infinity)
          }
          ForEach(messages, id: \.id) { message in
            VStack(alignment: .leading, spacing: 8) {
              HStack {
                Text(message.agentId.rawValue.capitalized).font(.caption.weight(.bold)).foregroundStyle(Color.accentColor)
                Spacer()
                Text(ThreadSwitcher.when(message.createdAt)).font(.caption).foregroundStyle(.secondary)
              }
              if let title = message.title { Text(title).font(.headline) }
              AnswerView(message: message, store: store)
            }
            .padding(12)
            .background(Color.secondary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
          }
        }
        .padding()
      }
      .navigationTitle("Messages")
      .navigationBarTitleDisplayMode(.inline)
    }
  }
}

struct SettingsScreen: View {
  let store: Store

  private var state: AppState { store.state }
  private var draft: SettingsDraft { state.settingsDraft }

  var body: some View {
    NavigationStack {
      Form {
        Section("Server") {
          TextField("wss://pocket.example/rpc", text: Binding(get: { draft.server }, set: { store.send(.settingsEdited(SettingsDraft(server: $0, token: draft.token))) }))
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .keyboardType(.URL)
          SecureField("Device token", text: Binding(get: { draft.token }, set: { store.send(.settingsEdited(SettingsDraft(server: draft.server, token: $0))) }))
          Button("Save and connect") { store.send(.settingsSaved) }
        }
        Section("Status") {
          LabeledContent("Connection", value: Feed.linkLine(state) ?? "Live")
          LabeledContent("Conversation", value: state.log?.conversation.title ?? "None yet")
          LabeledContent("Waiting to send", value: "\(state.outbox.count)")
          LabeledContent("Push", value: state.registeredToken == nil ? "Not registered" : "Registered")
          LabeledContent("Shared storage", value: AppGroup.isShared ? "App group" : "This app only")
          LabeledContent("Device", value: String(state.deviceId.rawValue.prefix(8)))
        }
        Section("Context") {
          Toggle("Attach my location to questions", isOn: Binding(get: { state.locationOn }, set: { store.send(.locationToggled($0)) }))
        }
        Section {
          Text("A pocket://setup?server=…&token=… link fills these in.").font(.footnote).foregroundStyle(.secondary)
        }
      }
      .navigationTitle("Settings")
      .navigationBarTitleDisplayMode(.inline)
    }
  }
}
