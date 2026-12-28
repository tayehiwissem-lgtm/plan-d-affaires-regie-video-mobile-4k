"use server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { expenses, files, financings, investments, invoices, loanInstallments, members, payments, recurringExpenses, suppliers } from "@/db/schema";
import { action } from "@/server/action";
import { UserError } from "@/server/errors";
import { amortize, generateRecurring } from "@/server/finance";
import { addMonths } from "@/lib/dates";
import { readReceipt } from "@/server/ocr";
import * as S from "@/server/schemas";
import { nextNumber } from "@/server/settings";
import { addPayment, shareToken } from "@/server/subscriptions";
import { fullName } from "@/lib/domain";

const A = ["admin"] as const;
const byId = z.object({ id: S.id });
const pos = (l: string) => S.money(l).refine((v) => v > 0, `${l} : supérieur à zéro.`);

export const pay = action([...A], z.object({ invoiceId: S.id, amount: pos("Montant"), method: S.req("Mode de paiement", 60), reference: S.text(120), date: S.date }), async (v, { tx, user, today }) => {
  if (v.date > today) throw new UserError("La date du versement est dans le futur.");
  const p = await addPayment(tx, v, user.id);
  return { id: p.id };
});
export const deletePayment = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(payments).where(eq(payments.id, id)); });
export const saveIncome = action([...A], z.object({
  memberId: S.idOpt, clientName: S.text(120), activity: z.enum(["group", "private", "nutrition", "kine", "ice", "other"]), label: S.req("Libellé"), date: S.date, dueDate: S.dateOpt,
  amount: pos("Montant"), paid: S.money("Versement"), method: S.text(60), reference: S.text(120),
}), async ({ paid, method, reference, dueDate, ...v }, { tx, user, today }) => {
  if (v.date > today) throw new UserError("La date de la recette est dans le futur.");
  if (paid > v.amount) throw new UserError("Le versement dépasse le montant.");
  if (v.memberId) {
    const [m] = await tx.select().from(members).where(eq(members.id, v.memberId));
    if (!m) throw new UserError("Adhérent introuvable.");
    v.clientName = fullName(m);
  }
  const [inv] = await tx.insert(invoices).values({ ...v, dueDate: dueDate && dueDate > v.date ? dueDate : v.date, number: await nextNumber(tx, "invoice", v.date), shareToken: shareToken() }).returning();
  if (paid > 0) await addPayment(tx, { invoiceId: inv.id, amount: paid, method, reference, date: v.date }, user.id);
  return { invoiceId: inv.id };
});
export const cancelInvoice = action([...A], byId, async ({ id }, { tx }) => {
  const r = await tx.update(invoices).set({ cancelled: true }).where(sql`${invoices.id} = ${id} and not exists (select 1 from payments p where p.invoice_id = ${invoices.id})`).returning({ id: invoices.id });
  if (!r.length) throw new UserError("Supprimez d'abord les versements de cette facture.");
});
export const setDueDate = action([...A], z.object({ id: S.id, dueDate: S.date }), async ({ id, dueDate }, { tx }) => { await tx.update(invoices).set({ dueDate }).where(eq(invoices.id, id)); });

const expenseSchema = z.object({
  id: S.id.optional(), label: S.req("Libellé"), categoryId: S.id, supplierId: S.idOpt, supplierName: S.text(120), date: S.date, dueDate: S.dateOpt, amount: pos("Montant"),
  paidOn: S.dateOpt, method: S.text(60), fileId: S.idOpt, notes: S.text(1000),
});
export const saveExpense = action([...A], expenseSchema, async ({ id, supplierName, dueDate, ...v }, { tx, today }) => {
  if (v.paidOn && v.paidOn > today) throw new UserError("La date de paiement est dans le futur.");
  if (!v.supplierId && supplierName) {
    const [s] = await tx.select().from(suppliers).where(sql`lower(${suppliers.name}) = lower(${supplierName})`);
    v.supplierId = s?.id ?? (await tx.insert(suppliers).values({ name: supplierName }).returning())[0].id;
  }
  const row = { ...v, dueDate: dueDate ?? v.date };
  if (id) await tx.update(expenses).set(row).where(eq(expenses.id, id));
  else await tx.insert(expenses).values(row);
});
export const payExpense = action([...A], z.object({ id: S.id, method: S.text(60), paidOn: S.dateOpt }), async ({ id, ...v }, { tx, today }) => {
  if (v.paidOn && v.paidOn > today) throw new UserError("La date de paiement est dans le futur.");
  await tx.update(expenses).set(v).where(eq(expenses.id, id));
});
export const deleteExpense = action([...A], byId, async ({ id }, { tx }) => {
  const [e] = await tx.delete(expenses).where(eq(expenses.id, id)).returning();
  if (e?.fileId) await tx.delete(files).where(eq(files.id, e.fileId));
});
export const saveRecurring = action([...A], z.object({ id: S.id.optional(), label: S.req("Libellé"), categoryId: S.id, supplierId: S.idOpt, amount: pos("Montant"), dayOfMonth: S.int("Jour du mois", 1, 31), startDate: S.date, endDate: S.dateOpt, active: z.boolean() }), async ({ id, ...v }, { tx, today }) => {
  if (id) await tx.update(recurringExpenses).set(v).where(eq(recurringExpenses.id, id));
  else await tx.insert(recurringExpenses).values(v);
  await generateRecurring(tx, today);
});
export const deleteRecurring = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(recurringExpenses).where(eq(recurringExpenses.id, id)); });
export const saveSupplier = action([...A], z.object({ id: S.id.optional(), name: S.req("Nom"), phone: S.text(40), email: S.emailOpt, notes: S.text(500) }), async ({ id, ...v }, { tx }) => {
  if (id) await tx.update(suppliers).set(v).where(eq(suppliers.id, id));
  else await tx.insert(suppliers).values(v);
});
export const deleteSupplier = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(suppliers).where(eq(suppliers.id, id)); });

export const saveFinancing = action([...A], z.object({
  id: S.id.optional(), kind: z.enum(["capital", "contribution", "grant", "loan"]), label: S.req("Libellé"), source: S.text(120), amount: pos("Montant"), receivedOn: S.date,
  annualRate: S.num("Taux annuel", 0, 100), termMonths: S.int("Durée", 0, 480), firstDue: S.dateOpt, notes: S.text(1000),
}), async ({ id, firstDue, ...v }, { tx }) => {
  if (v.kind === "loan" && v.termMonths < 1) throw new UserError("Indiquez la durée du prêt en mois.");
  if (v.kind !== "loan") { v.annualRate = 0; v.termMonths = 0; }
  let fid = id;
  if (id) {
    const [old] = await tx.select().from(financings).where(eq(financings.id, id));
    if (!old) throw new UserError("Financement introuvable.");
    const changed = old.amount !== v.amount || old.annualRate !== v.annualRate || old.termMonths !== v.termMonths || old.kind !== v.kind || !!firstDue;
    if (changed) {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(loanInstallments).where(sql`${loanInstallments.financingId} = ${id} and ${loanInstallments.paidOn} is not null`);
      if (n) throw new UserError("Des échéances sont déjà réglées : le montant, le taux et la durée ne peuvent plus changer.");
      await tx.delete(loanInstallments).where(eq(loanInstallments.financingId, id));
    }
    await tx.update(financings).set(v).where(eq(financings.id, id));
    if (!changed) return;
  } else fid = (await tx.insert(financings).values(v).returning())[0].id;
  if (v.kind === "loan") await tx.insert(loanInstallments).values(amortize(v.amount, v.annualRate, v.termMonths, firstDue ?? addMonths(v.receivedOn, 1)).map((i) => ({ ...i, financingId: fid! })));
});
export const deleteFinancing = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(financings).where(eq(financings.id, id)); });
export const payInstallment = action([...A], z.object({ id: S.id, paidOn: S.dateOpt }), async ({ id, paidOn }, { tx, today }) => {
  if (paidOn && paidOn > today) throw new UserError("La date de paiement est dans le futur.");
  await tx.update(loanInstallments).set({ paidOn }).where(eq(loanInstallments.id, id));
});
export const saveInvestment = action([...A], z.object({ id: S.id.optional(), label: S.req("Libellé"), kind: S.req("Type", 60), supplierId: S.idOpt, amount: pos("Montant"), date: S.date, paidOn: S.dateOpt, notes: S.text(1000) }), async ({ id, ...v }, { tx, today }) => {
  if (v.paidOn && v.paidOn > today) throw new UserError("La date de paiement est dans le futur.");
  if (id) await tx.update(investments).set(v).where(eq(investments.id, id));
  else await tx.insert(investments).values(v);
});
export const deleteInvestment = action([...A], byId, async ({ id }, { tx }) => { await tx.delete(investments).where(eq(investments.id, id)); });

export const scanReceipt = action([...A], z.object({ fileId: S.id }), async ({ fileId }, { tx }) => {
  const [f] = await tx.select().from(files).where(eq(files.id, fileId));
  if (!f || f.purpose !== "receipt") throw new UserError("Justificatif introuvable.");
  return readReceipt(f.data, f.mime);
}, { readOnly: true });
