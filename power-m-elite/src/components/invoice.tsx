"use client";
import { useState } from "react";
import { CalendarClock, FileText, Mail, MessageCircle, Share2, Trash2 } from "lucide-react";
import { cancelInvoice, deletePayment, setDueDate } from "@/actions/finance";
import { fmtDate } from "@/lib/dates";
import { ACTIVITY_LABEL } from "@/lib/domain";
import { EMBED } from "@/lib/embed";
import type { InvoiceRow } from "@/server/finance";
import { useApp } from "./app-context";
import { AutoForm } from "./form";
import { PayForm } from "./forms/money";
import { Badge, Button, ConfirmButton, cx, LinkButton, Sheet, waLink } from "./ui";

export const invoiceState = (i: InvoiceRow, today: string) => (i.cancelled ? { tone: "mute", label: "Annulée" } : !i.rest ? { tone: "good", label: "Soldée" } : i.dueDate <= today ? { tone: "bad", label: "En retard" } : { tone: "warn", label: "Solde à venir" }) as { tone: "mute" | "good" | "bad" | "warn"; label: string };

export function InvoiceList({ list, showClient }: { list: InvoiceRow[]; showClient?: boolean }) {
  const { money, today } = useApp();
  const [sel, setSel] = useState<number | null>(null);
  const inv = list.find((i) => i.id === sel);
  return (
    <>
      <ul className="divide-y divide-line">{list.map((i) => { const st = invoiceState(i, today); return (
        <li key={i.id}><button type="button" onClick={() => setSel(i.id)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-start hover:bg-raised md:px-5">
          <span className="min-w-0 flex-1"><b className={cx("block truncate", i.cancelled && "line-through opacity-60")}>{showClient ? i.clientName || "Vente comptoir" : i.label}</b><span className="num block truncate text-sm text-soft">{fmtDate(i.date)}, {showClient ? i.label : i.number}</span></span>
          <Badge tone={st.tone}>{st.label}</Badge>
          <span className="num w-26 shrink-0 text-end"><b className="block">{money(i.amount)}</b>{i.rest > 0 && <span className="text-sm text-soft">reste {money(i.rest)}</span>}</span>
        </button></li>); })}</ul>
      <Sheet open={!!inv} onClose={() => setSel(null)} title={inv ? `Facture ${inv.number}` : ""}>{inv && <InvoiceDetail key={inv.id} i={inv} />}</Sheet>
    </>
  );
}

function InvoiceDetail({ i }: { i: InvoiceRow }) {
  const { money, cfg, today, toast } = useApp();
  const [mode, setMode] = useState<"" | "pay" | "due">("");
  const st = invoiceState(i, today);
  const share = async (paymentId?: number) => {
    const link = `${location.origin}/r/${i.shareToken}`;
    try {
      const r = await fetch(`/api/invoice/${i.id}${paymentId ? `?versement=${paymentId}` : ""}`);
      const f = new File([await r.blob()], `${i.number}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], title: `Facture ${i.number}` });
      await navigator.clipboard.writeText(link);
      toast("Lien de la facture copié.");
    } catch (e) { if ((e as Error).name !== "AbortError") toast("Partage impossible sur cet appareil. Ouvrez le PDF pour l'enregistrer.", true); }
  };
  const msg = () => `Bonjour, voici votre facture ${i.number} (${i.label}, ${money(i.amount)})${EMBED ? "." : ` : ${location.origin}/r/${i.shareToken}`}`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{i.clientName || "Vente comptoir"}</p><p className="text-soft">{i.label}, {ACTIVITY_LABEL[i.activity]}</p><p className="text-sm text-soft">Émise le {fmtDate(i.date)}{i.rest > 0 && `, échéance le ${fmtDate(i.dueDate)}`}</p></div><Badge tone={st.tone}>{st.label}</Badge></div>
      <dl className="num grid grid-cols-3 gap-px overflow-hidden rounded-md bg-line">{[["Total", i.amount], ["Versé", i.paid], ["Reste", i.rest]].map(([l, v]) => <div key={l} className="bg-raised p-3"><dt className="text-sm text-soft">{l}</dt><dd className="font-bold">{money(v as number)}</dd></div>)}</dl>
      {i.payments.length > 0 && <section><h3 className="mb-1">Versements</h3><ul className="divide-y divide-line">{i.payments.map((p) => (
        <li key={p.id} className="flex items-center gap-2 py-1.5"><span className="min-w-0 flex-1"><b className="num">{money(p.amount)}</b><span className="block truncate text-sm text-soft">{fmtDate(p.date)}, {p.method}{p.reference && `, ${p.reference}`}</span></span>
          <LinkButton small variant="ghost" icon={FileText} href={`/api/invoice/${i.id}?versement=${p.id}`}>Reçu</LinkButton>
          <ConfirmButton iconOnly icon={Trash2} label="Supprimer le versement" confirm="Supprimer" message={`Le versement de ${money(p.amount)} du ${fmtDate(p.date)} sera retiré de la trésorerie et la facture redeviendra due.`} action={() => deletePayment({ id: p.id })} done="Versement supprimé." /></li>))}</ul></section>}
      {mode === "pay" && i.rest > 0 && <PayForm invoice={i} close={() => setMode("")} />}
      {mode === "due" && <AutoForm initial={{ dueDate: i.dueDate }} submit="Enregistrer l'échéance" done="Échéance modifiée." onDone={() => setMode("")} onSubmit={(v) => setDueDate({ id: i.id, dueDate: v.dueDate })} fields={[{ name: "dueDate", label: "Nouvelle échéance", type: "date", required: true }]} />}
      {!mode && <div className="flex flex-wrap gap-2">
        {i.rest > 0 && <Button variant="primary" onClick={() => setMode("pay")}>Encaisser</Button>}
        <LinkButton icon={FileText} href={`/api/invoice/${i.id}`}>{EMBED ? "Télécharger le PDF" : "Ouvrir le PDF"}</LinkButton>{!EMBED && <Button icon={Share2} onClick={() => share()}>Partager</Button>}
        {i.phone && (EMBED ? <LinkButton external icon={MessageCircle} href={waLink(i.phone, cfg.phonePrefix, msg())}>WhatsApp</LinkButton> : <Button icon={MessageCircle} onClick={() => window.open(waLink(i.phone, cfg.phonePrefix, msg()), "_blank", "noopener")}>WhatsApp</Button>)}
        {i.email && !EMBED && <Button icon={Mail} onClick={() => { location.href = `mailto:${i.email}?subject=${encodeURIComponent(`Facture ${i.number}`)}&body=${encodeURIComponent(msg())}`; }}>Email</Button>}
        {i.rest > 0 && <Button icon={CalendarClock} onClick={() => setMode("due")}>Reporter l&apos;échéance</Button>}
        {!i.cancelled && !i.payments.length && <ConfirmButton variant="danger" label="Annuler la facture" message={`La facture ${i.number} ne sera plus due. Son numéro est conservé.`} action={() => cancelInvoice({ id: i.id })} done="Facture annulée." />}
      </div>}
    </div>
  );
}
