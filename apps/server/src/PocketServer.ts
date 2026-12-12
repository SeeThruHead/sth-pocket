import { Layer } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { HttpRouter } from "effect/http"
import { RpcSerialization } from "effect/rpc"
import { AgentAuth, PhoneAuth } from "./auth/Auth.ts"
import { Tokens } from "./auth/Tokens.ts"
import { ConversationStore } from "./conversations/ConversationStore.ts"
import { Conversations } from "./conversations/Conversations.ts"
import { Connections } from "./http/Connections.ts"
import { Routes } from "./http/Routes.ts"
import { Outbox } from "./outbox/Outbox.ts"
import { PushWorker } from "./outbox/PushWorker.ts"
import { Devices } from "./push/Devices.ts"
import { Handlers } from "./rpc/Handlers.ts"

const crypto = Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)

const stores = Layer.mergeAll(ConversationStore.layer, Outbox.layer, Devices.layer, Tokens.layer, Connections.layer).pipe(
  Layer.provideMerge(crypto)
)

export const PocketServices = Conversations.layer.pipe(Layer.provideMerge(stores))

const rpc = Layer.mergeAll(Handlers, PhoneAuth.layer, AgentAuth.layer, RpcSerialization.layerJson)

export const pocketServerWith = <E, R>(extraRoutes: Layer.Layer<never, E, R>) =>
  HttpRouter.serve(Layer.merge(Routes, extraRoutes), { disableLogger: true }).pipe(
    Layer.merge(PushWorker),
    Layer.provide(rpc),
    Layer.provideMerge(PocketServices)
  )

export const PocketServer = pocketServerWith(Layer.empty)
