import { expect, test } from "bun:test"
import * as BareRuntime from "./BareRuntime.ts"
import { props } from "./fixtures.ts"

const v1 = await Bun.file("dist/v1.js").text()

const ack = () => ({ status: 200, body: "{}" })

test("v1 renders the scenario in a bare runtime and sends an approve reply", async () => {
  const runtime = BareRuntime.make(ack)
  runtime.load(v1)
  runtime.pocket().start(props, null)
  await runtime.settle()
  expect(runtime.logs()).toEqual([])
  const frame = runtime.frames().at(-1)!
  const approve = BareRuntime.find(frame.tree, (node) => node.tag === "button" && node.text === "Approve")!
  expect(BareRuntime.find(frame.tree, (node) => node.tag === "chip")?.props.tone).toBe("amber")
  runtime.pocket().dispatch(approve.id, "press", "{}")
  await runtime.settle()
  expect(runtime.requests().map((body) => JSON.parse(body))).toEqual([
    { _tag: "Reply", reply: { messageId: "msg-deploy-encode-23", idempotencyKey: "msg-deploy-encode-23:reply:0", action: "approve" } }
  ])
  const last = runtime.frames().at(-1)!
  expect(BareRuntime.find(last.tree, (node) => node.text === "✓ approve")).toBeDefined()
})
