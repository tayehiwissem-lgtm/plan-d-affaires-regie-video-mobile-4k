"use client";
import { useRouter } from "next/navigation";
import { EMBED } from "@/lib/embed";
import { useState } from "react";
import { Archive, CalendarPlus, MessageCircle, Pause, Pencil, Phone, Play, Plus, RefreshCw, Settings2, SlidersHorizontal, XCircle } from "lucide-react";
import { adjustSub, cancelSub, closePortal, editSub, freeze, openPortal, resume, saveNutritionGoal, savePrivateNotes, setMemberFlag } from "@/actions/members";
import { useApp, useRun } from "@/components/app-context";
import { AutoForm } from "@/components/form";
import { GoalsPanel, KpiPanel, MeasuresPanel, NotesPanel } from "@/components/follow-up";
import { MemberForm } from "@/components/forms/member";
import { SellForm } from "@/components/forms/sell";
import { SessionForm } from "@/components/forms/session";
import { InvoiceList } from "@/components/invoice";
import { Avatar, Badge, Button, CatChip, ConfirmButton, Empty, LinkButton, Meter, Panel, Segmented, SheetButton, waLink } from "@/components/ui";
import { addDays, age, DAYS, diffDays, fmtDate, fmtTime, startOfWeek } from "@/lib/dates";
import { BOOKING_LABEL, COACHING_LABEL, KIND_SHORT, SERVICE_LABEL, STATUS_LABEL, STATUS_TONE, SUB_LABEL, SUB_TONE, type Service } from "@/lib/domain";
import type { MemberDetail } from "@/server/member-detail";

type Tab = "profil" | "packs" | "suivi" | "extras" | "paiements";
export function MemberScreen({ d, tab: init }: { d: MemberDetail; tab?: string }) {
  const { user, cfg } = useApp();
  const m = d.row, admin = user.role === "admin", staff = admin || user.role === "coach";
  const tabs: { value: Tab; label: string }[] = [{ value: "profil", label: "Profil" }, { value: "packs", label: "Packs" }, ...(staff ? [{ value: "suivi" as const, label: "Suivi" }] : []), ...(user.role !== "coach" ? [{ value: "extras" as const, label: user.role === "practitioner" ? "Suivi" : "Extras" }] : []), ...(admin ? [{ value: "paiements" as const, label: "Paiements" }] : [])];
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t.value === init)?.value ?? "profil");
  return (
    <>
      <header className="panel relative mb-4 overflow-hidden">
        <CatBand id={m.categoryId} />
        <div className="flex flex-wrap items-center gap-4 p-4 ps-6 md:p-5 md:ps-7">
          <Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={72} />
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="break-words">{m.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2"><CatChip id={m.categoryId} solid /><Badge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Badge>{d.archived && <Badge>Archivé</Badge>}{m.alerts.filter((a) => a.text !== "Impayé" || m.status !== "unpaid").map((a) => <Badge key={a.text} tone={a.tone}>{a.text}</Badge>)}</div>
          </div>
          <div className="flex w-full flex-wrap gap-2 md:w-auto">
            {m.phone && <><LinkButton external icon={Phone} href={`tel:${m.phone.replace(/\s/g, "")}`}>Appeler</LinkButton><LinkButton external icon={MessageCircle} href={waLink(m.phone, cfg.phonePrefix)}>WhatsApp</LinkButton></>}
            <SheetButton label="Planifier" title={`Planifier une séance pour ${m.firstName}`} icon={CalendarPlus}>{(close) => <SessionForm initial={{ memberIds: [m.id], categoryId: m.categoryId, ...(user.role !== "practitioner" && { kind: m.coachingType === "group" ? "group" : "private" }) }} close={close} />}</SheetButton>
            {staff && <SheetButton label="Modifier" title="Modifier la fiche" icon={Pencil}>{(close) => <MemberForm close={close} initial={{ id: m.id, firstName: m.firstName, lastName: m.lastName, phone: m.phone, email: m.email, birthDate: d.birthDate, photoFileId: m.photo, categoryId: m.categoryId, coachingType: m.coachingType, timePrefs: m.timePrefs, timeNote: d.timeNote, dayPrefs: m.dayPrefs, objectives: d.objectives, medicalNotes: d.medicalNotes, joinedOn: m.joinedOn }} />}</SheetButton>}
          </div>
        </div>
      </header>
      <div className="mb-4 md:w-fit"><Segmented label="Sections de la fiche" value={tab} onChange={setTab} options={tabs} /></div>
      {tab === "profil" && <Profile d={d} />}
      {tab === "packs" && <Packs d={d} subs={d.subs.filter((s) => user.role === "practitioner" || s.service === "coaching")} />}
      {tab === "suivi" && <div className="grid items-start gap-4 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-2"><MeasuresPanel d={d} canEdit /><KpiPanel d={d} canEdit /><GoalsPanel d={d} canEdit /><Regularity d={d} /><div className="lg:col-span-2"><NotesPanel d={d} kind="progress" canEdit /></div></div>}
      {tab === "extras" && <Extras d={d} />}
      {tab === "paiements" && <Payments d={d} />}
    </>
  );
}
function CatBand({ id }: { id: number }) {
  const { cat } = useApp();
  return <span className="absolute inset-y-0 start-0 w-2" style={{ background: cat(id).color }} />;
}
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="grid grid-cols-[8.5rem_1fr] gap-3 border-t border-line py-2.5 first:border-t-0"><dt className="text-soft">{label}</dt><dd className="min-w-0 break-words">{children || <span className="text-soft">Non renseigné</span>}</dd></div>;

function Profile({ d }: { d: MemberDetail }) {
  const { user, cfg } = useApp();
  const router = useRouter();
  const { run } = useRun();
  const m = d.row, admin = user.role === "admin", years = age(d.birthDate, d.today);
  return (
    <div className="grid items-start gap-4 [&>*]:min-w-0 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-2">
      <Panel title="Informations">
        <dl>
          <Row label="Téléphone">{m.phone}</Row><Row label="Email">{m.email && <a className="underline" href={`mailto:${m.email}`}>{m.email}</a>}</Row><Row label="Naissance">{d.birthDate && `${fmtDate(d.birthDate)} (${years} ans)`}</Row><Row label="Coaching">{COACHING_LABEL[m.coachingType]}</Row>
          <Row label="Plages horaires">{[...m.timePrefs.map((k) => cfg.timeRanges.find((r) => r.key === k)?.label ?? k), d.timeNote].filter(Boolean).join(", ")}</Row><Row label="Jours favoris">{m.dayPrefs.map((x) => DAYS[x - 1]).join(", ")}</Row><Row label="Options actives">{m.options.map((o) => SERVICE_LABEL[o]).join(", ") || "Aucune"}</Row><Row label="Inscription">{fmtDate(m.joinedOn)}</Row><Row label="Dernière présence">{fmtDate(m.lastPresence) || "Aucune"}</Row>
        </dl>
      </Panel>
      <div className="space-y-4">
        {d.medicalNotes && <section className="rounded-[10px] border border-warn/50 bg-warn/12 p-4"><h2 className="mb-1">Précautions médicales</h2><p className="whitespace-pre-line">{d.medicalNotes}</p></section>}
        <Panel title="Objectifs sportifs"><p className="whitespace-pre-line">{d.objectives || <span className="text-soft">Non renseignés. Complétez-les avec « Modifier ».</span>}</p></Panel>
        {admin && <Panel title="Notes privées" action={<SheetButton small icon={Pencil} label="Modifier" title="Notes privées">{(close) => <AutoForm submit="Enregistrer" done="Notes enregistrées." onDone={close} initial={{ privateNotes: d.privateNotes }} onSubmit={(v) => savePrivateNotes({ id: m.id, privateNotes: v.privateNotes })} fields={[{ name: "privateNotes", label: "Notes", type: "textarea", rows: 6, help: "Visibles uniquement par la direction." }]} />}</SheetButton>}><p className="whitespace-pre-line">{d.privateNotes || <span className="text-soft">Aucune note. Elles restent visibles par la direction seulement.</span>}</p></Panel>}
        {admin && !EMBED && <Portal d={d} />}
        {admin && <div className="flex flex-wrap gap-2">
          <Button icon={m.suspended ? Play : Pause} onClick={() => run(setMemberFlag({ id: m.id, suspended: !m.suspended }), m.suspended ? "Adhérent réactivé." : "Adhérent suspendu.")}>{m.suspended ? "Réactiver l'adhérent" : "Suspendre l'adhérent"}</Button>
          {d.archived ? <Button icon={Archive} onClick={() => run(setMemberFlag({ id: m.id, archived: false }), "Adhérent restauré.")}>Restaurer la fiche</Button> : <ConfirmButton icon={Archive} label="Archiver la fiche" message={`${m.name} disparaîtra de l'annuaire et du planning. L'historique et les paiements sont conservés.`} action={() => setMemberFlag({ id: m.id, archived: true })} done="Fiche archivée." onDone={() => router.push("/adherents")} />}
        </div>}
      </div>
    </div>
  );
}
function Portal({ d }: { d: MemberDetail }) {
  const { cfg } = useApp();
  const m = d.row;
  return (
    <Panel title="Accès au portail">
      <p className="mb-3">{d.portal ? <>Ouvert avec l&apos;adresse <b>{d.portal.email}</b>.</> : <span className="text-soft">{m.firstName} pourra consulter son planning, son solde et demander un créneau.</span>}</p>
      <div className="flex flex-wrap gap-2">
        <SheetButton label={d.portal ? "Nouveau mot de passe" : "Ouvrir l'accès"} title="Accès au portail">{(close) => <NewAccess close={close} email={d.portal?.email ?? m.email} create={(email) => openPortal({ memberId: m.id, email })} message={(e, p) => `Bonjour ${m.firstName}, votre espace ${cfg.gymName} : ${location.origin}\nEmail : ${e}\nMot de passe provisoire : ${p}`} phone={m.phone} />}</SheetButton>
        {d.portal && <ConfirmButton variant="ghost" label="Fermer l'accès" message={`${m.name} ne pourra plus se connecter au portail.`} action={() => closePortal({ memberId: m.id })} done="Accès fermé." />}
      </div>
    </Panel>
  );
}
/** Le mot de passe provisoire n'est montré qu'ici : il n'est jamais enregistré en clair. */
export function NewAccess({ email, create, message, phone, close }: { email: string; create: (email: string) => ReturnType<typeof openPortal>; message: (email: string, pw: string) => string; phone: string; close: () => void }) {
  const { cfg, toast } = useApp();
  const [r, setR] = useState<{ email: string; password: string } | null>(null);
  if (!r) return <AutoForm initial={{ email }} submit="Créer l'accès" onSubmit={(v) => create(v.email)} onDone={(x) => setR(x)} fields={[{ name: "email", label: "Email de connexion", type: "email", required: true, help: "Un mot de passe provisoire sera créé, à changer à la première connexion." }]} />;
  return (
    <div className="space-y-4">
      <p>Transmettez ces identifiants maintenant : le mot de passe ne sera plus affiché.</p>
      <dl className="rounded-md bg-raised p-4"><dt className="text-sm text-soft">Email</dt><dd className="mb-2 font-bold">{r.email}</dd><dt className="text-sm text-soft">Mot de passe provisoire</dt><dd className="wide text-lg font-bold select-all">{r.password}</dd></dl>
      <div className="flex flex-wrap gap-2">{phone && <Button variant="primary" icon={MessageCircle} onClick={() => window.open(waLink(phone, cfg.phonePrefix, message(r.email, r.password)), "_blank", "noopener")}>Envoyer par WhatsApp</Button>}<Button onClick={() => navigator.clipboard.writeText(message(r.email, r.password)).then(() => toast("Identifiants copiés."))}>Copier</Button><Button variant="ghost" onClick={close}>Terminé</Button></div>
    </div>
  );
}

function Packs({ d, subs }: { d: MemberDetail; subs: MemberDetail["subs"] }) {
  const { user } = useApp();
  const live = subs.filter((s) => ["active", "frozen", "exhausted", "upcoming"].includes(s.state)), old = subs.filter((s) => !live.includes(s));
  return (
    <div className="space-y-4">
      {user.role === "admin" && <SheetButton variant="primary" icon={Plus} label="Vendre une offre">{(close) => <SellForm memberId={d.row.id} close={close} />}</SheetButton>}
      {!live.length && <div className="panel"><Empty>Aucun pack en cours.</Empty></div>}
      {live.map((s) => <SubCard key={s.id} s={s} d={d} />)}
      {old.length > 0 && <Panel title="Packs précédents" flush><ul className="divide-y divide-line">{old.map((s) => <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 md:px-5"><b className="flex-1 basis-40">{s.name}</b><span className="num text-sm text-soft">{fmtDate(s.startDate)} au {fmtDate(s.endDate)}, {s.used}{s.sessionsTotal !== null && ` sur ${s.sessionsTotal}`} séances</span><Badge tone={SUB_TONE[s.state]}>{SUB_LABEL[s.state]}</Badge>{user.role === "admin" && s.planId && <Renew s={s} d={d} small />}</li>)}</ul></Panel>}
    </div>
  );
}
function Renew({ s, d, small }: { s: MemberDetail["subs"][number]; d: MemberDetail; small?: boolean }) {
  return <SheetButton small={small} variant={small ? "secondary" : "primary"} icon={RefreshCw} label="Renouveler" title={`Renouveler ${s.name}`}>{(close) => <SellForm memberId={d.row.id} planId={s.planId} service={s.service} startDate={s.state === "active" || s.state === "frozen" ? addDays(s.endDate, 1) : undefined} close={close} />}</SheetButton>;
}
function SubCard({ s, d }: { s: MemberDetail["subs"][number]; d: MemberDetail }) {
  const { user, today, money } = useApp();
  const { run } = useRun();
  const [more, setMore] = useState(false);
  const admin = user.role === "admin", log = d.history.filter((h) => h.subscriptionId === s.id);
  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><h2>{s.name}</h2><p className="num text-soft">{fmtDate(s.startDate)} au {fmtDate(s.endDate)}{s.state === "active" && `, ${s.daysLeft} jour${s.daysLeft > 1 ? "s" : ""} restant${s.daysLeft > 1 ? "s" : ""}`}{s.price ? `, ${money(s.price)}` : ""}</p></div><Badge tone={SUB_TONE[s.state]}>{SUB_LABEL[s.state]}</Badge></div>
      <Meter used={s.used} total={s.sessionsTotal} />
      {s.freezes.map((f) => <p key={f.id} className="mt-3 rounded-md bg-info/12 px-3 py-2 text-sm">Gelé du {fmtDate(f.startDate)} au {fmtDate(f.endDate)}{f.reason && ` : ${f.reason}`}. Échéance reportée de {diffDays(f.startDate, f.endDate) + 1} jours.</p>)}
      <div className="mt-4 flex flex-wrap gap-2">
        {admin && !s.parentId && s.planId && <Renew s={s} d={d} />}
        {admin && !s.parentId && (s.freezes.some((f) => f.endDate >= today) ? <Button icon={Play} onClick={() => run(resume({ id: s.id }), "Pack réactivé, échéance ajustée.")}>Reprendre maintenant</Button> : s.state !== "upcoming" && (
          <SheetButton icon={Pause} label="Geler" title={`Geler ${s.name}`}>{(close) => <AutoForm submit="Geler le pack" done={(x) => `Pack gelé. Nouvelle échéance : ${fmtDate((x as { endDate: string }).endDate)}.`} onDone={close} initial={{ startDate: today, endDate: addDays(today, 13), reason: "Blessure" }} onSubmit={(v) => freeze({ id: s.id, startDate: v.startDate, endDate: v.endDate, reason: v.reason })}
            fields={[{ name: "startDate", label: "Du", type: "date", required: true, half: true }, { name: "endDate", label: "Au (inclus)", type: "date", required: true, half: true }, { name: "reason", label: "Motif", placeholder: "Blessure, déplacement, stage d'arbitrage" }]}>{(v) => v.startDate && v.endDate >= v.startDate ? <p className="rounded-md bg-raised px-3 py-2.5">L&apos;échéance passera du {fmtDate(s.endDate)} au <b>{fmtDate(addDays(s.endDate, diffDays(v.startDate, v.endDate) + 1))}</b>.</p> : null}</AutoForm>}</SheetButton>))}
        {user.role !== "practitioner" && <SheetButton icon={SlidersHorizontal} label="Ajuster le compteur">{(close) => <AutoForm submit="Enregistrer l'ajustement" done="Compteur ajusté." onDone={close} initial={{ op: "use", n: 1, usedOn: today, label: "Séance hors planning" }} onSubmit={(v) => adjustSub({ id: s.id, quantity: (v.op === "use" ? 1 : -1) * v.n, usedOn: v.usedOn, label: v.label })} fields={[{ name: "op", label: "Opération", type: "select", options: [{ value: "use", label: "Décompter des séances" }, { value: "give", label: "Rendre des séances" }] }, { name: "n", label: "Nombre", type: "number", required: true, half: true }, { name: "usedOn", label: "Date", type: "date", required: true, half: true }, { name: "label", label: "Motif", required: true }]} />}</SheetButton>}
        {admin && <SheetButton icon={Settings2} label="Corriger" title={`Corriger ${s.name}`}>{(close) => <AutoForm submit="Enregistrer" done="Pack corrigé." onDone={close} initial={{ startDate: s.startDate, endDate: s.endDate, sessionsTotal: s.sessionsTotal, countUnexcused: s.countUnexcused }} onSubmit={(v) => editSub({ id: s.id, startDate: v.startDate, endDate: v.endDate, sessionsTotal: v.sessionsTotal, countUnexcused: v.countUnexcused })} fields={[{ name: "startDate", label: "Début", type: "date", required: true, half: true }, { name: "endDate", label: "Fin", type: "date", required: true, half: true }, { name: "sessionsTotal", label: "Séances incluses", type: "number", help: "Vide : accès illimité." }, { name: "countUnexcused", label: "Décompter les absences non excusées", type: "toggle" }]} />}</SheetButton>}
        {admin && <ConfirmButton variant="ghost" icon={XCircle} label="Résilier" message={`${s.name} s'arrête immédiatement, avantages inclus compris. Sa facture est annulée si aucun versement n'a été reçu.`} action={() => cancelSub({ id: s.id })} done={(x) => (x.invoiceCancelled ? "Pack résilié et facture annulée." : "Pack résilié.")} />}
      </div>
      {log.length > 0 && <details className="mt-4 border-t border-line pt-3" open={more} onToggle={(e) => setMore(e.currentTarget.open)}><summary className="font-semibold">Historique des séances ({log.length})</summary><ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto">{log.map((h) => <li key={h.id} className="flex items-baseline justify-between gap-3 py-2"><span>{h.label}<span className="num block text-sm text-soft">Validé le {new Date(h.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}{h.by && ` par ${h.by}`}</span></span><span className="num shrink-0 text-end">{fmtDate(h.usedOn)}<b className="block text-sm">{h.quantity > 0 ? "−" : "+"}{Math.abs(h.quantity)}</b></span></li>)}</ul></details>}
    </Panel>
  );
}

export function Regularity({ d }: { d: MemberDetail }) {
  const { today, cat } = useApp();
  const week = startOfWeek(today), weeks = Array.from({ length: 12 }, (_, i) => addDays(week, (i - 11) * 7));
  const done = d.attendance.filter((a) => ["present", "excused", "unexcused"].includes(a.status) && a.date >= weeks[0]), here = done.filter((a) => a.status === "present");
  const n = weeks.map((w) => here.filter((a) => a.date >= w && a.date <= addDays(w, 6)).length), max = Math.max(3, ...n);
  return (
    <Panel title="Régularité">
      <p className="mb-3"><b className="num wide text-xl">{done.length ? Math.round((here.length / done.length) * 100) : 0} %</b><span className="text-soft"> de présence sur 12 semaines, {here.length} séance{here.length > 1 ? "s" : ""}, {done.filter((a) => a.status === "unexcused").length} absence(s) non excusée(s)</span></p>
      <div className="flex h-20 items-end gap-1" role="img" aria-label={`Séances par semaine : ${n.join(", ")}`}>{n.map((v, i) => <div key={i} title={`Semaine du ${fmtDate(weeks[i])} : ${v} séance(s)`} className="flex h-full flex-1 flex-col justify-end"><span className="num text-center text-xs text-soft">{v || ""}</span><div className="rounded-t" style={{ height: `${Math.max(3, (v / max) * 75)}%`, background: v ? cat(d.row.categoryId).color : "var(--line)" }} /></div>)}</div>
      <p className="mt-1 flex justify-between text-xs text-soft"><span>{fmtDate(weeks[0], { day: "numeric", month: "short" })}</span><span>Cette semaine</span></p>
      {d.attendance.length > 0 && <details className="mt-3"><summary className="font-semibold">Toutes les séances</summary><AttendanceList d={d} /></details>}
    </Panel>
  );
}
export function AttendanceList({ d, limit }: { d: MemberDetail; limit?: number }) {
  return <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto">{d.attendance.slice(0, limit).map((a) => <li key={a.id} className="flex items-center justify-between gap-3 py-2"><span><b className="num">{fmtDate(a.date)}, {fmtTime(a.startMin)}</b><span className="block text-sm text-soft">{KIND_SHORT[a.kind]}{a.title && `, ${a.title}`}{a.coach && `, ${a.coach}`}</span></span><Badge tone={a.status === "present" ? "good" : a.status === "unexcused" ? "bad" : a.status === "excused" ? "info" : "mute"}>{BOOKING_LABEL[a.status]}</Badge></li>)}</ul>;
}

function Extras({ d }: { d: MemberDetail }) {
  const { user } = useApp();
  const list = (user.role === "practitioner" ? [user.specialty] : ["nutrition", "kine", "ice"]) as Service[];
  const [cur, setCur] = useState<Service>(list.find((s) => d.row.options.includes(s)) ?? list[0]);
  const subs = d.subs.filter((s) => s.service === cur), live = subs.filter((s) => ["active", "frozen", "exhausted", "upcoming"].includes(s.state)), admin = user.role === "admin";
  return (
    <div className="space-y-4">
      {list.length > 1 && <div className="w-fit max-w-full"><Segmented label="Service" value={cur} onChange={setCur} options={list.map((s) => ({ value: s, label: SERVICE_LABEL[s] }))} /></div>}
      {!live.length && <div className="panel"><Empty action={admin && <SheetButton variant="primary" icon={Plus} label="Activer cette option">{(close) => <SellForm memberId={d.row.id} service={cur} close={close} />}</SheetButton>}>{d.row.firstName} n&apos;a pas d&apos;option « {SERVICE_LABEL[cur]} » en cours.</Empty></div>}
      {live.map((s) => <SubCard key={s.id} s={s} d={d} />)}
      {live.length > 0 && admin && <SheetButton icon={Plus} label="Vendre à nouveau">{(close) => <SellForm memberId={d.row.id} service={cur} close={close} />}</SheetButton>}
      {cur === "nutrition" && <><Panel title="Objectif nutritionnel" action={<SheetButton small icon={Pencil} label="Modifier" title="Objectif nutritionnel">{(close) => <AutoForm submit="Enregistrer" done="Objectif enregistré." onDone={close} initial={{ nutritionGoal: d.nutritionGoal }} onSubmit={(v) => saveNutritionGoal({ id: d.row.id, nutritionGoal: v.nutritionGoal })} fields={[{ name: "nutritionGoal", label: "Objectif", type: "textarea" }]} />}</SheetButton>}><p>{d.nutritionGoal || <span className="text-soft">À définir lors de la première consultation.</span>}</p></Panel><MeasuresPanel d={d} canEdit title="Évolution" /><NotesPanel d={d} kind="nutrition" canEdit /></>}
      {cur === "kine" && <NotesPanel d={d} kind="kine" canEdit />}
      {cur !== "coaching" && <Panel title="Rendez-vous">{d.attendance.some((a) => a.kind === cur) ? <AttendanceList d={{ ...d, attendance: d.attendance.filter((a) => a.kind === cur) }} /> : <p className="py-2 text-soft">Aucun rendez-vous. Utilisez « Planifier » en haut de la fiche.</p>}</Panel>}
    </div>
  );
}
function Payments({ d }: { d: MemberDetail }) {
  const { money } = useApp();
  const paid = d.invoices.reduce((s, i) => s + i.paid, 0);
  return <Panel title="Factures et versements" flush action={<span className="num text-sm text-soft">{money(paid)} versés{d.row.balance ? <>, <b className="text-bad">{money(d.row.balance)} dus</b></> : ""}</span>}>{d.invoices.length ? <InvoiceList list={d.invoices} /> : <Empty>Aucune facture. Elle se crée automatiquement à la vente d&apos;une offre.</Empty>}</Panel>;
}
