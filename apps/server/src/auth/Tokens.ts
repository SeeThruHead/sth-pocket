import { Ids } from "@sth-pocket/protocol"
import { Clock, Context, Data, Effect, Layer, Option, Redacted, Schema, String } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { SqlClient, SqlSchema } from "effect/sql"

export type Principal = Data.TaggedEnum<{
  Phone: { readonly name: string }
  Agent: { readonly agentId: Ids.AgentId }
}>

export const Principal = Data.taggedEnum<Principal>()

export const TokenKind = Schema.Literals(["phone", "agent"])
export type TokenKind = typeof TokenKind.Type

export class InvalidTokenName extends Schema.TaggedError<InvalidTokenName, { readonly brand: unique symbol }>()(
  "InvalidTokenName",
  { tokenName: Schema.String, reason: Schema.String }
) {}

const TokenRow = Schema.Struct({ kind: TokenKind, name: Schema.String })

const bearerPrefix = "Bearer "

const encoder = new TextEncoder()

const principalOf = (row: typeof TokenRow.Type): Option.Option<Principal> =>
  row.kind === "phone"
    ? Option.some(Principal.Phone({ name: row.name }))
    : Option.map(Schema.decodeOption(Ids.AgentId)(row.name), (agentId) => Principal.Agent({ agentId }))

const checkedName = (request: { readonly kind: TokenKind; readonly name: string }) => {
  if (request.kind === "phone") return Effect.succeed(request.name)

  return Schema.decodeEffect(Ids.AgentId)(request.name).pipe(
    Effect.mapError(() =>
      new InvalidTokenName({ tokenName: request.name, reason: "An agent's name is lowercase letters, digits and dashes." })
    )
  )
}

export const bearerToken = (authorization: string | undefined): Option.Option<string> =>
  Option.fromUndefinedOr(authorization).pipe(
    Option.filter(String.startsWith(bearerPrefix)),
    Option.map((header) => header.slice(bearerPrefix.length).trim()),
    Option.filter(String.isNonEmpty)
  )

export class Tokens extends Context.Service<Tokens, {
  mint(request: { readonly kind: TokenKind; readonly name: string }): Effect.Effect<Redacted.Redacted, InvalidTokenName>
  verify(token: string): Effect.Effect<Option.Option<Principal>>
  verifyAuthorization(authorization: string | undefined): Effect.Effect<Option.Option<Principal>>
}>()("sth-pocket/server/auth/Tokens") {
  static readonly layer = Layer.effect(
    Tokens,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const digest = yield* Digest.Digest
      const random = yield* SecureRandom.SecureRandom

      const hashOf = (token: string) => digest.digestHex(Digest.sha256, encoder.encode(token))

      const findToken = SqlSchema.findOneOption({
        Request: Schema.String,
        Result: TokenRow,
        execute: (hash) => sql`SELECT kind, name FROM tokens WHERE hash = ${hash}`
      })

      const mint = Effect.fn("Tokens.mint")(function*(request: { readonly kind: TokenKind; readonly name: string }) {
        const name = yield* checkedName(request)
        const bytes = yield* random.randomBytes(32)
        const token = `pocket_${request.kind}_${Base64Url.encode(bytes)}`
        const hash = yield* hashOf(token)
        const now = yield* Clock.currentTimeMillis

        yield* sql`INSERT INTO tokens ${sql.insert({ hash, kind: request.kind, name, created_at: now })}`.pipe(Effect.orDie)

        return Redacted.make(token)
      })

      const verify = Effect.fn("Tokens.verify")(function*(token: string) {
        const hash = yield* hashOf(token)
        const row = yield* findToken(hash).pipe(Effect.orDie)

        return Option.flatMap(row, principalOf)
      })

      const verifyAuthorization = (authorization: string | undefined) =>
        Option.match(bearerToken(authorization), {
          onNone: () => Effect.succeedNone,
          onSome: verify
        })

      return Tokens.of({ mint, verify, verifyAuthorization })
    })
  )
}
