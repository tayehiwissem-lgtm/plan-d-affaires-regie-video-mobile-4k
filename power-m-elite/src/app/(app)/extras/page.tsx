import { and, eq, gte, sql } from "drizzle-orm";
import { invoices, payments } from "@/db/schema";
import { addDays, startOfMonth } from "@/lib/dates";
import { pageCtx } from "@/server/auth";
import { loadMembers } from "@/server/members";
import { loadPlanning } from "@/server/planning";
import { ExtrasScreen } from "@/screens/extras";

export const metadata = { title: "Extras" };
export default async function Page({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { user, db, cfg, today } = await pageCtx(["admin", "practitioner"]);
  const q = (await searchParams).service, admin = user.role === "admin";
  const service = !admin ? user.specialty ?? "kine" : q === "kine" || q === "ice" ? q : "nutrition";
  const [inc] = admin ? await db.select({ v: sql<number>`coalesce(sum(${payments.amount}),0)::float8` }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(and(eq(invoices.activity, service), gte(payments.date, startOfMonth(today)))) : [];
  const sessions = (await loadPlanning(db, today, addDays(today, 13), today, admin ? undefined : user.id)).filter((s) => s.kind === service);
  return <ExtrasScreen key={service} service={service} members={await loadMembers(db, user, cfg, today)} sessions={sessions} income={inc?.v ?? null} />;
}
