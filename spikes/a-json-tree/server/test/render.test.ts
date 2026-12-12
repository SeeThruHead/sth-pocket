import { expect, test } from "bun:test"
import { Effect } from "effect"
import { versions } from "../src/DeployApproval.ts"
import * as JsonHost from "../src/JsonHost.ts"
import * as Notification from "../src/Notification.ts"
import * as ViewTree from "../src/ViewTree.ts"

const props = { messageId: "m", imageUrl: "http://localhost:8791/graph.png", decision: null }

const documentFor = (version: 1 | 2) =>
  Effect.runPromise(JsonHost.render(versions[version], props)).then((root) =>
    ViewTree.ViewDocument.make({ schemaVersion: 1, messageId: "m", revision: 1, title: "homelab", summary: "s", root })
  )

test.each([1, 2] as const)("version %i renders and its push payload fits in 4 KB with the inline subset", async (version) => {
  const document = await documentFor(version)
  const sizes = Notification.sizes({ document, publicUrl: "http://localhost:8791" })

  expect(sizes.apnsPayloadBytes).toBeLessThanOrEqual(Notification.apnsLimit)
  expect(sizes.inlineDropped).toBe(false)
  console.log(`v${version}`, sizes)
})

test("an oversized tree drops the inline subset instead of breaking the 4 KB limit", async () => {
  const document = await documentFor(1)
  const big = {
    ...document,
    root: { _tag: "stack" as const, axis: "vertical" as const, spacing: 0, children: Array.from({ length: 40 }, () => ({ _tag: "text" as const, text: "y".repeat(120), style: "body" as const })) }
  }
  const payload = Notification.payloadFor({ document: big, publicUrl: "http://localhost:8791" })

  expect(payload.pocket.inline).toBeNull()
})

test("the places answer renders through Effect UI into map, list, card and follow-ups", async () => {
  const { PlacesAnswer } = await import("../src/PlacesAnswer.ts")
  const place = { id: "a", name: "A", photoUrl: "u", rating: 4.5, distanceMeters: 90, openNow: true, at: { lat: 1, lng: 2 } }
  const root = await Effect.runPromise(
    JsonHost.render(PlacesAnswer, {
      intro: "hi",
      pins: [{ id: "a", name: "A", at: place.at }, { id: "b", name: "B", at: place.at }],
      list: [place],
      card: { place, category: "c", address: "d", hours: "e" },
      followUps: ["open late"]
    })
  )
  const tags = root._tag === "stack" ? root.children.map((child) => child._tag) : []

  expect(tags).toEqual(["markdown", "map", "placeList", "placeCard", "followUps"])
})
