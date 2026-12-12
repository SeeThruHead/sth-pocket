import SwiftUI
import UIKit
import WidgetKit

enum Palette {
  static let background = Color(red: 0.07, green: 0.08, blue: 0.10)
  static let track = Color.white.opacity(0.16)
  static let secondary = Color.white.opacity(0.68)
  static let route = Color(red: 0.25, green: 0.56, blue: 1.0)
  static let running = Color(red: 0.25, green: 0.56, blue: 1.0)
  static let done = Color(red: 0.20, green: 0.80, blue: 0.45)
  static let failed = Color(red: 1.0, green: 0.36, blue: 0.33)
  static let countdown = Color(red: 1.0, green: 0.62, blue: 0.20)
}

extension Card {
  var tint: Color {
    switch self {
    case let .route(route): route.arrived ? Palette.done : Palette.route
    case let .progress(progress): progress.status.tint
    case .countdown: Palette.countdown
    }
  }

  var symbol: String {
    switch self {
    case let .route(route): route.arrived ? "checkmark.circle.fill" : route.mode.symbol
    case let .progress(progress): progress.status.symbol
    case .countdown: "timer"
    }
  }

  var title: String {
    switch self {
    case let .route(route): route.destination
    case let .progress(progress): progress.title
    case let .countdown(countdown): countdown.title
    }
  }
}

extension ProgressStatus {
  var tint: Color {
    switch self {
    case .running: Palette.running
    case .done: Palette.done
    case .failed: Palette.failed
    }
  }

  var symbol: String {
    switch self {
    case .running: "arrow.triangle.2.circlepath"
    case .done: "checkmark.circle.fill"
    case .failed: "xmark.octagon.fill"
    }
  }

  var label: String {
    switch self {
    case .running: "In progress"
    case .done: "Done"
    case .failed: "Failed"
    }
  }
}

enum Countdown {
  static func range(to target: Date) -> ClosedRange<Date> {
    let now = Date()
    return min(now, target)...target
  }
}

struct LockScreenCard: View {
  let card: Card

  var body: some View {
    switch card {
    case let .route(route): RouteLockScreen(route: route)
    case let .progress(progress): ProgressLockScreen(progress: progress)
    case let .countdown(countdown): CountdownLockScreen(countdown: countdown)
    }
  }
}

struct CardIcon: View {
  let card: Card
  let size: CGFloat

  var body: some View {
    Image(systemName: card.symbol)
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(card.tint)
  }
}

struct Badge: View {
  let card: Card

  var body: some View {
    Image(systemName: card.symbol)
      .font(.system(size: 17, weight: .semibold))
      .foregroundStyle(.white)
      .frame(width: 36, height: 36)
      .background(card.tint, in: Circle())
  }
}

struct Bar: View {
  let fraction: Double?
  let tint: Color

  var body: some View {
    GeometryReader { geometry in
      ZStack(alignment: .leading) {
        Capsule().fill(Palette.track)
        Capsule().fill(tint).frame(width: max(8, geometry.size.width * (fraction ?? 0.33)))
          .opacity(fraction == nil ? 0.55 : 1)
      }
    }
    .frame(height: 6)
  }
}

struct MapImage: View {
  let ref: MapSnapshotRef?
  let size: CGSize

  var body: some View {
    ZStack {
      RoundedRectangle(cornerRadius: 12).fill(Color.white.opacity(0.08))
      image.map { Image(uiImage: $0).resizable().scaledToFill() }
    }
    .frame(width: size.width, height: size.height)
    .clipShape(RoundedRectangle(cornerRadius: 12))
  }

  private var image: UIImage? {
    ref.flatMap { UIImage(contentsOfFile: MapSnapshots.file($0, in: AppGroup.folder).path) }
  }
}

enum RouteMap {
  static let lockScreen = CGSize(width: 104, height: 80)
  static let island = CGSize(width: 96, height: 64)
}

struct EtaTimer: View {
  let eta: Date

  var body: some View {
    Text(timerInterval: Countdown.range(to: eta), countsDown: true, showsHours: true)
      .monospacedDigit()
  }
}

struct RouteLockScreen: View {
  let route: RouteCard

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top, spacing: 12) {
        MapImage(ref: route.snapshot, size: RouteMap.lockScreen)
        VStack(alignment: .leading, spacing: 3) {
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            CardIcon(card: .route(route), size: 15)
            Text(route.arrived ? "Arrived" : route.destination)
              .font(.headline)
              .foregroundStyle(.white)
              .lineLimit(1)
            Spacer(minLength: 4)
            if !route.arrived {
              EtaTimer(eta: route.eta)
                .font(.system(size: 22, weight: .bold, design: .rounded))
                .foregroundStyle(.white)
                .multilineTextAlignment(.trailing)
                .frame(maxWidth: 84, alignment: .trailing)
            }
          }
          (route.arrived ? Text(route.destination) : subtitle)
            .font(.subheadline)
            .foregroundStyle(Palette.secondary)
            .lineLimit(1)
          if !route.nextStep.isEmpty, !route.arrived {
            Label(route.nextStep, systemImage: "arrow.turn.up.right")
              .font(.subheadline.weight(.medium))
              .foregroundStyle(.white)
              .lineLimit(2)
          }
        }
      }
      Bar(fraction: route.progress, tint: route.arrived ? Palette.done : Palette.route)
    }
    .padding(12)
  }

  private var subtitle: Text {
    Text("Arrive ") + Text(route.eta, style: .time) + Text(" · \(route.distance)")
  }
}

struct ProgressLockScreen: View {
  let progress: ProgressCard

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .center, spacing: 10) {
        Badge(card: .progress(progress))
        VStack(alignment: .leading, spacing: 2) {
          Text(progress.title)
            .font(.headline)
            .foregroundStyle(.white)
            .lineLimit(1)
          Text(progress.step.isEmpty ? progress.status.label : progress.step)
            .font(.subheadline)
            .foregroundStyle(Palette.secondary)
            .lineLimit(1)
        }
        Spacer(minLength: 4)
        ProgressFigure(progress: progress)
      }
      Bar(fraction: progress.status == .running ? progress.fraction : 1, tint: progress.status.tint)
      if !progress.subtitle.isEmpty {
        Text(progress.subtitle)
          .font(.caption)
          .foregroundStyle(Palette.secondary)
          .lineLimit(1)
      }
    }
    .padding(14)
  }
}

struct ProgressFigure: View {
  let progress: ProgressCard

  var body: some View {
    switch (progress.status, progress.eta, progress.fraction) {
    case (.running, let .some(eta), _):
      EtaTimer(eta: eta)
        .font(.system(size: 22, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
        .multilineTextAlignment(.trailing)
        .frame(maxWidth: 84, alignment: .trailing)
    case (.running, nil, let .some(fraction)):
      Text("\(Int((fraction * 100).rounded()))%")
        .font(.system(size: 22, weight: .bold, design: .rounded))
        .foregroundStyle(.white)
    case (.running, nil, nil):
      EmptyView()
    case (.done, _, _), (.failed, _, _):
      Text(progress.status.label)
        .font(.headline)
        .foregroundStyle(progress.status.tint)
    }
  }
}

struct CountdownLockScreen: View {
  let countdown: CountdownCard

  var body: some View {
    HStack(alignment: .center, spacing: 10) {
      Badge(card: .countdown(countdown))
      VStack(alignment: .leading, spacing: 2) {
        Text(countdown.title)
          .font(.headline)
          .foregroundStyle(.white)
          .lineLimit(2)
        (Text("At ") + Text(countdown.target, style: .time))
          .font(.subheadline)
          .foregroundStyle(Palette.secondary)
      }
      Spacer(minLength: 4)
      EtaTimer(eta: countdown.target)
        .font(.system(size: 26, weight: .bold, design: .rounded))
        .foregroundStyle(Palette.countdown)
        .multilineTextAlignment(.trailing)
        .frame(maxWidth: 96, alignment: .trailing)
    }
    .padding(14)
  }
}

struct CompactTime: View {
  let card: Card

  var body: some View {
    switch card {
    case let .route(route) where route.arrived:
      Image(systemName: "checkmark").foregroundStyle(Palette.done)
    case let .route(route):
      compactTimer(route.eta)
    case let .progress(progress):
      CompactProgress(progress: progress)
    case let .countdown(countdown):
      compactTimer(countdown.target)
    }
  }

  private func compactTimer(_ date: Date) -> some View {
    EtaTimer(eta: date)
      .font(.system(size: 14, weight: .semibold, design: .rounded))
      .foregroundStyle(card.tint)
      .multilineTextAlignment(.trailing)
      .frame(maxWidth: 48)
  }
}

struct CompactProgress: View {
  let progress: ProgressCard

  var body: some View {
    switch (progress.status, progress.fraction) {
    case (.running, let .some(fraction)):
      Text("\(Int((fraction * 100).rounded()))%")
        .font(.system(size: 14, weight: .semibold, design: .rounded))
        .foregroundStyle(progress.status.tint)
    case (.running, nil):
      Image(systemName: "ellipsis").foregroundStyle(progress.status.tint)
    case (.done, _), (.failed, _):
      Image(systemName: progress.status.symbol).foregroundStyle(progress.status.tint)
    }
  }
}

struct MinimalMark: View {
  let card: Card

  var body: some View {
    switch card {
    case let .progress(progress) where progress.status == .running && progress.fraction != nil:
      ProgressView(value: progress.fraction ?? 0)
        .progressViewStyle(.circular)
        .tint(progress.status.tint)
    default:
      CardIcon(card: card, size: 13)
    }
  }
}

struct IslandLeading: View {
  let card: Card

  var body: some View {
    HStack(spacing: 6) {
      CardIcon(card: card, size: 16)
      Text(card.title)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(.white)
        .lineLimit(1)
    }
    .padding(.leading, 4)
  }
}

struct IslandTrailing: View {
  let card: Card

  var body: some View {
    trailing
      .font(.system(size: 17, weight: .bold, design: .rounded))
      .multilineTextAlignment(.trailing)
      .frame(maxWidth: 80, alignment: .trailing)
      .padding(.trailing, 4)
  }

  @ViewBuilder private var trailing: some View {
    switch card {
    case let .route(route) where route.arrived:
      Text("Here").foregroundStyle(Palette.done)
    case let .route(route):
      EtaTimer(eta: route.eta).foregroundStyle(.white)
    case let .progress(progress):
      ProgressFigure(progress: progress)
    case let .countdown(countdown):
      EtaTimer(eta: countdown.target).foregroundStyle(Palette.countdown)
    }
  }
}

struct IslandBottom: View {
  let card: Card

  var body: some View {
    switch card {
    case let .route(route):
      HStack(alignment: .center, spacing: 12) {
        MapImage(ref: route.snapshot, size: RouteMap.island)
        VStack(alignment: .leading, spacing: 4) {
          Text(route.arrived ? "Arrived" : "\(route.distance) to go")
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(route.arrived ? Palette.done : .white)
            .lineLimit(1)
          if !route.nextStep.isEmpty, !route.arrived {
            Label(route.nextStep, systemImage: "arrow.turn.up.right")
              .font(.footnote)
              .foregroundStyle(Palette.secondary)
              .lineLimit(2)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    case let .progress(progress):
      VStack(alignment: .leading, spacing: 8) {
        Text(progress.step.isEmpty ? progress.status.label : progress.step)
          .font(.subheadline)
          .foregroundStyle(Palette.secondary)
          .lineLimit(1)
        Bar(fraction: progress.status == .running ? progress.fraction : 1, tint: progress.status.tint)
      }
    case let .countdown(countdown):
      (Text("At ") + Text(countdown.target, style: .time))
        .font(.subheadline)
        .foregroundStyle(Palette.secondary)
    }
  }
}
