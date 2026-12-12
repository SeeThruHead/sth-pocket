import { Conversation, Ids, ViewTree } from "@sth-pocket/protocol"
import { Rome } from "./Rome.ts"

export type Step = { readonly delayMs: number; readonly part: Conversation.AnswerPart }

const words = (text: string): ReadonlyArray<string> => text.match(/\S+\s*/g) ?? []

const typed = (text: string): ReadonlyArray<Step> =>
  words(text).map((word) => ({ delayMs: 70, part: { _tag: "textDelta", text: word } }))

const toolCall = (call: ViewTree.ToolCall, delayMs: number): Step => ({ delayMs, part: { _tag: "toolCall", call } })

const view = (viewId: string, shown: ViewTree.View): Step => ({
  delayMs: 150,
  part: { _tag: "view", viewId: Ids.ViewId.make(viewId), view: shown }
})

const finished: Step = { delayMs: 50, part: { _tag: "finished", reason: "done" } }

const callId = Ids.ToolCallId.make

const placesAnswer = (viewId: string): ReadonlyArray<Step> => [
  toolCall({ id: callId("places-1"), name: "places.search", status: "running", summary: "Restaurants near the Pantheon" }, 200),
  toolCall(
    {
      id: callId("places-1"),
      name: "places.search",
      status: "done",
      summary: "3 restaurants within 200 m",
      detail: '{ "near": "Pantheon", "open": "now", "results": 3 }'
    },
    500
  ),
  ...typed("Three good spots a few minutes' walk away. **Armando al Pantheon** is the classic, book ahead; Sostegno is quieter."),
  view(viewId, Rome.answerView),
  finished
]

const cheaperAnswer = (viewId: string): ReadonlyArray<Step> => [
  ...typed("Cheaper and still great: **Supplizio**, the best supplì near here, about 14 minutes on foot."),
  view(viewId, Rome.cheaperView),
  finished
]

const spendingAnswer = (viewId: string): ReadonlyArray<Step> => [
  toolCall({ id: callId("budget-1"), name: "budget.week", status: "done", summary: "Food, this week" }, 300),
  ...typed("You spent **€182** on food this week."),
  view(viewId, Rome.spendingView),
  finished
]

const deployAnswer: ReadonlyArray<Step> = [
  ...typed("I can deploy it now. It restarts the encoder for about 40 seconds."),
  toolCall(
    {
      id: callId("deploy-1"),
      name: "homelab.deploy",
      status: "needsApproval",
      summary: "Deploy sth-encode 2.3 to STHBAZZ",
      detail: "stack: sth-encode\nimage: sth-encode:2.3\nhost: STHBAZZ"
    },
    300
  )
]

const echoAnswer = (text: string): ReadonlyArray<Step> => [...typed(`You said: ${text}`), finished]

const has = (text: string, ...needles: ReadonlyArray<string>): boolean =>
  needles.some((needle) => text.toLowerCase().includes(needle))

export const answerFor = (text: string, viewId: string): ReadonlyArray<Step> => {
  if (has(text, "cheaper")) return cheaperAnswer(viewId)
  if (has(text, "eat", "restaurant", "food near", "dinner", "lunch")) return placesAnswer(viewId)
  if (has(text, "spend", "budget")) return spendingAnswer(viewId)
  if (has(text, "deploy")) return deployAnswer

  return echoAnswer(text)
}

export const approvalOutcome = (approved: boolean): ReadonlyArray<Step> => [
  toolCall(
    {
      id: callId("deploy-1"),
      name: "homelab.deploy",
      status: approved ? "done" : "failed",
      summary: approved ? "Deployed sth-encode 2.3 to STHBAZZ" : "Denied, nothing deployed"
    },
    300
  ),
  ...typed(approved ? " Done, it is back up." : " Okay, I left it alone."),
  finished
]
