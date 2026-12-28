"use client";
import { useState } from "react";
import { sell } from "@/actions/members";
import { addDays, addMonths, fmtDate, isDate } from "@/lib/dates";
import { SERVICE_LABEL, type Service } from "@/lib/domain";
import { moneyInput, parseMoney } from "@/lib/money";
import { useApp } from "../app-context";
import { AutoForm, type Values } from "../form";
import { MemberPicker } from "../member-picker";
import { Empty, LinkButton } from "../ui";

/** Vente et renouvellement partagent ce formulaire ; un renouvellement arrive entièrement pré-rempli. */
export function SellForm({ memberId, planId, service, startDate, close }: { memberId?: number; planId?: number | null; service?: Service; startDate?: string; close: () => void }) {
  const { plans, members, today, cfg, money } = useApp();
  const list = plans.filter((p) => !service || p.service === service);
  const first = list.find((p) => p.id === planId) ?? list[0];
  const [member, setMember] = useState<number | null>(memberId ?? null);
  const priceOf = (pid: number, mid: number | null) => {
    const p = plans.find((x) => x.id === pid);
    const c = members.find((m) => m.id === mid)?.categoryId;
    return p ? (c && p.categoryPrices[c]) ?? p.price : 0;
  };
  if (!first) return <Empty action={<LinkButton href="/parametres?onglet=offres">Créer une offre</LinkButton>}>Aucune offre active pour ce service.</Empty>;
  const start = startDate && startDate > today ? startDate : today;
  const pick = (v: Values, mid: number | null) => { const p = moneyInput(priceOf(Number(v.planId), mid)); return { price: p, paid: p }; };
  return (
    <AutoForm
      initial={{ planId: first.id, startDate: start, price: priceOf(first.id, member), paid: priceOf(first.id, member), method: cfg.paymentMethods[0], reference: "", dueDate: "" }}
      submit="Valider la vente"
      done="Pack activé et facture créée."
      onDone={close}
      onSubmit={async (v) => (member ? sell({ planId: v.planId, startDate: v.startDate, price: v.price, paid: v.paid, method: v.method, reference: v.reference, dueDate: v.dueDate, memberId: member }) : { ok: false, error: "Choisissez un adhérent." })}
      fields={[
        ...(memberId ? [] : [{ name: "member", label: "Adhérent", type: "custom" as const, render: (v: Values, set: (v: Values) => void) => <MemberPicker value={member ? [member] : []} onChange={(l) => { setMember(l[0] ?? null); set(pick(v, l[0] ?? null)); }} /> }]),
        { name: "planId", label: "Offre", type: "custom", render: (v, set) => (
          <select aria-label="Offre" className="field" value={v.planId} onChange={(e) => { const n = { ...v, planId: Number(e.target.value) }; set({ planId: n.planId, ...pick(n, member) }); }}>
            {(["coaching", "nutrition", "kine", "ice"] as const).map((s) => { const o = list.filter((p) => p.service === s); return o.length ? <optgroup key={s} label={SERVICE_LABEL[s]}>{o.map((p) => <option key={p.id} value={p.id}>{p.name}, {money(priceOf(p.id, member))}</option>)}</optgroup> : null; })}
          </select>) },
        { name: "startDate", label: "Début", type: "date", required: true, half: true }, { name: "price", label: "Prix convenu", type: "money", required: true, half: true },
        { name: "paid", label: "Versé aujourd'hui", type: "money", required: true, half: true, help: "0 si rien n'est encaissé." }, { name: "method", label: "Mode de paiement", type: "select", half: true, options: cfg.paymentMethods.map((m) => ({ value: m, label: m })) },
        { name: "reference", label: "Référence", placeholder: "Numéro de chèque ou de virement", show: (v) => v.method !== cfg.paymentMethods[0] },
        { name: "dueDate", label: "Date prévue pour le solde", type: "date", show: (v) => parseMoney(v.paid || "0") < parseMoney(v.price || "0") },
      ]}
    >
      {(v) => {
        const p = plans.find((x) => x.id === Number(v.planId));
        if (!p || !isDate(v.startDate)) return null;
        const end = addDays(addMonths(v.startDate, p.durationMonths), p.durationDays - 1), rest = parseMoney(v.price || "0") - parseMoney(v.paid || "0");
        return <p className="rounded-md bg-raised px-3 py-2.5">Valable jusqu&apos;au <b>{fmtDate(end)}</b>, {p.sessions === null ? "accès illimité" : `${p.sessions} séance${p.sessions > 1 ? "s" : ""}`}.{rest > 0 && <> Reste à payer : <b className="num">{money(rest)}</b>.</>}</p>;
      }}
    </AutoForm>
  );
}
