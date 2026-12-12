import { describe, expect, it } from "@effect/vitest"
import { Schema } from "effect"
import * as Conversation from "../src/Conversation.ts"
import * as ViewTree from "../src/ViewTree.ts"
import { thorough } from "./support/Runs.ts"
import { views } from "./support/Views.ts"

const survivesJson =
  <S extends Schema.Codec<unknown, unknown>>(schema: S) =>
  (value: S["Type"]): boolean => {
    const json = Schema.fromJsonString(schema)
    const decoded = Schema.decodeSync(json)(Schema.encodeSync(json)(value))

    return Schema.toEquivalence(schema)(decoded, value)
  }

describe("ViewTree", () => {
  it.prop(
    "every generated tree round-trips through JSON",
    [views],
    ([view]) => survivesJson(ViewTree.View)(view),
    thorough
  )

  it.prop(
    "turns and replies round-trip through JSON",
    [Conversation.Turn, Conversation.Reply],
    ([turn, reply]) => survivesJson(Conversation.Turn)(turn) && survivesJson(Conversation.Reply)(reply)
  )

  it("rejects a view whose node ids repeat", () => {
    const repeated = {
      schemaVersion: 1,
      root: {
        _tag: "stack",
        id: "a",
        fallback: "",
        axis: "vertical",
        spacing: 0,
        children: [{ _tag: "divider", id: "a", fallback: "" }]
      }
    }

    expect(Schema.is(ViewTree.View)(repeated)).toBe(false)
  })
})
