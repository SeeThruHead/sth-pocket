import * as Activity from "../Activity.ts"
import * as Conversation from "../Conversation.ts"
import * as Patch from "../Patch.ts"
import * as PhoneRpcs from "../PhoneRpcs.ts"
import * as Push from "../Push.ts"
import * as ViewTree from "../ViewTree.ts"
import * as Swift from "./Swift.ts"

const phoneSchemas = [
  ViewTree.View,
  ViewTree.Action,
  Patch.Patch,
  Conversation.Conversation,
  Conversation.Thread,
  Conversation.ConversationEvent,
  Conversation.NewTurn,
  Conversation.Reply,
  Conversation.ToolDecision,
  Conversation.NewThread,
  Conversation.AgentMessage,
  PhoneRpcs.SubscribeRequest,
  PhoneRpcs.TurnAccepted,
  PhoneRpcs.ReplyAccepted,
  PhoneRpcs.DecisionAccepted,
  PhoneRpcs.ThreadAccepted,
  PhoneRpcs.MessageRequest,
  PhoneRpcs.DeviceRegistration,
  PhoneRpcs.ThreadsRequest,
  Push.PushPayload,
  Activity.State,
  Activity.Attributes,
  PhoneRpcs.ActivityStartToken,
  PhoneRpcs.ActivityUpdateToken,
  PhoneRpcs.ActivityEndedLocally,
  PhoneRpcs.ActivityEndAccepted
]

export const outputPath = "ios/Shared/Protocol.generated.swift"

export const render = (): string => Swift.generate(phoneSchemas.map((schema) => schema.ast))
