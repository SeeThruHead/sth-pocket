import Foundation
import JavaScriptCore
import os

let pocketLog = Logger(subsystem: "com.shanekeulen.pocket.bjsceffect", category: "runtime")

struct LoadReport: Sendable, Equatable {
    let version: String
    let bundleBytes: Int
    let evaluateMs: Double
    let startToFrameMs: Double
    let footprintBeforeMB: Double
    let footprintAfterMB: Double
    let restoredState: Bool
}

@MainActor
final class PocketRuntime {
    private var context: JSContext?
    private var timers: [Int: DispatchWorkItem] = [:]
    private let server: ServerClient
    private let onFrame: (WireFrame) -> Void
    private var pendingFirstFrame: ((WireFrame) -> Void)?

    init(server: ServerClient, onFrame: @escaping (WireFrame) -> Void) {
        self.server = server
        self.onFrame = onFrame
    }

    func load(source: String, props: String, snapshot: String?) async -> LoadReport {
        stop()
        let footprintBefore = Memory.footprintMB()
        let evaluateStart = Clock.monotonicMillis()
        let context = makeContext()
        self.context = context
        context.evaluateScript(source)
        let evaluated = Clock.monotonicMillis()
        let version = pocket?.forProperty("version")?.toString() ?? "?"
        let frame = await withCheckedContinuation { (continuation: CheckedContinuation<WireFrame?, Never>) in
            pendingFirstFrame = { continuation.resume(returning: $0) }
            context.exception = nil
            pocket?.invokeMethod("start", withArguments: [props, snapshot as Any? ?? NSNull()])
            guard context.exception != nil, pendingFirstFrame != nil else { return }
            pendingFirstFrame = nil
            continuation.resume(returning: nil)
        }
        let report = LoadReport(
            version: frame?.version ?? version,
            bundleBytes: source.utf8.count,
            evaluateMs: evaluated - evaluateStart,
            startToFrameMs: Clock.monotonicMillis() - evaluated,
            footprintBeforeMB: footprintBefore,
            footprintAfterMB: Memory.footprintMB(),
            restoredState: snapshot != nil
        )
        pocketLog.info("loaded \(report.version, privacy: .public) eval \(report.evaluateMs, privacy: .public)ms first frame \(report.startToFrameMs, privacy: .public)ms footprint \(report.footprintBeforeMB, privacy: .public)->\(report.footprintAfterMB, privacy: .public)MB")
        return report
    }

    func swap(source: String, props: String) async -> LoadReport {
        let snapshot = self.snapshot()
        return await load(source: source, props: props, snapshot: snapshot)
    }

    func snapshot() -> String? {
        guard let value = pocket?.invokeMethod("snapshot", withArguments: []), value.isString else { return nil }
        return value.toString()
    }

    func dispatch(node: Int, event: String, payload: [String: String]) {
        let json = (try? JSONSerialization.data(withJSONObject: payload)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
        pocket?.invokeMethod("dispatch", withArguments: [node, event, json])
    }

    func stop() {
        pocket?.invokeMethod("stop", withArguments: [])
        timers.values.forEach { $0.cancel() }
        timers = [:]
        context = nil
    }

    private var pocket: JSValue? { context?.objectForKeyedSubscript("__pocket") }

    private func makeContext() -> JSContext {
        let context = JSContext()!
        context.name = "sth-pocket"
        context.exceptionHandler = { context, exception in
            context?.exception = exception
            pocketLog.error("js exception: \(exception?.toString() ?? "?", privacy: .public) \(exception?.forProperty("stack")?.toString() ?? "", privacy: .public)")
        }
        let native = JSValue(newObjectIn: context)!
        let render: @convention(block) (String) -> Void = { [weak self] json in
            MainActor.assumeIsolated { self?.receive(frame: json) }
        }
        let schedule: @convention(block) (Int, Double) -> Void = { [weak self] id, millis in
            MainActor.assumeIsolated { self?.schedule(id: id, millis: millis) }
        }
        let cancel: @convention(block) (Int) -> Void = { [weak self] id in
            MainActor.assumeIsolated {
                self?.timers[id]?.cancel()
                self?.timers[id] = nil
            }
        }
        let request: @convention(block) (Int, String) -> Void = { [weak self] id, body in
            MainActor.assumeIsolated { self?.request(id: id, body: body) }
        }
        let log: @convention(block) (String, String) -> Void = { level, line in
            pocketLog.log("js \(level, privacy: .public): \(line, privacy: .public)")
        }
        let now: @convention(block) () -> Double = { Clock.monotonicMillis() }
        let uuid: @convention(block) () -> String = { UUID().uuidString.lowercased() }
        native.setObject(render, forKeyedSubscript: "render" as NSString)
        native.setObject(schedule, forKeyedSubscript: "schedule" as NSString)
        native.setObject(cancel, forKeyedSubscript: "cancel" as NSString)
        native.setObject(request, forKeyedSubscript: "request" as NSString)
        native.setObject(log, forKeyedSubscript: "log" as NSString)
        native.setObject(now, forKeyedSubscript: "now" as NSString)
        native.setObject(uuid, forKeyedSubscript: "uuid" as NSString)
        context.setObject(native, forKeyedSubscript: "__native" as NSString)
        return context
    }

    private func receive(frame json: String) {
        guard let frame = try? JSONDecoder().decode(WireFrame.self, from: Data(json.utf8)) else {
            pocketLog.error("bad frame")
            return
        }
        if let first = pendingFirstFrame {
            pendingFirstFrame = nil
            first(frame)
        }
        onFrame(frame)
    }

    private func schedule(id: Int, millis: Double) {
        let item = DispatchWorkItem { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.timers.removeValue(forKey: id) != nil else { return }
                self.pocket?.invokeMethod("fire", withArguments: [id])
            }
        }
        timers[id] = item
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(Int(millis)), execute: item)
    }

    private func request(id: Int, body: String) {
        let generation = context
        Task { @MainActor in
            let (ok, answer) = await perform(body: body)
            guard generation === self.context else { return }
            self.pocket?.invokeMethod("resolve", withArguments: [id, ok, answer])
        }
    }

    private func perform(body: String) async -> (Bool, String) {
        guard
            let object = try? JSONSerialization.jsonObject(with: Data(body.utf8)) as? [String: Any],
            let tag = object["_tag"] as? String
        else { return (false, "bad request") }
        do {
            let (text, status) = try await send(tag: tag, object: object)
            let ack = try JSONSerialization.data(withJSONObject: ["status": status, "body": text])
            return (true, String(decoding: ack, as: UTF8.self))
        } catch {
            return (false, error.localizedDescription)
        }
    }

    private func send(tag: String, object: [String: Any]) async throws -> (String, Int) {
        switch tag {
        case "Reply":
            let reply = try JSONSerialization.data(withJSONObject: object["reply"] ?? [:], options: [.sortedKeys])
            return try await server.post("reply", body: reply)
        case "Fetch":
            return try await server.text(object["path"] as? String ?? "")
        default:
            throw URLError(.unsupportedURL)
        }
    }
}
