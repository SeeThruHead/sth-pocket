import { Layer } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { HttpRouter } from "effect/http"
import { RpcSerialization } from "effect/rpc"
import { Activities } from "./activities/Activities.ts"
import { ActivityStore } from "./activities/ActivityStore.ts"
import { AgentAuth, PhoneAuth } from "./auth/Auth.ts"
import { Tokens } from "./auth/Tokens.ts"
import { ConversationStore } from "./conversations/ConversationStore.ts"
import { Conversations } from "./conversations/Conversations.ts"
import { Connections } from "./http/Connections.ts"
import { Routes } from "./http/Routes.ts"
import { PocketMcp } from "./mcp/PocketMcp.ts"
import { Outbox } from "./outbox/Outbox.ts"
import { OutboxWorker } from "./outbox/OutboxWorker.ts"
import { Devices } from "./push/Devices.ts"
import { PushSurface } from "./pushapi/PushSurface.ts"
import { ReplyHooks } from "./replies/ReplyHooks.ts"
import { Handlers } from "./rpc/Handlers.ts"

const crypto = Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)

const stores = Layer.mergeAll(
  ConversationStore.layer,
  ActivityStore.layer,
  Outbox.layer,
  Devices.layer,
  Tokens.layer,
  Connections.layer,
  ReplyHooks.layer
).pipe(Layer.provideMerge(crypto))

const domain = Layer.mergeAll(Conversations.layer, Activities.layer)

export const PocketServices = PushSurface.layer.pipe(Layer.provideMerge(domain), Layer.provideMerge(stores))

const rpc = Layer.mergeAll(Handlers, PhoneAuth.layer, AgentAuth.layer, RpcSerialization.layerJson)

export const pocketServerWith = <E, R>(extraRoutes: Layer.Layer<never, E, R>) =>
  HttpRouter.serve(Layer.mergeAll(Routes, PocketMcp, extraRoutes), { disableLogger: true }).pipe(
    Layer.merge(OutboxWorker),
    Layer.provide(rpc),
    Layer.provideMerge(PocketServices)
  )

export const PocketServer = pocketServerWith(Layer.empty)
