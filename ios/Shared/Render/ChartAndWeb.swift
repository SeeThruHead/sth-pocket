import Charts
import SwiftUI
import WebKit

struct ChartView: View {
  let chart: ChartNode

  var body: some View {
    Chart {
      ForEach(Array(chart.series.enumerated()), id: \.offset) { _, series in
        ForEach(Array(series.points.enumerated()), id: \.offset) { _, point in
          mark(series: series.name, point: point)
        }
      }
    }
    .chartLegend(chart.series.count > 1 ? .visible : .hidden)
    .chartYAxisLabel(chart.unit ?? "")
    .frame(height: 180)
    .accessibilityLabel(chart.fallback)
  }

  @ChartContentBuilder private func mark(series: String, point: ChartPoint) -> some ChartContent {
    switch chart.kind {
    case .line:
      LineMark(x: .value("x", point.x), y: .value(chart.unit ?? "value", point.y))
        .foregroundStyle(by: .value("series", series))
        .symbol(by: .value("series", series))
    case .bar, .unknown:
      BarMark(x: .value("x", point.x), y: .value(chart.unit ?? "value", point.y))
        .foregroundStyle(by: .value("series", series))
    }
  }
}

struct WebIsland: UIViewRepresentable {
  let source: WebSource

  func makeCoordinator() -> Loaded { Loaded() }

  func makeUIView(context: Context) -> WKWebView {
    let view = WKWebView(frame: .zero)
    view.isOpaque = false
    view.backgroundColor = .clear
    view.scrollView.isScrollEnabled = false
    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {
    guard context.coordinator.source != source else { return }
    context.coordinator.source = source
    switch source {
    case let .html(html):
      view.loadHTMLString(Self.page(html.html), baseURL: nil)
    case let .url(url):
      URL(string: url.url.rawValue).map { view.load(URLRequest(url: $0)) }
    case .unknown:
      view.loadHTMLString(Self.page(""), baseURL: nil)
    }
  }

  final class Loaded {
    var source: WebSource?
  }

  private static func page(_ body: String) -> String {
    "<html><head><meta name=viewport content='width=device-width,initial-scale=1'><style>body{margin:0;background:transparent;font:-apple-system-body}@media(prefers-color-scheme:dark){body{color:#eee}}</style></head><body>\(body)</body></html>"
  }
}
