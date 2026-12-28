import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { todayIn } from "@/lib/dates";
import type { Role } from "@/lib/domain";
import { getSettings } from "@/server/settings";
import { redirect } from "./shims/navigation";

/** L'accès est contrôlé par Claude (règles de stockage réservées au propriétaire et à ses éditeurs) : la personne qui ouvre la page est la direction. */
export type SessionUser = { id: number; name: string; email: string; role: Role; specialty: "kine" | "nutrition" | null; memberId: number | null; mustChangePassword: boolean };
export async function getUser(): Promise<SessionUser | null> {
  const db = await getDb();
  const [u] = await db.select().from(users).where(and(eq(users.role, "admin"), eq(users.active, true))).orderBy(asc(users.id)).limit(1);
  return u ? { id: u.id, name: u.name, email: u.email, role: "admin", specialty: null, memberId: null, mustChangePassword: false } : null;
}
export const homeOf = (_: Role) => "/";
export async function pageCtx(roles: Role[], _opts: { allowTempPassword?: boolean } = {}) {
  const user = await getUser();
  if (!user) throw new Error("Aucun compte de direction");
  if (!roles.includes(user.role)) redirect("/");
  const db = await getDb(), cfg = await getSettings();
  return { user, db, cfg, today: todayIn(cfg.timezone) };
}
/* Aucun mot de passe dans cette version */
export const hashPassword = async (_: string) => "-";
export const verifyPassword = async () => false;
export const tempPassword = () => "";
export const login = async () => ({ error: "indisponible" });
export const logout = async () => {};
export const openSession = async () => {};
