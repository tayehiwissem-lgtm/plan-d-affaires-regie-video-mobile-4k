"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileText, Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteExpense, deleteFinancing, deleteInvestment, deleteRecurring, deleteSupplier, payExpense, payInstallment, saveFinancing, saveInvestment, saveRecurring, saveSupplier } from "@/actions/finance";
import { useApp, useRun } from "@/components/app-context";
import { IncomeExpenseChart, LineChart, RankBars } from "@/components/charts";
import { AutoForm, type Values } from "@/components/form";
import { CollectForm, ExpenseForm } from "@/components/forms/money";
import { InvoiceList } from "@/components/invoice";
import { fold } from "@/components/member-picker";
import { Badge, Button, ConfirmButton, cx, Empty, IconButton, LinkButton, PageHead, Panel, Segmented, Sheet, SheetButton, Stat, Stats, TabLinks } from "@/components/ui";
import type { financings, investments, loanInstallments, recurringExpenses, suppliers } from "@/db/schema";
import { diffDays, fmtDate, fmtShort } from "@/lib/dates";
import { ACTIVITY_LABEL, FINANCING_LABEL, type Activity } from "@/lib/domain";
import { PERIOD_LABEL, type Period, type PeriodKey } from "@/lib/period";
import type { ExpenseRow, FinanceSummary, Forecast, InvoiceRow } from "@/server/finance";

type Rec = typeof recurringExpenses.$inferSelect; type Sup = typeof suppliers.$inferSelect;
type Fin = typeof financings.$inferSelect; type Inst = typeof loanInstallments.$inferSelect; type Inv = typeof investments.$inferSelect;
export type FinanceData =
  | { tab: "synthese"; s: FinanceSummary }
  | { tab: "recettes"; open: boolean; invoices: InvoiceRow[] }
  | { tab: "depenses"; expenses: ExpenseRow[]; recurring: Rec[]; suppliers: Sup[] }
  | { tab: "financement"; financings: Fin[]; installments: Inst[]; investments: Inv[]; treasury: number }
  | { tab: "previsionnel"; forecast: Forecast; rate: number };

const TABS = [["synthese", "Synthèse"], ["recettes", "Recettes"], ["depenses", "Dépenses"], ["financement", "Financement"], ["previsionnel", "Prévisionnel"]] as const;
const url = (tab: string, p: Pick<Period, "key">, date: string, au?: string) => `/finances?onglet=${tab}&periode=${p.key}&date=${date}${au ? `&au=${au}` : ""}`;

export function FinancesScreen({ data, period: p }: { data: FinanceData; period: Period }) {
  const au = p.key === "custom" ? p.to : undefined;
  return (
    <>
      <PageHead title="Finances">
        <SheetButton icon={Plus} label="Dépense" title="Ajouter une dépense">{(close) => <ExpenseForm close={close} />}</SheetButton>
        <SheetButton icon={Plus} variant="primary" label="Encaisser" title="Encaisser un paiement">{(close) => <CollectForm close={close} />}</SheetButton>
      </PageHead>
      <TabLinks current={data.tab} tabs={TABS.map(([key, label]) => ({ key, label, href: url(key, p, p.from, au) }))} />
      {data.tab !== "financement" && data.tab !== "previsionnel" && !(data.tab === "recettes" && data.open) && <PeriodBar tab={data.tab} p={p} />}
      {data.tab === "synthese" ? <Summary s={data.s} p={p} /> : data.tab === "recettes" ? <Income d={data} p={p} /> : data.tab === "depenses" ? <Expenses d={data} p={p} /> : data.tab === "financement" ? <Funding d={data} /> : <Outlook d={data} />}
    </>
  );
}

function PeriodBar({ tab, p }: { tab: string; p: Period }) {
  const router = useRouter();
  const { today } = useApp();
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <Segmented label="Période" value={p.key} options={(Object.keys(PERIOD_LABEL) as PeriodKey[]).map((k) => ({ value: k, label: PERIOD_LABEL[k] }))} onChange={(k) => router.push(k === "custom" ? url(tab, { key: k }, p.from, p.to) : url(tab, { key: k }, today >= p.from && today <= p.to ? today : p.from))} />
      {p.key === "custom" ? <div className="flex items-center gap-2"><input type="date" aria-label="Du" className="field" value={p.from} onChange={(e) => e.target.value && router.push(url(tab, p, e.target.value, p.to))} /><span className="text-soft">au</span><input type="date" aria-label="Au" className="field" value={p.to} onChange={(e) => e.target.value && router.push(url(tab, p, p.from, e.target.value))} /></div>
        : <div className="flex items-center rounded-md border border-line bg-surface"><IconButton icon={ChevronLeft} label="Période précédente" className="rtl:rotate-180" onClick={() => router.push(url(tab, p, p.prev))} /><b className="min-w-28 px-1 text-center text-sm first-letter:uppercase">{p.label}</b><IconButton icon={ChevronRight} label="Période suivante" className="rtl:rotate-180" onClick={() => router.push(url(tab, p, p.next))} /></div>}
    </div>
  );
}

function Summary({ s, p }: { s: FinanceSummary; p: Period }) {
  const { money, cat } = useApp();
  const q = `from=${p.from}&to=${p.to}`;
  return (
    <>
      <Stats className="grid-cols-2 lg:grid-cols-4">
        <Stat label="Chiffre d'affaires facturé" value={money(s.invoiced)} note={`Encaissé : ${money(s.collected)}`} />
        <Stat label="Dépenses" value={money(s.spent)} note={s.unpaidExpenses ? `Reste à régler : ${money(s.unpaidExpenses)}` : "Toutes réglées"} />
        <Stat label="Résultat net" value={money(s.net)} tone={s.net < 0 ? "bad" : "good"} note={s.interest ? `Après ${money(s.interest)} d'intérêts` : "Facturé moins dépenses"} />
        <Stat label="Trésorerie disponible" value={money(s.treasury)} tone={s.treasury < 0 ? "bad" : undefined} note={`Créances clients : ${money(s.receivables)}`} />
      </Stats>
      <div className="grid items-start gap-5 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
        <Panel title="Encaissements et dépenses" className="lg:col-span-2">{s.series.some((x) => x.income || x.expense) ? <IncomeExpenseChart data={s.series} /> : <p className="py-3 text-soft">Aucun mouvement sur cette période.</p>}</Panel>
        <Panel title="Encaissé par activité"><RankBars empty="Aucun encaissement." rows={s.byActivity.map((r) => ({ label: ACTIVITY_LABEL[r.key as Activity], value: r.value }))} /></Panel>
        <Panel title="Encaissé par catégorie"><RankBars empty="Aucun encaissement." rows={s.byCategory.map((r) => (r.key === "0" ? { label: "Hors adhérents", value: r.value } : { label: cat(Number(r.key)).name, value: r.value, color: cat(Number(r.key)).color }))} /></Panel>
        <Panel title="Encaissé par mode de paiement"><RankBars empty="Aucun encaissement." rows={s.byMethod.map((r) => ({ label: r.key || "Non précisé", value: r.value }))} /></Panel>
        <Panel title="Dépenses par poste"><RankBars empty="Aucune dépense." rows={s.byExpense.map((r) => ({ label: r.key, value: r.value }))} /></Panel>
        <Panel title="Exporter cette période" className="lg:col-span-2"><div className="flex flex-wrap gap-2"><LinkButton icon={FileText} variant="primary" href={`/api/report?${q}`}>Rapport PDF</LinkButton><LinkButton icon={Download} href={`/api/export/recettes?${q}&format=xlsx`}>Recettes (Excel)</LinkButton><LinkButton icon={Download} href={`/api/export/depenses?${q}&format=xlsx`}>Dépenses (Excel)</LinkButton><LinkButton icon={Download} href={`/api/export/recettes?${q}&format=csv`}>Recettes (CSV)</LinkButton><LinkButton icon={Download} href={`/api/export/depenses?${q}&format=csv`}>Dépenses (CSV)</LinkButton></div></Panel>
      </div>
    </>
  );
}

function Income({ d, p }: { d: Extract<FinanceData, { tab: "recettes" }>; p: Period }) {
  const { money, today } = useApp();
  const router = useRouter();
  const [q, setQ] = useState(""), [act, setAct] = useState("");
  const list = d.invoices.filter((i) => (!act || i.activity === act) && fold(`${i.clientName} ${i.number} ${i.label}`).includes(fold(q)));
  const live = list.filter((i) => !i.cancelled), sum = (f: (i: InvoiceRow) => number) => live.reduce((s, i) => s + f(i), 0);
  return (
    <>
      <div className="mb-4"><Segmented label="Factures affichées" value={d.open ? "open" : "all"} onChange={(v) => router.push(v === "open" ? "/finances?onglet=recettes&etat=ouvert" : url("recettes", p, p.from))} options={[{ value: "all", label: "Par période" }, { value: "open", label: "À encaisser" }]} /></div>
      <Stats className="grid-cols-2 md:grid-cols-3"><Stat label="Facturé" value={money(sum((i) => i.amount))} /><Stat label="Reste à encaisser" value={money(sum((i) => i.rest))} /><Stat label="En retard" value={money(live.filter((i) => i.dueDate <= today).reduce((s, i) => s + i.rest, 0))} tone={live.some((i) => i.rest && i.dueDate <= today) ? "bad" : undefined} /></Stats>
      <Panel title={d.open ? "Factures à encaisser" : "Factures"} flush>
        <div className="grid gap-2 px-4 pb-3 sm:grid-cols-2 md:px-5"><input className="field" placeholder="Client, numéro ou libellé" aria-label="Rechercher une facture" value={q} onChange={(e) => setQ(e.target.value)} /><select className="field" aria-label="Activité" value={act} onChange={(e) => setAct(e.target.value)}><option value="">Toutes les activités</option>{Object.entries(ACTIVITY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {list.length ? <InvoiceList list={list} showClient /> : <Empty>{q || act ? "Aucune facture ne correspond." : d.open ? "Tout est encaissé." : "Aucune facture sur cette période."}</Empty>}
      </Panel>
    </>
  );
}

function Expenses({ d, p }: { d: Extract<FinanceData, { tab: "depenses" }>; p: Period }) {
  const { money, today, expenseCategories, cfg } = useApp();
  const { run } = useRun();
  const [q, setQ] = useState(""), [c, setC] = useState(""), [edit, setEdit] = useState<ExpenseRow | null>(null);
  const list = d.expenses.filter((e) => (!c || e.categoryId === Number(c)) && fold(`${e.label} ${e.supplier ?? ""} ${e.category}`).includes(fold(q)));
  const due = list.filter((e) => !e.paidOn), name = (id: number) => expenseCategories.find((x) => x.id === id)?.name ?? "";
  return (
    <>
      <Stats className="grid-cols-2 md:grid-cols-3"><Stat label="Dépenses" value={money(list.reduce((s, e) => s + e.amount, 0))} /><Stat label="Reste à régler" value={money(due.reduce((s, e) => s + e.amount, 0))} tone={due.some((e) => e.dueDate < today) ? "bad" : undefined} /><Stat label="Charges fixes par mois" value={money(d.recurring.filter((r) => r.active && (!r.endDate || r.endDate >= today)).reduce((s, r) => s + r.amount, 0))} /></Stats>
      <div className="grid items-start gap-5 [&>*]:min-w-0 max-xl:grid-cols-[minmax(0,1fr)] xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Dépenses" flush action={<LinkButton small icon={Download} href={`/api/export/depenses?from=${p.from}&to=${p.to}&format=xlsx`}>Excel</LinkButton>}>
          <div className="grid gap-2 px-4 pb-3 sm:grid-cols-2 md:px-5"><input className="field" placeholder="Libellé ou fournisseur" aria-label="Rechercher une dépense" value={q} onChange={(e) => setQ(e.target.value)} /><select className="field" aria-label="Catégorie" value={c} onChange={(e) => setC(e.target.value)}><option value="">Toutes les catégories</option>{expenseCategories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          {list.length ? <ul>{list.map((e) => (
            <li key={e.id} className="flex items-center gap-2 border-t border-line pe-2 hover:bg-raised">
              <button type="button" onClick={() => setEdit(e)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 ps-4 text-start md:ps-5"><span className="min-w-0 flex-1"><b className="flex items-center gap-1.5"><span className="truncate">{e.label}</span>{e.fileId && <Paperclip aria-label="Avec justificatif" className="size-3.5 shrink-0 text-soft" />}</b><span className="block truncate text-sm text-soft">{fmtDate(e.date)}, {e.category}{e.supplier && `, ${e.supplier}`}</span></span><span className="num shrink-0 text-end font-bold">{money(e.amount)}{!e.paidOn && <span className={cx("block text-sm font-semibold", e.dueDate < today ? "text-bad" : "text-warn")}>{e.dueDate < today ? "En retard" : `Avant le ${fmtShort(e.dueDate)}`}</span>}</span></button>
              {!e.paidOn && <SheetButton small label="Régler" title={`Régler ${e.label}`}>{(close) => <AutoForm submit="Marquer comme réglée" done="Dépense réglée." onDone={close} initial={{ paidOn: today, method: cfg.paymentMethods[0] }} onSubmit={(v) => payExpense({ id: e.id, paidOn: v.paidOn, method: v.method })} fields={[{ name: "paidOn", label: "Payée le", type: "date", required: true, half: true }, { name: "method", label: "Mode de paiement", type: "select", half: true, options: cfg.paymentMethods.map((m) => ({ value: m, label: m })) }]} />}</SheetButton>}
            </li>))}</ul> : <Empty>{q || c ? "Aucune dépense ne correspond." : "Aucune dépense sur cette période."}</Empty>}
        </Panel>
        <div className="space-y-5">
          <Panel title="Dépenses récurrentes" flush action={<SheetButton small icon={Plus} label="Ajouter" title="Nouvelle dépense récurrente">{(close) => <RecurringForm close={close} />}</SheetButton>}>
            {d.recurring.length ? <ul>{d.recurring.map((r) => <li key={r.id} className="flex items-center gap-1 border-t border-line py-2 ps-4 pe-2 first:border-t-0 md:ps-5"><span className="min-w-0 flex-1"><b className={cx("block truncate", !r.active && "text-soft")}>{r.label}</b><span className="block text-sm text-soft">Le {r.dayOfMonth} du mois, {name(r.categoryId)}{!r.active && ", en pause"}{r.endDate && `, jusqu'au ${fmtDate(r.endDate)}`}</span></span><b className="num">{money(r.amount)}</b><SheetButton iconOnly icon={Pencil} label="Modifier" title={r.label}>{(close) => <RecurringForm r={r} close={close} />}</SheetButton></li>)}</ul> : <Empty>Loyer, salaires, abonnements : ajoutez-les une fois, ils se créent ensuite chaque mois.</Empty>}
          </Panel>
          <Panel title="Fournisseurs" flush action={<SheetButton small icon={Plus} label="Ajouter" title="Nouveau fournisseur">{(close) => <SupplierForm close={close} />}</SheetButton>}>
            {d.suppliers.length ? <ul>{d.suppliers.map((s) => <li key={s.id} className="flex items-center gap-1 border-t border-line py-1.5 ps-4 pe-2 first:border-t-0 md:ps-5"><span className="min-w-0 flex-1"><b className="block truncate">{s.name}</b>{(s.phone || s.email) && <span className="block truncate text-sm text-soft">{[s.phone, s.email].filter(Boolean).join(", ")}</span>}</span><SheetButton iconOnly icon={Pencil} label="Modifier" title={s.name}>{(close) => <SupplierForm s={s} close={close} />}</SheetButton></li>)}</ul> : <Empty>Aucun fournisseur. Ils s&apos;ajoutent aussi depuis une dépense.</Empty>}
          </Panel>
        </div>
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="Modifier la dépense">{edit && <>
        <ExpenseForm key={edit.id} initial={edit as Values} close={() => setEdit(null)} />
        <div className="mt-8 flex flex-wrap gap-2 border-t border-line pt-4">{edit.paidOn && <Button onClick={() => run(payExpense({ id: edit.id, paidOn: null, method: "" }), "Dépense remise à régler.").then((r) => r.ok && setEdit(null))}>Annuler le règlement</Button>}<ConfirmButton variant="danger" icon={Trash2} label="Supprimer la dépense" message={`« ${edit.label} » de ${money(edit.amount)} sera supprimée, avec son justificatif.`} action={() => deleteExpense({ id: edit.id })} done="Dépense supprimée." onDone={() => setEdit(null)} /></div>
      </>}</Sheet>
    </>
  );
}
function RecurringForm({ r, close }: { r?: Rec; close: () => void }) {
  const { expenseCategories, suppliers, today } = useApp();
  return <AutoForm submit="Enregistrer" done="Dépense récurrente enregistrée." onDone={close} initial={r ?? { categoryId: expenseCategories[0]?.id, dayOfMonth: 1, startDate: today, active: true }}
    onSubmit={(v) => saveRecurring({ id: r?.id, label: v.label, categoryId: v.categoryId, supplierId: v.supplierId, amount: v.amount, dayOfMonth: v.dayOfMonth, startDate: v.startDate, endDate: v.endDate, active: v.active })}
    extra={r && <ConfirmButton variant="ghost" icon={Trash2} label="Supprimer" message="Les dépenses déjà créées sont conservées ; aucune nouvelle ne sera ajoutée." action={() => deleteRecurring({ id: r.id })} done="Dépense récurrente supprimée." onDone={close} />}
    fields={[{ name: "label", label: "Libellé", required: true, placeholder: "Loyer" }, { name: "amount", label: "Montant mensuel", type: "money", required: true, half: true }, { name: "dayOfMonth", label: "Jour du mois", type: "number", required: true, half: true }, { name: "categoryId", label: "Catégorie", type: "select", numeric: true, options: expenseCategories.map((c) => ({ value: c.id, label: c.name })) }, { name: "supplierId", label: "Fournisseur", type: "select", numeric: true, empty: "Aucun", options: suppliers.map((s) => ({ value: s.id, label: s.name })) }, { name: "startDate", label: "À partir du", type: "date", required: true, half: true }, { name: "endDate", label: "Jusqu'au", type: "date", half: true }, { name: "active", label: "Créer chaque mois", type: "toggle", help: "Chaque échéance arrive dans les dépenses à régler." }]} />;
}
function SupplierForm({ s, close }: { s?: Sup; close: () => void }) {
  return <AutoForm submit="Enregistrer" done="Fournisseur enregistré." onDone={close} initial={s} onSubmit={(v) => saveSupplier({ id: s?.id, name: v.name, phone: v.phone, email: v.email, notes: v.notes })} extra={s && <ConfirmButton variant="ghost" icon={Trash2} label="Supprimer" message={`${s.name} sera retiré ; ses dépenses sont conservées sans fournisseur.`} action={() => deleteSupplier({ id: s.id })} done="Fournisseur supprimé." onDone={close} />}
    fields={[{ name: "name", label: "Nom", required: true }, { name: "phone", label: "Téléphone", type: "tel", half: true }, { name: "email", label: "Email", type: "email", half: true }, { name: "notes", label: "Notes", type: "textarea" }]} />;
}

function Funding({ d }: { d: Extract<FinanceData, { tab: "financement" }> }) {
  const { money, today } = useApp();
  const loans = d.financings.filter((f) => f.kind === "loan"), other = d.financings.filter((f) => f.kind !== "loan");
  const left = d.installments.filter((i) => !i.paidOn).reduce((s, i) => s + i.principal, 0);
  return (
    <>
      <Stats><Stat label="Capital et apports" value={money(other.reduce((s, f) => s + f.amount, 0))} /><Stat label="Capital restant dû" value={money(left)} /><Stat label="Investissements" value={money(d.investments.reduce((s, i) => s + i.amount, 0))} /><Stat label="Trésorerie disponible" value={money(d.treasury)} tone={d.treasury < 0 ? "bad" : undefined} /></Stats>
      <div className="mb-4"><SheetButton variant="primary" icon={Plus} label="Ajouter un financement">{(close) => <FinancingForm close={close} />}</SheetButton></div>
      <div className="grid items-start gap-5 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
        <Panel title="Prêts" flush>{loans.length ? <ul>{loans.map((f) => <Loan key={f.id} f={f} list={d.installments.filter((i) => i.financingId === f.id)} />)}</ul> : <Empty>Aucun prêt en cours.</Empty>}</Panel>
        <div className="space-y-5">
          <Panel title="Capital, apports et subventions" flush>{other.length ? <ul>{other.map((f) => <li key={f.id} className="flex items-center gap-1 border-t border-line py-2 ps-4 pe-2 first:border-t-0 md:ps-5"><span className="min-w-0 flex-1"><b className="block truncate">{f.label}</b><span className="block text-sm text-soft">{FINANCING_LABEL[f.kind]}, {fmtDate(f.receivedOn)}{f.source && `, ${f.source}`}</span></span><b className="num">{money(f.amount)}</b><SheetButton iconOnly icon={Pencil} label="Modifier" title={f.label}>{(close) => <FinancingForm f={f} close={close} />}</SheetButton></li>)}</ul> : <Empty>Enregistrez le capital de départ pour obtenir une trésorerie juste.</Empty>}</Panel>
          <Panel title="Investissements" flush action={<SheetButton small icon={Plus} label="Ajouter" title="Nouvel investissement">{(close) => <InvestmentForm close={close} />}</SheetButton>}>{d.investments.length ? <ul>{d.investments.map((i) => <li key={i.id} className="flex items-center gap-1 border-t border-line py-2 ps-4 pe-2 first:border-t-0 md:ps-5"><span className="min-w-0 flex-1"><b className="block truncate">{i.label}</b><span className="block text-sm text-soft">{i.kind}, {fmtDate(i.date)}</span></span><span className="text-end"><b className="num block">{money(i.amount)}</b>{!i.paidOn && <Badge tone={i.date < today ? "bad" : "warn"}>À régler</Badge>}</span><SheetButton iconOnly icon={Pencil} label="Modifier" title={i.label}>{(close) => <InvestmentForm i={i} close={close} />}</SheetButton></li>)}</ul> : <Empty>Machines, bain de glace, aménagement : suivez vos achats durables ici.</Empty>}</Panel>
        </div>
      </div>
    </>
  );
}
function Loan({ f, list }: { f: Fin; list: Inst[] }) {
  const { money, today } = useApp();
  const { run, pending } = useRun();
  const [open, setOpen] = useState(false);
  const paid = list.filter((i) => i.paidOn), rest = list.filter((i) => !i.paidOn), next = rest[0], back = f.amount - rest.reduce((s, i) => s + i.principal, 0);
  return (
    <li className="border-t border-line px-4 py-4 first:border-t-0 md:px-5">
      <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><b className="block">{f.label}</b><span className="text-sm text-soft">{money(f.amount)} à {String(f.annualRate).replace(".", ",")} % sur {f.termMonths} mois{f.source && `, ${f.source}`}</span></div><SheetButton iconOnly icon={Pencil} label="Modifier" title={f.label}>{(close) => <FinancingForm f={f} close={close} />}</SheetButton></div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-raised"><div className="h-full bg-ink" style={{ width: `${(back / f.amount) * 100}%` }} /></div>
      <p className="num mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm"><span>{money(back)} remboursés</span><span className="text-soft">{paid.length} échéance{paid.length > 1 ? "s" : ""} sur {list.length}</span></p>
      {next && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-raised px-3 py-2"><span className={cx(next.dueDate < today && "text-bad")}>Échéance du {fmtDate(next.dueDate)} : <b className="num">{money(next.principal + next.interest)}</b></span><Button small pending={pending} onClick={() => run(payInstallment({ id: next.id, paidOn: today }), "Échéance réglée.")}>Marquer réglée</Button></div>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 flex min-h-10 items-center gap-1 font-semibold">Échéancier<ChevronDown className={cx("size-4", open && "rotate-180")} /></button>
      {open && <div className="max-h-80 overflow-auto"><table className="num w-full text-sm"><thead className="sticky top-0 bg-surface"><tr className="text-soft">{["Date", "Capital", "Intérêts", ""].map((h, i) => <th key={i} className={cx("py-1.5 font-medium", i ? "text-end" : "text-start")}>{h}</th>)}</tr></thead><tbody>{list.map((i) => <tr key={i.id} className="border-t border-line"><td className="py-1.5">{fmtDate(i.dueDate)}</td><td className="text-end">{money(i.principal)}</td><td className="text-end">{money(i.interest)}</td><td className="ps-3 text-end">{i.paidOn ? <button type="button" className="min-h-8 underline" onClick={() => run(payInstallment({ id: i.id, paidOn: null }), "Règlement annulé.")}>Réglée, annuler</button> : <button type="button" className="min-h-8 font-semibold underline" onClick={() => run(payInstallment({ id: i.id, paidOn: today }), "Échéance réglée.")}>Régler</button>}</td></tr>)}</tbody></table></div>}
    </li>
  );
}
function FinancingForm({ f, close }: { f?: Fin; close: () => void }) {
  const { today } = useApp();
  return <AutoForm submit="Enregistrer" done="Financement enregistré." onDone={close} initial={f ? { ...f, termMonths: f.termMonths || null } : { kind: "contribution", receivedOn: today, annualRate: 8, termMonths: 24 }}
    onSubmit={(v) => saveFinancing({ id: f?.id, kind: v.kind, label: v.label, source: v.source, amount: v.amount, receivedOn: v.receivedOn, annualRate: v.annualRate ?? 0, termMonths: v.termMonths ?? 0, firstDue: v.kind === "loan" ? v.firstDue : null, notes: v.notes })}
    extra={f && <ConfirmButton variant="ghost" icon={Trash2} label="Supprimer" message={`« ${f.label} »${f.kind === "loan" ? " et tout son échéancier seront supprimés" : " sera supprimé"}. La trésorerie sera recalculée.`} action={() => deleteFinancing({ id: f.id })} done="Financement supprimé." onDone={close} />}
    fields={[{ name: "kind", label: "Nature", type: "select", options: Object.entries(FINANCING_LABEL).map(([value, label]) => ({ value, label })) }, { name: "label", label: "Libellé", required: true }, { name: "amount", label: "Montant", type: "money", required: true, half: true }, { name: "receivedOn", label: "Reçu le", type: "date", required: true, half: true }, { name: "source", label: "Origine", placeholder: "Banque, associé, organisme" },
      { name: "annualRate", label: "Taux annuel", type: "number", suffix: "%", half: true, show: (v) => v.kind === "loan" }, { name: "termMonths", label: "Durée", type: "number", suffix: "mois", half: true, show: (v) => v.kind === "loan" }, { name: "firstDue", label: "Première échéance", type: "date", show: (v) => v.kind === "loan", help: f ? "Laissez vide pour garder l'échéancier actuel." : "Par défaut, un mois après réception. L'échéancier à mensualités constantes est calculé automatiquement." }, { name: "notes", label: "Notes", type: "textarea", rows: 2 }]} />;
}
function InvestmentForm({ i, close }: { i?: Inv; close: () => void }) {
  const { today, suppliers } = useApp();
  return <AutoForm submit="Enregistrer" done="Investissement enregistré." onDone={close} initial={i ? { ...i, paid: !!i.paidOn } : { kind: "Équipement", date: today, paidOn: today, paid: true }} onSubmit={(v) => saveInvestment({ id: i?.id, label: v.label, kind: v.kind, supplierId: v.supplierId, amount: v.amount, date: v.date, paidOn: v.paid ? v.paidOn || v.date : null, notes: v.notes })}
    extra={i && <ConfirmButton variant="ghost" icon={Trash2} label="Supprimer" message={`« ${i.label} » sera supprimé et la trésorerie recalculée.`} action={() => deleteInvestment({ id: i.id })} done="Investissement supprimé." onDone={close} />}
    fields={[{ name: "label", label: "Libellé", required: true }, { name: "kind", label: "Type", required: true, placeholder: "Équipement, travaux" }, { name: "amount", label: "Montant", type: "money", required: true, half: true }, { name: "date", label: "Date d'achat", type: "date", required: true, half: true }, { name: "supplierId", label: "Fournisseur", type: "select", numeric: true, empty: "Aucun", options: suppliers.map((s) => ({ value: s.id, label: s.name })) }, { name: "paid", label: "Déjà payé", type: "toggle" }, { name: "paidOn", label: "Payé le", type: "date", show: (v) => v.paid }, { name: "notes", label: "Notes", type: "textarea", rows: 2 }]} />;
}

const EVENT = { receivable: "Solde client", renewal: "Renouvellement estimé", expense: "Dépense à régler", recurring: "Charge fixe", loan: "Échéance de prêt", investment: "Investissement" } as const;
function Outlook({ d }: { d: Extract<FinanceData, { tab: "previsionnel" }> }) {
  const { money, today } = useApp();
  const f = d.forecast, [days, setDays] = useState<"30" | "60" | "90">("30");
  const h = f.horizons.find((x) => x.days === Number(days))!, planned = f.points.filter((p) => p.planned !== null), low = planned.reduce((a, b) => (b.planned! < a.planned! ? b : a)), first = planned.find((p) => p.planned! < 0);
  const events = f.events.filter((e) => diffDays(today, e.date) <= h.days);
  const row = (label: string, v: ReactNode) => <div className="flex justify-between gap-3 border-t border-line py-2 first:border-t-0"><dt className="text-soft">{label}</dt><dd className="num font-semibold">{v}</dd></div>;
  return (
    <>
      <Stats><Stat label="Trésorerie aujourd'hui" value={money(f.now)} tone={f.now < 0 ? "bad" : undefined} />{f.horizons.map((x) => <Stat key={x.days} label={`Dans ${x.days} jours`} value={money(x.balance)} tone={x.balance < 0 ? "bad" : undefined} note={`${x.balance >= f.now ? "+" : "−"}${money(Math.abs(x.balance - f.now))}`} />)}</Stats>
      {first && <p role="alert" className="mb-5 rounded-[10px] bg-bad/12 px-4 py-3 font-medium text-bad">La trésorerie prévue passe sous zéro vers le {fmtDate(first.date)}. Point le plus bas : {money(low.planned!)} le {fmtDate(low.date)}.</p>}
      <div className="grid items-start gap-5 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Trésorerie réelle et prévue"><LineChart points={f.points.map((p) => ({ date: p.date, value: p.actual, planned: p.planned }))} format={(v) => money(v, true)} label="Trésorerie" height={260} zero valueLabel="Réelle" plannedLabel="Prévue" /></Panel>
        <Panel title="Hypothèses"><dl>{row("Taux de renouvellement", `${d.rate} %`)}{row(`Entrées sur ${h.days} jours`, money(h.in))}{row(`Sorties sur ${h.days} jours`, money(h.out))}{row("Impayés non comptés", money(f.overdue))}</dl><p className="mt-3 text-sm text-soft">Les impayés déjà en retard ne sont pas ajoutés aux entrées. Le taux de renouvellement se règle dans <Link className="underline" href="/parametres?onglet=regles">Paramètres, Règles</Link>.</p></Panel>
        <Panel title="Mouvements prévus" flush className="lg:col-span-2" action={<Segmented label="Horizon" value={days} onChange={setDays} options={[{ value: "30", label: "30 j" }, { value: "60", label: "60 j" }, { value: "90", label: "90 j" }]} />}>{events.length ? <ul className="max-h-[32rem] overflow-y-auto">{events.map((e, i) => <li key={i} className="flex items-center gap-3 border-t border-line px-4 py-2.5 first:border-t-0 md:px-5"><span className="num w-14 shrink-0 text-sm text-soft">{fmtShort(e.date)}</span><span className="min-w-0 flex-1"><b className="block truncate font-medium">{e.label}</b><span className="text-sm text-soft">{EVENT[e.type]}</span></span><b className={cx("num", e.amount > 0 && "text-good")}>{e.amount > 0 ? "+" : "−"}{money(Math.abs(e.amount))}</b></li>)}</ul> : <Empty>Aucun mouvement prévu.</Empty>}</Panel>
      </div>
    </>
  );
}
