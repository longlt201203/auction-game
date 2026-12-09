// SQLite access via better-sqlite3 + Drizzle. Works in both runtimes that load this module:
// Bun (server.ts, socket handlers) and Next.js route handlers / server components
// (bundled by Next with better-sqlite3 kept external; `next build` runs under Node).
// Server-only: never import from client components.
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema";

export const DATABASE_PATH = process.env.DATABASE_PATH || "data/auction-game.db";

function createDb() {
  if (DATABASE_PATH !== ":memory:") mkdirSync(dirname(DATABASE_PATH), { recursive: true });
  const sqlite = new Database(DATABASE_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  return drizzle({ client: sqlite, schema });
}

export type DB = ReturnType<typeof createDb>;

// Opened lazily (importing this module, e.g. during `next build`, must not touch the file) and cached on
// globalThis so dev hot reloads reuse one connection per module graph. Next's bundle and server.ts each
// get their own connection to the same file; WAL mode makes that safe.
const globalForDb = globalThis as unknown as { __auctionDb?: DB };

export function getDb(): DB {
  return (globalForDb.__auctionDb ??= createDb());
}

/**
 * Applies pending SQL migrations from drizzle/. Called on server startup and by `bun run db:migrate`.
 *
 * Foreign keys are switched off around the migrator (SQLite's documented procedure for table rebuilds):
 * drizzle-kit rebuilds tables to drop/alter columns, and the migrator runs inside a transaction where the
 * generated `PRAGMA foreign_keys=OFF` is a no-op, so dropping a referenced parent table would fail.
 * Integrity is re-checked with foreign_key_check afterwards.
 */
export function runMigrations() {
  const db = getDb();
  db.$client.pragma("foreign_keys = OFF");
  try {
    migrate(db, { migrationsFolder: "drizzle" });
    const violations = db.$client.pragma("foreign_key_check") as unknown[];
    if (violations.length > 0) {
      throw new Error(`Foreign key violations after migration: ${JSON.stringify(violations.slice(0, 5))}`);
    }
  } finally {
    db.$client.pragma("foreign_keys = ON");
  }
}

export function closeDb() {
  globalForDb.__auctionDb?.$client.close();
  globalForDb.__auctionDb = undefined;
}

export { schema };
