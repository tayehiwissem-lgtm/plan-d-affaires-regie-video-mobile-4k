"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, MessageCircle, RefreshCw } from "lucide-react";
import { useApp } from "@/components/app-context";
import { SellForm } from "@/components/forms/sell";
import { seats, SessionSheet, sessionTitle } from "@/components/session-sheet";
import { QuickBar } from "@/components/shell";
import { Avatar, Badge, cx, Empty, LinkButton, PageHead, Panel, SheetButton, Stat, Stats, waLink } from "@/components/ui";
import { addDays, fmtDate, fmtLong, fmtTime } from "@/lib/dates";
import { KIND_SHORT } from "@/lib/domain";
import type { MemberRow } from "@/server/members";
import type { PlanningSession } from "@/server/planning";

export type DashboardData = { sessions: PlanningSession[]; members: MemberRow[]; now: number; finance: { income: number; expense: number; overdue: number; receivables: number } | null };

export function Dashboard({ data }: { data: DashboardData }) {
  const { user, today, money, categories, cfg } = useApp();
  const [sel, setSel] = useState<number | null>(null);
  const main = data.sessions.filter((s) => s.kind === "group" || s.kind === "private"), extra = data.sessions.filter((s) => s.kind !== "group" && s.kind !== "private");
  const live = data.members.filter((m) => !m.suspended && ((m.pack && ["active", "exhausted", "upcoming"].includes(m.pack.state)) || m.options.length > 0));
  const expiring = data.members.filter((m) => m.pack?.state === "active" && m.alerts.some((a) => a.text.startsWith("Expire"))).sort((a, b) => a.pack!.daysLeft - b.pack!.daysLeft);
  const low = data.members.filter((m) => m.pack && (m.pack.state === "active" || m.pack.state === "exhausted") && m.pack.remaining !== null && m.pack.remaining <= cfg.lowSessions).sort((a, b) => a.pack!.remaining! - b.pack!.remaining!);
  const unpaid = data.members.filter((m) => m.payStatus === "overdue").sort((a, b) => b.balance! - a.balance!);
  return (
    <>
      <PageHead title={`Bonjour ${user.name}`} sub={fmtLong(today)} />
      <QuickBar />
      {data.finance && (
        <Stats>
          <Stat label="Encaissé ce mois" value={money(data.finance.income, true)} note={<span className="inline-flex items-center gap-1"><ArrowUpRight className="size-4 text-good" />Recettes</span>} href="/finances?onglet=recettes" />
          <Stat label="Dépensé ce mois" value={money(data.finance.expense, true)} note={<span className="inline-flex items-center gap-1"><ArrowDownRight className="size-4 text-bad" />Dépenses</span>} href="/finances?onglet=depenses" />
          <Stat label="Impayés en retard" value={money(data.finance.overdue, true)} tone={data.finance.overdue ? "bad" : undefined} note={unpaid.length ? `${unpaid.length} adhérent${unpaid.length > 1 ? "s" : ""}` : "Aucun retard"} href="/adherents?paiement=overdue" />
          <Stat label="Total à encaisser" value={money(data.finance.receivables, true)} note="Échéances à venir comprises" href="/finances?onglet=recettes&etat=ouvert" />
        </Stats>
      )}
      <div className="grid items-start gap-5 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-5">
          <Panel title="Coaching du jour" flush action={<LinkButton href="/planning" variant="ghost" small>Ouvrir le planning</LinkButton>}>
            {main.length ? <ul>{main.map((s) => <SessionRow key={s.id} s={s} now={data.now} onClick={() => setSel(s.id)} />)}</ul> : <Empty>Aucune séance de coaching aujourd&apos;hui.</Empty>}
          </Panel>
          <Panel title="Kinésie, bain de glace et nutrition" flush>
            {extra.length ? <ul>{extra.map((s) => <SessionRow key={s.id} s={s} now={data.now} onClick={() => setSel(s.id)} />)}</ul> : <Empty>Aucun créneau de soin ou de récupération aujourd&apos;hui.</Empty>}
          </Panel>
        </div>
        <div className="min-w-0 space-y-5">
          <Panel title="Adhérents actifs">
            <ul className="space-y-1">
              {categories.filter((c) => !c.archived || live.some((m) => m.categoryId === c.id)).map((c) => { const n = live.filter((m) => m.categoryId === c.id).length; return <li key={c.id}><Link href={`/adherents?categorie=${c.id}`} className="flex min-h-10 items-center gap-3 rounded-md hover:bg-raised"><span className="h-6 w-1.5 rounded-full" style={{ background: c.color }} /><span className="flex-1">{c.name}</span><b className="num wide text-lg">{n}</b></Link></li>; })}
              <li className="flex items-center gap-3 border-t border-line pt-2 font-semibold"><span className="flex-1">Total</span><b className="num wide text-lg">{live.length}</b></li>
            </ul>
          </Panel>
          <People title="Packs qui expirent" list={expiring} empty="Aucun pack n'expire dans les prochains jours." info={(m) => `${m.pack!.name}, fin le ${fmtDate(m.pack!.endDate)}`} badge={(m) => <Badge tone={m.pack!.daysLeft <= 3 ? "bad" : "warn"}>{m.pack!.daysLeft === 0 ? "Aujourd'hui" : `${m.pack!.daysLeft} j`}</Badge>} text={(m) => `Bonjour ${m.firstName}, votre ${m.pack!.name} se termine le ${fmtDate(m.pack!.endDate)}. Souhaitez-vous le renouveler ? ${cfg.gymName}`} />
          <People title="Presque plus de séances" list={low} empty="Tous les compteurs sont confortables." info={(m) => m.pack!.name} badge={(m) => <Badge tone={m.pack!.remaining! <= 0 ? "bad" : "warn"}>{m.pack!.remaining! <= 0 ? "Épuisé" : `${m.pack!.remaining} rest.`}</Badge>} text={(m) => `Bonjour ${m.firstName}, il vous reste ${Math.max(0, m.pack!.remaining!)} séance(s) sur votre ${m.pack!.name}. Souhaitez-vous le renouveler ? ${cfg.gymName}`} />
          {data.finance && <People title="Impayés" list={unpaid} noRenew empty="Aucun paiement en retard." info={(m) => `Échéance du ${fmtDate(m.nextDue)}`} badge={(m) => <b className="num text-bad">{money(m.balance!)}</b>} text={(m) => `Bonjour ${m.firstName}, il reste ${money(m.balance!)} à régler sur votre abonnement. Merci de passer à l'accueil. ${cfg.gymName}`} />}
        </div>
      </div>
      <SessionSheet session={data.sessions.find((s) => s.id === sel) ?? null} onClose={() => setSel(null)} />
    </>
  );
}

export function SessionRow({ s, onClick, now, showDate }: { s: PlanningSession; onClick: () => void; now?: number; showDate?: boolean }) {
  const { cat } = useApp();
  const n = seats(s), current = now !== undefined && now >= s.startMin && now < s.startMin + s.duration, past = now !== undefined && now >= s.startMin + s.duration;
  return (
    <li className="border-t border-line first:border-t-0">
      <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 py-2 ps-4 pe-4 text-start hover:bg-raised md:ps-5 md:pe-5">
        <span className="h-11 w-1.5 shrink-0 rounded-full" style={{ background: cat(s.categoryId).color }} />
        <span className="num w-14 shrink-0"><b className="block">{fmtTime(s.startMin)}</b><span className="text-sm text-soft">{showDate ? fmtDate(s.date, { day: "numeric", month: "short" }) : fmtTime(s.startMin + s.duration)}</span></span>
        <span className="min-w-0 flex-1"><b className="block truncate">{sessionTitle(s)}</b><span className="block truncate text-sm text-soft">{[KIND_SHORT[s.kind], s.categoryId && cat(s.categoryId).name, s.coachName].filter(Boolean).join(", ")}</span></span>
        <span className="flex shrink-0 flex-col items-end gap-1">{current && <Badge tone="good">En cours</Badge>}{n.taken > 0 && n.checked === n.taken ? <Badge tone="good">Pointé</Badge> : past && n.taken > 0 ? <Badge tone="warn">À pointer</Badge> : null}<span className={cx("num text-sm", n.taken >= s.capacity ? "font-semibold" : "text-soft")}>{n.taken}/{s.capacity}{n.waiting > 0 && ` +${n.waiting}`}</span></span>
      </button>
    </li>
  );
}

function People({ title, list, empty, info, badge, text, noRenew }: { title: string; list: MemberRow[]; empty: string; info: (m: MemberRow) => string; badge: (m: MemberRow) => React.ReactNode; text: (m: MemberRow) => string; noRenew?: boolean }) {
  const { user, cfg } = useApp();
  const [all, setAll] = useState(false);
  return (
    <Panel title={title} flush action={<b className="num text-soft">{list.length}</b>}>
      {!list.length && <Empty>{empty}</Empty>}
      <ul>{(all ? list : list.slice(0, 4)).map((m) => (
        <li key={m.id} className="flex items-center gap-3 border-t border-line px-4 py-2 first:border-t-0 md:px-5">
          <Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={34} />
          <Link href={`/adherents/${m.id}`} className="min-w-0 flex-1 hover:underline"><b className="block truncate text-sm">{m.name}</b><span className="block truncate text-sm text-soft">{info(m)}</span></Link>
          {badge(m)}
          <span className="flex">{m.phone && <a href={waLink(m.phone, cfg.phonePrefix, text(m))} target="_blank" rel="noreferrer" aria-label={`Relancer ${m.name} sur WhatsApp`} title="Relancer sur WhatsApp" className="grid size-9 place-items-center rounded-md text-soft hover:bg-raised"><MessageCircle className="size-4.5" /></a>}
            {!noRenew && user.role === "admin" && <SheetButton iconOnly icon={RefreshCw} label={`Renouveler le pack de ${m.name}`} className="!size-9">{(close) => <SellForm memberId={m.id} planId={m.pack!.planId} service="coaching" startDate={m.pack!.state === "active" && m.pack!.remaining !== null && m.pack!.remaining <= 0 ? undefined : addDays(m.pack!.endDate, 1)} close={close} />}</SheetButton>}</span>
        </li>))}</ul>
      {list.length > 4 && <button type="button" onClick={() => setAll(!all)} className="w-full border-t border-line py-2.5 text-sm font-semibold text-soft hover:text-ink">{all ? "Réduire" : `Voir les ${list.length}`}</button>}
    </Panel>
  );
}
