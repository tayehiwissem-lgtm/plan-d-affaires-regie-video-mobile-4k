import { randomUUID } from "node:crypto";
import { and, asc, between, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { bookings, members, sessionLedger, sessions, spaces, users } from "@/db/schema";
import { addDays, fmtLong, fmtTime, weekday } from "@/lib/dates";
import { fullName, HOLDING, kindToService, type BookingStatus, type Kind } from "@/lib/domain";
import { UserError } from "./errors";
import { loadSubs, type SubView } from "./subscriptions";

export type SessionRow = typeof sessions.$inferSelect;
export type SessionInput = Pick<SessionRow, "kind" | "title" | "date" | "startMin" | "duration" | "coachId" | "spaceId" | "categoryId" | "capacity" | "notes">;
export type Conflict = { type: "coach" | "space" | "member"; message: string };

const overlaps = (a: { startMin: number; duration: number }, b: { startMin: number; duration: number }) =>
  a.startMin < b.startMin + b.duration && b.startMin < a.startMin + a.duration;

/** Conflits de coach, d'espace (selon le nombre de séances simultanées admises) et d'adhérents déjà inscrits ailleurs. */
export async function findConflicts(tx: Tx, s: Pick<SessionRow, "date" | "startMin" | "duration" | "coachId" | "spaceId">, opts: { ignore?: number[]; memberIds?: number[] } = {}): Promise<Conflict[]> {
  const sameDay = (await tx.select().from(sessions).where(eq(sessions.date, s.date))).filter((o) => !opts.ignore?.includes(o.id) && overlaps(o, s));
  if (!sameDay.length) return [];
  const out: Conflict[] = [];
  const at = `${fmtLong(s.date)} à ${fmtTime(s.startMin)}`;
  if (s.coachId && sameDay.some((o) => o.coachId === s.coachId)) {
    const [c] = await tx.select({ name: users.name }).from(users).where(eq(users.id, s.coachId));
    out.push({ type: "coach", message: `${c?.name ?? "L'intervenant"} a déjà une séance ${at}.` });
  }
  if (s.spaceId) {
    const [sp] = await tx.select().from(spaces).where(eq(spaces.id, s.spaceId));
    const n = sameDay.filter((o) => o.spaceId === s.spaceId).length;
    if (sp && n >= sp.parallel) out.push({ type: "space", message: `${sp.name} est déjà réservé ${at}.` });
  }
  if (opts.memberIds?.length) {
    const busy = await tx.select({ firstName: members.firstName, lastName: members.lastName }).from(bookings).innerJoin(members, eq(members.id, bookings.memberId))
      .where(and(inArray(bookings.sessionId, sameDay.map((o) => o.id)), inArray(bookings.memberId, opts.memberIds), inArray(bookings.status, HOLDING)));
    for (const b of busy) out.push({ type: "member", message: `${fullName(b)} est déjà inscrit à une autre séance ${at}.` });
  }
  return out;
}

export type Recurrence = { weekdays: number[]; until: string } | null;
export function occurrences(start: string, r: Recurrence) {
  if (!r) return [start];
  const out: string[] = [];
  for (let d = start; d <= r.until && out.length < 400; d = addDays(d, 1)) if (r.weekdays.includes(weekday(d))) out.push(d);
  return out;
}

export async function createSessions(tx: Tx, input: SessionInput, r: Recurrence, opts: { force?: boolean; memberIds?: number[]; demo?: boolean } = {}) {
  const dates = occurrences(input.date, r);
  if (!dates.length) throw new UserError("Aucune date ne correspond à cette récurrence.");
  if (!opts.force) {
    const conflicts: Conflict[] = [];
    for (const date of dates) conflicts.push(...(await findConflicts(tx, { ...input, date }, { memberIds: opts.memberIds })));
    if (conflicts.length) throw new UserError("Conflit d'horaire détecté.", { conflicts });
  }
  const seriesId = r ? randomUUID() : null;
  const rows = await tx.insert(sessions).values(dates.map((date) => ({ ...input, date, seriesId, demo: opts.demo ?? false }))).returning();
  if (opts.memberIds?.length)
    await tx.insert(bookings).values(rows.flatMap((s) => opts.memberIds!.map((memberId, i) => ({ sessionId: s.id, memberId, status: i < s.capacity ? ("booked" as const) : ("waitlist" as const) }))));
  return rows;
}

/** Séances visées : celle-ci seule, ou celle-ci et les suivantes de la série. */
export async function scopeOf(tx: Tx, id: number, scope: "one" | "following") {
  const [s] = await tx.select().from(sessions).where(eq(sessions.id, id)).for("update");
  if (!s) throw new UserError("Cette séance n'existe plus.");
  if (scope === "one" || !s.seriesId) return { session: s, targets: [s] };
  return { session: s, targets: await tx.select().from(sessions).where(and(eq(sessions.seriesId, s.seriesId), gte(sessions.date, s.date))).orderBy(sessions.date) };
}

export async function updateSessions(tx: Tx, id: number, patch: Partial<SessionInput>, scope: "one" | "following", force = false) {
  const { session, targets } = await scopeOf(tx, id, scope);
  const shift = patch.date ? Math.round((Date.parse(patch.date) - Date.parse(session.date)) / 86400000) : 0;
  const next = targets.map((t) => ({ ...t, ...patch, date: addDays(t.date, shift) }));
  const ids = targets.map((t) => t.id);
  if (!force) {
    const conflicts: Conflict[] = [];
    for (const n of next) {
      const mem = await tx.select({ id: bookings.memberId }).from(bookings).where(and(eq(bookings.sessionId, n.id), eq(bookings.status, "booked")));
      conflicts.push(...(await findConflicts(tx, n, { ignore: ids, memberIds: mem.map((m) => m.id) })));
    }
    if (conflicts.length) throw new UserError("Conflit d'horaire détecté.", { conflicts });
  }
  for (const n of next) {
    const { id: sid, kind, title, date, startMin, duration, coachId, spaceId, categoryId, capacity, notes } = n;
    await tx.update(sessions).set({ kind, title, date, startMin, duration, coachId, spaceId, categoryId, capacity, notes }).where(eq(sessions.id, sid));
    await promoteWaitlist(tx, sid);
  }
  return next.length;
}

export async function deleteSessions(tx: Tx, id: number, scope: "one" | "following") {
  const { targets } = await scopeOf(tx, id, scope);
  const ids = targets.map((t) => t.id);
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(bookings).where(and(inArray(bookings.sessionId, ids), inArray(bookings.status, ["present", "unexcused", "excused"])));
  if (n) throw new UserError("Des présences ont déjà été pointées : annulez le pointage avant de supprimer.");
  await tx.delete(sessions).where(inArray(sessions.id, ids));
  return ids.length;
}

/** Copie une semaine vers les suivantes ; les créneaux en conflit sont ignorés et comptés. */
export async function duplicateWeek(tx: Tx, monday: string, weeks: number, withMembers: boolean, coachId?: number) {
  const src = await tx.select().from(sessions).where(and(between(sessions.date, monday, addDays(monday, 6)), coachId ? eq(sessions.coachId, coachId) : undefined)).orderBy(sessions.date, sessions.startMin);
  if (!src.length) throw new UserError("Cette semaine ne contient aucune séance à copier.");
  const enrolled = await tx.select().from(bookings).where(and(inArray(bookings.sessionId, src.map((s) => s.id)), ne(bookings.status, "cancelled"))).orderBy(bookings.id);
  let created = 0, skipped = 0;
  for (let w = 1; w <= weeks; w++)
    for (const s of src) {
      const date = addDays(s.date, 7 * w);
      const mem = withMembers ? enrolled.filter((b) => b.sessionId === s.id) : [];
      if ((await findConflicts(tx, { ...s, date }, { memberIds: mem.map((m) => m.memberId) })).length) { skipped++; continue; }
      const { id: _i, createdAt: _c, seriesId: _s, ...rest } = s;
      const [n] = await tx.insert(sessions).values({ ...rest, date, seriesId: null }).returning();
      if (mem.length) await tx.insert(bookings).values(mem.map((b) => ({ sessionId: n.id, memberId: b.memberId, status: b.status === "waitlist" ? ("waitlist" as const) : ("booked" as const) })));
      created++;
    }
  return { created, skipped };
}

export async function book(tx: Tx, sessionId: number, memberId: number, force = false): Promise<BookingStatus> {
  const [s] = await tx.select().from(sessions).where(eq(sessions.id, sessionId)).for("update");
  if (!s) throw new UserError("Cette séance n'existe plus.");
  const all = await tx.select().from(bookings).where(eq(bookings.sessionId, sessionId));
  const mine = all.find((b) => b.memberId === memberId);
  if (mine && mine.status !== "cancelled") throw new UserError("Cet adhérent est déjà inscrit à la séance.");
  if (!force) {
    const c = (await findConflicts(tx, { ...s, coachId: null, spaceId: null }, { ignore: [s.id], memberIds: [memberId] }));
    if (c.length) throw new UserError(c[0].message, { conflicts: c });
  }
  const status = all.filter((b) => HOLDING.includes(b.status)).length < s.capacity ? "booked" : "waitlist";
  if (mine) await tx.delete(bookings).where(eq(bookings.id, mine.id));
  await tx.insert(bookings).values({ sessionId, memberId, status });
  return status;
}

export async function promoteWaitlist(tx: Tx, sessionId: number) {
  const [s] = await tx.select().from(sessions).where(eq(sessions.id, sessionId)).for("update");
  if (!s) return [];
  const all = await tx.select().from(bookings).where(eq(bookings.sessionId, sessionId)).orderBy(asc(bookings.id));
  const free = s.capacity - all.filter((b) => HOLDING.includes(b.status)).length;
  const up = all.filter((b) => b.status === "waitlist").slice(0, Math.max(0, free));
  if (up.length) await tx.update(bookings).set({ status: "booked" }).where(inArray(bookings.id, up.map((b) => b.id)));
  return up;
}

export async function unbook(tx: Tx, bookingId: number) {
  const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!b) throw new UserError("Cette inscription n'existe plus.");
  await tx.delete(sessionLedger).where(eq(sessionLedger.bookingId, b.id));
  await tx.delete(bookings).where(eq(bookings.id, b.id));
  return promoteWaitlist(tx, b.sessionId);
}

/** Pack à débiter : même service, compatible groupe/privé, valide à la date, non gelé, avec du solde ; le plus proche de l'échéance d'abord. */
export function pickSub(subs: SubView[], kind: Kind, date: string) {
  const service = kindToService(kind);
  return subs
    .filter((s) => s.service === service && !s.cancelled && s.startDate <= date && s.endDate >= date
      && (service !== "coaching" || s.coachingType === "any" || s.coachingType === kind)
      && (s.remaining === null || s.remaining > 0)
      && !s.freezes.some((f) => f.startDate <= date && f.endDate >= date))
    .sort((a, b) => a.endDate.localeCompare(b.endDate) || a.id - b.id)[0] ?? null;
}

/** Pointage idempotent : le registre est recalculé à chaque changement de statut. */
export async function setAttendance(tx: Tx, bookingId: number, status: "booked" | "present" | "excused" | "unexcused", ctx: { today: string; userId: number | null }) {
  const [row] = await tx.select({ b: bookings, s: sessions }).from(bookings).innerJoin(sessions, eq(sessions.id, bookings.sessionId)).where(eq(bookings.id, bookingId));
  if (!row) throw new UserError("Cette inscription n'existe plus.");
  const { b, s } = row;
  if (status !== "booked" && s.date > ctx.today) throw new UserError("Le pointage ouvre le jour de la séance.");
  if (b.status === "waitlist") throw new UserError("Cet adhérent est en liste d'attente.");
  // Sérialise les débits d'un même adhérent
  await tx.select({ id: members.id }).from(members).where(eq(members.id, b.memberId)).for("update");
  const [prev] = await tx.select().from(sessionLedger).where(eq(sessionLedger.bookingId, b.id));
  if (prev) await tx.delete(sessionLedger).where(eq(sessionLedger.id, prev.id));
  await tx.update(bookings).set({ status, checkedAt: status === "booked" ? null : new Date(), checkedBy: status === "booked" ? null : ctx.userId }).where(eq(bookings.id, b.id));
  if (status !== "present" && status !== "unexcused") return { charged: false, covered: true };
  const subs = await loadSubs(tx, ctx.today, [b.memberId]);
  const sub = (prev && subs.find((x) => x.id === prev.subscriptionId)) || pickSub(subs, s.kind, s.date);
  if (!sub) return { charged: false, covered: false };
  if (status === "unexcused" && !sub.countUnexcused) return { charged: false, covered: true };
  await tx.insert(sessionLedger).values({ subscriptionId: sub.id, bookingId: b.id, quantity: 1, usedOn: s.date, createdBy: ctx.userId, label: status === "unexcused" ? "Absence non excusée" : "Séance validée" });
  return { charged: true, covered: true, remaining: sub.remaining === null ? null : sub.remaining - 1 };
}

export type PlanningBooking = { id: number; memberId: number; name: string; phone: string; photo: number | null; categoryId: number; status: BookingStatus; note: string; covered: boolean; remaining: number | null; alert: string };
export type PlanningSession = SessionRow & { coachName: string | null; spaceName: string | null; bookings: PlanningBooking[] };

export async function loadPlanning(tx: Tx, from: string, to: string, today: string, coachId?: number): Promise<PlanningSession[]> {
  const rows = await tx.select({ s: sessions, coach: users.name, space: spaces.name }).from(sessions)
    .leftJoin(users, eq(users.id, sessions.coachId)).leftJoin(spaces, eq(spaces.id, sessions.spaceId))
    .where(and(gte(sessions.date, from), lte(sessions.date, to), coachId ? eq(sessions.coachId, coachId) : undefined))
    .orderBy(sessions.date, sessions.startMin, sessions.id);
  if (!rows.length) return [];
  const bk = await tx.select({ b: bookings, m: members, sub: sessionLedger.subscriptionId }).from(bookings).innerJoin(members, eq(members.id, bookings.memberId))
    .leftJoin(sessionLedger, eq(sessionLedger.bookingId, bookings.id))
    .where(and(inArray(bookings.sessionId, rows.map((r) => r.s.id)), ne(bookings.status, "cancelled"))).orderBy(bookings.id);
  const subs = Map.groupBy(await loadSubs(tx, today, [...new Set(bk.map((b) => b.m.id))]), (s) => s.memberId);
  const by = Map.groupBy(bk, (b) => b.b.sessionId);
  return rows.map(({ s, coach, space }) => ({
    ...s, coachName: coach, spaceName: space,
    bookings: (by.get(s.id) ?? []).map(({ b, m, sub: subId }) => {
      const own = subs.get(m.id) ?? [];
      const sub = own.find((x) => x.id === subId) ?? pickSub(own, s.kind, s.date);
      return { id: b.id, memberId: m.id, name: fullName(m), phone: m.phone, photo: m.photoFileId, categoryId: m.categoryId, status: b.status, note: b.note, covered: !!sub, remaining: sub?.remaining ?? null, alert: m.medicalNotes };
    }),
  }));
}

