import { boot } from "./Boot.ts"
import { DeployLive, DeployModel } from "./DeployV2.ts"

boot({ version: "v2", component: DeployLive, model: DeployModel })
