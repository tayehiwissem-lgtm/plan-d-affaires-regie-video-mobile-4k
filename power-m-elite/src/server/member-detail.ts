import { and, eq, inArray, ne, or, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db";
import * as t from "@/db/schema";
import type { SessionUser } from "./auth";
import { loadInvoices } from "./finance";
import { loadMembers } from "./members";
import type { Settings } from "./settings";
import { loadSubs } from "./subscriptions";

/** Fiche complète, expurgée selon le profil : finances et notes privées réservées à la direction. */
export async function loadMemberDetail(db: DB, user: SessionUser, cfg: Settings, today: string, id: number) {
  const [row] = await loadMembers(db, user, cfg, today, [id]);
  if (!row) return null;
  const [m] = await db.select().from(t.members).where(eq(t.members.id, id));
  const admin = user.role === "admin", me = user.role === "member", spec = user.role === "practitioner" ? user.specialty : null;
  let subs = await loadSubs(db, today, [id]);
  if (spec) subs = subs.filter((s) => s.service === spec);
  const money = admin || me;
  const history = subs.length ? await db.select({ l: t.sessionLedger, by: t.users.name }).from(t.sessionLedger).leftJoin(t.users, eq(t.users.id, t.sessionLedger.createdBy)).where(inArray(t.sessionLedger.subscriptionId, subs.map((s) => s.id))).orderBy(sql`${t.sessionLedger.usedOn} desc`, sql`${t.sessionLedger.id} desc`).limit(400) : [];
  const attendance = await db.select({ id: t.bookings.id, status: t.bookings.status, date: t.sessions.date, startMin: t.sessions.startMin, duration: t.sessions.duration, kind: t.sessions.kind, title: t.sessions.title, coach: t.users.name, space: t.spaces.name }).from(t.bookings)
    .innerJoin(t.sessions, eq(t.sessions.id, t.bookings.sessionId)).leftJoin(t.users, eq(t.users.id, t.sessions.coachId)).leftJoin(t.spaces, eq(t.spaces.id, t.sessions.spaceId))
    .where(and(eq(t.bookings.memberId, id), ne(t.bookings.status, "cancelled"), spec ? eq(t.sessions.kind, spec) : undefined)).orderBy(sql`${t.sessions.date} desc`, sql`${t.sessions.startMin} desc`).limit(400);
  const noteKinds = admin ? (["progress", "nutrition", "kine"] as const) : me ? (["nutrition"] as const) : user.role === "coach" ? (["progress"] as const) : spec ? ([spec] as const) : [];
  const notes = noteKinds.length ? await db.select({ n: t.memberNotes, author: t.users.name, file: t.files.name }).from(t.memberNotes).leftJoin(t.users, eq(t.users.id, t.memberNotes.authorId)).leftJoin(t.files, eq(t.files.id, t.memberNotes.fileId)).where(and(eq(t.memberNotes.memberId, id), inArray(t.memberNotes.kind, [...noteKinds]))).orderBy(sql`${t.memberNotes.date} desc`, sql`${t.memberNotes.id} desc`) : [];
  const [portal] = admin ? await db.select({ email: t.users.email, active: t.users.active }).from(t.users).where(eq(t.users.memberId, id)) : [];
  return {
    row, today,
    birthDate: m.birthDate, timeNote: m.timeNote, objectives: m.objectives, medicalNotes: m.medicalNotes, nutritionGoal: m.nutritionGoal, archived: m.archived, privateNotes: admin ? m.privateNotes : null,
    subs: subs.map((s) => ({ ...s, price: money ? s.price : null })).reverse(),
    history: history.map(({ l, by }) => ({ id: l.id, subscriptionId: l.subscriptionId, quantity: l.quantity, usedOn: l.usedOn, label: l.label, at: l.createdAt.toISOString(), by })),
    attendance,
    measurements: await db.select().from(t.measurements).where(eq(t.measurements.memberId, id)).orderBy(t.measurements.date, t.measurements.id),
    kpis: user.role === "practitioner" ? [] : await db.select().from(t.kpis).where(or(eq(t.kpis.categoryId, m.categoryId), isNull(t.kpis.categoryId), sql`exists (select 1 from kpi_results r where r.kpi_id = ${t.kpis.id} and r.member_id = ${id})`)).orderBy(t.kpis.position),
    kpiResults: user.role === "practitioner" ? [] : await db.select().from(t.kpiResults).where(eq(t.kpiResults.memberId, id)).orderBy(t.kpiResults.date, t.kpiResults.id),
    goals: await db.select().from(t.goals).where(eq(t.goals.memberId, id)).orderBy(sql`${t.goals.doneOn} desc nulls first`, t.goals.targetDate),
    notes: notes.map(({ n, author, file }) => ({ id: n.id, kind: n.kind, date: n.date, title: n.title, content: n.content, recommendations: n.recommendations, fileId: n.fileId, file, author })),
    invoices: money ? await loadInvoices(db, { memberId: id }) : [],
    portal: portal ?? null,
  };
}
export type MemberDetail = NonNullable<Awaited<ReturnType<typeof loadMemberDetail>>>;
