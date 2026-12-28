import { and, eq, gt, gte, isNull, lte, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { expenseCategories, expenses, financings, investments, invoices, loanInstallments, members, payments, plans, recurringExpenses, subscriptions, suppliers } from "@/db/schema";
import { addDays, addMonths, diffDays, endOfMonth, startOfMonth, startOfWeek } from "@/lib/dates";
import type { Activity } from "@/lib/domain";
import { planEnd } from "./subscriptions";

/** Échéancier à mensualité constante. Le dernier mois absorbe l'arrondi. */
export function amortize(amount: number, annualRate: number, months: number, firstDue: string) {
  const r = annualRate / 1200;
  const pay = r ? (amount * r) / (1 - (1 + r) ** -months) : amount / months;
  let left = amount;
  return Array.from({ length: months }, (_, i) => {
    const interest = Math.round(left * r);
    const principal = i === months - 1 ? left : Math.round(pay - interest);
    left -= principal;
    return { dueDate: addMonths(firstDue, i), principal, interest };
  });
}

export const recurringDate = (month: string, day: number) => {
  const end = endOfMonth(month);
  const d = `${month.slice(0, 8)}${String(day).padStart(2, "0")}`;
  return d > end ? end : d;
};
type Rec = Pick<typeof recurringExpenses.$inferSelect, "startDate" | "endDate" | "dayOfMonth">;
export function recurringDates(r: Rec, after: string, until: string) {
  const out: string[] = [];
  for (let m = startOfMonth(after > r.startDate ? after : r.startDate); m <= until; m = addMonths(m, 1)) {
    const d = recurringDate(m, r.dayOfMonth);
    if (d > after && d >= r.startDate && d <= until && (!r.endDate || d <= r.endDate)) out.push(d);
  }
  return out;
}

/** Crée les dépenses récurrentes dues jusqu'à la fin du mois en cours, une seule fois chacune. */
export async function generateRecurring(tx: Tx, today: string) {
  const until = endOfMonth(today);
  const recs = await tx.select().from(recurringExpenses).where(eq(recurringExpenses.active, true));
  for (const r of recs) {
    const after = r.generatedThrough ?? addDays(r.startDate, -1);
    if (after >= until) continue;
    const dates = recurringDates(r, after, until);
    if (dates.length)
      await tx.insert(expenses).values(dates.map((d) => ({ label: r.label, categoryId: r.categoryId, supplierId: r.supplierId, recurringId: r.id, date: d, dueDate: d, amount: r.amount, demo: r.demo }))).onConflictDoNothing();
    await tx.update(recurringExpenses).set({ generatedThrough: until }).where(eq(recurringExpenses.id, r.id));
  }
}

const total = (c: unknown) => sql<number>`coalesce(sum(${c}),0)::float8`;

/** Trésorerie = tout ce qui est réellement entré moins tout ce qui est réellement sorti, à la date donnée. */
export async function treasury(tx: Tx, at: string) {
  const one = async (q: Promise<{ v: number }[]>) => (await q)[0].v;
  const receipts = await one(tx.select({ v: total(payments.amount) }).from(payments).where(lte(payments.date, at)));
  const funding = await one(tx.select({ v: total(financings.amount) }).from(financings).where(lte(financings.receivedOn, at)));
  const spent = await one(tx.select({ v: total(expenses.amount) }).from(expenses).where(lte(expenses.paidOn, at)));
  const loans = await one(tx.select({ v: total(sql`${loanInstallments.principal} + ${loanInstallments.interest}`) }).from(loanInstallments).where(lte(loanInstallments.paidOn, at)));
  const capex = await one(tx.select({ v: total(investments.amount) }).from(investments).where(lte(investments.paidOn, at)));
  return receipts + funding - spent - loans - capex;
}

export async function loadInvoices(tx: Tx, where?: { from?: string; to?: string; memberId?: number; id?: number }) {
  const rows = await tx.select({ i: invoices, categoryId: members.categoryId, phone: members.phone, email: members.email }).from(invoices).leftJoin(members, eq(members.id, invoices.memberId))
    .where(and(where?.from ? gte(invoices.date, where.from) : undefined, where?.to ? lte(invoices.date, where.to) : undefined, where?.memberId ? eq(invoices.memberId, where.memberId) : undefined, where?.id ? eq(invoices.id, where.id) : undefined))
    .orderBy(sql`${invoices.date} desc`, sql`${invoices.id} desc`);
  const pays = Map.groupBy(await tx.select().from(payments).orderBy(payments.date, payments.id), (p) => p.invoiceId);
  return rows.map(({ i, categoryId, phone, email }) => {
    const ps = pays.get(i.id) ?? [];
    const paid = ps.reduce((s, p) => s + p.amount, 0);
    return { ...i, activity: i.activity as Activity, categoryId, phone: phone ?? "", email: email ?? "", payments: ps, paid, rest: i.cancelled ? 0 : i.amount - paid };
  });
}
export type InvoiceRow = Awaited<ReturnType<typeof loadInvoices>>[number];

export async function loadExpenses(tx: Tx, from?: string, to?: string) {
  const rows = await tx.select({ e: expenses, category: expenseCategories.name, supplier: suppliers.name }).from(expenses)
    .innerJoin(expenseCategories, eq(expenseCategories.id, expenses.categoryId)).leftJoin(suppliers, eq(suppliers.id, expenses.supplierId))
    .where(and(from ? gte(expenses.date, from) : undefined, to ? lte(expenses.date, to) : undefined)).orderBy(sql`${expenses.date} desc`, sql`${expenses.id} desc`);
  return rows.map((r) => ({ ...r.e, category: r.category, supplier: r.supplier }));
}
export type ExpenseRow = Awaited<ReturnType<typeof loadExpenses>>[number];

export type Bucket = { key: string; label: string; from: string; to: string };
export function buckets(from: string, to: string): Bucket[] {
  const days = diffDays(from, to) + 1;
  const out: Bucket[] = [];
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
  if (days <= 31) for (let d = from; d <= to; d = addDays(d, 1)) out.push({ key: d, label: f(d, days <= 7 ? { weekday: "short", day: "numeric" } : { day: "numeric", month: "short" }), from: d, to: d });
  else if (days <= 100) for (let d = startOfWeek(from); d <= to; d = addDays(d, 7)) out.push({ key: d, label: f(d < from ? from : d, { day: "numeric", month: "short" }), from: d < from ? from : d, to: addDays(d, 6) > to ? to : addDays(d, 6) });
  else for (let d = startOfMonth(from); d <= to; d = addMonths(d, 1)) out.push({ key: d, label: f(d, { month: "short", year: "2-digit" }), from: d < from ? from : d, to: endOfMonth(d) > to ? to : endOfMonth(d) });
  return out;
}

export async function financeSummary(tx: Tx, from: string, to: string, today: string) {
  const pays = await tx.select({ date: payments.date, amount: payments.amount, method: payments.method, activity: invoices.activity, categoryId: members.categoryId }).from(payments)
    .innerJoin(invoices, eq(invoices.id, payments.invoiceId)).leftJoin(members, eq(members.id, invoices.memberId)).where(and(gte(payments.date, from), lte(payments.date, to)));
  const inv = await tx.select({ v: total(invoices.amount) }).from(invoices).where(and(eq(invoices.cancelled, false), gte(invoices.date, from), lte(invoices.date, to)));
  const exp = await loadExpenses(tx, from, to);
  const interest = await tx.select({ v: total(loanInstallments.interest) }).from(loanInstallments).where(and(gte(loanInstallments.dueDate, from), lte(loanInstallments.dueDate, to)));
  const all = await loadInvoices(tx);
  const sum = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);
  const group = <T,>(l: T[], k: (x: T) => string, f: (x: T) => number) => {
    const m = new Map<string, number>();
    for (const x of l) m.set(k(x), (m.get(k(x)) ?? 0) + f(x));
    return [...m].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
  };
  const collected = sum(pays, (p) => p.amount), invoiced = inv[0].v, spent = sum(exp, (e) => e.amount);
  return {
    collected, invoiced, spent, interest: interest[0].v, net: invoiced - spent - interest[0].v,
    treasury: await treasury(tx, to < today ? to : today),
    receivables: sum(all, (i) => i.rest), overdue: sum(all.filter((i) => i.dueDate <= today), (i) => i.rest),
    unpaidExpenses: sum(exp.filter((e) => !e.paidOn), (e) => e.amount),
    byActivity: group(pays, (p) => p.activity, (p) => p.amount),
    byCategory: group(pays, (p) => String(p.categoryId ?? 0), (p) => p.amount),
    byMethod: group(pays, (p) => p.method, (p) => p.amount),
    byExpense: group(exp, (e) => e.category, (e) => e.amount),
    series: buckets(from, to).map((b) => ({
      label: b.label,
      income: sum(pays.filter((p) => p.date >= b.from && p.date <= b.to), (p) => p.amount),
      expense: sum(exp.filter((e) => e.date >= b.from && e.date <= b.to), (e) => e.amount),
    })),
  };
}
export type FinanceSummary = Awaited<ReturnType<typeof financeSummary>>;

export type ForecastEvent = { date: string; label: string; amount: number; type: "receivable" | "renewal" | "expense" | "recurring" | "loan" | "investment" };
export async function forecast(tx: Tx, today: string, renewalRate: number, horizon = 90) {
  const end = addDays(today, horizon);
  const events: ForecastEvent[] = [];
  const open = (await loadInvoices(tx)).filter((i) => i.rest > 0);
  for (const i of open) if (i.dueDate > today && i.dueDate <= end) events.push({ date: i.dueDate, label: `Solde ${i.clientName}`, amount: i.rest, type: "receivable" });
  const overdue = open.filter((i) => i.dueDate <= today).reduce((s, i) => s + i.rest, 0);

  // Renouvellements : chaque pack payant arrivant à terme et non encore renouvelé, pondéré par le taux de renouvellement
  const subs = await tx.select({ s: subscriptions, p: plans, m: members }).from(subscriptions).innerJoin(plans, eq(plans.id, subscriptions.planId)).innerJoin(members, eq(members.id, subscriptions.memberId))
    .where(and(eq(subscriptions.cancelled, false), eq(members.archived, false), gt(subscriptions.price, 0), gte(subscriptions.endDate, today)));
  for (const { s, p, m } of subs) {
    if (subs.some((o) => o.s.memberId === s.memberId && o.s.service === s.service && o.s.endDate > s.endDate)) continue;
    let at = addDays(s.endDate, 1), w = renewalRate / 100;
    for (let k = 0; at <= end && k < 12; k++) {
      events.push({ date: at, label: `Renouvellement ${m.firstName} ${m.lastName} (${p.name})`, amount: Math.round(s.price * w), type: "renewal" });
      const next = addDays(planEnd(at, p), 1);
      if (next <= at) break;
      at = next; w *= renewalRate / 100;
    }
  }
  for (const e of await tx.select().from(expenses).where(isNull(expenses.paidOn))) if (e.dueDate <= end) events.push({ date: e.dueDate < today ? today : e.dueDate, label: e.label, amount: -e.amount, type: "expense" });
  for (const r of await tx.select().from(recurringExpenses).where(eq(recurringExpenses.active, true)))
    for (const d of recurringDates(r, r.generatedThrough && r.generatedThrough > today ? r.generatedThrough : today, end)) events.push({ date: d, label: r.label, amount: -r.amount, type: "recurring" });
  for (const l of await tx.select({ l: loanInstallments, f: financings.label }).from(loanInstallments).innerJoin(financings, eq(financings.id, loanInstallments.financingId)).where(isNull(loanInstallments.paidOn)))
    if (l.l.dueDate <= end) events.push({ date: l.l.dueDate < today ? today : l.l.dueDate, label: `Échéance ${l.f}`, amount: -(l.l.principal + l.l.interest), type: "loan" });
  for (const i of await tx.select().from(investments).where(isNull(investments.paidOn))) if (i.date <= end) events.push({ date: i.date < today ? today : i.date, label: i.label, amount: -i.amount, type: "investment" });
  events.sort((a, b) => a.date.localeCompare(b.date));

  const now = await treasury(tx, today);
  const at = (d: string) => now + events.filter((e) => e.date <= d).reduce((s, e) => s + e.amount, 0);
  const points: { date: string; actual: number | null; planned: number | null }[] = [];
  for (let d = -84; d < 0; d += 7) points.push({ date: addDays(today, d), actual: await treasury(tx, addDays(today, d)), planned: null });
  points.push({ date: today, actual: now, planned: now });
  for (let d = 7; d <= horizon; d += 7) points.push({ date: addDays(today, d), actual: null, planned: at(addDays(today, d)) });
  if (points.at(-1)!.date !== end) points.push({ date: end, actual: null, planned: at(end) });
  return {
    now, overdue, events, points,
    horizons: [30, 60, 90].map((n) => {
      const l = events.filter((e) => e.date <= addDays(today, n));
      return { days: n, in: l.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0), out: l.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0), balance: at(addDays(today, n)) };
    }),
  };
}
export type Forecast = Awaited<ReturnType<typeof forecast>>;
