import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, FileSystem, Path, Schema } from "effect"
import * as Protocol from "../src/swift/Protocol.ts"

class GenerationFailed extends Schema.TaggedError<GenerationFailed, { readonly brand: unique symbol }>()(
  "GenerationFailed",
  { cause: Schema.Defect() }
) {}

const program = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = yield* Effect.try({ try: Protocol.render, catch: (cause) => new GenerationFailed({ cause }) })
  const target = path.join(import.meta.dirname, "..", "..", "..", Protocol.outputPath)

  yield* fs.makeDirectory(path.dirname(target), { recursive: true })
  yield* fs.writeFileString(target, source)
  yield* Effect.log(`wrote ${Protocol.outputPath}`)
})

BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
