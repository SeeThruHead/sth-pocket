import { Schema } from "effect"
import * as Conversation from "../src/Conversation.ts"
import * as Push from "../src/Push.ts"
import * as ViewTree from "../src/ViewTree.ts"

export const Fixtures = Schema.Struct({
  views: Schema.Array(ViewTree.View),
  pushes: Schema.Array(Push.PushPayload),
  events: Schema.Array(Conversation.ConversationEvent),
  future: Schema.Array(Schema.Json)
})
export type Fixtures = typeof Fixtures.Type

export const futureNodes: ReadonlyArray<{ readonly sent: Schema.Json; readonly understood: Schema.Json }> = [
  {
    sent: { _tag: "hologram", id: "h1", fallback: "A hologram of the Pantheon", depth: 3 },
    understood: { _tag: "hologram", id: "h1", fallback: "A hologram of the Pantheon" }
  },
  {
    sent: {
      _tag: "poll",
      id: "p1",
      fallback: "Lunch: pizza or pasta?",
      visibleWhen: { key: "tab", equals: "food" },
      options: ["pizza", "pasta"]
    },
    understood: {
      _tag: "poll",
      id: "p1",
      fallback: "Lunch: pizza or pasta?",
      visibleWhen: { key: "tab", equals: "food" }
    }
  }
]
