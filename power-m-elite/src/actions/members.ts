"use server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { authSessions, files, goals, invoices, kpiResults, measurements, memberNotes, members, sessionLedger, subscriptions, users } from "@/db/schema";
import { action, type Ctx } from "@/server/action";
import { hashPassword, tempPassword } from "@/server/auth";
import { UserError } from "@/server/errors";
import { visibleMemberIds } from "@/server/members";
import * as S from "@/server/schemas";
import { freezeSub, resumeSub, sellPlan } from "@/server/subscriptions";
import { fullName } from "@/lib/domain";

const STAFF = ["admin", "coach"] as const;
const ALL_STAFF = ["admin", "coach", "practitioner"] as const;

async function assertMember({ tx, user }: Ctx, id: number) {
  const v = await visibleMemberIds(tx, user);
  if (v && !v.includes(id)) throw new UserError("Cette fiche n'est pas accessible avec votre profil.");
}

const memberSchema = z.object({
  id: S.id.optional(),
  firstName: S.req("Prénom", 80), lastName: S.text(80), phone: S.text(40), email: S.emailOpt, birthDate: S.dateOpt,
  photoFileId: S.idOpt, categoryId: S.id, coachingType: z.enum(["group", "private", "mixed"]),
  timePrefs: z.array(z.string().max(60)).max(20), timeNote: S.text(200), dayPrefs: z.array(z.number().int().min(1).max(7)).max(7),
  objectives: S.text(2000), medicalNotes: S.text(2000), joinedOn: S.date,
});
export const saveMember = action([...STAFF], memberSchema, async ({ id, ...v }, { tx }) => {
  if (id) {
    const [m] = await tx.update(members).set(v).where(eq(members.id, id)).returning({ id: members.id });
    if (!m) throw new UserError("Adhérent introuvable.");
    return m;
  }
  const [dup] = v.phone ? await tx.select({ id: members.id }).from(members).where(and(eq(members.phone, v.phone), sql`lower(${members.lastName}) = lower(${v.lastName})`, sql`lower(${members.firstName}) = lower(${v.firstName})`)) : [];
  if (dup) throw new UserError("Cet adhérent existe déjà avec le même nom et le même téléphone.");
  const [m] = await tx.insert(members).values(v).returning({ id: members.id });
  return m;
});

export const setMemberFlag = action(["admin"], z.object({ id: S.id, suspended: z.boolean().optional(), archived: z.boolean().optional() }), async ({ id, ...v }, { tx }) => {
  await tx.update(members).set(v).where(eq(members.id, id));
});
export const savePrivateNotes = action(["admin"], z.object({ id: S.id, privateNotes: S.text(5000) }), async ({ id, privateNotes }, { tx }) => {
  await tx.update(members).set({ privateNotes }).where(eq(members.id, id));
});
export const saveNutritionGoal = action(["admin", "practitioner"], z.object({ id: S.id, nutritionGoal: S.text(1000) }), async ({ id, nutritionGoal }, ctx) => {
  await assertMember(ctx, id);
  if (ctx.user.role === "practitioner" && ctx.user.specialty !== "nutrition") throw new UserError("Réservé au suivi nutritionnel.");
  await ctx.tx.update(members).set({ nutritionGoal }).where(eq(members.id, id));
});

/* Portail */
export const openPortal = action(["admin"], z.object({ memberId: S.id, email: S.email }), async ({ memberId, email }, { tx }) => {
  const [m] = await tx.select().from(members).where(eq(members.id, memberId));
  if (!m) throw new UserError("Adhérent introuvable.");
  const [taken] = await tx.select().from(users).where(sql`lower(${users.email}) = ${email}`);
  if (taken && taken.memberId !== memberId) throw new UserError("Cet email est déjà utilisé par un autre compte.");
  const password = tempPassword();
  const passwordHash = await hashPassword(password);
  const name = fullName(m);
  const [u] = await tx.insert(users).values({ name, email, phone: m.phone, role: "member", memberId, passwordHash, mustChangePassword: true, demo: m.demo })
    .onConflictDoUpdate({ target: users.memberId, set: { email, passwordHash, mustChangePassword: true, active: true } }).returning({ id: users.id });
  await tx.delete(authSessions).where(eq(authSessions.userId, u.id));
  if (!m.email) await tx.update(members).set({ email }).where(eq(members.id, memberId));
  return { email, password };
});
export const closePortal = action(["admin"], z.object({ memberId: S.id }), async ({ memberId }, { tx }) => {
  await tx.delete(users).where(and(eq(users.memberId, memberId), eq(users.role, "member")));
});

/* Packs */
export const sell = action(["admin"], z.object({
  memberId: S.id, planId: S.id, startDate: S.date, price: S.money("Prix"), paid: S.money("Versement"), method: S.text(60), reference: S.text(120), dueDate: S.dateOpt,
}), async (v, { tx, today, user }) => {
  const r = await sellPlan(tx, { ...v, dueDate: v.dueDate ?? undefined }, { today, userId: user.id });
  return { invoiceId: r.invoiceId, subscriptionId: r.subscription.id };
});
export const freeze = action(["admin"], z.object({ id: S.id, startDate: S.date, endDate: S.date, reason: S.text(200) }), async (v, { tx }) => ({ endDate: await freezeSub(tx, v.id, v.startDate, v.endDate, v.reason) }));
export const resume = action(["admin"], z.object({ id: S.id }), async ({ id }, { tx, today }) => resumeSub(tx, id, today));
export const editSub = action(["admin"], z.object({ id: S.id, startDate: S.date, endDate: S.date, sessionsTotal: S.int("Séances", 0, 9999).nullable(), countUnexcused: z.boolean() }), async ({ id, ...v }, { tx }) => {
  if (v.endDate < v.startDate) throw new UserError("La date de fin précède la date de début.");
  await tx.update(subscriptions).set(v).where(eq(subscriptions.id, id));
});
export const cancelSub = action(["admin"], z.object({ id: S.id }), async ({ id }, { tx }) => {
  await tx.update(subscriptions).set({ cancelled: true }).where(sql`${subscriptions.id} = ${id} or ${subscriptions.parentId} = ${id}`);
  // La facture associée est annulée seulement si rien n'a été encaissé
  const r = await tx.update(invoices).set({ cancelled: true }).where(and(eq(invoices.subscriptionId, id), sql`not exists (select 1 from payments p where p.invoice_id = ${invoices.id})`)).returning({ id: invoices.id });
  return { invoiceCancelled: r.length > 0 };
});
export const adjustSub = action([...STAFF], z.object({ id: S.id, quantity: z.number().int().min(-50).max(50).refine((n) => n !== 0, "Indiquez au moins une séance."), usedOn: S.date, label: S.req("Motif") }), async (v, { tx, user }) => {
  await tx.insert(sessionLedger).values({ subscriptionId: v.id, quantity: v.quantity, usedOn: v.usedOn, label: v.label, createdBy: user.id });
});

/* Suivi */
const m = (label: string, max: number) => S.num(label, 0.1, max).nullable();
export const saveMeasurement = action([...ALL_STAFF], z.object({
  memberId: S.id, date: S.date, weight: m("Poids", 400), height: m("Stature", 260), bodyFat: m("Masse grasse", 80), muscle: m("Masse musculaire", 200),
  chest: m("Poitrine", 300), waist: m("Taille", 300), hips: m("Hanches", 300), arm: m("Bras", 100), thigh: m("Cuisse", 150), note: S.text(1000),
}), async (v, ctx) => {
  await assertMember(ctx, v.memberId);
  const { memberId: _, date: __, note: ___, ...vals } = v;
  if (Object.values(vals).every((x) => x === null)) throw new UserError("Renseignez au moins une mesure.");
  await ctx.tx.insert(measurements).values(v);
});
export const saveKpiResult = action([...STAFF], z.object({ memberId: S.id, kpiId: S.id, date: S.date, value: z.number({ error: "Saisissez une valeur." }).min(-100000).max(1000000) }), async (v, { tx }) => {
  await tx.insert(kpiResults).values(v);
});
export const saveGoal = action([...ALL_STAFF], z.object({ memberId: S.id, title: S.req("Objectif"), targetDate: S.dateOpt }), async (v, ctx) => {
  await assertMember(ctx, v.memberId);
  await ctx.tx.insert(goals).values(v);
});
export const toggleGoal = action([...ALL_STAFF], z.object({ id: S.id, memberId: S.id, done: z.boolean() }), async (v, ctx) => {
  await assertMember(ctx, v.memberId);
  await ctx.tx.update(goals).set({ doneOn: v.done ? ctx.today : null }).where(and(eq(goals.id, v.id), eq(goals.memberId, v.memberId)));
});
const noteAllowed = (ctx: Ctx, kind: string) => {
  const { role, specialty } = ctx.user;
  if (role === "coach" && kind !== "progress") throw new UserError("Réservé au praticien et à la direction.");
  if (role === "practitioner" && kind !== specialty) throw new UserError("Réservé à une autre spécialité.");
};
export const saveNote = action([...ALL_STAFF], z.object({ memberId: S.id, kind: z.enum(["progress", "nutrition", "kine"]), date: S.date, title: S.req("Titre"), content: S.text(8000), recommendations: S.text(4000), fileId: S.idOpt }), async (v, ctx) => {
  await assertMember(ctx, v.memberId);
  noteAllowed(ctx, v.kind);
  if (v.fileId) {
    const [f] = await ctx.tx.update(files).set({ memberId: v.memberId }).where(and(eq(files.id, v.fileId), eq(files.purpose, "document"), eq(files.uploadedBy, ctx.user.id))).returning({ id: files.id });
    if (!f) throw new UserError("Le document joint est introuvable. Déposez-le à nouveau.");
  }
  await ctx.tx.insert(memberNotes).values({ ...v, authorId: ctx.user.id });
});
export const deleteFollowUp = action([...ALL_STAFF], z.object({ memberId: S.id, type: z.enum(["measurement", "kpi", "goal", "note"]), id: S.id }), async ({ memberId, type, id }, ctx) => {
  await assertMember(ctx, memberId);
  const { tx } = ctx;
  if (type === "measurement") await tx.delete(measurements).where(and(eq(measurements.id, id), eq(measurements.memberId, memberId)));
  if (type === "goal") await tx.delete(goals).where(and(eq(goals.id, id), eq(goals.memberId, memberId)));
  if (type === "kpi") {
    if (ctx.user.role === "practitioner") throw new UserError("Réservé aux coachs.");
    await tx.delete(kpiResults).where(and(eq(kpiResults.id, id), eq(kpiResults.memberId, memberId)));
  }
  if (type === "note") {
    const [n] = await tx.select().from(memberNotes).where(and(eq(memberNotes.id, id), eq(memberNotes.memberId, memberId)));
    if (!n) return;
    noteAllowed(ctx, n.kind);
    await tx.delete(memberNotes).where(eq(memberNotes.id, id));
    if (n.fileId) await tx.delete(files).where(eq(files.id, n.fileId));
  }
});
