import { and, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { bookings, invoices, members, payments, sessions, subscriptions } from "@/db/schema";
import { fullName, type MemberStatus, type PayStatus, type Service } from "@/lib/domain";
import type { SessionUser } from "./auth";
import type { Settings } from "./settings";
import { currentSub, loadSubs, type SubView } from "./subscriptions";

export type SubLite = Pick<SubView, "id" | "planId" | "name" | "service" | "state" | "startDate" | "endDate" | "sessionsTotal" | "used" | "remaining" | "daysLeft" | "parentId">;
export type MemberRow = {
  id: number; firstName: string; lastName: string; name: string; phone: string; email: string; photo: number | null;
  categoryId: number; coachingType: "group" | "private" | "mixed"; timePrefs: string[]; dayPrefs: number[]; medical: boolean;
  joinedOn: string; suspended: boolean; status: MemberStatus; pack: SubLite | null; options: Service[]; extras: SubLite[];
  lastPresence: string | null; alerts: { tone: "warn" | "bad"; text: string }[];
  /** Absents pour les profils sans accès financier */
  balance: number | null; payStatus: PayStatus | null; nextDue: string | null;
};

const lite = (s: SubView): SubLite => ({ id: s.id, planId: s.planId, name: s.name, service: s.service, state: s.state, startDate: s.startDate, endDate: s.endDate, sessionsTotal: s.sessionsTotal, used: s.used, remaining: s.remaining, daysLeft: s.daysLeft, parentId: s.parentId });

/** Adhérents qu'un praticien peut consulter : option de sa spécialité ou séance avec lui. */
export async function visibleMemberIds(tx: Tx, user: SessionUser): Promise<number[] | null> {
  if (user.role === "admin" || user.role === "coach") return null;
  if (user.role === "member") return user.memberId ? [user.memberId] : [];
  const a = user.specialty ? await tx.selectDistinct({ id: subscriptions.memberId }).from(subscriptions).where(and(eq(subscriptions.service, user.specialty), eq(subscriptions.cancelled, false))) : [];
  const b = await tx.selectDistinct({ id: bookings.memberId }).from(bookings).innerJoin(sessions, eq(sessions.id, bookings.sessionId)).where(eq(sessions.coachId, user.id));
  return [...new Set([...a, ...b].map((x) => x.id))];
}

export async function balances(tx: Tx, today: string) {
  const rows = await tx.select({
    id: invoices.id, memberId: invoices.memberId, amount: invoices.amount, due: invoices.dueDate,
    paid: sql<number>`coalesce(sum(${payments.amount}),0)::float8`,
  }).from(invoices).leftJoin(payments, eq(payments.invoiceId, invoices.id)).where(eq(invoices.cancelled, false)).groupBy(invoices.id);
  const map = new Map<number, { balance: number; overdue: number; nextDue: string | null; count: number }>();
  for (const r of rows) {
    if (!r.memberId) continue;
    const e = map.get(r.memberId) ?? { balance: 0, overdue: 0, nextDue: null, count: 0 };
    const rest = r.amount - r.paid;
    e.count++;
    if (rest > 0) {
      e.balance += rest;
      if (r.due <= today) e.overdue += rest;
      if (!e.nextDue || r.due < e.nextDue) e.nextDue = r.due;
    }
    map.set(r.memberId, e);
  }
  return map;
}

export async function loadMembers(tx: Tx, user: SessionUser, cfg: Settings, today: string, only?: number[]): Promise<MemberRow[]> {
  const visible = await visibleMemberIds(tx, user);
  const ids = only ? (visible ? only.filter((i) => visible.includes(i)) : only) : visible;
  if (ids && !ids.length) return [];
  const rows = await tx.select().from(members).where(and(only ? undefined : eq(members.archived, false), ids ? inArray(members.id, ids) : undefined)).orderBy(members.lastName, members.firstName);
  const subs = Map.groupBy(await loadSubs(tx, today, ids ?? undefined), (s) => s.memberId);
  const last = new Map((await tx.select({ id: bookings.memberId, d: sql<string>`max(${sessions.date})::text` }).from(bookings).innerJoin(sessions, eq(sessions.id, bookings.sessionId)).where(eq(bookings.status, "present")).groupBy(bookings.memberId)).map((r) => [r.id, r.d]));
  const money = user.role === "admin" || user.role === "member";
  const bal = money ? await balances(tx, today) : null;

  return rows.map((m) => {
    const own = subs.get(m.id) ?? [];
    const cur = currentSub(own, "coaching");
    const renewed = cur ? own.some((s) => s.service === "coaching" && s.state === "upcoming" && s.id !== cur.id) : false;
    const extras = (["nutrition", "kine", "ice"] as const).map((k) => currentSub(own, k)).filter((s): s is SubView => !!s);
    const live = (s: SubView | null) => !!s && (s.state === "active" || s.state === "frozen" || s.state === "exhausted");
    const b = bal?.get(m.id);
    const alerts: MemberRow["alerts"] = [];
    let expiring = false;
    if (cur && cur.state === "active" && !renewed) {
      if (cur.daysLeft <= cfg.alertDays) {
        expiring = true;
        alerts.push({ tone: cur.daysLeft <= cfg.urgentDays ? "bad" : "warn", text: cur.daysLeft === 0 ? "Expire aujourd'hui" : `Expire dans ${cur.daysLeft} j` });
      }
      if (cur.remaining !== null && cur.remaining <= cfg.lowSessions) {
        expiring = true;
        alerts.push({ tone: "warn", text: `${cur.remaining} séance${cur.remaining > 1 ? "s" : ""} restante${cur.remaining > 1 ? "s" : ""}` });
      }
    }
    if (cur?.state === "exhausted" && !renewed) alerts.push({ tone: "bad", text: "Séances épuisées" });
    if (b && b.overdue > 0) alerts.push({ tone: "bad", text: "Impayé" });
    const status: MemberStatus = m.suspended || cur?.state === "frozen" ? "suspended"
      : b && b.overdue > 0 ? "unpaid"
      : !live(cur) && !(cur?.state === "upcoming") && !extras.some(live) ? "expired"
      : expiring || cur?.state === "exhausted" ? "expiring" : "active";
    return {
      id: m.id, firstName: m.firstName, lastName: m.lastName, name: fullName(m), phone: m.phone, email: m.email, photo: m.photoFileId,
      categoryId: m.categoryId, coachingType: m.coachingType, timePrefs: m.timePrefs, dayPrefs: m.dayPrefs, medical: !!m.medicalNotes, joinedOn: m.joinedOn, suspended: m.suspended,
      status, pack: cur ? lite(cur) : null, options: extras.filter(live).map((s) => s.service), extras: extras.map(lite), lastPresence: last.get(m.id) ?? null, alerts,
      balance: bal ? b?.balance ?? 0 : null, nextDue: b?.nextDue ?? null,
      payStatus: bal ? (!b ? "none" : b.overdue > 0 ? "overdue" : b.balance > 0 ? "partial" : "paid") : null,
    };
  });
}
