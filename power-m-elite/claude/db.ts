import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { DB } from "../src/db/index";
import * as schema from "@/db/schema";
import init from "../drizzle/0000_init.sql";

export type { DB, Tx } from "../src/db/index";
export let pg: PGlite;
let db: DB;
export const getDb = async () => db;

/** Tables enregistrées dans Claude, dans l'ordre des dépendances. */
export const TABLES = ["settings", "files", "categories", "members", "users", "plans", "plan_category_prices", "subscriptions", "freezes", "spaces", "sessions", "bookings", "session_ledger", "booking_requests", "measurements", "kpis", "kpi_results", "goals", "member_notes", "invoices", "payments", "expense_categories", "suppliers", "recurring_expenses", "expenses", "financings", "loan_installments", "investments"];
export const COLUMNS: Record<string, Set<string>> = {};

export async function openDb(m: { wasm: WebAssembly.Module; initdb: WebAssembly.Module; data: Blob }) {
  pg = await PGlite.create({ pgliteWasmModule: m.wasm, initdbWasmModule: m.initdb, fsBundle: m.data });
  // Chaque ligne modifiée est notée, puis enregistrée dans Claude avant la validation de la transaction
  await pg.exec(`${init.replaceAll("--> statement-breakpoint", "")}
    create table _changes (tbl text not null, id integer);
    create function _track() returns trigger language plpgsql as $$ begin
      if tg_op = 'TRUNCATE' then delete from _changes where tbl = tg_table_name; insert into _changes values (tg_table_name, null);
      elsif tg_op = 'DELETE' then insert into _changes values (tg_table_name, old.id);
      else insert into _changes values (tg_table_name, new.id); end if;
      return null; end $$;
    ${TABLES.map((t) => `create trigger _track after insert or update or delete on "${t}" for each row execute function _track(); create trigger _track_all after truncate on "${t}" execute function _track();`).join("\n")}`);
  const cols = await pg.query<{ t: string; c: string }>("select table_name t, column_name c from information_schema.columns where table_schema = 'public'");
  for (const { t, c } of cols.rows) (COLUMNS[t] ??= new Set()).add(c);
  db = drizzle(pg, { schema }) as unknown as DB;
}
