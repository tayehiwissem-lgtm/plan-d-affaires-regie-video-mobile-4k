import { eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { expenses, financings, investments, invoices, members, recurringExpenses, sessions, settings, suppliers, users } from "@/db/schema";

export async function hasDemo(tx: Tx) {
  const [r] = await tx.select({ id: members.id }).from(members).where(eq(members.demo, true)).limit(1);
  const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.demo, true)).limit(1);
  return !!r || !!u;
}

/** Supprime toutes les lignes d'exemple. Le catalogue (catégories, offres, espaces) est conservé comme base de travail. */
export async function purgeDemo(tx: Tx) {
  const demoMembers = tx.select({ id: members.id }).from(members).where(eq(members.demo, true));
  await tx.delete(invoices).where(inArray(invoices.memberId, demoMembers));
  await tx.delete(invoices).where(eq(invoices.demo, true));
  await tx.delete(expenses).where(eq(expenses.demo, true));
  await tx.delete(recurringExpenses).where(eq(recurringExpenses.demo, true));
  await tx.delete(financings).where(eq(financings.demo, true));
  await tx.delete(investments).where(eq(investments.demo, true));
  await tx.delete(suppliers).where(eq(suppliers.demo, true));
  await tx.delete(sessions).where(eq(sessions.demo, true));
  await tx.execute(sql`delete from files where member_id in (select id from members where demo) or id in (select photo_file_id from members where demo)`);
  await tx.delete(members).where(eq(members.demo, true));
  await tx.delete(users).where(eq(users.demo, true));
  const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(invoices);
  if (!n) await tx.update(settings).set({ invoiceSeq: 0, receiptSeq: 0 });
}
