import "./Platform.ts"
import { type Component, Renderer } from "@effect/ui"
import { Effect, Exit, Layer, Option, Schema, Scope } from "effect"
import { Bridge } from "./Bridge.ts"
import { DeployProps } from "./Deploy.ts"
import { native, publish } from "./Native.ts"
import * as NativeHost from "./NativeHost.ts"
import { PocketHost } from "./Pocket.ts"
import * as Platform from "./Platform.ts"

type Running = {
  readonly host: NativeHost.NativeHost
  readonly scope: Scope.Closeable
  readonly root: Renderer.Root<unknown, unknown> | undefined
}

const decodeProps = Schema.decodeUnknownSync(Schema.fromJsonString(DeployProps))

const parseSnapshot = (snapshot: string | null): Option.Option<unknown> =>
  snapshot === null ? Option.none() : Option.some(JSON.parse(snapshot))

const propsWith = (propsJson: string, snapshot: string | null): DeployProps =>
  Option.match(parseSnapshot(snapshot), {
    onNone: () => decodeProps(propsJson),
    onSome: (restored) => ({ ...decodeProps(propsJson), restored })
  })

export const boot = <M, E>(options: {
  readonly version: string
  readonly component: Component.Any
  readonly model: Schema.Codec<M, E>
}): void => {
  const encodeModel = Schema.encodeSync(Schema.fromJsonString(options.model))
  const running: { current: Running | undefined } = { current: undefined }

  const servicesFor = (host: NativeHost.NativeHost) =>
    Layer.mergeAll(
      Renderer.layer(host),
      Bridge.native,
      Layer.succeed(PocketHost, { bundleVersion: options.version })
    )

  const start = (propsJson: string, snapshot: string | null): void => {
    const host = NativeHost.make((tree) => native().render(JSON.stringify({ version: options.version, tree })))
    const scope = Effect.runSync(Scope.make())
    running.current = { host, scope, root: undefined }
    const mounting = Renderer.mount(options.component as any, propsWith(propsJson, snapshot), host.root).pipe(
      Effect.provide(servicesFor(host)),
      Scope.provide(scope)
    ) as unknown as Effect.Effect<Renderer.Root<unknown, unknown>>
    Effect.runFork(
      mounting.pipe(
        Effect.tap((root) => Effect.sync(() => { running.current = { host, scope, root } })),
        Effect.tapCause((cause) => Effect.sync(() => native().log("error", `mount failed: ${String(cause)}`)))
      )
    )
  }

  const snapshot = (): string | null => {
    const model = running.current?.root?.model()
    return model === undefined ? null : encodeModel(model as M)
  }

  const stop = (): void => {
    const current = running.current
    if (current === undefined) return
    running.current = undefined
    Effect.runFork(Scope.close(current.scope, Exit.void))
  }

  publish({
    version: options.version,
    start,
    dispatch: (node, event, payload) => running.current?.host.dispatch(node, event, JSON.parse(payload)) ?? false,
    snapshot,
    stop,
    fire: Platform.fire,
    resolve: Platform.resolve
  })
}
