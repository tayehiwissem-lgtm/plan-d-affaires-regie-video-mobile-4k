import { getDb } from "@/db";
import { todayIn } from "@/lib/dates";
import type { Role } from "@/lib/domain";
import { getUser } from "./auth";
import { getSettings } from "./settings";

export const deny = (status: number, message: string) => Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });

/** Contexte des routes HTTP. Renvoie une réponse d'erreur si l'accès est refusé. */
export async function routeCtx(roles: Role[], req?: Request) {
  if (req && req.method !== "GET") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!origin || new URL(origin).host !== host) return deny(403, "Origine refusée.");
  }
  const user = await getUser();
  if (!user) return deny(401, "Reconnectez-vous.");
  if (!roles.includes(user.role) || user.mustChangePassword) return deny(403, "Accès refusé.");
  const db = await getDb();
  const cfg = await getSettings();
  return { user, db, cfg, today: todayIn(cfg.timezone) };
}
export const fileResponse = (body: Uint8Array | string, mime: string, name: string, disposition: "inline" | "attachment" = "attachment") =>
  new Response(body as BodyInit, { headers: { "Content-Type": mime, "Content-Disposition": `${disposition}; filename="${name.replace(/[^\w.-]+/g, "_")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
