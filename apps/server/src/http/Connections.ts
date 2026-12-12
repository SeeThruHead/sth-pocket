import { Context, Deferred, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { Scope } from "effect"

export class Connections extends Context.Service<Connections, {
  claim(holder: string): Effect.Effect<Deferred.Deferred<void>, never, Scope.Scope>
  close(holder: string): Effect.Effect<void>
}>()("sth-pocket/server/http/Connections") {
  static readonly layer = Layer.effect(
    Connections,
    Effect.gen(function*() {
      const open = yield* Ref.make(HashMap.empty<string, Deferred.Deferred<void>>())

      const close = Effect.fn("Connections.close")(function*(holder: string) {
        const current = yield* Ref.get(open)

        yield* Option.match(HashMap.get(current, holder), {
          onNone: () => Effect.void,
          onSome: (closed) => Deferred.succeed(closed, undefined)
        })
      })

      const release = (holder: string, closed: Deferred.Deferred<void>) =>
        Ref.update(open, (current) =>
          Option.exists(HashMap.get(current, holder), (held) => held === closed) ? HashMap.remove(current, holder) : current)

      const claim = Effect.fn("Connections.claim")(function*(holder: string) {
        const closed = yield* Deferred.make<void>()

        yield* close(holder)
        yield* Ref.update(open, HashMap.set(holder, closed))
        yield* Effect.addFinalizer(() => release(holder, closed))

        return closed
      })

      return Connections.of({ claim, close })
    })
  )
}
