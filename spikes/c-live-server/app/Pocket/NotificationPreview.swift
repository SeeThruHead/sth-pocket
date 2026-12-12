import SwiftUI

struct NotificationPreview: View {
  @State private var model = NotificationModel()
  let server: URL
  let socket: URL

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("Content extension view, hosted in the app").font(.caption).padding(.horizontal).padding(.top, 8)
      NotificationLiveView(model: model)
    }
    .task {
      guard let base = Endpoint.httpBase(server), let url = URL(string: "tree/msg-deploy-23", relativeTo: base),
            let (data, _) = try? await URLSession.shared.data(from: url) else { return }
      let tree = try? JSONDecoder().decode(UiNode.self, from: data)
      model.source = "tree fetched over HTTP, \(data.count) B"
      model.start(PushedView(messageId: "msg-deploy-23", server: socket, tree: tree))
    }
  }
}
