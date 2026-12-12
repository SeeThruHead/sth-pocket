import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"
import * as Protocol from "../src/swift/Protocol.ts"

describe("Swift", () => {
  it.effect("the checked-in Swift matches the schemas", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const checkedIn = yield* fs.readFileString(path.join(import.meta.dirname, "..", "..", "..", Protocol.outputPath))

      expect(checkedIn).toBe(Protocol.render())
    }).pipe(Effect.provide(BunServices.layer))
  )
})
