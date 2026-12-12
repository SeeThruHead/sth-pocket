import { BunSocket } from "@effect/platform-bun"
import { AgentRpcs, PhoneRpcs } from "@sth-pocket/protocol"
import { Context, Layer, Redacted } from "effect"
import { RpcClient, RpcClientError, RpcSerialization } from "effect/rpc"

type Connection = { readonly url: string; readonly token: Redacted.Redacted }

const socketProtocol = (connection: Connection) =>
  RpcClient.layerProtocolSocket({ retryTransientErrors: true }).pipe(
    Layer.provide(
      BunSocket.layerWebSocket(connection.url, {
        headers: { authorization: `Bearer ${Redacted.value(connection.token)}` }
      })
    ),
    Layer.provide(RpcSerialization.layerJson)
  )

export class AgentClient extends Context.Service<
  AgentClient,
  RpcClient.FromGroup<typeof AgentRpcs.AgentRpcs, RpcClientError.RpcClientError>
>()("sth-pocket/server/client/AgentClient") {
  static readonly layer = (connection: Connection) =>
    Layer.effect(AgentClient, RpcClient.make(AgentRpcs.AgentRpcs)).pipe(Layer.provide(socketProtocol(connection)))
}

export class PhoneClient extends Context.Service<
  PhoneClient,
  RpcClient.FromGroup<typeof PhoneRpcs.PhoneRpcs, RpcClientError.RpcClientError>
>()("sth-pocket/server/client/PhoneClient") {
  static readonly layer = (connection: Connection) =>
    Layer.effect(PhoneClient, RpcClient.make(PhoneRpcs.PhoneRpcs)).pipe(Layer.provide(socketProtocol(connection)))
}
