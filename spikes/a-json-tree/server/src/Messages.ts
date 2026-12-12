import { Context, DateTime, Effect, FileSystem, HashSet, Layer, Ref, Schema } from "effect"
import { versions, type Version } from "./DeployApproval.ts"
import * as JsonHost from "./JsonHost.ts"
import * as ViewTree from "./ViewTree.ts"

export const messageId = "deploy-sth-encode-2.3"

export const ReplySource = Schema.Literals(["app", "notification-view", "notification-action"])

export const ReplyBody = Schema.Struct({
  messageId: Schema.String,
  idempotencyKey: Schema.String,
  value: Schema.String,
  text: Schema.optionalKey(Schema.String),
  source: ReplySource
})
export type ReplyBody = typeof ReplyBody.Type

export const ReplyOutcome = Schema.Struct({
  status: Schema.Literals(["accepted", "duplicate"]),
  revision: Schema.Number
})

export class UnknownMessage extends Schema.TaggedError<UnknownMessage>()("UnknownMessage", {
  messageId: Schema.String
}) {}

type State = {
  readonly version: Version
  readonly decision: string | null
  readonly revision: number
  readonly seenKeys: HashSet.HashSet<string>
}

const decisionFor = (value: string, current: string | null) =>
  ({ approve: "approved", hold: "held", "approve-and-watch": "approved, watching" })[value] ?? current

const accept = (state: State, reply: ReplyBody): State => ({
  ...state,
  decision: decisionFor(reply.value, state.decision),
  revision: state.revision + 1,
  seenKeys: HashSet.add(state.seenKeys, reply.idempotencyKey)
})

export class Messages extends Context.Service<
  Messages,
  {
    readonly view: (id: string) => Effect.Effect<ViewTree.ViewDocument, UnknownMessage | JsonHost.NotOneRoot | Schema.SchemaError>
    readonly reply: (raw: string, reply: ReplyBody) => Effect.Effect<typeof ReplyOutcome.Type, UnknownMessage>
    readonly setVersion: (version: Version) => Effect.Effect<number>
    readonly reset: Effect.Effect<number>
  }
>()("pocket/Messages") {
  static readonly layer = (options: { readonly publicUrl: string; readonly replyLog: string }) =>
    Layer.effect(
      Messages,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const state = yield* Ref.make<State>({ version: 1, decision: null, revision: 1, seenKeys: HashSet.empty() })

        const known = Effect.fnUntraced(function* (id: string) {
          if (id !== messageId) return yield* new UnknownMessage({ messageId: id })
        })

        const view = Effect.fn("Messages.view")(function* (id: string) {
          yield* known(id)
          const current = yield* Ref.get(state)
          const root = yield* JsonHost.render(versions[current.version], {
            messageId,
            imageUrl: `${options.publicUrl}/graph.png`,
            decision: current.decision
          })

          return ViewTree.ViewDocument.make({
            schemaVersion: ViewTree.schemaVersion,
            messageId,
            revision: current.revision,
            title: "homelab",
            summary: "Deploy sth-encode 2.3 to STHBAZZ?",
            root
          })
        })

        const reply = Effect.fn("Messages.reply")(function* (raw: string, body: ReplyBody) {
          yield* known(body.messageId)
          const now = yield* DateTime.now
          const before = yield* Ref.get(state)
          const duplicate = HashSet.has(before.seenKeys, body.idempotencyKey)
          const after = yield* Ref.updateAndGet(state, (current) => (duplicate ? current : accept(current, body)))
          const status = duplicate ? "duplicate" : "accepted"

          yield* fs
            .writeFileString(options.replyLog, `${DateTime.formatIso(now)} ${status} ${raw}\n`, { flag: "a" })
            .pipe(Effect.orDie)
          yield* Effect.logInfo(`reply ${status}: ${raw}`)

          return { status, revision: after.revision } as const
        })

        const setVersion = Effect.fn("Messages.setVersion")(function* (version: Version) {
          const after = yield* Ref.updateAndGet(state, (current) => ({ ...current, version, revision: current.revision + 1 }))
          yield* Effect.logInfo(`view version ${version}, revision ${after.revision}`)

          return after.revision
        })

        const reset = Ref.updateAndGet(state, (current) => ({ ...current, version: 1 as const, decision: null, revision: current.revision + 1 })).pipe(
          Effect.map((after) => after.revision),
          Effect.tap(() => Effect.logInfo("reset to version 1"))
        )

        return Messages.of({ view, reply, setVersion, reset })
      })
    )
}
