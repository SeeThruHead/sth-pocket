import { Conversation, Ids } from "@sth-pocket/protocol"
import { Deferred, Effect, Layer, Option, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcServer } from "effect/rpc"
import { agentOf, phoneOf } from "../auth/Auth.ts"
import { type Principal, Tokens } from "../auth/Tokens.ts"
import { Conversations } from "../conversations/Conversations.ts"
import { PocketAgentRpcs, PocketPhoneRpcs } from "../rpc/Handlers.ts"
import { Connections } from "./Connections.ts"

const encodeMessage = Schema.encodeEffect(Schema.fromJsonString(Conversation.AgentMessage))

const decodeMessageId = Schema.decodeUnknownOption(Ids.MessageId)

const unauthorized = HttpServerResponse.text("A valid bearer token is required.\n", { status: 401 })

const clientHeader = "x-pocket-client"

const appClient = "app"

const notFound = HttpServerResponse.text("No such message.\n", { status: 404 })

export const Routes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const tokens = yield* Tokens
  const connections = yield* Connections
  const conversations = yield* Conversations
  const phone = yield* RpcServer.makeProtocolWithHttpEffectWebsocket
  const agent = yield* RpcServer.makeProtocolWithHttpEffectWebsocket

  yield* RpcServer.make(PocketPhoneRpcs).pipe(Effect.provideService(RpcServer.Protocol, phone.protocol), Effect.forkScoped)
  yield* RpcServer.make(PocketAgentRpcs).pipe(Effect.provideService(RpcServer.Protocol, agent.protocol), Effect.forkScoped)

  const authorized = <A, R>(
    pick: (principal: Principal) => Option.Option<A>,
    respond: (who: A) => Effect.Effect<HttpServerResponse.HttpServerResponse, never, R>
  ) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const principal = yield* tokens.verifyAuthorization(request.headers["authorization"])
      const who = Option.flatMap(principal, pick)

      if (Option.isNone(who)) return unauthorized

      return yield* respond(who.value)
    })

  const exclusiveSocket = <E, R>(holder: string, socket: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
    Effect.gen(function*() {
      const replaced = yield* connections.claim(holder)

      return yield* Effect.raceFirst(socket, Effect.as(Deferred.await(replaced), HttpServerResponse.empty()))
    })

  const agentSocket = (agentId: Ids.AgentId) => exclusiveSocket(`agent:${agentId}`, agent.httpEffect)

  const phoneSocket = (name: string) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const client = request.headers[clientHeader]

      if (client !== appClient) return yield* phone.httpEffect

      return yield* exclusiveSocket(`phone:${name}:${appClient}`, phone.httpEffect)
    })

  const messageTree = Effect.gen(function*() {
    const params = yield* HttpRouter.params
    const messageId = decodeMessageId(params["messageId"])

    if (Option.isNone(messageId)) return notFound

    const message = yield* conversations.message(messageId.value)

    if (Option.isNone(message)) return notFound

    const json = yield* encodeMessage(message.value).pipe(Effect.orDie)

    return HttpServerResponse.text(json, { contentType: "application/json" })
  })

  yield* router.add("GET", "/rpc/phone", authorized(phoneOf, phoneSocket))
  yield* router.add("GET", "/rpc/agent", authorized(agentOf, agentSocket))
  yield* router.add("GET", "/messages/:messageId", authorized(phoneOf, () => messageTree))
  yield* router.add("GET", "/health", HttpServerResponse.text("ok\n"))
}))
