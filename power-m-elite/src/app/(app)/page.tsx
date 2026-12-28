import { and, gte, lte, sql } from "drizzle-orm";
import { expenses, payments } from "@/db/schema";
import { endOfMonth, nowMinutesIn, startOfMonth } from "@/lib/dates";
import { pageCtx } from "@/server/auth";
import { generateRecurring, loadInvoices } from "@/server/finance";
import { loadMembers } from "@/server/members";
import { loadPlanning } from "@/server/planning";
import { Dashboard } from "@/screens/dashboard";

export const metadata = { title: "Accueil" };
export default async function Home() {
  const { user, db, cfg, today } = await pageCtx(["admin", "coach"]);
  const admin = user.role === "admin", from = startOfMonth(today), to = endOfMonth(today);
  let finance = null;
  if (admin) {
    await generateRecurring(db, today);
    const [inc] = await db.select({ v: sql<number>`coalesce(sum(${payments.amount}),0)::float8` }).from(payments).where(and(gte(payments.date, from), lte(payments.date, to)));
    const [exp] = await db.select({ v: sql<number>`coalesce(sum(${expenses.amount}),0)::float8` }).from(expenses).where(and(gte(expenses.date, from), lte(expenses.date, today)));
    const open = (await loadInvoices(db)).filter((i) => i.rest > 0);
    finance = { income: inc.v, expense: exp.v, receivables: open.reduce((s, i) => s + i.rest, 0), overdue: open.filter((i) => i.dueDate <= today).reduce((s, i) => s + i.rest, 0) };
  }
  return <Dashboard data={{ sessions: await loadPlanning(db, today, today, today, admin ? undefined : user.id), members: await loadMembers(db, user, cfg, today), now: nowMinutesIn(cfg.timezone), finance }} />;
}
