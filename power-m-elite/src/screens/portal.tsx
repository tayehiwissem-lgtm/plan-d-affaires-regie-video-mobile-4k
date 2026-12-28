"use client";
import Link from "next/link";
import { useState } from "react";
import { CalendarDays, CalendarPlus, FileText, HeartPulse, House, MessageCircle, UserRound, Wallet } from "lucide-react";
import { cancelRequest, createRequest } from "@/actions/planning";
import { useApp } from "@/components/app-context";
import { AutoForm } from "@/components/form";
import { KpiPanel, MeasuresPanel, NotesPanel } from "@/components/follow-up";
import { invoiceState } from "@/components/invoice";
import { Mark } from "@/components/logo";
import { ThemeButton } from "@/components/shell";
import { Avatar, Badge, CatChip, ConfirmButton, cx, Empty, LinkButton, Meter, Panel, SheetButton, waLink } from "@/components/ui";
import { addDays, fmtDate, fmtLong, fmtTime } from "@/lib/dates";
import { BOOKING_LABEL, KIND_LABEL, SERVICE_LABEL, SUB_LABEL, SUB_TONE, type BookingStatus } from "@/lib/domain";
import type { MemberDetail } from "@/server/member-detail";
import { REQ, type RequestRow } from "./requests";

type Req = Omit<RequestRow, "memberId" | "name" | "categoryId">;
const TONE: Record<BookingStatus, "good" | "warn" | "bad" | "mute" | "info"> = { booked: "info", waitlist: "warn", present: "good", excused: "mute", unexcused: "bad", cancelled: "mute" };
const TABS = [["home", "Accueil", House], ["sessions", "Séances", CalendarDays], ["follow", "Suivi", HeartPulse], ["bills", "Paiements", Wallet]] as const;

export function PortalHeader() {
  const { demo, cfg } = useApp();
  return (
    <>
      <header className="slats sticky top-0 z-20 box-content flex h-14 items-center gap-2 border-b border-line bg-surface px-3 pt-[env(safe-area-inset-top)]"><Link href="/portail" className="flex min-w-0 flex-1 items-center gap-2"><Mark className="h-10" /><b className="wide truncate">{cfg.gymName}</b></Link><ThemeButton /><Link href="/portail/compte" aria-label="Mon compte" className="grid size-10 place-items-center rounded-md text-soft hover:bg-raised"><UserRound className="size-5" /></Link></header>
      {demo && <p className="border-b border-line bg-gold px-4 py-1.5 text-center text-sm font-semibold text-goldink">Données de démonstration</p>}
    </>
  );
}

export function PortalScreen({ d, now, requests, contact }: { d: MemberDetail; now: number; requests: Req[]; contact: { phone: string; name: string } }) {
  const { today, cfg, money } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("home");
  const m = d.row;
  const next = d.attendance.filter((a) => ["booked", "waitlist"].includes(a.status) && (a.date > today || (a.date === today && a.startMin + a.duration > now))).reverse();
  const past = d.attendance.filter((a) => !next.includes(a) && a.status !== "waitlist");
  const live = d.subs.filter((s) => ["active", "frozen", "upcoming", "exhausted"].includes(s.state)), rest = d.invoices.reduce((s, i) => s + i.rest, 0), pending = requests.filter((r) => r.status === "pending");
  const session = (a: MemberDetail["attendance"][number], big?: boolean) => <li key={a.id} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0"><span className="num w-13 shrink-0"><b className="block">{fmtTime(a.startMin)}</b><span className="text-sm text-soft">{a.duration} min</span></span><span className="min-w-0 flex-1"><b className="block truncate first-letter:uppercase">{big ? fmtLong(a.date) : fmtDate(a.date)}</b><span className="block truncate text-sm text-soft">{[a.title || KIND_LABEL[a.kind], a.coach, a.space].filter(Boolean).join(", ")}</span></span><Badge tone={TONE[a.status]}>{BOOKING_LABEL[a.status]}</Badge></li>;
  const ask = <SheetButton variant="primary" icon={CalendarPlus} label="Demander un créneau">{(close) => <AutoForm initial={{ kind: "private", date: addDays(today, 1), startMin: 1080, message: "" }} submit="Envoyer la demande" done="Demande envoyée. La salle vous répondra ici." onDone={close} onSubmit={(v) => createRequest({ kind: v.kind, date: v.date, startMin: v.startMin, message: v.message })}
    fields={[{ name: "kind", label: "Type de séance", type: "select", options: (["private", "kine", "ice"] as const).map((k) => ({ value: k, label: KIND_LABEL[k] })) }, { name: "date", label: "Date", type: "date", required: true, half: true }, { name: "startMin", label: "Heure", type: "time", required: true, half: true }, { name: "message", label: "Message", type: "textarea", rows: 3, placeholder: "Précisez une contrainte ou un autre horaire possible" }]} />}</SheetButton>;
  const packs = live.length ? live.map((s) => <Panel key={s.id}><div className="mb-3 flex items-start justify-between gap-2"><div><h2>{s.name}</h2><p className="text-sm text-soft">{SERVICE_LABEL[s.service]}, du {fmtDate(s.startDate)} au {fmtDate(s.endDate)}</p></div><Badge tone={SUB_TONE[s.state]}>{SUB_LABEL[s.state]}</Badge></div><Meter used={s.used} total={s.sessionsTotal} />{s.state === "active" && <p className="mt-2 text-sm text-soft">{s.daysLeft} jour{s.daysLeft > 1 ? "s" : ""} avant l&apos;échéance.</p>}</Panel>) : <div className="panel"><Empty>Aucun pack en cours. Contactez la salle pour renouveler.</Empty></div>;
  const reqs = requests.length > 0 && <Panel title="Mes demandes" flush><ul>{requests.map((r) => <li key={r.id} className="border-t border-line px-4 py-3 first:border-t-0"><div className="flex items-start justify-between gap-2"><p><b>{KIND_LABEL[r.kind]}</b><span className="block text-sm text-soft">{fmtLong(r.date)} à {fmtTime(r.startMin)}</span></p><Badge tone={REQ[r.status][0]}>{REQ[r.status][1]}</Badge></div>{r.reply && <p className="mt-1.5 rounded-md bg-raised px-3 py-2">{r.reply}</p>}{r.status === "pending" && <ConfirmButton small className="mt-2" label="Annuler la demande" confirm="Annuler la demande" message="La salle ne traitera plus cette demande." action={() => cancelRequest({ id: r.id })} done="Demande annulée." />}</li>)}</ul></Panel>;
  return (
    <>
      {tab === "home" && <div className="space-y-4">
        <div className="flex items-center gap-4"><Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={60} /><div className="min-w-0"><h1 className="truncate">Bonjour {m.firstName}</h1><CatChip id={m.categoryId} /></div></div>
        {rest > 0 && <button type="button" onClick={() => setTab("bills")} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[10px] bg-warn/15 px-4 py-3 text-start font-semibold"><span>Reste à payer</span><span className="num">{money(rest)}</span></button>}
        <div className="flex flex-wrap gap-2">{ask}{contact.phone && <LinkButton external icon={MessageCircle} href={waLink(contact.phone, cfg.phonePrefix)}>Écrire à la salle</LinkButton>}</div>
        <Panel title="Prochaine séance" flush>{next[0] ? <ul>{session(next[0], true)}</ul> : <Empty>Aucune séance planifiée.</Empty>}</Panel>
        {pending.length > 0 && reqs}{packs}
      </div>}
      {tab === "sessions" && <div className="space-y-4"><h1>Mes séances</h1>{ask}<Panel title="À venir" flush>{next.length ? <ul>{next.map((a) => session(a, true))}</ul> : <Empty>Aucune séance planifiée. Demandez un créneau, la salle vous répondra ici.</Empty>}</Panel>{reqs}<Panel title="Séances passées" flush>{past.length ? <ul className="max-h-[28rem] overflow-y-auto">{past.map((a) => session(a))}</ul> : <Empty>Votre historique apparaîtra après la première séance.</Empty>}</Panel></div>}
      {tab === "follow" && <div className="space-y-4"><h1>Mon suivi</h1>{d.nutritionGoal && <Panel title="Objectif nutritionnel"><p className="whitespace-pre-line">{d.nutritionGoal}</p></Panel>}<MeasuresPanel d={d} /><KpiPanel d={d} /><NotesPanel d={d} kind="nutrition" /></div>}
      {tab === "bills" && <div className="space-y-4"><h1>Mes paiements</h1><Panel title={rest > 0 ? `Reste à payer : ${money(rest)}` : "Tout est réglé"} flush>{d.invoices.length ? <ul>{d.invoices.map((i) => { const st = invoiceState(i, today); return <li key={i.id} className="border-t border-line px-4 py-3 first:border-t-0"><div className="flex items-start justify-between gap-3"><p className="min-w-0"><b className="block">{i.label}</b><span className="num text-sm text-soft">{i.number}, {fmtDate(i.date)}</span></p><p className="shrink-0 text-end"><b className="num block">{money(i.amount)}</b><Badge tone={st.tone}>{st.label}</Badge></p></div>{i.rest > 0 && <p className="mt-1 text-sm">Reste {money(i.rest)}, à régler avant le {fmtDate(i.dueDate)}.</p>}<div className="mt-2 flex flex-wrap gap-2"><LinkButton small icon={FileText} href={`/api/invoice/${i.id}`}>Facture</LinkButton>{i.payments.map((p) => <LinkButton key={p.id} small variant="ghost" icon={FileText} href={`/api/invoice/${i.id}?versement=${p.id}`}>Reçu {money(p.amount)}</LinkButton>)}</div></li>; })}</ul> : <Empty>Aucune facture.</Empty>}</Panel></div>}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"><div className="mx-auto grid max-w-3xl grid-cols-4">{TABS.map(([k, l, I]) => <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k); window.scrollTo(0, 0); }} className={cx("flex min-h-16 flex-col items-center justify-center gap-1 border-t-3 text-xs font-semibold", tab === k ? "border-gold text-ink" : "border-transparent text-soft")}><I className="size-6" />{l}</button>)}</div></nav>
    </>
  );
}
