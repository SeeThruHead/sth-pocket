import CoreLocation
import Foundation
import Observation
import SwiftUI
import UIKit

struct ChatMessage: Codable, Hashable, Sendable {
  let id: String
  let role: String
  let text: String?
  let view: Node?
}

struct ChatThread: Codable, Hashable, Sendable {
  let schemaVersion: Int
  let threadId: String
  let header: String
  let messages: [ChatMessage]
}

struct AskBody: Codable, Sendable {
  let threadId: String
  let idempotencyKey: String
  let text: String
  let location: Coordinate?
  let source: String
}

enum ChatClient {
  static let threadId = "rome"

  static func thread(seenAt: Coordinate?) async throws -> ChatThread {
    let base = PocketClient.server.appendingPathComponent("chat/threads/\(threadId)")
    let url = seenAt.map { base.appending(queryItems: [URLQueryItem(name: "lat", value: "\($0.lat)"), URLQueryItem(name: "lng", value: "\($0.lng)")]) } ?? base
    let (data, _) = try await URLSession.shared.data(for: URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
    return try JSONDecoder().decode(ChatThread.self, from: data)
  }

  static func ask(_ body: AskBody) async throws -> ChatThread {
    var request = URLRequest(url: PocketClient.server.appendingPathComponent("chat/messages"))
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONEncoder().encode(body)
    let (data, _) = try await URLSession.shared.data(for: request)
    return try JSONDecoder().decode(ChatThread.self, from: data)
  }

  static func openDirections(_ to: Coordinate) {
    let app = Directions.googleApp(to)
    UIApplication.shared.open(UIApplication.shared.canOpenURL(app) ? app : Directions.googleWeb(to))
  }
}

struct ChatState: Equatable {
  var thread: ChatThread?
  var draft = ""
  var location: Coordinate?
  var status = ""
}

enum ChatAction {
  case refresh
  case loaded(ChatThread)
  case failed(String)
  case draftChanged(String)
  case located(Coordinate)
  case ask(String, source: String)
}

enum ChatEffect {
  case fetch
  case post(AskBody)
}

func reduceChat(_ state: ChatState, _ action: ChatAction) -> (ChatState, [ChatEffect]) {
  var next = state
  switch action {
  case .refresh:
    return (state, [.fetch])
  case let .loaded(thread):
    next.thread = thread
    next.status = ""
    return (next, [])
  case let .failed(message):
    next.status = message
    return (next, [])
  case let .draftChanged(text):
    next.draft = text
    return (next, [])
  case let .located(coordinate):
    next.location = coordinate
    return (next, state.location == nil ? [.fetch] : [])
  case let .ask(text, source):
    let trimmed = text.trimmingCharacters(in: .whitespaces)
    guard !trimmed.isEmpty else { return (state, []) }
    next.draft = ""
    next.status = "Asking…"
    let body = AskBody(threadId: ChatClient.threadId, idempotencyKey: UUID().uuidString, text: trimmed, location: state.location, source: source)
    return (next, [.post(body)])
  }
}

@MainActor
@Observable
final class ChatStore: NSObject, CLLocationManagerDelegate {
  private(set) var state = ChatState()
  private let locations = CLLocationManager()

  override init() {
    super.init()
    locations.delegate = self
  }

  func start() {
    locations.requestWhenInUseAuthorization()
    locations.startUpdatingLocation()
    send(.refresh)
  }

  func send(_ action: ChatAction) {
    let (next, effects) = reduceChat(state, action)
    state = next
    effects.forEach(run)
  }

  private func run(_ effect: ChatEffect) {
    switch effect {
    case .fetch:
      Task { do { send(.loaded(try await ChatClient.thread(seenAt: state.location))) } catch { send(.failed(error.localizedDescription)) } }
    case let .post(body):
      Task { do { send(.loaded(try await ChatClient.ask(body))) } catch { send(.failed(error.localizedDescription)) } }
    }
  }

  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let last = locations.last else { return }
    let coordinate = Coordinate(lat: last.coordinate.latitude, lng: last.coordinate.longitude)
    Task { @MainActor in self.send(.located(coordinate)) }
  }
}

struct ChatScreen: View {
  let store: ChatStore

  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        contextBar
        ScrollViewReader { proxy in
          ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
              ForEach(store.state.thread?.messages ?? [], id: \.id) { message in
                bubble(message).id(message.id)
              }
              if !store.state.status.isEmpty {
                Text(store.state.status).font(.footnote).foregroundStyle(.secondary)
              }
            }
            .padding()
          }
          .onChange(of: store.state.thread?.messages.count) {
            withAnimation { proxy.scrollTo(store.state.thread?.messages.last?.id, anchor: .top) }
          }
        }
        composer
      }
      .navigationTitle("Ask")
      .navigationBarTitleDisplayMode(.inline)
    }
    .onAppear { store.start() }
  }

  private var contextBar: some View {
    HStack(spacing: 6) {
      Image(systemName: "location.fill").font(.caption)
      Text(store.state.thread?.header ?? "No trip context").font(.caption.weight(.medium))
      Spacer()
    }
    .foregroundStyle(.secondary)
    .padding(.horizontal)
    .padding(.vertical, 6)
    .background(.bar)
  }

  @ViewBuilder private func bubble(_ message: ChatMessage) -> some View {
    if message.role == "user" {
      HStack {
        Spacer(minLength: 40)
        Text(message.text ?? "")
          .padding(.horizontal, 12)
          .padding(.vertical, 8)
          .background(Color.accentColor, in: RoundedRectangle(cornerRadius: 16))
          .foregroundStyle(.white)
      }
    } else if let view = message.view {
      NodeView(node: view, context: context)
    }
  }

  private var composer: some View {
    HStack {
      TextField("Ask about Rome", text: Binding(get: { store.state.draft }, set: { store.send(.draftChanged($0)) }))
        .textFieldStyle(.roundedBorder)
        .onSubmit { store.send(.ask(store.state.draft, source: "typed")) }
      Button("Ask") { store.send(.ask(store.state.draft, source: "typed")) }
        .buttonStyle(.borderedProminent)
        .disabled(store.state.draft.isEmpty)
    }
    .padding()
    .background(.bar)
  }

  private var context: TreeContext {
    TreeContext(
      local: [:],
      fields: [:],
      compact: false,
      onAction: { action in
        if case let .say(text) = action { store.send(.ask(text, source: "followUp")) }
      },
      onField: { _, _ in },
      origin: store.state.location,
      openDirections: ChatClient.openDirections
    )
  }
}
