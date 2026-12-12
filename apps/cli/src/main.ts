import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Console, Effect, Layer } from "effect"
import { Command } from "effect/cli"
import { pocket, PocketCliServices, version } from "./Pocket.ts"

const told = (error: { readonly message: string }) => Console.error(`pocket: ${error.message}`)

Command.run(pocket, { version }).pipe(
  Effect.tapError(told),
  Effect.provide(PocketCliServices.pipe(Layer.provideMerge(BunServices.layer))),
  BunRuntime.runMain({ disableErrorReporting: true })
)
