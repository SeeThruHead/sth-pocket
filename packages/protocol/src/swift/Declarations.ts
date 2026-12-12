import { Array, Chunk, Data, HashSet, Option, Predicate, Schema, SchemaAST } from "effect"
import * as SwiftName from "./SwiftName.ts"

export type Field = {
  readonly json: string
  readonly swift: string
  readonly type: string
  readonly optional: boolean
}

export type Case = { readonly tag: string; readonly swift: string; readonly type: string }

export type EnumValue = { readonly raw: string; readonly swift: string }

export type Declaration = Data.TaggedEnum<{
  Newtype: { readonly name: string; readonly raw: string }
  StringEnum: { readonly name: string; readonly values: ReadonlyArray<EnumValue> }
  Struct: { readonly name: string; readonly tag: Option.Option<string>; readonly fields: ReadonlyArray<Field> }
  Choice: {
    readonly name: string
    readonly cases: ReadonlyArray<Case>
    readonly shared: ReadonlyArray<Field>
  }
  Json: { readonly name: string }
}>

export const Declaration = Data.taggedEnum<Declaration>()

export class UnsupportedSchema extends Schema.TaggedError<UnsupportedSchema, { readonly brand: unique symbol }>()(
  "UnsupportedSchema",
  { schema: Schema.String }
) {}

type Found = { readonly names: HashSet.HashSet<string>; readonly declarations: Chunk.Chunk<Declaration> }

const jsonName = "JSONValue"

const jsonAst = Schema.Json.ast

const isIntCheck = (check: SchemaAST.Check<unknown>): boolean =>
  Predicate.isTagged(check, "FilterGroup")
    ? check.checks.some(isIntCheck)
    : check.annotations?.representation?.id === "effect/schema/isInt"

const isInt = (ast: SchemaAST.AST): boolean => (ast.checks ?? []).some(isIntCheck)

const unsupported = (ast: SchemaAST.AST): never => {
  throw new UnsupportedSchema({ schema: ast.toString() })
}

const resolved = (ast: SchemaAST.AST): SchemaAST.AST => (SchemaAST.isSuspend(ast) ? resolved(ast.thunk()) : ast)

const nameOf = (ast: SchemaAST.AST): Option.Option<string> =>
  ast === jsonAst ? Option.some(jsonName) : Option.fromUndefinedOr(SchemaAST.resolveIdentifier(ast))

const numberType = (ast: SchemaAST.AST): string => (isInt(ast) ? "Int" : "Double")

const literalType = (literal: SchemaAST.Literal): string => {
  if (Predicate.isString(literal.literal)) return "String"
  if (Predicate.isBoolean(literal.literal)) return "Bool"

  return Number.isInteger(literal.literal) ? "Int" : "Double"
}

const elementType = (arrays: SchemaAST.Arrays): string =>
  Option.match(Array.head(arrays.rest), {
    onNone: () => unsupported(arrays),
    onSome: (element) => `[${typeOf(element)}]`
  })

const dictionaryType = (objects: SchemaAST.Objects): string =>
  Option.match(Array.head(objects.indexSignatures), {
    onNone: () => unsupported(objects),
    onSome: (index) => `[String: ${typeOf(index.type)}]`
  })

const anonymousType = (ast: SchemaAST.AST): string => {
  if (SchemaAST.isString(ast)) return "String"
  if (SchemaAST.isNumber(ast)) return numberType(ast)
  if (SchemaAST.isBoolean(ast)) return "Bool"
  if (SchemaAST.isLiteral(ast)) return literalType(ast)
  if (SchemaAST.isArrays(ast)) return elementType(ast)
  if (SchemaAST.isObjects(ast)) return dictionaryType(ast)

  return unsupported(ast)
}

export const typeOf = (ast: SchemaAST.AST): string =>
  Option.getOrElse(nameOf(resolved(ast)), () => anonymousType(resolved(ast)))

const tagOf = (objects: SchemaAST.Objects): Option.Option<string> =>
  Array.findFirst(objects.propertySignatures, (property) =>
    property.name === "_tag" && SchemaAST.isLiteral(property.type) && Predicate.isString(property.type.literal)
      ? Option.some(property.type.literal)
      : Option.none()
  )

const fieldOf = (property: SchemaAST.PropertySignature): Field => ({
  json: String(property.name),
  swift: SwiftName.member(String(property.name)),
  type: typeOf(property.type),
  optional: SchemaAST.isOptional(property.type)
})

const fieldsOf = (objects: SchemaAST.Objects): ReadonlyArray<Field> =>
  objects.propertySignatures.filter((property) => property.name !== "_tag").map(fieldOf)

const membersOf = (union: SchemaAST.Union): ReadonlyArray<SchemaAST.AST> =>
  union.types.map(resolved).flatMap((member) => (SchemaAST.isUnion(member) ? membersOf(member) : [member]))

const caseOf = (member: SchemaAST.AST): Case => {
  if (!SchemaAST.isObjects(member)) return unsupported(member)

  return Option.match(tagOf(member), {
    onNone: () => unsupported(member),
    onSome: (tag) => ({ tag, swift: SwiftName.member(tag), type: typeOf(member) })
  })
}

const isSameField = (field: Field) => (other: Field): boolean =>
  other.json === field.json && other.type === field.type && other.optional === field.optional

const sharedFields = (members: ReadonlyArray<SchemaAST.AST>): ReadonlyArray<Field> => {
  const fieldSets = members.filter(SchemaAST.isObjects).map(fieldsOf)

  return Option.match(Array.head(fieldSets), {
    onNone: () => [],
    onSome: (first) => first.filter((field) => fieldSets.every((fields) => fields.some(isSameField(field))))
  })
}

const isStringLiteral = (ast: SchemaAST.AST): ast is SchemaAST.Literal =>
  SchemaAST.isLiteral(ast) && Predicate.isString(ast.literal)

const unionDeclaration = (name: string, union: SchemaAST.Union): Declaration => {
  const members = membersOf(union)

  if (members.every(isStringLiteral)) {
    return Declaration.StringEnum({
      name,
      values: members.map((member) => ({ raw: String(member.literal), swift: SwiftName.member(String(member.literal)) }))
    })
  }

  return Declaration.Choice({ name, cases: members.map(caseOf), shared: sharedFields(members) })
}

const declarationOf = (name: string, ast: SchemaAST.AST): Declaration => {
  if (ast === jsonAst) return Declaration.Json({ name })
  if (SchemaAST.isString(ast)) return Declaration.Newtype({ name, raw: "String" })
  if (SchemaAST.isNumber(ast)) return Declaration.Newtype({ name, raw: numberType(ast) })
  if (SchemaAST.isObjects(ast)) return Declaration.Struct({ name, tag: tagOf(ast), fields: fieldsOf(ast) })
  if (SchemaAST.isUnion(ast)) return unionDeclaration(name, ast)

  return unsupported(ast)
}

const nested = (ast: SchemaAST.AST): ReadonlyArray<SchemaAST.AST> => {
  if (SchemaAST.isObjects(ast)) {
    return [...ast.propertySignatures.map((property) => property.type), ...ast.indexSignatures.map((index) => index.type)]
  }
  if (SchemaAST.isArrays(ast)) return [...ast.elements, ...ast.rest]
  if (SchemaAST.isUnion(ast)) return ast.types

  return []
}

const nothingFound: Found = { names: HashSet.empty(), declarations: Chunk.empty() }

const visit = (found: Found, schema: SchemaAST.AST): Found => {
  const ast = resolved(schema)
  const named = nameOf(ast)

  if (Option.isSome(named) && HashSet.has(found.names, named.value)) return found

  const withSelf: Found = Option.match(named, {
    onNone: () => found,
    onSome: (name) => ({
      names: HashSet.add(found.names, name),
      declarations: Chunk.append(found.declarations, declarationOf(name, ast))
    })
  })

  return ast === jsonAst ? withSelf : Array.reduce(nested(ast), withSelf, visit)
}

export const collect = (roots: ReadonlyArray<SchemaAST.AST>): ReadonlyArray<Declaration> =>
  Chunk.toReadonlyArray(Array.reduce(roots, nothingFound, visit).declarations)
