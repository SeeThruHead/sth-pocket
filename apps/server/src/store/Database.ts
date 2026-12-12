import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-bun"
import { Effect, Layer } from "effect"
import { Migrator, SqlClient } from "effect/sql"

const migrations = {
  "0001_pocket": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient

    yield* sql`
      CREATE TABLE events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        at INTEGER NOT NULL,
        body TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX events_by_conversation ON events (conversation_id, seq)`
    yield* sql`
      CREATE TABLE conversations (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        body TEXT NOT NULL
      )
    `
    yield* sql`CREATE UNIQUE INDEX conversations_by_agent ON conversations (agent_id)`
    yield* sql`
      CREATE TABLE threads (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        body TEXT NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE entries (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        seq INTEGER NOT NULL,
        body TEXT NOT NULL
      )
    `
    yield* sql`CREATE INDEX entries_by_conversation ON entries (conversation_id, seq)`
    yield* sql`
      CREATE TABLE idempotency_keys (
        key TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        result TEXT NOT NULL,
        at INTEGER NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE outbox (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        agent_id TEXT,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        due_at INTEGER NOT NULL,
        done_at INTEGER,
        failure TEXT
      )
    `
    yield* sql`CREATE INDEX outbox_pending ON outbox (kind, done_at, due_at)`
    yield* sql`
      CREATE TABLE devices (
        device_id TEXT PRIMARY KEY,
        body TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE tokens (
        hash TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `
  }),
  "0002_voice_following": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient

    yield* sql`
      CREATE TABLE voice_following (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        since INTEGER NOT NULL
      )
    `
  }),
  "0003_activities": Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient

    yield* sql`
      CREATE TABLE activities (
        id TEXT PRIMARY KEY,
        live INTEGER NOT NULL,
        body TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE activity_start_tokens (
        device_id TEXT PRIMARY KEY,
        token TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `
    yield* sql`
      CREATE TABLE activity_tokens (
        activity_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        token TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (activity_id, device_id)
      )
    `
    yield* sql`
      CREATE TABLE reply_hooks (
        message_id TEXT PRIMARY KEY,
        url TEXT NOT NULL
      )
    `
  })
}

export const databaseLayer = (filename: string) =>
  SqliteMigrator.layer({ loader: Migrator.fromRecord(migrations) }).pipe(
    Layer.provideMerge(SqliteClient.layer({ filename }))
  )
