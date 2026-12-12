import { Schema } from "effect"
import * as Pocket from "./Pocket.ts"
import * as ViewTree from "./ViewTree.ts"

export const CardProps = Schema.Struct({
  place: ViewTree.PlaceSummary,
  category: Schema.String,
  address: Schema.String,
  hours: Schema.String
})

export const AnswerProps = Schema.Struct({
  intro: Schema.String,
  pins: Schema.Array(ViewTree.MapPin),
  list: Schema.Array(ViewTree.PlaceSummary),
  card: Schema.NullOr(CardProps),
  followUps: Schema.Array(Schema.String)
})
export type AnswerProps = typeof AnswerProps.Type

export const PlacesAnswer = Pocket.component({
  name: "PlacesAnswer",
  props: AnswerProps,
  model: Schema.Struct({}),
  message: Schema.Literal("Refreshed")
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.stack.set({ axis: "vertical", spacing: 12 }).children(
      h.markdown.set({ markdown: h.props.intro }),
      h.props.pins.length > 1 && h.map.set({ height: 180, pins: h.props.pins }),
      h.props.list.length > 0 && h.placeList.set({ places: h.props.list }),
      h.props.card !== null && h.placeCard.set(h.props.card),
      h.props.followUps.length > 0 && h.followUps.set({ items: h.props.followUps })
    )
})
