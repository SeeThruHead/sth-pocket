import { Activity, Conversation, Ids, PushApi } from "@sth-pocket/protocol"
import { Effect, Layer, Option, Schema } from "effect"
import { McpProtocol, McpServer, Tool, Toolkit } from "effect/ai"
import { SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { agentOf, CurrentAgent } from "../auth/Auth.ts"
import { Tokens } from "../auth/Tokens.ts"
import { PushSurface } from "../pushapi/PushSurface.ts"

const key = Schema.optionalKey(Ids.IdempotencyKey).annotate({
  description: "A UUID that makes a retry safe: a repeat with the same key returns the first result and pushes nothing. Generated when left out."
})

const activityId = Ids.ActivityId.annotate({
  description: "The activity's id, chosen by the sender (letters, digits, dot, dash, underscore), e.g. deploy-42"
})

const PushNotify = Tool.make("push_notify", {
  description: "Put a notification on Shane's phone: a title, a body, an optional protocol view, a priority, and a webhook for replies.",
  parameters: Schema.Struct({ key, ...PushApi.Notify.fields }),
  success: PushApi.NotifyAccepted,
  failure: Conversation.ConversationNotFound,
  dependencies: [CurrentAgent]
})

const ActivityStart = Tool.make("activity_start", {
  description: "Start a Live Activity on Shane's lock screen: progress (deploys, builds, encodes), route (directions) or countdown.",
  parameters: Schema.Struct({ key, id: activityId, ...Activity.StartFields.fields }),
  success: PushApi.ActivityAccepted,
  dependencies: [CurrentAgent]
})

const ActivityUpdate = Tool.make("activity_update", {
  description: "Replace the state of a Live Activity this sender started and that is still running.",
  parameters: Schema.Struct({ key, id: activityId, ...Activity.UpdateFields.fields }),
  success: PushApi.ActivityAccepted,
  failure: Activity.ActivityNotFound,
  dependencies: [CurrentAgent]
})

const ActivityEnd = Tool.make("activity_end", {
  description: "End a Live Activity this sender started, with its final state and when it leaves the lock screen.",
  parameters: Schema.Struct({ key, id: activityId, ...Activity.EndFields.fields }),
  success: PushApi.ActivityAccepted,
  failure: Activity.ActivityNotFound,
  dependencies: [CurrentAgent]
})

export const PocketTools = Toolkit.make(PushNotify, ActivityStart, ActivityUpdate, ActivityEnd)

const unauthorized = HttpServerResponse.text("A valid agent bearer token is required.\n", { status: 401 })

const AgentTokenAuth = HttpRouter.middleware<{ provides: CurrentAgent }>()(Effect.gen(function*() {
  const tokens = yield* Tokens

  return (httpEffect) =>
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const principal = yield* tokens.verifyAuthorization(request.headers["authorization"])
      const agentId = Option.flatMap(principal, agentOf)

      if (Option.isNone(agentId)) return unauthorized

      return yield* Effect.provideService(httpEffect, CurrentAgent, CurrentAgent.of({ agentId: agentId.value }))
    })
}))

const ToolHandlers = PocketTools.toLayer(Effect.gen(function*() {
  const surface = yield* PushSurface
  const random = yield* SecureRandom.SecureRandom

  const commandOf = Effect.fnUntraced(function*(given: Ids.IdempotencyKey | undefined) {
    const current = yield* CurrentAgent
    const generated = yield* random.uuidV4()

    return { sender: current.agentId, key: given ?? Ids.IdempotencyKey.make(generated) }
  })

  return PocketTools.of({
    push_notify: Effect.fnUntraced(function*({ key: given, ...notify }) {
      const command = yield* commandOf(given)

      return yield* surface.notify({ ...command, notify })
    }),
    activity_start: Effect.fnUntraced(function*({ key: given, id, ...start }) {
      const command = yield* commandOf(given)

      return yield* surface.activity({ ...command, change: Activity.Start.make({ id, start }) })
    }, Effect.catchTag("ActivityNotFound", Effect.die)),
    activity_update: Effect.fnUntraced(function*({ key: given, id, ...update }) {
      const command = yield* commandOf(given)

      return yield* surface.activity({ ...command, change: Activity.Update.make({ id, update }) })
    }),
    activity_end: Effect.fnUntraced(function*({ key: given, id, ...end }) {
      const command = yield* commandOf(given)

      return yield* surface.activity({ ...command, change: Activity.End.make({ id, end }) })
    })
  })
}))

export const mcpPath = "/mcp"

export const PocketMcp = McpServer.layerHttp({
  name: "pocket",
  version: "0.1.0",
  description: "Notifications and Live Activities on Shane's phone",
  path: mcpPath,
  protocols: [McpProtocol.v2026_07_28, McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2025_03_26],
  registrations: McpServer.toolkit(PocketTools).pipe(Layer.provide(ToolHandlers))
}).pipe(Layer.provide(AgentTokenAuth.layer))
