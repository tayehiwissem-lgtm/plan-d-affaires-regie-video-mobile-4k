import { z } from "zod";
import { getDb, type DB, type Tx } from "@/db";
import { todayIn } from "@/lib/dates";
import type { Role } from "@/lib/domain";
import { UserError } from "@/server/errors";
import { getSettings, type Settings } from "@/server/settings";
import { getUser, type SessionUser } from "./auth";
import { assetId, removeAssets } from "./files";
import { rerender } from "./render";
import { commit } from "./store";
import { pg } from "./db";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; data?: unknown };
export type Ctx = { tx: Tx; db: DB; user: SessionUser; cfg: Settings; today: string };

export function errorText(e: unknown) {
  const x = e as { code?: string; cause?: { code?: string } }, code = x.cause?.code ?? x.code;
  if (code === "23503") return "Cet élément est encore utilisé ailleurs : archivez-le plutôt que de le supprimer.";
  if (code === "23505") return "Un élément identique existe déjà.";
  if (code === "quota_exceeded") return "L'espace de stockage de cette page est plein. Téléchargez une sauvegarde, puis supprimez des données anciennes.";
  if (code === "invalid_argument" || code === "not_granted") return "Votre accès à cette page ne permet pas d'enregistrer.";
  if (code === "revoked" || code === "capability_disabled") return "L'accès aux données a été interrompu. Rechargez la page.";
  return "Rien n'a été enregistré. Vérifiez votre connexion et réessayez.";
}
/** Écriture, puis suppression des fichiers que plus aucune ligne ne désigne. */
export async function write<T>(fn: (tx: Tx) => Promise<T>, ttl?: number) {
  const list = async () => (await pg.query<{ data: Uint8Array }>("select data from files")).rows.map((r) => assetId(r.data)).filter((x): x is string => !!x);
  const before = await list(), r = await commit(fn, ttl), after = new Set(await list());
  removeAssets(before.filter((x) => !after.has(x)));
  return r;
}
export function action<S extends z.ZodType, R>(_roles: Role[], schema: S, fn: (input: z.output<S>, ctx: Ctx) => Promise<R>, opts: { allowTempPassword?: boolean; readOnly?: boolean } = {}) {
  return async (input: z.input<S>): Promise<Result<R>> => {
    try {
      const parsed = schema.safeParse(input);
      if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
      const db = await getDb();
      const user = await getUser();
      if (!user) return { ok: false, error: "Rechargez la page." };
      const run = async (tx: Tx) => { const cfg = await getSettings(tx); return fn(parsed.data, { tx, db, user, cfg, today: todayIn(cfg.timezone) }); };
      if (opts.readOnly) return { ok: true, data: await run(db) };
      const data = await write(run);
      await rerender();
      return { ok: true, data };
    } catch (e) {
      if (e instanceof UserError) return { ok: false, error: e.message, data: e.data };
      console.warn(e);
      return { ok: false, error: errorText(e) };
    }
  };
}
