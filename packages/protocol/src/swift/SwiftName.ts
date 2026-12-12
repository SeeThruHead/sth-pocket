const keywords: ReadonlySet<string> = new Set([
  "associatedtype",
  "as",
  "break",
  "case",
  "catch",
  "class",
  "continue",
  "default",
  "defer",
  "deinit",
  "do",
  "else",
  "enum",
  "extension",
  "fallthrough",
  "false",
  "fileprivate",
  "for",
  "func",
  "guard",
  "if",
  "import",
  "in",
  "init",
  "inout",
  "internal",
  "is",
  "let",
  "nil",
  "operator",
  "private",
  "protocol",
  "public",
  "repeat",
  "rethrows",
  "return",
  "self",
  "Self",
  "static",
  "struct",
  "subscript",
  "super",
  "switch",
  "throw",
  "throws",
  "true",
  "try",
  "typealias",
  "var",
  "where",
  "while"
])

const capitalized = (word: string): string => `${word.charAt(0).toUpperCase()}${word.slice(1)}`

const camelCased = (name: string): string => {
  const [first = "", ...rest] = name.split(/[^A-Za-z0-9_]+/).filter((word) => word.length > 0)

  return `${first}${rest.map(capitalized).join("")}`
}

const startsWithDigit = (name: string): boolean => /^[0-9]/.test(name)

export const member = (name: string): string => {
  const camel = camelCased(name)
  const safe = startsWithDigit(camel) ? `_${camel}` : camel

  return keywords.has(safe) ? `\`${safe}\`` : safe
}
