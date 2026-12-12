import { Activity, Conversation, Ids, PushApi, ViewTree } from "@sth-pocket/protocol"
import { Context, Effect, Layer, Match, Option } from "effect"
import { SecureRandom } from "effect/crypto"
import { Activities } from "../activities/Activities.ts"
import { Conversations } from "../conversations/Conversations.ts"

type Sender = { readonly sender: Ids.AgentId; readonly key: Ids.IdempotencyKey }

const replyFieldId = Ids.NodeId.make("reply")

const replyView = (notify: PushApi.Notify): ViewTree.View => ({
  schemaVersion: ViewTree.schemaVersion,
  root: ViewTree.TextFieldNode.make({
    id: replyFieldId,
    fallback: notify.body === "" ? notify.title : notify.body,
    placeholder: "Reply",
    submitLabel: "Send",
    multiline: false,
    action: ViewTree.ReplyAction.make({ value: "" })
  })
})

const isReplyable = (notify: PushApi.Notify): boolean => notify.replyable ?? notify.replyTo !== undefined

const viewOf = (notify: PushApi.Notify): Option.Option<ViewTree.View> => {
  if (notify.view !== undefined) return Option.some(notify.view)
  if (isReplyable(notify)) return Option.some(replyView(notify))

  return Option.none()
}

export class PushSurface extends Context.Service<PushSurface, {
  push(request: { readonly sender: Ids.AgentId; readonly body: PushApi.Body }): Effect.Effect<
    PushApi.Accepted,
    Activity.ActivityNotFound | Conversation.ConversationNotFound
  >
  notify(request: Sender & { readonly notify: PushApi.Notify }): Effect.Effect<
    PushApi.NotifyAccepted,
    Conversation.ConversationNotFound
  >
  activity(request: Sender & { readonly change: Activity.Change }): Effect.Effect<
    PushApi.ActivityAccepted,
    Activity.ActivityNotFound
  >
}>()("sth-pocket/server/pushapi/PushSurface") {
  static readonly layer = Layer.effect(
    PushSurface,
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const activities = yield* Activities
      const random = yield* SecureRandom.SecureRandom

      const viewIdOf = (view: ViewTree.View) =>
        random.uuidV4().pipe(Effect.map((uuid) => ({ viewId: Ids.ViewId.make(uuid), view })))

      const notify = Effect.fn("PushSurface.notify")(
        function*(request: Sender & { readonly notify: PushApi.Notify }) {
          const notification = request.notify
          const view = yield* Effect.transposeOption(Option.map(viewOf(notification), viewIdOf))
          const opened = yield* conversations.openMessage({
            agentId: request.sender,
            message: {
              idempotencyKey: request.key,
              agentId: request.sender,
              title: notification.title,
              body: notification.body,
              ...Option.match(view, { onNone: () => ({}), onSome: (outgoing) => ({ view: outgoing }) }),
              ...(notification.conversationId === undefined ? {} : { conversationId: notification.conversationId }),
              ...(notification.threadId === undefined ? {} : { threadId: notification.threadId }),
              push: { interruption: notification.priority ?? "active", sound: notification.priority !== "passive" }
            },
            ...(notification.replyTo === undefined ? {} : { replyTo: notification.replyTo })
          })

          return PushApi.NotifyAccepted.make(opened)
        },
        Effect.catchTag("UnknownAgent", Effect.die)
      )

      const activity = Effect.fn("PushSurface.activity")(
        function*(request: Sender & { readonly change: Activity.Change }) {
          const command = { sender: request.sender, key: request.key }
          const accepted = yield* Match.valueTags(request.change, {
            start: (change) => activities.start({ ...command, change }),
            update: (change) => activities.update({ ...command, change }),
            end: (change) => activities.end({ ...command, change })
          })

          return PushApi.ActivityAccepted.make(accepted)
        }
      )

      const push = Effect.fn("PushSurface.push")(
        function*(request: { readonly sender: Ids.AgentId; readonly body: PushApi.Body }) {
          const sender = request.sender

          return yield* Match.valueTags(request.body, {
            notify: (body): Effect.Effect<PushApi.Accepted, Conversation.ConversationNotFound> =>
              notify({ sender, key: body.key, notify: body.notify }),
            activity: (body): Effect.Effect<PushApi.Accepted, Activity.ActivityNotFound> =>
              activity({ sender, key: body.key, change: body.activity })
          })
        }
      )

      return PushSurface.of({ push, notify, activity })
    })
  )
}
