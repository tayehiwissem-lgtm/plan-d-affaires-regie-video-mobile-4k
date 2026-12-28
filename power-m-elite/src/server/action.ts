import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, type DB, type Tx } from "@/db";
import { todayIn } from "@/lib/dates";
import type { Role } from "@/lib/domain";
import { getUser, type SessionUser } from "./auth";
import { UserError } from "./errors";
import { getSettings, type Settings } from "./settings";

export type Result<T = unknown> = { ok: true; data: T } | { ok: false; error: string; data?: unknown };
export type Ctx = { tx: Tx; db: DB; user: SessionUser; cfg: Settings; today: string };

/** Enveloppe commune : authentification, droits, validation, transaction, rafraîchissement des écrans. */
export function action<S extends z.ZodType, R>(roles: Role[], schema: S, fn: (input: z.output<S>, ctx: Ctx) => Promise<R>, opts: { allowTempPassword?: boolean; readOnly?: boolean } = {}) {
  return async (input: z.input<S>): Promise<Result<R>> => {
    try {
      const user = await getUser();
      if (!user) return { ok: false, error: "Votre session a expiré. Reconnectez-vous." };
      if (!roles.includes(user.role) || (user.mustChangePassword && !opts.allowTempPassword)) return { ok: false, error: "Votre profil ne permet pas cette action." };
      const parsed = schema.safeParse(input);
      if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Saisie invalide." };
      const db = await getDb();
      const run = async (tx: Tx) => {
        const cfg = await getSettings(tx);
        return fn(parsed.data, { tx, db, user, cfg, today: todayIn(cfg.timezone) });
      };
      // `readOnly` : aucune transaction n'est tenue ouverte pendant un appel extérieur
      if (opts.readOnly) return { ok: true, data: await run(db) };
      const data = await db.transaction(run);
      revalidatePath("/", "layout");
      return { ok: true, data };
    } catch (e) {
      if (e instanceof UserError) return { ok: false, error: e.message, data: e.data };
      const code = (e as { code?: string; cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code;
      if (code === "23503") return { ok: false, error: "Cet élément est encore utilisé ailleurs : archivez-le plutôt que de le supprimer." };
      if (code === "23505") return { ok: false, error: "Un élément identique existe déjà." };
      console.error(e);
      return { ok: false, error: "L'enregistrement a échoué. Vérifiez votre connexion et réessayez." };
    }
  };
}
