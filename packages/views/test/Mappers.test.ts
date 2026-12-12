import { assert, describe, it } from "@effect/vitest"
import { Ids, ViewTree } from "@sth-pocket/protocol"
import { Effect, Schema } from "effect"
import { Base64 } from "effect/encoding"
import * as ToolResult from "../src/ToolResult.ts"
import * as UiResource from "../src/UiResource.ts"

const isView = Schema.is(ViewTree.View)

const tagsOf = (view: ViewTree.View) => ViewTree.nodesOf(view.root).map((node) => node._tag)

describe("ToolResult.toView", () => {
  it("maps a list of places to a map and a place list", () => {
    const view = ToolResult.toView({
      toolName: "places_search",
      structuredContent: {
        places: [
          { name: "Armando", lat: 41.8986, lng: 12.4769, rating: 4.6, address: "Salita de' Crescenzi 31" },
          { name: "Supplizio", lat: 41.8971, lng: 12.4697 }
        ]
      }
    })

    assert.isTrue(isView(view))
    assert.deepStrictEqual(tagsOf(view), ["stack", "heading", "stack", "map", "placeList"])
  })

  it("maps one place to a place card, reading latitude and longitude", () => {
    const view = ToolResult.toView({
      toolName: "place",
      structuredContent: { name: "Pantheon", latitude: 41.8986, longitude: 12.4769 }
    })

    assert.deepStrictEqual(tagsOf(view), ["stack", "heading", "placeCard"])
  })

  it("maps any other object to key/value rows with nested sections", () => {
    const view = ToolResult.toView({
      toolName: "budget_GetMonth",
      structuredContent: { month: "2026-12", leftToSpend: 412.5, categories: [{ name: "Eating out", left: 40 }] }
    })

    assert.isTrue(isView(view))
    assert.deepStrictEqual(tagsOf(view), ["stack", "heading", "stack", "keyValue", "heading", "stack", "stack", "keyValue"])
    assert.deepStrictEqual(
      ViewTree.nodesOf(view.root).flatMap((node) => (node._tag === "keyValue" ? node.rows : [])),
      [
        { key: "month", value: "2026-12" },
        { key: "left To Spend", value: "412.5" },
        { key: "name", value: "Eating out" },
        { key: "left", value: "40" }
      ]
    )
  })

  it("maps a scalar result to text", () => {
    const view = ToolResult.toView({ toolName: "ping", structuredContent: "pong" })

    assert.deepStrictEqual(tagsOf(view), ["stack", "heading", "text"])
  })
})

describe("UiResource.toWebNode", () => {
  const id = Ids.NodeId.make("island")

  it.effect("turns an MCP Apps HTML resource into a web island", () =>
    Effect.gen(function*() {
      const node = yield* UiResource.toWebNode({
        id,
        fallback: "A chart",
        resource: { uri: "ui://budget/chart", mimeType: "text/html;profile=mcp-app", text: "<p>hi</p>" }
      })

      assert.deepStrictEqual(node.source, ViewTree.WebHtml.make({ html: "<p>hi</p>" }))
      assert.strictEqual(node.resourceUri, "ui://budget/chart")
    }))

  it.effect("decodes a base64 HTML blob", () =>
    Effect.gen(function*() {
      const node = yield* UiResource.toWebNode({
        id,
        fallback: "",
        resource: { uri: "ui://x", mimeType: "text/html", blob: Base64.encode("<b>ok</b>") }
      })

      assert.deepStrictEqual(node.source, ViewTree.WebHtml.make({ html: "<b>ok</b>" }))
    }))

  it.effect("takes the first URL of a URI list", () =>
    Effect.gen(function*() {
      const node = yield* UiResource.toWebNode({
        id,
        fallback: "",
        resource: { uri: "ui://x", mimeType: "text/uri-list", text: "# comment\nhttps://example.com/app\n" }
      })

      assert.deepStrictEqual(node.source, ViewTree.WebUrl.make({ url: Ids.Url.make("https://example.com/app") }))
    }))

  it.effect("refuses a resource that is not a ui:// resource", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(
        UiResource.toWebNode({ id, fallback: "", resource: { uri: "https://x", mimeType: "text/html", text: "" } })
      )

      assert.strictEqual(error._tag, "NotAUiResource")
    }))
})
