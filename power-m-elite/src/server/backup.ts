import { getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Tx } from "@/db";
import * as schema from "@/db/schema";
import { UserError } from "./errors";

/** Ordre d'insertion respectant les clés étrangères. Les sessions de connexion ne sont pas sauvegardées. */
const TABLES: [string, PgTable][] = (["settings", "files", "categories", "members", "users", "plans", "planCategoryPrices", "subscriptions", "freezes", "spaces", "sessions", "bookings", "sessionLedger", "bookingRequests",
  "measurements", "kpis", "kpiResults", "goals", "memberNotes", "invoices", "payments", "expenseCategories", "suppliers", "recurringExpenses", "expenses", "financings", "loanInstallments", "investments"] as const).map((k) => [k, schema[k]]);

export async function buildBackup(tx: Tx) {
  const data: Record<string, unknown[]> = {};
  for (const [k, t] of TABLES) data[k] = (await tx.select().from(t)).map((r) => (k === "files" ? { ...r, data: (r.data as Buffer).toString("base64") } : r));
  return { app: "power-m-elite", version: 1, createdAt: new Date().toISOString(), data };
}

const STAMPS = ["createdAt", "checkedAt"];
/** Remplace tout le contenu de la base. S'exécute dans une transaction : en cas d'erreur, rien ne change. */
export async function restoreBackup(tx: Tx, json: string) {
  let b: { app?: string; version?: number; data?: Record<string, Record<string, unknown>[]> };
  try { b = JSON.parse(json); } catch { throw new UserError("Ce fichier n'est pas une sauvegarde lisible."); }
  if (b.app !== "power-m-elite" || b.version !== 1 || !b.data) throw new UserError("Ce fichier n'est pas une sauvegarde Power M Elite.");
  if (!b.data.settings?.length || !b.data.users?.some((u) => u.role === "admin" && u.active)) throw new UserError("Cette sauvegarde ne contient aucun compte de direction actif.");
  await tx.execute(sql.raw(`truncate ${TABLES.map(([, t]) => `"${getTableName(t)}"`).join(", ")}, auth_sessions restart identity cascade`));
  let count = 0;
  for (const [k, t] of TABLES) {
    const rows = (b.data[k] ?? []).map((r) => {
      const o = { ...r };
      if (k === "files") o.data = Buffer.from(String(o.data), "base64");
      for (const s of STAMPS) if (o[s]) o[s] = new Date(String(o[s]));
      return o;
    });
    for (let i = 0; i < rows.length; i += 200) await tx.insert(t).values(rows.slice(i, i + 200) as never);
    count += rows.length;
    if (k !== "settings" && rows.length) await tx.execute(sql.raw(`select setval(pg_get_serial_sequence('"${getTableName(t)}"','id'), (select max(id) from "${getTableName(t)}"))`));
  }
  return { count };
}
