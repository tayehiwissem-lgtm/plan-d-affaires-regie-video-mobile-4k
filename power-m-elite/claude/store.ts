/**
 * Enregistrement dans le stockage de l'artefact.
 *
 * - `log/<rev>-<lot>-<n>` : une transaction, écrite avant d'être validée localement. Un lot incomplet est ignoré.
 * - `rows/<table>/b/<n>`  : contenu consolidé des tables, par paquets de lignes.
 * - `meta/state`          : dernière révision consolidée. `meta/lock` : un seul appareil écrit à la fois.
 *
 * Les lignes du journal sont des états complets : les rejouer donne toujours le même résultat.
 */
import type { Tx } from "@/db";
import { sql } from "drizzle-orm";
import { UserError } from "@/server/errors";
import { COLUMNS, getDb, pg, TABLES } from "./db";

type Row = Record<string, unknown> & { id: number };
type Log = { rev: number; batch: string; i: number; n: number; trunc: string[]; put: Record<string, Row[]>; del: Record<string, number[]> };
type Snap = { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } };
type Doc = { get(): Promise<Snap>; set(d: object): Promise<void>; delete(): Promise<void>; acquire(o: { holder: string; ttlMs: number }): Promise<{ acquired: boolean }>; onSnapshot(n: (s: Snap) => void, e: (e: unknown) => void): () => void };
type Docs = { docs: Snap[]; metadata: { fromCache: boolean } };
type Query = { get(): Promise<Docs>; onSnapshot(n: (s: Docs) => void, e: (e: unknown) => void): () => void };
export type Store = { doc(p: string): Doc; collection(p: string): Query & { limit(n: number): Query } };

let store: Store;
const holder = crypto.randomUUID();
const applied = new Set<string>();
let base = 0, rev = 0, logDocs: { id: string; rev: number }[] = [];
let onRemote = () => {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Un paquet reste loin de la limite de 256 Ko par document, textes longs compris. */
const bucketSize = (t: string) => (t === "members" || t === "member_notes" ? 16 : ["bookings", "session_ledger", "payments"].includes(t) ? 256 : 48);
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length;

/** Nouvel essai sur les seules erreurs passagères. */
async function call<T>(f: () => Promise<T>): Promise<T> {
  for (let k = 0; ; k++) {
    try { return await f(); } catch (e) {
      const c = (e as { code?: string }).code;
      if (!(c === "resource_exhausted" && k < 5) && !(c === "unavailable" && k < 2)) throw e;
      await sleep(400 * 2 ** k + Math.random() * 300);
    }
  }
}
async function pool<T>(list: T[], n: number, f: (x: T) => Promise<unknown>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await f(list[i++]); }));
}
async function readAll(path: string) {
  for (let k = 0; k < 4; k++) {
    const s = await call(() => store.collection(path).limit(1000).get());
    if (!s.metadata.fromCache) {
      if (s.docs.length >= 1000) throw new Error(`Trop de documents dans ${path}`);
      return s.docs;
    }
    await sleep(500 * (k + 1));
  }
  throw new Error("Lecture non confirmée");
}
async function readState() {
  for (let k = 0; k < 4; k++) {
    const s = await call(() => store.doc("meta/state").get());
    if (!s.metadata.fromCache) return s.exists ? (s.data() as { base: number; last: string }) : { base: 0, last: "" };
    await sleep(500 * (k + 1));
  }
  throw new Error("Lecture non confirmée");
}

/* Une seule opération à la fois dans cet onglet */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(f: () => Promise<T>): Promise<T> {
  const p = queue.then(f, f);
  queue = p.catch(() => {});
  return p;
}
async function lease(ttlMs: number) {
  for (const end = Date.now() + 25000; ;) {
    if ((await call(() => store.doc("meta/lock").acquire({ holder, ttlMs }))).acquired) return;
    if (Date.now() > end) throw new UserError("Un autre appareil enregistre des données. Réessayez dans un instant.");
    await sleep(400 + Math.random() * 300);
  }
}
const release = () => void store.doc("meta/lock").acquire({ holder, ttlMs: 1000 }).catch(() => {});

const q = (t: string) => { if (!TABLES.includes(t)) throw new Error(`Table inconnue : ${t}`); return `"${t}"`; };
async function insertRows(tx: Pick<typeof pg, "query">, t: string, rows: Row[]) {
  const groups = Map.groupBy(rows, (r) => Object.keys(r).filter((c) => COLUMNS[t].has(c)).sort().join(","));
  for (const [sig, list] of groups) {
    const cols = sig.split(",").map((c) => `"${c}"`).join(",");
    for (let i = 0; i < list.length; i += 500) await tx.query(`insert into ${q(t)} (${cols}) select ${cols} from jsonb_populate_recordset(null::${q(t)}, $1::jsonb)`, [JSON.stringify(list.slice(i, i + 500))]);
  }
}
const fixSequences = (tx: Pick<typeof pg, "exec">) => tx.exec(TABLES.filter((t) => t !== "settings").map((t) => `select setval(pg_get_serial_sequence('"${t}"','id'), greatest((select max(id) from "${t}"), 1), exists(select 1 from "${t}"));`).join("\n"));
async function applyLogs(groups: Log[][]) {
  await pg.transaction(async (tx) => {
    await tx.exec("set local session_replication_role = replica");
    for (const g of groups) {
      for (const t of new Set(g.flatMap((l) => l.trunc))) await tx.exec(`delete from ${q(t)}`);
      for (const l of g) {
        for (const [t, ids] of Object.entries(l.del)) await tx.query(`delete from ${q(t)} where id = any($1::int[])`, [ids]);
        for (const [t, rows] of Object.entries(l.put)) {
          await tx.query(`delete from ${q(t)} where id = any($1::int[])`, [rows.map((r) => r.id)]);
          await insertRows(tx, t, rows);
        }
      }
    }
    await fixSequences(tx);
  });
}
const keyOf = (l: Pick<Log, "rev" | "batch">) => `${l.rev}-${l.batch}`;

async function readLogs() {
  const docs = (await readAll("log")).map((d) => ({ id: d.id, l: d.data() as Log }));
  logDocs = docs.map(({ id, l }) => ({ id, rev: l.rev }));
  rev = Math.max(rev, base, ...docs.map(({ l }) => l.rev));
  return [...Map.groupBy(docs.map((d) => d.l), keyOf).values()].filter((g) => g.length === g[0].n).sort((a, b) => a[0].rev - b[0].rev);
}
async function loadAll() {
  for (let k = 0; k < 5; k++) {
    const before = await readState();
    const tables = await Promise.all(TABLES.map(async (t) => [t, (await readAll(`rows/${t}/b`)).flatMap((d) => (d.data() as { rows: Row[] }).rows)] as const));
    const groups = await readLogs();
    // Une consolidation a pu avoir lieu pendant la lecture
    if ((await readState()).base !== before.base) continue;
    await pg.transaction(async (tx) => {
      await tx.exec("set local session_replication_role = replica");
      for (const [t, rows] of tables) { await tx.exec(`delete from ${q(t)}`); if (rows.length) await insertRows(tx, t, rows); }
    });
    await applyLogs(groups);
    base = before.base; rev = Math.max(rev, base);
    applied.clear();
    if (before.last) applied.add(before.last);
    for (const g of groups) applied.add(keyOf(g[0]));
    return;
  }
  throw new Error("Données en cours de modification");
}
/** Rattrape les écritures des autres appareils. Renvoie vrai si quelque chose a changé. */
async function catchUp() {
  const s = await readState();
  if (s.base > base) {
    if (!applied.has(s.last)) { await loadAll(); return true; }
    base = s.base;
  }
  const fresh = (await readLogs()).filter((g) => g[0].rev > base && !applied.has(keyOf(g[0])));
  if (!fresh.length) return false;
  await applyLogs(fresh);
  for (const g of fresh) applied.add(keyOf(g[0]));
  return true;
}

function chunks(trunc: string[], put: Record<string, Row[]>, del: Record<string, number[]>) {
  const out: Pick<Log, "trunc" | "put" | "del">[] = [{ trunc, put: {}, del }];
  let size = bytes(out[0]);
  for (const [t, rows] of Object.entries(put)) for (const r of rows) {
    const b = bytes(r) + 2;
    if (size + b > 200_000) { out.push({ trunc: [], put: {}, del: {} }); size = 0; }
    (out.at(-1)!.put[t] ??= []).push(r);
    size += b;
  }
  return out;
}
/** Exécute une transaction : elle n'est validée ici qu'une fois enregistrée dans Claude. */
export function commit<T>(fn: (tx: Tx) => Promise<T>, ttlMs = 20000): Promise<T> {
  return serial(async () => {
    await lease(ttlMs);
    const since = Date.now();
    try {
      await catchUp();
      const db = await getDb();
      let done: { key: string; ids: string[]; rev: number } | null = null;
      const r = await db.transaction(async (tx) => {
        const v = await fn(tx);
        const list = (await tx.execute(sql`select tbl, id from _changes group by tbl, id`)).rows as { tbl: string; id: number | null }[];
        if (!list.length) return v;
        await tx.execute(sql`delete from _changes`);
        const trunc = list.filter((c) => c.id === null).map((c) => c.tbl), put: Record<string, Row[]> = {}, del: Record<string, number[]> = {};
        for (const [t, c] of Map.groupBy(list.filter((x) => x.id !== null), (x) => x.tbl)) {
          const ids = c.map((x) => Number(x.id));
          const rows = ((await tx.execute(sql`select to_jsonb(x) r from ${sql.raw(q(t))} x where id = any(${sql.raw(`array[${ids.join(",")}]::int[]`)}) order by id`)).rows as { r: Row }[]).map((x) => x.r);
          const have = new Set(rows.map((x) => x.id)), gone = ids.filter((i) => !have.has(i));
          if (rows.length) put[t] = rows;
          if (gone.length) del[t] = gone;
        }
        const next = rev + 1, batch = crypto.randomUUID().slice(0, 8), parts = chunks(trunc, put, del);
        const docs = parts.map((p, i) => ({ id: `${String(next).padStart(9, "0")}-${batch}-${i}`, l: { rev: next, batch, i, n: parts.length, ...p } satisfies Log }));
        rev = next;
        if (Date.now() - since > ttlMs * 0.7) throw new UserError("L'enregistrement a pris trop de temps. Rien n'a été modifié, réessayez.");
        try { await pool(docs, 4, (d) => call(() => store.doc(`log/${d.id}`).set(d.l))); } catch (e) {
          // Une écriture a pu aboutir malgré l'erreur : on l'efface pour que « rien n'a été enregistré » soit vrai
          await Promise.allSettled(docs.map((d) => store.doc(`log/${d.id}`).delete()));
          throw e;
        }
        done = { key: `${next}-${batch}`, ids: docs.map((d) => d.id), rev: next };
        return v;
      });
      if (done) {
        const d = done as { key: string; ids: string[]; rev: number };
        applied.add(d.key);
        logDocs.push(...d.ids.map((id) => ({ id, rev: d.rev })));
        if (logDocs.length > 40) setTimeout(() => void compact().catch((e) => console.warn("Consolidation reportée", e)), 1500);
      }
      return r;
    } finally { release(); }
  });
}
/** Range le journal dans les paquets de lignes. Interrompue, elle laisse des données complètes. */
export function compact() {
  return serial(async () => {
    if (!logDocs.length) return;
    await lease(60000);
    try {
      await catchUp();
      const logs = (await readAll("log")).map((d) => d.data() as Log);
      const touched = new Map<string, Set<number>>();
      const mark = (t: string, b: number) => { if (!touched.has(t)) touched.set(t, new Set()); touched.get(t)!.add(b); };
      for (const l of logs) {
        for (const [t, rows] of Object.entries(l.put)) for (const r of rows) mark(t, Math.floor(r.id / bucketSize(t)));
        for (const [t, ids] of Object.entries(l.del)) for (const id of ids) mark(t, Math.floor(id / bucketSize(t)));
      }
      for (const t of new Set(logs.flatMap((l) => l.trunc))) for (const d of await readAll(`rows/${t}/b`)) mark(t, Number(d.id));
      const jobs: [string, object | null][] = [];
      for (const [t, set] of touched) {
        const n = bucketSize(t);
        for (const b of set) {
          const rows = (await pg.query<{ r: Row }>(`select to_jsonb(x) r from ${q(t)} x where id >= $1 and id < $2 order by id`, [b * n, (b + 1) * n])).rows.map((x) => x.r);
          jobs.push([`rows/${t}/b/${b}`, rows.length ? { rows } : null]);
        }
      }
      let k = 0;
      await pool(jobs, 4, async ([p, d]) => { await call(() => (d ? store.doc(p).set(d) : store.doc(p).delete())); if (++k % 25 === 0) await lease(60000); });
      const last = [...applied].filter((x) => x).sort((a, b) => parseInt(a) - parseInt(b)).at(-1) ?? "";
      await call(() => store.doc("meta/state").set({ base: rev, last, format: 1 }));
      base = rev;
      const old = logDocs.filter((d) => d.rev <= rev);
      await pool(old, 4, (d) => call(() => store.doc(`log/${d.id}`).delete()));
      logDocs = logDocs.filter((d) => !old.includes(d));
    } finally { release(); }
  });
}
export async function openStore(s: Store, remote: () => void) {
  store = s; onRemote = remote;
  await serial(loadAll);
  const check = () => void sync().catch((e) => console.warn("Synchronisation reportée", e));
  s.collection("log").onSnapshot((x) => { if (!x.metadata.fromCache && x.docs.some((d) => { const l = d.data() as Log; return l.rev > base && !applied.has(keyOf(l)); })) check(); }, () => {});
  s.doc("meta/state").onSnapshot((x) => { const d = x.data() as { base: number; last: string } | undefined; if (!x.metadata.fromCache && d && d.base > base && !applied.has(d.last)) check(); }, () => {});
  if (logDocs.length > 12) setTimeout(() => void compact().catch((e) => console.warn("Consolidation reportée", e)), 5000);
}
export const sync = () => serial(async () => { if (await catchUp()) onRemote(); });
