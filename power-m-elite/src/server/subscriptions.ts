import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { freezes, invoices, members, payments, planCategoryPrices, plans, sessionLedger, subscriptions } from "@/db/schema";
import { addDays, addMonths, diffDays } from "@/lib/dates";
import type { Service, SubState } from "@/lib/domain";
import { UserError } from "./errors";
import { getSettings, nextNumber } from "./settings";

export const shareToken = () => randomBytes(18).toString("base64url");

export function planEnd(start: string, p: { durationMonths: number; durationDays: number }) {
  const end = addDays(addMonths(start, p.durationMonths), p.durationDays - 1);
  return end < start ? start : end;
}

export type Freeze = typeof freezes.$inferSelect;
export type SubView = typeof subscriptions.$inferSelect & {
  used: number;
  remaining: number | null;
  state: SubState;
  daysLeft: number;
  freezes: Freeze[];
};

export function subState(s: { cancelled: boolean; startDate: string; endDate: string }, remaining: number | null, fz: { startDate: string; endDate: string }[], today: string): SubState {
  if (s.cancelled) return "cancelled";
  if (s.endDate < today) return "expired";
  if (s.startDate > today) return "upcoming";
  if (fz.some((f) => f.startDate <= today && f.endDate >= today)) return "frozen";
  if (remaining !== null && remaining <= 0) return "exhausted";
  return "active";
}

export async function loadSubs(tx: Tx, today: string, memberIds?: number[]): Promise<SubView[]> {
  if (memberIds && !memberIds.length) return [];
  const rows = await tx.select().from(subscriptions).where(memberIds ? inArray(subscriptions.memberId, memberIds) : undefined).orderBy(subscriptions.startDate, subscriptions.id);
  const used = await tx.select({ id: sessionLedger.subscriptionId, n: sql<number>`sum(${sessionLedger.quantity})::int` }).from(sessionLedger).groupBy(sessionLedger.subscriptionId);
  const fz = await tx.select().from(freezes).orderBy(freezes.startDate);
  const usedMap = new Map(used.map((u) => [u.id, u.n]));
  const fzMap = Map.groupBy(fz, (f) => f.subscriptionId);
  return rows.map((s) => {
    const u = usedMap.get(s.id) ?? 0;
    const remaining = s.sessionsTotal === null ? null : s.sessionsTotal - u;
    const f = fzMap.get(s.id) ?? [];
    return { ...s, used: u, remaining, freezes: f, state: subState(s, remaining, f, today), daysLeft: diffDays(today, s.endDate) };
  });
}

/** Pack de référence d'un service : celui en cours, sinon gelé, épuisé, à venir, puis le dernier terminé. */
export function currentSub(subs: SubView[], service: Service) {
  const own = subs.filter((s) => s.service === service && s.state !== "cancelled");
  for (const st of ["active", "frozen", "exhausted", "upcoming"] as const) {
    const hit = own.filter((s) => s.state === st);
    if (hit.length) return hit.find((s) => !s.parentId) ?? hit[0];
  }
  return own.at(-1) ?? null;
}

export async function planPrice(tx: Tx, planId: number, categoryId: number) {
  const [p] = await tx.select().from(plans).where(eq(plans.id, planId));
  if (!p) throw new UserError("Cette offre n'existe plus.");
  const [c] = await tx.select().from(planCategoryPrices).where(and(eq(planCategoryPrices.planId, planId), eq(planCategoryPrices.categoryId, categoryId)));
  return { plan: p, price: c?.price ?? p.price };
}

export type SaleInput = {
  memberId: number;
  planId: number;
  startDate: string;
  /** Prix convenu, remise comprise. Par défaut : tarif de la catégorie. */
  price?: number;
  paid: number;
  method: string;
  reference?: string;
  dueDate?: string;
};

/** Vente ou renouvellement : crée le pack, ses avantages inclus, la facture et le premier versement. */
export async function sellPlan(tx: Tx, input: SaleInput, ctx: { today: string; userId: number | null }) {
  const [m] = await tx.select().from(members).where(eq(members.id, input.memberId));
  if (!m) throw new UserError("Adhérent introuvable.");
  const { plan, price: listed } = await planPrice(tx, input.planId, m.categoryId);
  const cfg = await getSettings(tx);
  const price = input.price ?? listed;
  if (input.paid > price) throw new UserError("Le versement dépasse le prix de l'offre.");
  const endDate = planEnd(input.startDate, plan);
  const base = { memberId: m.id, startDate: input.startDate, endDate, countUnexcused: plan.countUnexcused ?? cfg.countUnexcused };
  const [sub] = await tx.insert(subscriptions).values({ ...base, planId: plan.id, name: plan.name, service: plan.service, coachingType: plan.coachingType, sessionsTotal: plan.sessions, price }).returning();

  const extras: { service: Service; name: string; sessionsTotal: number | null }[] = [];
  if (plan.includedIce) extras.push({ service: "ice", name: "Bain de glace inclus", sessionsTotal: plan.includedIce });
  if (plan.includedKine) extras.push({ service: "kine", name: "Kinésithérapie incluse", sessionsTotal: plan.includedKine });
  if (plan.includesNutrition) extras.push({ service: "nutrition", name: "Suivi nutritionnel inclus", sessionsTotal: null });
  if (extras.length) await tx.insert(subscriptions).values(extras.map((e) => ({ ...base, ...e, parentId: sub.id, price: 0 })));

  if (price === 0) return { subscription: sub, invoiceId: null };
  const activity = plan.service === "coaching" ? (plan.coachingType === "private" ? "private" : "group") : plan.service;
  const [inv] = await tx.insert(invoices).values({
    number: await nextNumber(tx, "invoice", ctx.today),
    memberId: m.id, subscriptionId: sub.id, activity, label: plan.name, clientName: `${m.firstName} ${m.lastName}`,
    date: ctx.today, dueDate: input.dueDate && input.dueDate > ctx.today ? input.dueDate : ctx.today,
    amount: price, shareToken: shareToken(), demo: m.demo,
  }).returning();
  if (input.paid > 0) await addPayment(tx, { invoiceId: inv.id, amount: input.paid, method: input.method, reference: input.reference, date: ctx.today }, ctx.userId);
  return { subscription: sub, invoiceId: inv.id };
}

export async function addPayment(tx: Tx, p: { invoiceId: number; amount: number; method: string; reference?: string; date: string }, userId: number | null) {
  const [inv] = await tx.select().from(invoices).where(eq(invoices.id, p.invoiceId)).for("update");
  if (!inv || inv.cancelled) throw new UserError("Cette facture n'existe plus ou a été annulée.");
  const [{ paid }] = await tx.select({ paid: sql<number>`coalesce(sum(${payments.amount}),0)::float8` }).from(payments).where(eq(payments.invoiceId, inv.id));
  if (p.amount <= 0) throw new UserError("Le montant doit être supérieur à zéro.");
  if (paid + p.amount > inv.amount) throw new UserError("Le versement dépasse le reste à payer.");
  const [row] = await tx.insert(payments).values({ ...p, reference: p.reference ?? "", number: await nextNumber(tx, "receipt", p.date), createdBy: userId }).returning();
  return row;
}

/** Gèle un pack et repousse sa fin (ainsi que celle de ses avantages inclus) d'autant de jours. */
export async function freezeSub(tx: Tx, subId: number, startDate: string, endDate: string, reason: string) {
  const [s] = await tx.select().from(subscriptions).where(eq(subscriptions.id, subId)).for("update");
  if (!s || s.cancelled) throw new UserError("Ce pack n'est plus actif.");
  if (endDate < startDate) throw new UserError("La fin du gel précède son début.");
  if (startDate > s.endDate || startDate < s.startDate) throw new UserError("Le gel doit commencer pendant la validité du pack.");
  const existing = await tx.select().from(freezes).where(eq(freezes.subscriptionId, subId));
  if (existing.some((f) => f.startDate <= endDate && f.endDate >= startDate)) throw new UserError("Un gel couvre déjà une partie de cette période.");
  const days = diffDays(startDate, endDate) + 1;
  const targets = [s, ...(await tx.select().from(subscriptions).where(and(eq(subscriptions.parentId, subId), eq(subscriptions.cancelled, false))))];
  for (const t of targets) {
    await tx.insert(freezes).values({ subscriptionId: t.id, startDate, endDate, reason });
    await tx.update(subscriptions).set({ endDate: addDays(t.endDate, days) }).where(eq(subscriptions.id, t.id));
  }
  return addDays(s.endDate, days);
}

/** Reprise anticipée : le pack redevient actif à `resumeOn`, les jours non gelés sont retirés de la prolongation. */
export async function resumeSub(tx: Tx, subId: number, resumeOn: string) {
  const targets = await tx.select().from(subscriptions).where(sql`${subscriptions.id} = ${subId} or ${subscriptions.parentId} = ${subId}`);
  let done = false;
  for (const t of targets) {
    const fz = (await tx.select().from(freezes).where(eq(freezes.subscriptionId, t.id))).filter((f) => f.endDate >= resumeOn);
    for (const f of fz) {
      done = true;
      const from = f.startDate > resumeOn ? f.startDate : resumeOn;
      const unused = diffDays(from, f.endDate) + 1;
      await tx.update(subscriptions).set({ endDate: sql`${subscriptions.endDate} - ${unused}::int` }).where(eq(subscriptions.id, t.id));
      if (f.startDate >= resumeOn) await tx.delete(freezes).where(eq(freezes.id, f.id));
      else await tx.update(freezes).set({ endDate: addDays(resumeOn, -1) }).where(eq(freezes.id, f.id));
    }
  }
  if (!done) throw new UserError("Ce pack n'est pas gelé.");
}
