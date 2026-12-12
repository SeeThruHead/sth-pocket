import { Option, type SchemaAST } from "effect"
import * as Activity from "../Activity.ts"
import { schemaVersion } from "../ViewTree.ts"
import { type Case, collect, Declaration, type Field, type EnumValue } from "./Declarations.ts"

const indented = (lines: ReadonlyArray<string>): ReadonlyArray<string> =>
  lines.map((line) => (line.length === 0 ? line : `  ${line}`))

const block = (header: string, body: ReadonlyArray<string>): ReadonlyArray<string> => [
  `${header} {`,
  ...indented(body),
  "}"
]

const swiftType = (field: Field): string => (field.optional ? `${field.type}?` : field.type)

const codingKey = (field: Field): string =>
  field.swift.replaceAll("`", "") === field.json ? `case ${field.swift}` : `case ${field.swift} = "${field.json}"`

const decodeField = (field: Field): string =>
  field.optional
    ? `${field.swift} = try container.decodeIfPresent(${field.type}.self, forKey: .${field.swift})`
    : `${field.swift} = try container.decode(${field.type}.self, forKey: .${field.swift})`

const encodeField = (field: Field): string =>
  field.optional
    ? `try container.encodeIfPresent(${field.swift}, forKey: .${field.swift})`
    : `try container.encode(${field.swift}, forKey: .${field.swift})`

const decodesNothing = (definition: {
  readonly fields: ReadonlyArray<Field>
  readonly decodeTag: ReadonlyArray<string>
}): boolean => definition.fields.length === 0 && definition.decodeTag.length === 0

const keyedCodable = (definition: {
  readonly name: string
  readonly fields: ReadonlyArray<Field>
  readonly decodeTag: ReadonlyArray<string>
  readonly encodeTag: ReadonlyArray<string>
  readonly hasTag: boolean
}): ReadonlyArray<string> =>
  block(`extension ${definition.name}: Codable`, [
    ...block("private enum CodingKeys: String, CodingKey", [
      ...(definition.hasTag ? ["case _tag"] : []),
      ...definition.fields.map(codingKey)
    ]),
    "",
    ...block("init(from decoder: Decoder) throws", [
      decodesNothing(definition)
        ? "_ = try decoder.container(keyedBy: CodingKeys.self)"
        : "let container = try decoder.container(keyedBy: CodingKeys.self)",
      ...definition.decodeTag,
      ...definition.fields.map(decodeField)
    ]),
    "",
    ...block("func encode(to encoder: Encoder) throws", [
      "var container = encoder.container(keyedBy: CodingKeys.self)",
      ...definition.encodeTag,
      ...definition.fields.map(encodeField)
    ])
  ])

const storedProperty = (field: Field): string => `let ${field.swift}: ${swiftType(field)}`

const newtype = (declaration: { readonly name: string; readonly raw: string }): ReadonlyArray<string> =>
  block(`struct ${declaration.name}: RawRepresentable, Codable, Hashable, Sendable`, [
    `let rawValue: ${declaration.raw}`,
    "",
    `init(rawValue: ${declaration.raw}) { self.rawValue = rawValue }`,
    "",
    `init(_ rawValue: ${declaration.raw}) { self.rawValue = rawValue }`,
    "",
    ...block("init(from decoder: Decoder) throws", [
      `rawValue = try decoder.singleValueContainer().decode(${declaration.raw}.self)`
    ]),
    "",
    ...block("func encode(to encoder: Encoder) throws", [
      "var container = encoder.singleValueContainer()",
      "try container.encode(rawValue)"
    ])
  ])

const stringEnum = (declaration: { readonly name: string; readonly values: ReadonlyArray<EnumValue> }): ReadonlyArray<string> => [
  ...block(`enum ${declaration.name}: Hashable, Sendable`, [
    ...declaration.values.map((value) => `case ${value.swift}`),
    "case unknown(String)",
    "",
    ...block("init(rawValue: String)", [
      ...block("switch rawValue", [
        ...declaration.values.map((value) => `case "${value.raw}": self = .${value.swift}`),
        "default: self = .unknown(rawValue)"
      ])
    ]),
    "",
    ...block("var rawValue: String", [
      ...block("switch self", [
        ...declaration.values.map((value) => `case .${value.swift}: return "${value.raw}"`),
        "case let .unknown(rawValue): return rawValue"
      ])
    ])
  ]),
  "",
  ...block(`extension ${declaration.name}: Codable`, [
    ...block("init(from decoder: Decoder) throws", [
      "self.init(rawValue: try decoder.singleValueContainer().decode(String.self))"
    ]),
    "",
    ...block("func encode(to encoder: Encoder) throws", [
      "var container = encoder.singleValueContainer()",
      "try container.encode(rawValue)"
    ])
  ])
]

const tagLines = (declaration: {
  readonly tag: Option.Option<string>
  readonly fields: ReadonlyArray<Field>
}): ReadonlyArray<string> =>
  Option.match(declaration.tag, {
    onNone: () => [],
    onSome: (tag) => (declaration.fields.length === 0 ? [`static let tag = "${tag}"`] : [`static let tag = "${tag}"`, ""])
  })

const struct = (declaration: {
  readonly name: string
  readonly tag: Option.Option<string>
  readonly fields: ReadonlyArray<Field>
}): ReadonlyArray<string> => [
  ...block(`struct ${declaration.name}: Hashable, Sendable`, [
    ...tagLines(declaration),
    ...declaration.fields.map(storedProperty)
  ]),
  "",
  ...keyedCodable({
    name: declaration.name,
    fields: declaration.fields,
    decodeTag: [],
    encodeTag: Option.isSome(declaration.tag) ? ["try container.encode(Self.tag, forKey: ._tag)"] : [],
    hasTag: Option.isSome(declaration.tag)
  })
]

const unknownName = (name: string): string => `Unknown${name}`

const choice = (declaration: {
  readonly name: string
  readonly cases: ReadonlyArray<Case>
  readonly shared: ReadonlyArray<Field>
}): ReadonlyArray<string> => [
  ...block(`indirect enum ${declaration.name}: Hashable, Sendable`, [
    ...declaration.cases.map((member) => `case ${member.swift}(${member.type})`),
    `case unknown(${unknownName(declaration.name)})`
  ]),
  "",
  ...block(`extension ${declaration.name}: Codable`, [
    "private enum TagKey: String, CodingKey { case _tag }",
    "",
    ...block("init(from decoder: Decoder) throws", [
      "let tag = try decoder.container(keyedBy: TagKey.self).decode(String.self, forKey: ._tag)",
      ...block("switch tag", [
        ...declaration.cases.map((member) => `case ${member.type}.tag: self = .${member.swift}(try ${member.type}(from: decoder))`),
        `default: self = .unknown(try ${unknownName(declaration.name)}(from: decoder))`
      ])
    ]),
    "",
    ...block("func encode(to encoder: Encoder) throws", [
      ...block("switch self", [
        ...declaration.cases.map((member) => `case let .${member.swift}(value): try value.encode(to: encoder)`),
        "case let .unknown(value): try value.encode(to: encoder)"
      ])
    ])
  ]),
  "",
  ...block(`struct ${unknownName(declaration.name)}: Hashable, Sendable`, [
    "let tag: String",
    ...declaration.shared.map(storedProperty)
  ]),
  "",
  ...keyedCodable({
    name: unknownName(declaration.name),
    fields: declaration.shared,
    decodeTag: ["tag = try container.decode(String.self, forKey: ._tag)"],
    encodeTag: ["try container.encode(tag, forKey: ._tag)"],
    hasTag: true
  })
]

const json = (declaration: { readonly name: string }): ReadonlyArray<string> => [
  ...block(`indirect enum ${declaration.name}: Hashable, Sendable`, [
    "case null",
    "case bool(Bool)",
    "case number(Double)",
    "case string(String)",
    `case array([${declaration.name}])`,
    `case object([String: ${declaration.name}])`
  ]),
  "",
  ...block(`extension ${declaration.name}: Codable`, [
    ...block("init(from decoder: Decoder) throws", [
      "let container = try decoder.singleValueContainer()",
      ...block("if container.decodeNil()", ["self = .null"]),
      ...block("else if let value = try? container.decode(Bool.self)", ["self = .bool(value)"]),
      ...block("else if let value = try? container.decode(Double.self)", ["self = .number(value)"]),
      ...block("else if let value = try? container.decode(String.self)", ["self = .string(value)"]),
      ...block(`else if let value = try? container.decode([${declaration.name}].self)`, ["self = .array(value)"]),
      ...block("else", [`self = .object(try container.decode([String: ${declaration.name}].self))`])
    ]),
    "",
    ...block("func encode(to encoder: Encoder) throws", [
      "var container = encoder.singleValueContainer()",
      ...block("switch self", [
        "case .null: try container.encodeNil()",
        "case let .bool(value): try container.encode(value)",
        "case let .number(value): try container.encode(value)",
        "case let .string(value): try container.encode(value)",
        "case let .array(value): try container.encode(value)",
        "case let .object(value): try container.encode(value)"
      ])
    ])
  ])
]

const emit = (declaration: Declaration): ReadonlyArray<string> =>
  Declaration.$match(declaration, {
    Newtype: newtype,
    StringEnum: stringEnum,
    Struct: struct,
    Choice: choice,
    Json: json
  })

const header: ReadonlyArray<string> = [
  "// Generated from packages/protocol by `bun run gen:swift`. Do not edit.",
  "",
  "import Foundation",
  "",
  ...block("enum PocketProtocol", [
    `static let schemaVersion = ${schemaVersion}`,
    `static let activitySchemaVersion = ${Activity.schemaVersion}`
  ])
]

export const generate = (roots: ReadonlyArray<SchemaAST.AST>): string =>
  [...header, ...collect(roots).flatMap((declaration) => ["", ...emit(declaration)]), ""].join("\n")
