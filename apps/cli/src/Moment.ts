import { Ids } from "@sth-pocket/protocol"
import { DateTime, Option, Schema } from "effect"

const unitMillis = { s: 1_000, m: 60_000, h: 3_600_000 } as const

const Relative = Schema.TemplateLiteralParser(["+", Schema.Int, Schema.Literals(["s", "m", "h"])])

const EpochText = Schema.FiniteFromString.pipe(Schema.decodeTo(Ids.EpochMillis))

const relativeTo = (now: Ids.EpochMillis) => (relative: typeof Relative.Type): Ids.EpochMillis =>
  Ids.EpochMillis.make(now + relative[1] * unitMillis[relative[2]])

const calendar = (text: string): Option.Option<Ids.EpochMillis> =>
  Option.map(DateTime.make(text), (at) => Ids.EpochMillis.make(DateTime.toEpochMillis(at)))

export const at = (request: { readonly text: string; readonly now: Ids.EpochMillis }): Option.Option<Ids.EpochMillis> =>
  Option.firstSomeOf([
    Option.map(Schema.decodeUnknownOption(Relative)(request.text), relativeTo(request.now)),
    Schema.decodeOption(EpochText)(request.text),
    calendar(request.text)
  ])
