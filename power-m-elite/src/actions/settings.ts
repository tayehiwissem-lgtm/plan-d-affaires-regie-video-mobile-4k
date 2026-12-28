"use server";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { authSessions, categories, expenseCategories, kpis, planCategoryPrices, plans, settings, spaces, users } from "@/db/schema";
import { action } from "@/server/action";
import { hashPassword, tempPassword } from "@/server/auth";
import { purgeDemo } from "@/server/demo";
import { UserError } from "@/server/errors";
import * as S from "@/server/schemas";

const A = ["admin"] as const;
const byId = z.object({ id: S.id });
const tz = z.string().refine((v) => { try { new Intl.DateTimeFormat("fr", { timeZone: v }); return true; } catch { return false; } }, "Fuseau horaire inconnu.");

export const saveGym = action([...A], z.object({
  gymName: S.req("Nom de la salle"), managerName: S.req("Responsable"), address: S.text(300), phone: S.text(40), email: S.emailOpt, taxId: S.text(60), logoFileId: S.idOpt,
  currencyCode: S.req("Code devise", 3), currencySymbol: S.req("Symbole", 6), currencyDecimals: S.int("Décimales", 0, 3), timezone: tz, phonePrefix: z.string().regex(/^\d{1,4}$/, "Indicatif : chiffres uniquement."), invoiceFooter: S.text(500),
}), async (v, { tx }) => { await tx.update(settings).set(v).where(eq(settings.id, 1)); });
export const saveRules = action([...A], z.object({
  countUnexcused: z.boolean(), alertDays: S.int("Alerte échéance", 1, 60), urgentDays: S.int("Alerte urgente", 0, 60), lowSessions: S.int("Séances restantes", 0, 50), renewalRate: S.int("Taux de renouvellement", 0, 100), portalEnabled: z.boolean(),
  dayStart: S.int("Ouverture", 0, 1380), dayEnd: S.int("Fermeture", 60, 1440),
}), async (v, { tx }) => {
  if (v.dayEnd - v.dayStart < 60) throw new UserError("L'heure de fermeture doit suivre l'ouverture.");
  await tx.update(settings).set(v).where(eq(settings.id, 1));
});
export const saveLists = action([...A], z.object({
  timeRanges: z.array(z.object({ key: z.string().max(60), label: S.req("Plage horaire", 60), start: z.number().int().min(0).max(1440), end: z.number().int().min(0).max(1440) })).min(1, "Gardez au moins une plage horaire.").max(20).optional(),
  paymentMethods: z.array(S.req("Mode de paiement", 60)).min(1, "Gardez au moins un mode de paiement.").max(20).optional(),
  iceDurations: z.array(S.int("Durée", 1, 120)).min(1, "Gardez au moins une durée.").max(10).optional(),
}), async (v, { tx }) => {
  if (v.timeRanges?.some((r) => r.end <= r.start)) throw new UserError("Chaque plage doit se terminer après son début.");
  const ranges = v.timeRanges?.map((r) => ({ ...r, key: r.key || crypto.randomUUID().slice(0, 8) }));
  await tx.update(settings).set({ ...v, ...(ranges && { timeRanges: ranges }) }).where(eq(settings.id, 1));
});

export const saveCategory = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom", 60), color: S.color, archived: z.boolean().default(false) }), async ({ id, ...v }, { tx }) => {
  if (id) await tx.update(categories).set(v).where(eq(categories.id, id));
  else await tx.insert(categories).values({ ...v, position: sql`(select coalesce(max(position),0)+1 from categories)` });
});
export const deleteCategory = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(categories).where(eq(categories.id, id)); });

export const savePlan = action([...A], z.object({
  id: S.id.optional(), name: S.req("Nom", 100), service: z.enum(["coaching", "nutrition", "kine", "ice"]), coachingType: z.enum(["group", "private", "any"]), durationMonths: S.int("Mois", 0, 60), durationDays: S.int("Jours", 0, 730),
  sessions: S.int("Séances", 1, 9999).nullable(), price: S.money("Prix"), includedIce: S.int("Bains de glace inclus", 0, 500), includedKine: S.int("Séances de kiné incluses", 0, 500), includesNutrition: z.boolean(),
  countUnexcused: z.boolean().nullable(), active: z.boolean(), categoryPrices: z.array(z.object({ categoryId: S.id, price: S.money("Tarif") })).max(50),
}), async ({ id, categoryPrices, ...v }, { tx }) => {
  if (!v.durationMonths && !v.durationDays) throw new UserError("Indiquez une durée de validité.");
  const pid = id ?? (await tx.insert(plans).values({ ...v, position: sql`(select coalesce(max(position),0)+1 from plans)` }).returning())[0].id;
  if (id) await tx.update(plans).set(v).where(eq(plans.id, id));
  await tx.delete(planCategoryPrices).where(eq(planCategoryPrices.planId, pid));
  if (categoryPrices.length) await tx.insert(planCategoryPrices).values(categoryPrices.map((c) => ({ ...c, planId: pid })));
});
export const deletePlan = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(plans).where(eq(plans.id, id)); });

export const saveSpace = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom", 60), kind: z.enum(["room", "kine", "ice", "office"]), capacity: S.int("Capacité", 1, 500), parallel: S.int("Séances simultanées", 1, 20), archived: z.boolean().default(false) }), async ({ id, ...v }, { tx }) => {
  if (id) await tx.update(spaces).set(v).where(eq(spaces.id, id));
  else await tx.insert(spaces).values(v);
});
export const deleteSpace = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(spaces).where(eq(spaces.id, id)); });
export const saveExpenseCategory = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom", 80), archived: z.boolean().default(false) }), async ({ id, ...v }, { tx }) => {
  if (id) await tx.update(expenseCategories).set(v).where(eq(expenseCategories.id, id));
  else await tx.insert(expenseCategories).values({ ...v, position: sql`(select coalesce(max(position),0)+1 from expense_categories)` });
});
export const deleteExpenseCategory = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(expenseCategories).where(eq(expenseCategories.id, id)); });
export const saveKpi = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom", 80), unit: S.text(20), categoryId: S.idOpt, higherIsBetter: z.boolean() }), async ({ id, ...v }, { tx }) => {
  if (id) await tx.update(kpis).set(v).where(eq(kpis.id, id));
  else await tx.insert(kpis).values({ ...v, position: sql`(select coalesce(max(position),0)+1 from kpis)` });
});
export const deleteKpi = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(kpis).where(eq(kpis.id, id)); });

export const saveUser = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom", 100), email: S.email, phone: S.text(40), role: z.enum(["admin", "coach", "practitioner"]), specialty: z.enum(["kine", "nutrition"]).nullable(), active: z.boolean() }), async ({ id, ...v }, { tx, user }) => {
  if (v.role === "practitioner" && !v.specialty) throw new UserError("Choisissez la spécialité du praticien.");
  if (v.role !== "practitioner") v.specialty = null;
  if (id) {
    if (id === user.id && (v.role !== "admin" || !v.active)) throw new UserError("Vous ne pouvez pas retirer vos propres droits de direction.");
    await tx.update(users).set(v).where(and(eq(users.id, id), ne(users.role, "member")));
    if (!v.active) await tx.delete(authSessions).where(eq(authSessions.userId, id));
    return { password: null };
  }
  const password = tempPassword();
  await tx.insert(users).values({ ...v, passwordHash: await hashPassword(password), mustChangePassword: true });
  return { password };
});
export const resetPassword = action([...A], byId, async ({ id }, { tx }) => {
  const password = tempPassword();
  await tx.update(users).set({ passwordHash: await hashPassword(password), mustChangePassword: true }).where(eq(users.id, id));
  await tx.delete(authSessions).where(eq(authSessions.userId, id));
  return { password };
});
export const removeDemo = action([...A], z.object({ name: S.req("Nom", 100), email: S.email, password: S.password }), async (v, { tx, user }) => {
  const passwordHash = await hashPassword(v.password);
  // Le compte connecté devient le compte réel de la direction ; les autres comptes de démonstration disparaissent
  await tx.update(users).set({ name: v.name, email: v.email, passwordHash, demo: false, mustChangePassword: false }).where(eq(users.id, user.id));
  await tx.delete(authSessions).where(ne(authSessions.userId, user.id));
  await purgeDemo(tx);
});
