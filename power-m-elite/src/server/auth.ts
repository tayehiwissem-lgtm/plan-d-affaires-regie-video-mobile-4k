import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authSessions, loginAttempts, users } from "@/db/schema";
import { todayIn } from "@/lib/dates";
import type { Role } from "@/lib/domain";
import { getSettings } from "./settings";

const COOKIE = "pme_session";
const TTL_DAYS = 30;
const kdf = promisify(scrypt) as (p: string, s: Buffer, l: number) => Promise<Buffer>;

export async function hashPassword(p: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await kdf(p, salt, 64)).toString("base64")}`;
}
export async function verifyPassword(p: string, stored: string) {
  const [s, h] = stored.split(".");
  const a = await kdf(p, Buffer.from(s, "base64"), 64);
  const b = Buffer.from(h ?? "", "base64");
  return a.length === b.length && timingSafeEqual(a, b);
}
const DUMMY = `${Buffer.alloc(16).toString("base64")}.${Buffer.alloc(64).toString("base64")}`;
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
export const tempPassword = () => randomBytes(9).toString("base64url");

export type SessionUser = { id: number; name: string; email: string; role: Role; specialty: "kine" | "nutrition" | null; memberId: number | null; mustChangePassword: boolean };

export async function login(email: string, password: string): Promise<{ error: string } | { role: Role }> {
  const db = await getDb();
  const mail = email.trim().toLowerCase();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const since = new Date(Date.now() - 15 * 60000);
  await db.delete(loginAttempts).where(lt(loginAttempts.at, since));
  for (const [key, max] of [[`m:${mail}`, 8], [`i:${ip}`, 40]] as const) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(loginAttempts).where(eq(loginAttempts.key, key));
    if (n >= max) return { error: "Trop de tentatives. Réessayez dans 15 minutes." };
  }
  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${mail}`);
  // Le calcul a lieu même sans compte, pour ne pas révéler les adresses existantes par le temps de réponse
  const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY);
  if (!u || !ok || !u.active) {
    await db.insert(loginAttempts).values([{ key: `m:${mail}` }, { key: `i:${ip}` }]);
    return { error: "Email ou mot de passe incorrect." };
  }
  if (u.role === "member" && !(await getSettings()).portalEnabled) return { error: "Le portail adhérent est actuellement fermé. Contactez la salle." };
  await db.delete(loginAttempts).where(eq(loginAttempts.key, `m:${mail}`));
  await openSession(u.id);
  return { role: u.role };
}

export async function openSession(userId: number) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_DAYS * 86400000);
  await db.delete(authSessions).where(lt(authSessions.expiresAt, new Date()));
  await db.insert(authSessions).values({ tokenHash: sha(token), userId, expiresAt });
  const secure = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", expires: expiresAt });
}

export async function logout() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await (await getDb()).delete(authSessions).where(eq(authSessions.tokenHash, sha(t)));
  jar.delete(COOKIE);
}

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const db = await getDb();
  const [r] = await db.select({ u: users }).from(authSessions).innerJoin(users, eq(users.id, authSessions.userId))
    .where(and(eq(authSessions.tokenHash, sha(t)), gt(authSessions.expiresAt, new Date()), eq(users.active, true)));
  if (!r) return null;
  const { id, name, email, role, specialty, memberId, mustChangePassword } = r.u;
  if (role === "member" && !(await getSettings()).portalEnabled) return null;
  return { id, name, email, role, specialty: specialty as SessionUser["specialty"], memberId, mustChangePassword };
});

export const homeOf = (r: Role) => (r === "member" ? "/portail" : r === "practitioner" ? "/planning" : "/");

/** À appeler en tête de chaque page : un layout seul ne protège pas ses pages. */
export async function pageCtx(roles: Role[], opts: { allowTempPassword?: boolean } = {}) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowTempPassword) redirect(user.role === "member" ? "/portail/compte" : "/compte");
  if (!roles.includes(user.role)) redirect(homeOf(user.role));
  const db = await getDb();
  const cfg = await getSettings();
  return { user, db, cfg, today: todayIn(cfg.timezone) };
}
