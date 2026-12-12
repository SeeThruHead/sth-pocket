import { boot } from "./Boot.ts"
import { DeployLive, DeployModel } from "./DeployV1.ts"

boot({ version: "v1", component: DeployLive, model: DeployModel })
