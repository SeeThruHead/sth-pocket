import type { Ids } from "@sth-pocket/protocol"
import { Context, Effect, Layer, Option } from "effect"
import { Headers } from "effect/http"
import { RpcMiddleware } from "effect/rpc"
import { Principal, Tokens } from "./Tokens.ts"

export class CurrentAgent extends Context.Service<CurrentAgent, {
  readonly agentId: Ids.AgentId
}>()("sth-pocket/server/auth/CurrentAgent") {}

export class CurrentPhone extends Context.Service<CurrentPhone, {
  readonly name: string
}>()("sth-pocket/server/auth/CurrentPhone") {}

export const agentOf = (principal: Principal): Option.Option<Ids.AgentId> =>
  Principal.$match(principal, {
    Phone: () => Option.none(),
    Agent: ({ agentId }) => Option.some(agentId)
  })

export const phoneOf = (principal: Principal): Option.Option<string> =>
  Principal.$match(principal, {
    Phone: ({ name }) => Option.some(name),
    Agent: () => Option.none()
  })

const authorizationOf = (headers: Headers.Headers) => Option.getOrUndefined(Headers.get(headers, "authorization"))

export class AgentAuth extends RpcMiddleware.Service<AgentAuth, {
  provides: CurrentAgent
}>()("sth-pocket/server/auth/AgentAuth") {
  static readonly layer = Layer.effect(
    AgentAuth,
    Effect.gen(function*() {
      const tokens = yield* Tokens

      return AgentAuth.of((effect, { headers }) =>
        Effect.gen(function*() {
          const principal = yield* tokens.verifyAuthorization(authorizationOf(headers))
          const agentId = Option.flatMap(principal, agentOf)

          if (Option.isNone(agentId)) return yield* Effect.die("This request has no valid agent token.")

          return yield* Effect.provideService(effect, CurrentAgent, CurrentAgent.of({ agentId: agentId.value }))
        })
      )
    })
  )
}

export class PhoneAuth extends RpcMiddleware.Service<PhoneAuth, {
  provides: CurrentPhone
}>()("sth-pocket/server/auth/PhoneAuth") {
  static readonly layer = Layer.effect(
    PhoneAuth,
    Effect.gen(function*() {
      const tokens = yield* Tokens

      return PhoneAuth.of((effect, { headers }) =>
        Effect.gen(function*() {
          const principal = yield* tokens.verifyAuthorization(authorizationOf(headers))
          const name = Option.flatMap(principal, phoneOf)

          if (Option.isNone(name)) return yield* Effect.die("This request has no valid phone token.")

          return yield* Effect.provideService(effect, CurrentPhone, CurrentPhone.of({ name: name.value }))
        })
      )
    })
  )
}
