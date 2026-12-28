import { asc, desc } from "drizzle-orm";
import { financings, investments, loanInstallments, recurringExpenses, suppliers } from "@/db/schema";
import { resolvePeriod } from "@/lib/period";
import { pageCtx } from "@/server/auth";
import { financeSummary, forecast, generateRecurring, loadExpenses, loadInvoices, treasury } from "@/server/finance";
import { FinancesScreen, type FinanceData } from "@/screens/finances";

export const metadata = { title: "Finances" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { db, cfg, today } = await pageCtx(["admin"]);
  const q = await searchParams, p = resolvePeriod(q.periode, q.date, q.au, today);
  await db.transaction((tx) => generateRecurring(tx, today));
  let data: FinanceData;
  if (q.onglet === "recettes") {
    const open = q.etat === "ouvert";
    const invoices = await loadInvoices(db, open ? undefined : { from: p.from, to: p.to });
    data = { tab: "recettes", open, invoices: open ? invoices.filter((i) => i.rest > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) : invoices };
  } else if (q.onglet === "depenses") {
    data = { tab: "depenses", expenses: await loadExpenses(db, p.from, p.to), recurring: await db.select().from(recurringExpenses).orderBy(recurringExpenses.dayOfMonth), suppliers: await db.select().from(suppliers).orderBy(suppliers.name) };
  } else if (q.onglet === "financement") {
    data = { tab: "financement", financings: await db.select().from(financings).orderBy(desc(financings.receivedOn)), installments: await db.select().from(loanInstallments).orderBy(asc(loanInstallments.dueDate)), investments: await db.select().from(investments).orderBy(desc(investments.date)), treasury: await treasury(db, today) };
  } else if (q.onglet === "previsionnel") {
    data = { tab: "previsionnel", forecast: await forecast(db, today, cfg.renewalRate), rate: cfg.renewalRate };
  } else data = { tab: "synthese", s: await financeSummary(db, p.from, p.to, today) };
  return <FinancesScreen key={data.tab} data={data} period={p} />;
}
