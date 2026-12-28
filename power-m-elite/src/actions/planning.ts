"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { bookingRequests, bookings, members, sessions } from "@/db/schema";
import { nowMinutesIn } from "@/lib/dates";
import type { Kind } from "@/lib/domain";
import { action, type Ctx } from "@/server/action";
import { UserError } from "@/server/errors";
import { visibleMemberIds } from "@/server/members";
import { book, createSessions, deleteSessions, duplicateWeek, setAttendance, unbook, updateSessions } from "@/server/planning";
import * as S from "@/server/schemas";

const STAFF = ["admin", "coach", "practitioner"] as const;
const kind = z.enum(["group", "private", "kine", "ice", "nutrition"]);

const allowedKinds = (u: Ctx["user"]): Kind[] => (u.role === "admin" ? ["group", "private", "kine", "ice", "nutrition"] : u.role === "coach" ? ["group", "private", "ice"] : u.specialty ? [u.specialty] : []);
function assertKind(ctx: Ctx, k: Kind) {
  if (!allowedKinds(ctx.user).includes(k)) throw new UserError("Votre profil ne permet pas de planifier ce type de séance.");
}
/** Coachs et praticiens n'agissent que sur les séances qui leur sont assignées. */
async function assertSession(ctx: Ctx, sessionId: number) {
  const [s] = await ctx.tx.select().from(sessions).where(eq(sessions.id, sessionId));
  if (!s) throw new UserError("Cette séance n'existe plus.");
  if (ctx.user.role !== "admin" && s.coachId !== ctx.user.id) throw new UserError("Cette séance est assignée à une autre personne.");
  return s;
}
async function assertMembers(ctx: Ctx, ids: number[]) {
  const v = await visibleMemberIds(ctx.tx, ctx.user);
  if (v && ids.some((i) => !v.includes(i))) throw new UserError("Cet adhérent n'a pas souscrit à votre option.");
}

const sessionSchema = z.object({
  id: S.id.optional(), kind, title: S.text(120), date: S.date, startMin: S.int("Heure", 0, 1439), duration: S.int("Durée", 5, 480),
  coachId: S.idOpt, spaceId: S.idOpt, categoryId: S.idOpt, capacity: S.int("Capacité", 1, 200), notes: S.text(2000),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).default([]), until: S.dateOpt, memberIds: z.array(S.id).max(200).default([]),
  scope: z.enum(["one", "following"]).default("one"), force: z.boolean().default(false),
});
export const saveSession = action([...STAFF], sessionSchema, async ({ id, weekdays, until, memberIds, scope, force, ...v }, ctx) => {
  assertKind(ctx, v.kind);
  if (ctx.user.role !== "admin") v.coachId = ctx.user.id;
  const f = force && ctx.user.role === "admin";
  if (id) {
    await assertSession(ctx, id);
    return { count: await updateSessions(ctx.tx, id, v, scope, f) };
  }
  await assertMembers(ctx, memberIds);
  if (weekdays.length && !until) throw new UserError("Indiquez jusqu'à quand répéter la séance.");
  if (until && until < v.date) throw new UserError("La fin de la répétition précède la première séance.");
  const rows = await createSessions(ctx.tx, v, weekdays.length && until ? { weekdays, until } : null, { force: f, memberIds });
  return { count: rows.length, id: rows[0].id };
});
export const moveSession = action([...STAFF], z.object({ id: S.id, date: S.date, startMin: S.int("Heure", 0, 1439), force: z.boolean().default(false) }), async (v, ctx) => {
  await assertSession(ctx, v.id);
  await updateSessions(ctx.tx, v.id, { date: v.date, startMin: v.startMin }, "one", v.force && ctx.user.role === "admin");
});
export const removeSession = action([...STAFF], z.object({ id: S.id, scope: z.enum(["one", "following"]) }), async (v, ctx) => {
  await assertSession(ctx, v.id);
  return { count: await deleteSessions(ctx.tx, v.id, v.scope) };
});
export const copyWeek = action(["admin", "coach"], z.object({ monday: S.date, weeks: S.int("Nombre de semaines", 1, 12), withMembers: z.boolean() }), async (v, ctx) =>
  duplicateWeek(ctx.tx, v.monday, v.weeks, v.withMembers, ctx.user.role === "coach" ? ctx.user.id : undefined));

export const bookMember = action([...STAFF], z.object({ sessionId: S.id, memberId: S.id, force: z.boolean().default(false) }), async (v, ctx) => {
  await assertSession(ctx, v.sessionId);
  await assertMembers(ctx, [v.memberId]);
  return { status: await book(ctx.tx, v.sessionId, v.memberId, v.force && ctx.user.role === "admin") };
});
export const unbookMember = action([...STAFF], z.object({ sessionId: S.id, bookingId: S.id }), async (v, ctx) => {
  await assertSession(ctx, v.sessionId);
  const [b] = await ctx.tx.select().from(bookings).where(and(eq(bookings.id, v.bookingId), eq(bookings.sessionId, v.sessionId)));
  if (!b) throw new UserError("Cette inscription n'existe plus.");
  const up = await unbook(ctx.tx, b.id);
  return { promoted: up.length };
});
export const mark = action([...STAFF], z.object({ sessionId: S.id, bookingIds: z.array(S.id).min(1).max(200), status: z.enum(["booked", "present", "excused", "unexcused"]) }), async (v, ctx) => {
  await assertSession(ctx, v.sessionId);
  const own = await ctx.tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.sessionId, v.sessionId), inArray(bookings.id, v.bookingIds)));
  let uncovered = 0;
  for (const b of own) if (!(await setAttendance(ctx.tx, b.id, v.status, { today: ctx.today, userId: ctx.user.id })).covered) uncovered++;
  return { uncovered };
});

/* Demandes du portail */
export const answerRequest = action([...STAFF], z.object({
  id: S.id, accept: z.boolean(), reply: S.text(500), date: S.date, startMin: S.int("Heure", 0, 1439), duration: S.int("Durée", 5, 480), coachId: S.idOpt, spaceId: S.idOpt, force: z.boolean().default(false),
}), async (v, ctx) => {
  const [r] = await ctx.tx.select().from(bookingRequests).where(eq(bookingRequests.id, v.id)).for("update");
  if (!r || r.status !== "pending") throw new UserError("Cette demande a déjà été traitée.");
  assertKind(ctx, r.kind);
  let sessionId: number | null = null;
  if (v.accept) {
    const [m] = await ctx.tx.select().from(members).where(eq(members.id, r.memberId));
    const coachId = ctx.user.role === "admin" ? v.coachId : ctx.user.id;
    const [row] = await createSessions(ctx.tx, { kind: r.kind, title: `${m.firstName} ${m.lastName}`, date: v.date, startMin: v.startMin, duration: v.duration, coachId, spaceId: v.spaceId, categoryId: m.categoryId, capacity: 1, notes: r.message }, null, { memberIds: [m.id], force: v.force && ctx.user.role === "admin", demo: m.demo });
    sessionId = row.id;
  }
  await ctx.tx.update(bookingRequests).set({ status: v.accept ? "accepted" : "declined", reply: v.reply, sessionId }).where(eq(bookingRequests.id, r.id));
});
export const createRequest = action(["member"], z.object({ kind: z.enum(["private", "kine", "ice"]), date: S.date, startMin: S.int("Heure", 0, 1439), message: S.text(500) }), async (v, { tx, user, today, cfg }) => {
  if (!user.memberId) throw new UserError("Votre compte n'est rattaché à aucune fiche adhérent.");
  if (v.date < today || (v.date === today && v.startMin <= nowMinutesIn(cfg.timezone))) throw new UserError("Choisissez un créneau à venir.");
  const open = await tx.select({ id: bookingRequests.id }).from(bookingRequests).where(and(eq(bookingRequests.memberId, user.memberId), eq(bookingRequests.status, "pending")));
  if (open.length >= 5) throw new UserError("Vous avez déjà 5 demandes en attente.");
  await tx.insert(bookingRequests).values({ ...v, memberId: user.memberId });
});
export const cancelRequest = action(["member"], z.object({ id: S.id }), async ({ id }, { tx, user }) => {
  await tx.update(bookingRequests).set({ status: "cancelled" }).where(and(eq(bookingRequests.id, id), eq(bookingRequests.memberId, user.memberId ?? 0), eq(bookingRequests.status, "pending")));
});
