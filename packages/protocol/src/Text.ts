import { Schema } from "effect"

const isWellFormed = (text: string): boolean => text.isWellFormed()

export const Text = Schema.String.check(
  Schema.makeFilter(isWellFormed, { expected: "well-formed Unicode text (no lone surrogates)" })
)

export const NonEmptyText = Text.check(Schema.isNonEmpty())
