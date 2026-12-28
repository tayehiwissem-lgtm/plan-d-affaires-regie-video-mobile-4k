"use client";
import Link from "next/link";
import { useState } from "react";
import { CalendarPlus, Plus } from "lucide-react";
import { useApp } from "@/components/app-context";
import { SellForm } from "@/components/forms/sell";
import { SessionForm } from "@/components/forms/session";
import { SessionSheet } from "@/components/session-sheet";
import { Avatar, Badge, Empty, Meter, PageHead, Panel, SheetButton, Stat, Stats, TabLinks } from "@/components/ui";
import { addDays, fmtDate } from "@/lib/dates";
import { SERVICE_LABEL, SUB_LABEL, SUB_TONE, type Service } from "@/lib/domain";
import type { MemberRow } from "@/server/members";
import type { PlanningSession } from "@/server/planning";
import { SessionRow } from "./dashboard";

const TXT = { nutrition: ["Aucun suivi nutritionnel en cours.", "Planifier une consultation"], kine: ["Aucun adhérent en kinésithérapie.", "Planifier une séance"], ice: ["Aucun accès au bain de glace en cours.", "Réserver un bain"], coaching: ["", ""] } as const;
export function ExtrasScreen({ service, members, sessions, income }: { service: Exclude<Service, "coaching">; members: MemberRow[]; sessions: PlanningSession[]; income: number | null }) {
  const { user, money } = useApp();
  const [sel, setSel] = useState<number | null>(null);
  const admin = user.role === "admin";
  const sub = (m: MemberRow) => m.extras.find((x) => x.service === service);
  const live = members.filter((m) => m.options.includes(service)), past = members.filter((m) => !m.options.includes(service) && sub(m));
  const row = (m: MemberRow) => { const s = sub(m)!; return (
    <li key={m.id} className="grid items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3 first:border-t-0 md:grid-cols-[1.2fr_1.3fr_auto] md:px-5">
      <Link href={`/adherents/${m.id}?onglet=extras`} className="flex min-w-0 items-center gap-3 hover:underline"><Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={38} /><span className="min-w-0"><b className="block truncate">{m.name}</b><span className="block truncate text-sm text-soft">Fin le {fmtDate(s.endDate)}, {s.name}</span></span></Link>
      <Meter used={s.used} total={s.sessionsTotal} />
      <div className="flex items-center gap-2 justify-self-end"><Badge tone={SUB_TONE[s.state]}>{SUB_LABEL[s.state]}</Badge>{admin && <SheetButton small label="Renouveler" title={`${SERVICE_LABEL[service]}, ${m.name}`}>{(close) => <SellForm memberId={m.id} service={service} planId={s.planId} startDate={s.state === "active" && s.remaining === null ? addDays(s.endDate, 1) : undefined} close={close} />}</SheetButton>}</div>
    </li>); };
  return (
    <>
      <PageHead title={admin ? "Extras" : SERVICE_LABEL[service]} sub={admin ? "Nutrition, kinésie et récupération" : undefined}>
        <SheetButton icon={CalendarPlus} label={TXT[service][1]}>{(close) => <SessionForm initial={{ kind: service }} close={close} />}</SheetButton>
        {admin && <SheetButton icon={Plus} variant="primary" label="Vendre cette option" title={SERVICE_LABEL[service]}>{(close) => <SellForm service={service} close={close} />}</SheetButton>}
      </PageHead>
      {admin && <TabLinks current={service} tabs={(["nutrition", "kine", "ice"] as const).map((k) => ({ key: k, label: SERVICE_LABEL[k], href: `/extras?service=${k}` }))} />}
      <Stats className={income === null ? "grid-cols-2" : "grid-cols-2 md:grid-cols-3"}><Stat label="Adhérents suivis" value={live.length} /><Stat label="Créneaux sur 14 jours" value={sessions.length} />{income !== null && <Stat label="Encaissé ce mois" value={money(income)} />}</Stats>
      <div className="grid items-start gap-5 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5"><Panel title="En cours" flush>{live.length ? <ul>{live.map(row)}</ul> : <Empty>{TXT[service][0]}</Empty>}</Panel>{past.length > 0 && <Panel title="Terminés" flush><ul>{past.map(row)}</ul></Panel>}</div>
        <Panel title="Prochains créneaux" flush>{sessions.length ? <ul>{sessions.map((s) => <SessionRow key={s.id} s={s} showDate onClick={() => setSel(s.id)} />)}</ul> : <Empty>Aucun créneau planifié dans les deux semaines.</Empty>}</Panel>
      </div>
      <SessionSheet session={sessions.find((s) => s.id === sel) ?? null} onClose={() => setSel(null)} />
    </>
  );
}
