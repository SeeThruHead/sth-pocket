import Foundation

struct SwapReport: Equatable, Sendable {
    let from: String
    let to: String
    let serverChangedAt: Double
    let screenAt: Double
    let load: LoadReport

    var serverToScreenMs: Double { screenAt - serverChangedAt }
}

struct AppState: Equatable, Sendable {
    var frame: WireFrame?
    var frames: Int = 0
    var coldStart: LoadReport?
    var appLaunchToFrameMs: Double?
    var lastSwap: SwapReport?
    var bundle: BundleInfo?
    var status: String = "starting"
}

enum AppAction: Sendable {
    case framed(WireFrame)
    case coldStarted(LoadReport, bundle: BundleInfo, launchToFrameMs: Double)
    case swapped(SwapReport, bundle: BundleInfo)
    case failed(String)
}

extension WireFrame: Equatable {
    static func == (lhs: WireFrame, rhs: WireFrame) -> Bool { lhs.version == rhs.version && lhs.tree == rhs.tree }
}

func reduce(_ state: AppState, _ action: AppAction) -> AppState {
    var next = state
    switch action {
    case .framed(let frame):
        next.frame = frame
        next.frames = state.frames + 1
    case .coldStarted(let report, let bundle, let launchToFrameMs):
        next.coldStart = report
        next.bundle = bundle
        next.appLaunchToFrameMs = launchToFrameMs
        next.status = "running \(report.version)"
    case .swapped(let report, let bundle):
        next.lastSwap = report
        next.bundle = bundle
        next.status = "running \(report.to)"
    case .failed(let reason):
        next.status = reason
    }
    return next
}
