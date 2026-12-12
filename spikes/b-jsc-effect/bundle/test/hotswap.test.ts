import { expect, test } from "bun:test"
import * as BareRuntime from "./BareRuntime.ts"
import { props } from "./fixtures.ts"

const v1 = await Bun.file("dist/v1.js").text()
const v2 = await Bun.file("dist/v2.js").text()

const ack = () => ({ status: 200, body: "{}" })

const lastTree = (runtime: BareRuntime.BareRuntime) => runtime.frames().at(-1)!.tree

const byText = (runtime: BareRuntime.BareRuntime, tag: string, text: string) =>
  BareRuntime.find(lastTree(runtime), (node) => node.tag === tag && node.text === text)!

const field = (runtime: BareRuntime.BareRuntime) => BareRuntime.find(lastTree(runtime), (node) => node.tag === "field")!

test("v2 replaces v1 in place, keeps the draft and reply history, and Hold asks for a reason", async () => {
  const before = BareRuntime.make(ack)
  before.load(v1)
  before.pocket().start(props, null)
  await before.settle()
  before.pocket().dispatch(byText(before, "button", "Approve").id, "press", "{}")
  before.pocket().dispatch(field(before).id, "input", JSON.stringify({ value: "half typed" }))
  await before.settle()
  const snapshot = before.pocket().snapshot()
  before.pocket().stop()

  const after = BareRuntime.make(ack)
  after.load(v2)
  after.pocket().start(props, snapshot)
  await after.settle()
  expect(after.logs()).toEqual([])
  expect(field(after).props.value).toBe("half typed")
  expect(byText(after, "text", "✓ approve")).toBeDefined()
  expect(byText(after, "button", "Approve and watch")).toBeDefined()
  expect(BareRuntime.find(lastTree(after), (node) => node.tag === "chip")!.props.tone).toBe("purple")

  after.pocket().dispatch(byText(after, "button", "Hold").id, "press", "{}")
  await after.settle()
  expect(after.requests()).toEqual([])
  expect(byText(after, "text", "Why hold?")).toBeDefined()
  after.pocket().dispatch(field(after).id, "input", JSON.stringify({ value: "wait for the backup" }))
  await after.settle()
  after.pocket().dispatch(field(after).id, "submit", JSON.stringify({ value: "wait for the backup" }))
  await after.settle()
  expect(after.requests().map((body) => JSON.parse(body))).toEqual([
    {
      _tag: "Reply",
      reply: { messageId: "msg-deploy-encode-23", idempotencyKey: "msg-deploy-encode-23:reply:1", action: "hold", text: "wait for the backup" }
    }
  ])
  expect(byText(after, "text", "✓ hold: “wait for the backup”")).toBeDefined()
})
