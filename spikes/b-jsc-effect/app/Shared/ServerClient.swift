import Foundation

struct BundleInfo: Codable, Sendable, Equatable {
    let version: String
    let changedAt: Double
}

struct ServerClient: Sendable {
    let base: URL

    static let local = ServerClient(base: URL(string: "http://localhost:8787")!)

    func text(_ path: String) async throws -> (String, Int) {
        let (data, response) = try await URLSession.shared.data(from: base.appending(path: path))
        return (String(decoding: data, as: UTF8.self), (response as? HTTPURLResponse)?.statusCode ?? 0)
    }

    func currentBundle() async throws -> BundleInfo {
        let (data, _) = try await URLSession.shared.data(from: base.appending(path: "bundle/current"))
        return try JSONDecoder().decode(BundleInfo.self, from: data)
    }

    func bundle(_ version: String) async throws -> String {
        try await text("bundle/\(version).js").0
    }

    func message(_ id: String) async throws -> String {
        try await text("message/\(id)").0
    }

    func post(_ path: String, body: Data) async throws -> (String, Int) {
        var request = URLRequest(url: base.appending(path: path))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.httpBody = body
        let (data, response) = try await URLSession.shared.data(for: request)
        return (String(decoding: data, as: UTF8.self), (response as? HTTPURLResponse)?.statusCode ?? 0)
    }
}
