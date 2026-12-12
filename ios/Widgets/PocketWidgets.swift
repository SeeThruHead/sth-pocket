import ActivityKit
import SwiftUI
import WidgetKit

@main
struct PocketWidgets: WidgetBundle {
  var body: some Widget {
    PocketLiveActivity()
  }
}

struct PocketLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: PocketActivityAttributes.self) { context in
      LockScreenCard(card: Card.of(context.attributes, context.state))
        .activityBackgroundTint(Palette.background)
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let card = Card.of(context.attributes, context.state)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { IslandLeading(card: card) }
        DynamicIslandExpandedRegion(.trailing) { IslandTrailing(card: card) }
        DynamicIslandExpandedRegion(.bottom) { IslandBottom(card: card) }
      } compactLeading: {
        CardIcon(card: card, size: 14)
      } compactTrailing: {
        CompactTime(card: card)
      } minimal: {
        MinimalMark(card: card)
      }
      .keylineTint(card.tint)
    }
  }
}
