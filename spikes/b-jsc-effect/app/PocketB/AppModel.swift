import Foundation
import Observation

@MainActor
@Observable
final class AppModel {
    private(set) var state = AppState()
    @ObservationIgnored private var runtime: PocketRuntime?
    @ObservationIgnored private let server = ServerClient.local
    @ObservationIgnored private let messageId = "msg-deploy-encode-23"
    @ObservationIgnored private var props = ""
    @ObservationIgnored private let launchedAt: Double

    init(launchedAt: Double) {
        self.launchedAt = launchedAt
    }

    func send(_ action: AppAction) {
        state = reduce(state, action)
    }

    func start() async {
        let runtime = PocketRuntime(server: server) { [weak self] frame in self?.send(.framed(frame)) }
        self.runtime = runtime
        do {
            let message = try await server.message(messageId)
            props = "{\"message\":\(message)}"
            let bundle = try await server.currentBundle()
            let source = try await server.bundle(bundle.version)
            let report = await runtime.load(source: source, props: props, snapshot: nil)
            send(.coldStarted(report, bundle: bundle, launchToFrameMs: Clock.monotonicMillis() - launchedAt))
            await watchBundles()
        } catch {
            send(.failed("start failed: \(error.localizedDescription)"))
        }
    }

    func dispatch(node: Int, event: String, payload: [String: String]) {
        runtime?.dispatch(node: node, event: event, payload: payload)
    }

    func handle(url: URL) {
        let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let query = Dictionary(items.map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { $1 })
        drive(kind: url.host() ?? "", value: query["label"] ?? query["value"] ?? "")
    }

    func drive(kind: String, value: String) {
        guard let tree = state.frame?.tree else { return }
        switch kind {
        case "press":
            guard let button = tree.first(where: { $0.tag == "button" && $0.text == value }) else { return }
            dispatch(node: button.id, event: "press", payload: [:])
        case "type":
            guard let field = tree.first(where: { $0.tag == "field" }) else { return }
            dispatch(node: field.id, event: "input", payload: ["value": value])
        case "submit":
            guard let field = tree.first(where: { $0.tag == "field" }) else { return }
            dispatch(node: field.id, event: "submit", payload: ["value": field.string("value") ?? ""])
        default:
            return
        }
    }

    private func watchBundles() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: .milliseconds(250))
            await runDriverCommands()
            guard let latest = try? await server.currentBundle(), latest.version != state.bundle?.version else { continue }
            await swap(to: latest)
        }
    }

    private struct DriverCommand: Decodable {
        let kind: String
        let value: String?
    }

    private func runDriverCommands() async {
        guard
            let (text, _) = try? await server.text("debug/next"),
            let commands = try? JSONDecoder().decode([DriverCommand].self, from: Data(text.utf8))
        else { return }
        commands.forEach { drive(kind: $0.kind, value: $0.value ?? "") }
    }

    private func swap(to bundle: BundleInfo) async {
        guard let runtime, let source = try? await server.bundle(bundle.version) else { return }
        let from = state.frame?.version ?? "?"
        let report = await runtime.swap(source: source, props: props)
        let swap = SwapReport(from: from, to: report.version, serverChangedAt: bundle.changedAt, screenAt: Clock.millis(), load: report)
        pocketLog.info("swapped \(from, privacy: .public) -> \(report.version, privacy: .public) server-to-screen \(swap.serverToScreenMs, privacy: .public)ms")
        send(.swapped(swap, bundle: bundle))
    }
}
