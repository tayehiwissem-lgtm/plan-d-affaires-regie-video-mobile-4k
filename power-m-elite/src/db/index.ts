import { mkdirSync } from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;
/** Connexion ou transaction : les services acceptent les deux. */
export type Tx = Pick<DB, "select" | "insert" | "update" | "delete" | "execute" | "query" | "selectDistinct">;

const store = globalThis as unknown as { __pmeDb?: Promise<DB> };

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url, max: 10, ssl: process.env.DATABASE_SSL === "require" ? true : undefined });
    return drizzlePg(pool, { schema });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const dir = process.env.PGLITE_DIR || "./data/pg";
  if (!dir.startsWith("memory://")) mkdirSync(path.dirname(path.resolve(/*turbopackIgnore: true*/ dir)), { recursive: true });
  const client = await PGlite.create(dir.startsWith("memory://") ? dir : path.resolve(/*turbopackIgnore: true*/ dir));
  return drizzle(client, { schema }) as unknown as DB;
}

export function getDb(): Promise<DB> {
  store.__pmeDb ??= connect().catch((e) => {
    store.__pmeDb = undefined;
    throw e;
  });
  return store.__pmeDb;
}

export async function migrateDb() {
  const db = await getDb();
  const migrationsFolder = path.resolve("drizzle");
  if (process.env.DATABASE_URL) {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db, { migrationsFolder });
  } else {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as never, { migrationsFolder });
  }
}
