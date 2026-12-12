import Foundation
import Observation
import os
import UIKit

struct AppState: Equatable {
  var document: ViewDocument?
  var local: [String: String] = [:]
  var fields: [String: String] = [:]
  var status = "Loading"
  var lastRevision = 0
}

enum AppAction {
  case refresh
  case loaded(ViewDocument)
  case failed(String)
  case tapped(Action)
  case fieldChanged(String, String)
  case replied(String, ReplyOutcome)
}

enum StoreEffect {
  case fetch
  case post(ReplyBody)
  case open(URL)
}

func reduce(_ state: AppState, _ action: AppAction) -> (AppState, [StoreEffect]) {
  switch action {
  case .refresh:
    return (state, [.fetch])
  case let .loaded(document):
    let next = state.document == document ? state : with(state) {
      $0.document = document
      $0.lastRevision = document.revision
      $0.status = "Revision \(document.revision)"
    }
    return (next, [])
  case let .failed(message):
    return (with(state) { $0.status = message }, [])
  case let .fieldChanged(id, text):
    return (with(state) { $0.fields[id] = text }, [])
  case let .replied(value, outcome):
    return (with(state) { $0.status = "Sent \(value): \(outcome.status)" }, [.fetch])
  case let .tapped(tapped):
    return tap(state, tapped)
  }
}

private func tap(_ state: AppState, _ action: Action) -> (AppState, [StoreEffect]) {
  switch action {
  case let .setLocal(key, value):
    return (with(state) { $0.local[key] = value }, [])
  case let .openUrl(url):
    return (state, URL(string: url).map { [.open($0)] } ?? [])
  case let .reply(_, field):
    guard let document = state.document else { return (state, []) }
    guard let body = PocketClient.replyBody(messageId: document.messageId, action: action, fields: state.fields, source: .app) else {
      return (state, [])
    }
    let cleared = with(state) {
      $0.status = "Sending \(body.value)"
      $0.local = [:]
      if let field { $0.fields[field] = "" }
    }
    return (cleared, [.post(body)])
  case .unknown, .say:
    return (state, [])
  }
}

private func with(_ state: AppState, _ change: (inout AppState) -> Void) -> AppState {
  var copy = state
  change(&copy)
  return copy
}

@MainActor
@Observable
final class Store {
  private(set) var state = AppState()
  private let log = Logger(subsystem: "com.shanekeulen.pocket.ajsontree", category: "store")

  func send(_ action: AppAction) {
    let (next, effects) = reduce(state, action)
    if next.lastRevision != state.lastRevision {
      log.notice("rendered revision \(next.lastRevision, privacy: .public)")
    }
    state = next
    effects.forEach(run)
  }

  private func run(_ effect: StoreEffect) {
    switch effect {
    case .fetch:
      Task {
        do { send(.loaded(try await PocketClient.document())) } catch { send(.failed(error.localizedDescription)) }
      }
    case let .post(body):
      Task {
        do { send(.replied(body.value, try await PocketClient.reply(body))) } catch { send(.failed(error.localizedDescription)) }
      }
    case let .open(url):
      UIApplication.shared.open(url)
    }
  }
}
