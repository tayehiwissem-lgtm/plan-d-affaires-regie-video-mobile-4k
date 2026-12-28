"use server";
import { and, eq, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authSessions, users } from "@/db/schema";
import { action } from "@/server/action";
import { hashPassword, homeOf, login, logout, verifyPassword } from "@/server/auth";
import { UserError } from "@/server/errors";
import { password, req, text } from "@/server/schemas";

export async function loginAction(_: { error: string } | null, form: FormData) {
  const r = await login(String(form.get("email") ?? "").slice(0, 200), String(form.get("password") ?? "").slice(0, 200));
  if ("error" in r) return r;
  redirect(homeOf(r.role));
}
export async function logoutAction() {
  await logout();
  redirect("/login");
}

export const changePassword = action(["admin", "coach", "practitioner", "member"], z.object({ current: z.string().max(200), next: password }), async ({ current, next }, { tx, user }) => {
  const [u] = await tx.select().from(users).where(eq(users.id, user.id));
  if (!(await verifyPassword(current, u.passwordHash))) throw new UserError("Le mot de passe actuel est incorrect.");
  if (current === next) throw new UserError("Choisissez un mot de passe différent de l'actuel.");
  await tx.update(users).set({ passwordHash: await hashPassword(next), mustChangePassword: false }).where(eq(users.id, u.id));
}, { allowTempPassword: true });

export const updateProfile = action(["admin", "coach", "practitioner"], z.object({ name: req("Nom"), phone: text(40) }), async (v, { tx, user }) => {
  await tx.update(users).set(v).where(eq(users.id, user.id));
});

export const logoutOthers = action(["admin", "coach", "practitioner", "member"], z.object({}), async (_, { tx, user }) => {
  const { cookies } = await import("next/headers");
  const { createHash } = await import("node:crypto");
  const t = (await cookies()).get("pme_session")?.value ?? "";
  await tx.delete(authSessions).where(and(eq(authSessions.userId, user.id), ne(authSessions.tokenHash, createHash("sha256").update(t).digest("hex"))));
});
