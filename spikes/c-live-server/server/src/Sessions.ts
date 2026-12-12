import { Renderer } from "@effect/ui"
import type { Component } from "@effect/ui"
import { Context, Effect, HashSet, Layer, PubSub, RcMap, Ref, Stream } from "effect"
import { DeployApproval, DeployApprovalMessage, type Layout } from "./DeployApproval.ts"
import * as JsonHost from "./JsonHost.ts"
import type { EventOutcome, UiEvent, ViewAddress } from "./PocketRpc.ts"
import * as UiTree from "./UiTree.ts"
import type { Frame, UiNode } from "./UiTree.ts"

type Rendered = { readonly rev: number; readonly root: UiNode }

type LiveView = {
  readonly jsonHost: JsonHost.JsonHost
  readonly send: (message: typeof DeployApprovalMessage.Type) => void
  readonly frames: PubSub.PubSub<Frame>
  readonly rendered: Ref.Ref<Rendered>
  readonly seenKeys: Ref.Ref<HashSet.HashSet<string>>
}

const addressKey = (address: ViewAddress): string => `${address.sessionId}|${address.messageId}`

const messageIdOf = (key: string): string => key.split("|")[1] ?? key

const patchFrom = (rendered: Rendered, commit: JsonHost.Commit): [Frame | undefined, Rendered] => {
  const ops = UiTree.diff(rendered.root, commit.root)
  if (UiTree.isEmpty(ops) && commit.causes.length === 0) return [undefined, rendered]
  const next = { rev: rendered.rev + 1, root: commit.root }
  return [{ _tag: "Patch", rev: next.rev, causes: commit.causes, ops }, next]
}

const logPatch = (frame: Frame) =>
  Effect.logInfo("patch").pipe(
    Effect.annotateLogs({
      rev: frame.rev,
      bytes: UiTree.encodedSize(frame),
      ops: frame._tag === "Patch" ? frame.ops.length : 0,
      causes: frame._tag === "Patch" ? frame.causes.join(",") : ""
    })
  )

const mountView = (props: { readonly messageId: string; readonly layout: Layout }) =>
  Effect.gen(function*() {
    const jsonHost = yield* JsonHost.make
    const root: Renderer.Root<unknown, typeof DeployApprovalMessage.Type> = yield* Renderer.mount(
      DeployApproval as Component.Members<"DeployApproval", typeof props, any, any, never, never, never, any>,
      props,
      jsonHost.container
    ).pipe(Effect.provide(Renderer.layer(jsonHost.host)))
    return { jsonHost, root }
  })

export class Sessions extends Context.Service<Sessions, {
  readonly open: (address: ViewAddress) => Stream.Stream<Frame>
  readonly send: (event: UiEvent) => Effect.Effect<EventOutcome>
  readonly deployLayout: (layout: Layout) => Effect.Effect<number>
  readonly snapshot: (messageId: string) => Effect.Effect<UiNode>
}>()("pocket/Sessions") {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function*() {
      const layout = yield* Ref.make<Layout>(1)

      const liveViews = yield* RcMap.make({
        idleTimeToLive: "10 minutes",
        lookup: (key: string) =>
          Effect.gen(function*() {
            const { jsonHost, root } = yield* mountView({ messageId: messageIdOf(key), layout: yield* Ref.get(layout) })
            const frames = yield* PubSub.unbounded<Frame>()
            const rendered = yield* Ref.make<Rendered>({ rev: 0, root: jsonHost.snapshot() })
            const seenKeys = yield* Ref.make(HashSet.empty<string>())
            yield* Stream.fromQueue(jsonHost.commits).pipe(
              Stream.runForEach((commit) =>
                Ref.modify(rendered, (current) => patchFrom(current, commit)).pipe(
                  Effect.flatMap((frame) =>
                    frame === undefined ? Effect.void : Effect.andThen(logPatch(frame), PubSub.publish(frames, frame))
                  )
                )
              ),
              Effect.forkScoped
            )
            yield* Effect.logInfo("view mounted").pipe(Effect.annotateLogs({ key }))
            const view: LiveView = { jsonHost, send: root.send, frames, rendered, seenKeys }
            return view
          })
      })

      const open = (address: ViewAddress): Stream.Stream<Frame> =>
        Stream.unwrap(
          Effect.gen(function*() {
            const view = yield* RcMap.get(liveViews, addressKey(address))
            const subscription = yield* PubSub.subscribe(view.frames)
            const current = yield* Ref.get(view.rendered)
            const tree: Frame = { _tag: "Tree", rev: current.rev, root: current.root }
            yield* logPatch(tree)
            return Stream.concat(
              Stream.make(tree),
              Stream.fromSubscription(subscription).pipe(Stream.filter((frame) => frame.rev > current.rev))
            )
          })
        )

      const claimKey = (view: LiveView, key: string) =>
        Ref.modify(view.seenKeys, (seen) =>
          HashSet.has(seen, key) ? [false, seen] as const : [true, HashSet.add(seen, key)] as const)

      const send = (event: UiEvent): Effect.Effect<EventOutcome> =>
        Effect.scoped(
          Effect.gen(function*() {
            const view = yield* RcMap.get(liveViews, addressKey(event))
            const fresh = yield* claimKey(view, event.key)
            if (!fresh) return { status: "duplicate" as const }
            const handled = view.jsonHost.fire({
              nodeId: event.nodeId,
              event: event.event,
              payload: event.payload,
              key: event.key
            })
            return { status: handled ? "accepted" as const : "unhandled" as const }
          })
        ).pipe(
          Effect.tap((outcome) =>
            Effect.logInfo("event outcome").pipe(
              Effect.annotateLogs({ key: event.key, nodeId: event.nodeId, status: outcome.status, queuedMs: event.queuedMs })
            )
          )
        )

      const deployLayout = (next: Layout): Effect.Effect<number> =>
        Effect.gen(function*() {
          yield* Ref.set(layout, next)
          const keys = Array.from(yield* RcMap.keys(liveViews))
          yield* Effect.forEach(keys, (key) =>
            Effect.scoped(
              RcMap.get(liveViews, key).pipe(
                Effect.map((view) => view.send(DeployApprovalMessage.DeployedLayout({ layout: next })))
              )
            ))
          return keys.length
        })

      const snapshot = (messageId: string): Effect.Effect<UiNode> =>
        Effect.scoped(
          Effect.gen(function*() {
            const { jsonHost } = yield* mountView({ messageId, layout: yield* Ref.get(layout) })
            return jsonHost.snapshot()
          })
        )

      return { open, send, deployLayout, snapshot }
    })
  )
}
