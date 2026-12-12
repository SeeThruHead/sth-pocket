import { Array as Arr, Context, DateTime, Effect, FileSystem, HashSet, Layer, Option, Order, Ref, Schema } from "effect"
import * as JsonHost from "./JsonHost.ts"
import * as Places from "./Places.ts"
import { type AnswerProps, PlacesAnswer } from "./PlacesAnswer.ts"
import * as ViewTree from "./ViewTree.ts"

export const ChatMessage = Schema.Struct({
  id: Schema.String,
  role: Schema.Literals(["user", "assistant"]),
  text: Schema.optionalKey(Schema.String),
  view: Schema.optionalKey(ViewTree.Node)
})
export type ChatMessage = typeof ChatMessage.Type

export const Thread = Schema.Struct({
  schemaVersion: Schema.Literal(ViewTree.schemaVersion),
  threadId: Schema.String,
  header: Schema.String,
  messages: Schema.Array(ChatMessage)
})
export type Thread = typeof Thread.Type

export const AskBody = Schema.Struct({
  threadId: Schema.String,
  idempotencyKey: Schema.String,
  text: Schema.String,
  location: Schema.NullOr(ViewTree.Coordinate),
  source: Schema.Literals(["typed", "followUp", "placeRow", "ring"])
})
export type AskBody = typeof AskBody.Type

const pantheon: ViewTree.Coordinate = { lat: 41.8986, lng: 12.4769 }

const defaultFollowUps = ["closer to the Pantheon", "somewhere cheaper", "open late"]

const askedAbout = (question: string) => Places.places.find((place) => question.toLowerCase().includes(place.name.toLowerCase()))

const answerFor = (options: {
  readonly question: string
  readonly from: ViewTree.Coordinate
  readonly now: DateTime.Utc
  readonly publicUrl: string
}): AnswerProps => {
  const { question, from } = options
  const summarize = Places.summary(options)
  const card = (place: Places.Place) => ({
    place: summarize(place),
    category: place.category,
    address: place.address,
    hours: Places.hoursText(place)
  })
  const pin = (place: Places.Place) => ({ id: place.id, name: place.name, at: place.at })
  const lowered = question.toLowerCase()
  const named = askedAbout(question)
  const sitDown = Arr.sort(
    Places.places.filter((place) => place.price > 1),
    Places.byDistanceFrom(lowered.includes("pantheon") ? pantheon : from)
  )
  const vatican = Places.itinerary.bookings[0]

  if (named !== undefined) {
    return { intro: `**${named.name}**, ${named.category.toLowerCase()}.`, pins: [], list: [], card: card(named), followUps: defaultFollowUps }
  }

  if (lowered.includes("cheap")) {
    const cheap = Places.places.filter((place) => place.price === 1)
    return {
      intro: "Cheaper and quick: supplì you can eat walking to the river.",
      pins: [],
      list: [],
      card: Option.getOrNull(Option.map(Arr.head(cheap), card)),
      followUps: ["open late", "closer to the Pantheon"]
    }
  }

  if (lowered.includes("late")) {
    const late = Arr.sort(Places.places, Order.flip(Order.mapInput(Order.Number, Places.latestClose)))
    return {
      intro: "These stay open latest tonight.",
      pins: late.map(pin),
      list: late.map(summarize),
      card: null,
      followUps: ["somewhere cheaper"]
    }
  }

  return {
    intro:
      `Three good places a few minutes' walk from you. **${sitDown[0]?.name}** is the classic; book ahead. ` +
      `Your ${vatican.what} slot is at ${vatican.time}, so aim to finish lunch by 14:00.`,
    pins: sitDown.map(pin),
    list: sitDown.map(summarize),
    card: sitDown[0] === undefined ? null : card(sitDown[0]),
    followUps: defaultFollowUps
  }
}

type State = {
  readonly messages: ReadonlyArray<ChatMessage>
  readonly location: ViewTree.Coordinate | null
  readonly seenKeys: HashSet.HashSet<string>
}

export class Chat extends Context.Service<
  Chat,
  {
    readonly thread: (threadId: string, seenAt?: ViewTree.Coordinate) => Effect.Effect<Thread>
    readonly ask: (raw: string, body: AskBody) => Effect.Effect<Thread, JsonHost.NotOneRoot | Schema.SchemaError>
  }
>()("pocket/Chat") {
  static readonly layer = (options: { readonly publicUrl: string; readonly replyLog: string }) =>
    Layer.effect(
      Chat,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const state = yield* Ref.make<State>({ messages: [], location: null, seenKeys: HashSet.empty() })

        const thread = Effect.fn("Chat.thread")(function* (threadId: string, seenAt?: ViewTree.Coordinate) {
          if (seenAt !== undefined) yield* Ref.update(state, (current) => ({ ...current, location: seenAt }))
          const now = yield* DateTime.now
          const current = yield* Ref.get(state)

          return {
            schemaVersion: ViewTree.schemaVersion,
            threadId,
            header: Places.contextHeader({ from: current.location, now }),
            messages: current.messages
          } as const
        })

        const ask = Effect.fn("Chat.ask")(function* (raw: string, body: AskBody) {
          const now = yield* DateTime.now
          const before = yield* Ref.get(state)
          yield* fs.writeFileString(options.replyLog, `${DateTime.formatIso(now)} chat ${raw}\n`, { flag: "a" }).pipe(Effect.orDie)

          if (HashSet.has(before.seenKeys, body.idempotencyKey)) return yield* thread(body.threadId)

          const from = body.location ?? before.location ?? pantheon
          const view = yield* JsonHost.render(PlacesAnswer, answerFor({ question: body.text, from, now, publicUrl: options.publicUrl }))
          const index = before.messages.length
          yield* Ref.update(state, (current) => ({
            location: body.location ?? current.location,
            seenKeys: HashSet.add(current.seenKeys, body.idempotencyKey),
            messages: [
              ...current.messages,
              { id: `m${index}`, role: "user" as const, text: body.text },
              { id: `m${index + 1}`, role: "assistant" as const, view }
            ]
          }))
          yield* Effect.logInfo(`chat asked: ${raw}`)

          return yield* thread(body.threadId)
        })

        return Chat.of({ thread, ask })
      })
    )
}
