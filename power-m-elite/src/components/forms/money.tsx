"use client";
import { useState } from "react";
import { pay, saveExpense, saveIncome, scanReceipt } from "@/actions/finance";
import { fmtDate } from "@/lib/dates";
import { ACTIVITY_LABEL } from "@/lib/domain";
import { moneyInput } from "@/lib/money";
import { useApp } from "../app-context";
import { AutoForm, type Values } from "../form";
import { fold, MemberPicker } from "../member-picker";
import { Button, Empty, Segmented } from "../ui";
import { SellForm } from "./sell";

export function PayForm({ invoice, close }: { invoice: { id: number; rest: number; number: string; label: string }; close: () => void }) {
  const { cfg, today, money } = useApp();
  return (
    <AutoForm
      initial={{ amount: invoice.rest, method: cfg.paymentMethods[0], reference: "", date: today }}
      submit="Enregistrer le versement" done="Versement enregistré." onDone={close}
      onSubmit={(v) => pay({ invoiceId: invoice.id, amount: v.amount, method: v.method, reference: v.reference, date: v.date })}
      fields={[
        { name: "info", label: "", type: "custom", render: () => <p className="rounded-md bg-raised px-3 py-2.5">{invoice.label}, facture {invoice.number}. Reste à payer : <b className="num">{money(invoice.rest)}</b></p> },
        { name: "amount", label: "Montant", type: "money", required: true, half: true }, { name: "date", label: "Date", type: "date", required: true, half: true },
        { name: "method", label: "Mode de paiement", type: "select", half: true, options: cfg.paymentMethods.map((m) => ({ value: m, label: m })) }, { name: "reference", label: "Référence", half: true },
      ]}
    />
  );
}

export function IncomeForm({ close }: { close: () => void }) {
  const { cfg, today } = useApp();
  return (
    <AutoForm
      initial={{ activity: "other", label: "", clientName: "", member: [], date: today, dueDate: "", amount: null, paid: null, full: true, method: cfg.paymentMethods[0], reference: "" }}
      submit="Enregistrer la recette" done="Recette enregistrée." onDone={close}
      onSubmit={(v) => saveIncome({ memberId: v.member[0] ?? null, clientName: v.clientName, activity: v.activity, label: v.label, date: v.date, dueDate: v.dueDate, amount: v.amount, paid: v.full === false ? v.paid : v.amount, method: v.method, reference: v.reference })}
      fields={[
        { name: "label", label: "Libellé", required: true, placeholder: "Boissons, gants, événement…" },
        { name: "amount", label: "Montant", type: "money", required: true, half: true }, { name: "activity", label: "Activité", type: "select", half: true, options: Object.entries(ACTIVITY_LABEL).map(([value, label]) => ({ value, label })) },
        { name: "date", label: "Date", type: "date", required: true, half: true }, { name: "method", label: "Mode de paiement", type: "select", half: true, options: cfg.paymentMethods.map((m) => ({ value: m, label: m })) },
        { name: "full", label: "Payé en totalité", type: "toggle" },
        { name: "paid", label: "Versé aujourd'hui", type: "money", half: true, required: true, show: (v) => !v.full }, { name: "dueDate", label: "Échéance du solde", type: "date", half: true, show: (v) => !v.full },
        { name: "member", label: "Adhérent (facultatif)", type: "custom", render: (v, set) => <MemberPicker value={v.member ?? []} onChange={(l) => set({ member: l })} /> },
        { name: "clientName", label: "Nom du client", show: (v) => !v.member?.length, placeholder: "Vente comptoir" },
      ]}
    />
  );
}

/** Point d'entrée unique de l'encaissement : solde existant, nouvelle vente ou recette diverse. */
export function CollectForm({ close }: { close: () => void }) {
  const { openInvoices, money, today } = useApp();
  const [mode, setMode] = useState<"open" | "sell" | "misc">(openInvoices.length ? "open" : "sell");
  const [inv, setInv] = useState<(typeof openInvoices)[number] | null>(null);
  const [q, setQ] = useState("");
  const list = openInvoices.filter((i) => fold(`${i.client} ${i.number} ${i.label}`).includes(fold(q)));
  return (
    <div className="space-y-5">
      <Segmented label="Type d'encaissement" value={mode} onChange={(m) => { setMode(m); setInv(null); }} options={[{ value: "open", label: "Solde dû" }, { value: "sell", label: "Vendre une offre" }, { value: "misc", label: "Recette diverse" }]} />
      {mode === "sell" && <SellForm close={close} />}
      {mode === "misc" && <IncomeForm close={close} />}
      {mode === "open" && (inv ? <><Button small onClick={() => setInv(null)}>Choisir une autre facture</Button><p className="wide text-lg font-bold">{inv.client}</p><PayForm key={inv.id} invoice={inv} close={close} /></> : (
        <>
          <input className="field" placeholder="Rechercher un nom ou une facture" aria-label="Rechercher une facture" value={q} onChange={(e) => setQ(e.target.value)} />
          {!list.length && <Empty>{openInvoices.length ? "Aucune facture ne correspond." : "Toutes les factures sont soldées."}</Empty>}
          <ul className="divide-y divide-line">
            {list.map((i) => <li key={i.id}><button type="button" onClick={() => setInv(i)} className="flex min-h-14 w-full items-center justify-between gap-3 py-2 text-start hover:bg-raised"><span className="min-w-0"><b className="block truncate">{i.client}</b><span className={i.dueDate <= today ? "text-sm text-bad" : "text-sm text-soft"}>{i.label}, échéance {fmtDate(i.dueDate)}</span></span><b className="num shrink-0">{money(i.rest)}</b></button></li>)}
          </ul>
        </>
      ))}
    </div>
  );
}

export function ExpenseForm({ initial, close }: { initial?: Values; close: () => void }) {
  const { expenseCategories, suppliers, cfg, today, ocr, toast } = useApp();
  const [reading, setReading] = useState(false);
  return (
    <AutoForm
      initial={{ label: "", categoryId: expenseCategories[0]?.id, supplierId: null, supplierName: "", date: today, dueDate: "", amount: null, method: cfg.paymentMethods[0], notes: "", fileId: null, paidOn: today, ...initial, paid: initial ? !!initial.paidOn : true }}
      submit={initial?.id ? "Enregistrer" : "Ajouter la dépense"} done="Dépense enregistrée." onDone={close}
      onSubmit={(v) => saveExpense({ id: initial?.id, label: v.label, categoryId: v.categoryId, supplierId: v.supplierId, supplierName: v.supplierId ? "" : v.supplierName, date: v.date, dueDate: v.paid ? v.date : v.dueDate, amount: v.amount, paidOn: v.paid ? v.paidOn || v.date : null, method: v.paid ? v.method : "", fileId: v.fileId, notes: v.notes })}
      fields={[
        { name: "fileId", label: "Justificatif", type: "file", purpose: "receipt", accept: "image/*,application/pdf", help: reading ? "Lecture du justificatif en cours…" : ocr ? "La date, le fournisseur et le montant sont lus automatiquement. Vérifiez-les avant d'enregistrer." : undefined,
          onUploaded: ocr ? async (fileId, set) => {
            setReading(true);
            const r = await scanReceipt({ fileId }).catch(() => null);
            setReading(false);
            if (!r?.ok) return toast(r?.error ?? "Lecture impossible. Saisissez les informations à la main.", true);
            const { date, supplier, amount, label } = r.data, known = suppliers.find((s) => fold(s.name) === fold(supplier));
            set({ ...(date && { date }), ...(amount && { amount: moneyInput(amount) }), ...(label && { label }), ...(supplier && { supplierId: known ? String(known.id) : "", supplierName: known ? "" : supplier }) });
            toast("Justificatif lu. Vérifiez les informations.");
          } : undefined },
        { name: "label", label: "Libellé", required: true }, { name: "amount", label: "Montant", type: "money", required: true, half: true }, { name: "date", label: "Date", type: "date", required: true, half: true },
        { name: "categoryId", label: "Catégorie", type: "select", numeric: true, options: expenseCategories.map((c) => ({ value: c.id, label: c.name })) },
        { name: "supplierId", label: "Fournisseur", type: "select", numeric: true, empty: "Autre ou nouveau", half: true, options: suppliers.map((s) => ({ value: s.id, label: s.name })) }, { name: "supplierName", label: "Nouveau fournisseur", half: true, placeholder: "Facultatif", show: (v) => !v.supplierId },
        { name: "paid", label: "Déjà payée", type: "toggle" },
        { name: "method", label: "Mode de paiement", type: "select", half: true, show: (v) => v.paid, options: cfg.paymentMethods.map((m) => ({ value: m, label: m })) }, { name: "paidOn", label: "Payée le", type: "date", half: true, show: (v) => v.paid },
        { name: "dueDate", label: "À payer avant le", type: "date", show: (v) => !v.paid },
        { name: "notes", label: "Notes", type: "textarea", rows: 2 },
      ]}
    />
  );
}
