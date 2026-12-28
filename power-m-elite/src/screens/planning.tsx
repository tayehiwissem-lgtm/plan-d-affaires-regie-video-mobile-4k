"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DndContext, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { CalendarPlus, ChevronLeft, ChevronRight, Copy, SlidersHorizontal, UsersRound, X } from "lucide-react";
import { bookMember, copyWeek, moveSession } from "@/actions/planning";
import { useApp, useRun } from "@/components/app-context";
import { AutoForm } from "@/components/form";
import { ConflictBox, conflictsOf, SessionForm, type ConflictList } from "@/components/forms/session";
import { fold } from "@/components/member-picker";
import { seats, SessionSheet, sessionTitle } from "@/components/session-sheet";
import { Avatar, Button, cx, Empty, IconButton, PageHead, Segmented, Sheet, SheetButton } from "@/components/ui";
import { addDays, addMonths, endOfMonth, fmtDate, fmtLong, fmtMonth, fmtShort, fmtTime, startOfMonth, startOfWeek, weekday } from "@/lib/dates";
import { KIND_LABEL, KIND_SHORT, type Kind } from "@/lib/domain";
import type { PlanningSession } from "@/server/planning";
import { SessionRow } from "./dashboard";

export type View = "day" | "week" | "month";
const PX = 1.05; // pixels par minute
const href = (v: View, d: string) => `/planning?vue=${v}&date=${d}`;

export function PlanningScreen({ sessions, view, date, now, explicit }: { sessions: PlanningSession[]; view: View; date: string; now: number; explicit: boolean }) {
  const { today, categories, staff, spaces, user, toast, t } = useApp();
  const router = useRouter();
  const { run, pending } = useRun();
  const [sel, setSel] = useState<number | null>(null);
  const [create, setCreate] = useState<{ date: string; startMin: number } | null>(null);
  const [filters, setFilters] = useState(false);
  const [f, setF] = useState<{ cat: string; kind: string; coach: string; space: string }>({ cat: "", kind: "", coach: "", space: "" });
  const [conflict, setConflict] = useState<{ list: ConflictList; force?: () => Promise<unknown> } | null>(null);
  const [side, setSide] = useState(false);
  // Sur téléphone, la vue jour est la plus lisible au premier affichage
  useEffect(() => { if (!explicit && window.innerWidth < 768 && view !== "day") router.replace(href("day", date)); }, [explicit, view, date, router]);

  const list = useMemo(() => sessions.filter((s) => (!f.cat || s.categoryId === Number(f.cat) || (s.categoryId === null && s.bookings.some((b) => b.categoryId === Number(f.cat)))) && (!f.kind || s.kind === f.kind) && (!f.coach || s.coachId === Number(f.coach)) && (!f.space || s.spaceId === Number(f.space))), [sessions, f]);
  const n = Object.values(f).filter(Boolean).length;
  const step = (k: number) => (view === "day" ? addDays(date, k) : view === "week" ? addDays(date, 7 * k) : addMonths(startOfMonth(date), k));
  const monday = startOfWeek(date);
  const title = view === "day" ? fmtLong(date) : view === "month" ? fmtMonth(date) : `${fmtShort(monday)} au ${fmtShort(addDays(monday, 6))} ${addDays(monday, 6).slice(0, 4)}`;
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 8 } }));
  const suppress = useRef(false);

  const move = async (s: PlanningSession, d: string, startMin: number, force = false) => {
    const r = await run(moveSession({ id: s.id, date: d, startMin, force }), `Séance déplacée au ${fmtLong(d)}, ${fmtTime(startMin)}.`);
    const c = r.ok ? [] : conflictsOf(r.data);
    setConflict(c.length ? { list: c, force: user.role === "admin" ? () => move(s, d, startMin, true) : undefined } : null);
  };
  const assign = async (s: PlanningSession, memberId: number, force = false) => {
    const r = await run(bookMember({ sessionId: s.id, memberId, force }), (x) => (x.status === "waitlist" ? "Séance complète : ajouté en liste d'attente." : "Adhérent inscrit."));
    const c = r.ok ? [] : conflictsOf(r.data);
    setConflict(c.length ? { list: c, force: user.role === "admin" ? () => assign(s, memberId, true) : undefined } : null);
  };
  const onDragEnd = (e: DragEndEvent) => {
    suppress.current = true;
    setTimeout(() => { suppress.current = false; }, 50);
    const a = e.active.data.current as { type: "session"; s: PlanningSession } | { type: "member"; id: number } | undefined;
    const over = (e.collisions ?? []).map((c) => String(c.id));
    if (!a || !over.length) return;
    if (a.type === "member") {
      const s = sessions.find((x) => over.includes(`s${x.id}`));
      if (s) assign(s, a.id); else toast("Déposez l'adhérent sur une séance.", true);
      return;
    }
    const d = over.find((o) => o.startsWith("d"))?.slice(1);
    if (!d) return;
    const min = view === "month" ? a.s.startMin : Math.max(0, Math.min(1440 - a.s.duration, Math.round((a.s.startMin + e.delta.y / PX) / 15) * 15));
    if (d !== a.s.date || min !== a.s.startMin) move(a.s, d, min);
  };
  const select = (id: number) => { if (!suppress.current) setSel(id); };
  const days = view === "day" ? [date] : Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const selectBox = (k: keyof typeof f, label: string, all: string, o: { id: number | string; name: string }[]) => <label className="block"><span className="mb-1.5 block text-sm font-semibold">{t(label)}</span><select className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{t(all)}</option>{o.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;

  return (
    <DndContext id="planning" sensors={sensors} collisionDetection={pointerWithin} onDragEnd={onDragEnd}>
      <PageHead title="Planning" sub={title}>
        {user.role !== "practitioner" && view !== "month" && <SheetButton label="Dupliquer la semaine" icon={Copy} className="max-md:hidden">{(close) => <DuplicateForm monday={monday} close={close} />}</SheetButton>}
        <Button icon={UsersRound} className="max-lg:hidden" aria-pressed={side} onClick={() => setSide(!side)}>Glisser des adhérents</Button>
        <Button icon={CalendarPlus} variant="primary" className="max-md:hidden" onClick={() => setCreate({ date: view === "month" ? today : date < today && view === "week" && startOfWeek(today) === monday ? today : date, startMin: 1080 })}>Planifier une séance</Button>
      </PageHead>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border border-line bg-surface"><IconButton icon={ChevronLeft} label="Précédent" className="rtl:rotate-180" onClick={() => router.push(href(view, step(-1)))} /><button type="button" onClick={() => router.push(href(view, today))} className="min-h-10 px-2 text-sm font-semibold">Aujourd&apos;hui</button><IconButton icon={ChevronRight} label="Suivant" className="rtl:rotate-180" onClick={() => router.push(href(view, step(1)))} /></div>
        <Segmented label="Affichage" value={view} onChange={(v) => router.push(href(v, date))} options={[{ value: "day", label: "Jour" }, { value: "week", label: "Semaine" }, { value: "month", label: "Mois" }]} />
        <Button icon={SlidersHorizontal} small className="!min-h-10" onClick={() => setFilters(true)}>{n ? `Filtres (${n})` : "Filtres"}</Button>
        {n > 0 && <button type="button" className="flex min-h-10 items-center gap-1 text-sm font-semibold underline" onClick={() => setF({ cat: "", kind: "", coach: "", space: "" })}><X className="size-4" />Effacer</button>}
        <ul className="ms-auto hidden flex-wrap gap-x-4 text-sm text-soft xl:flex">{categories.filter((c) => !c.archived).map((c) => <li key={c.id} className="flex items-center gap-1.5"><span className="h-3.5 w-1.5 rounded-full" style={{ background: c.color }} />{c.name}</li>)}</ul>
      </div>
      {conflict && <div className="mb-3 flex items-start gap-2"><div className="flex-1"><ConflictBox list={conflict.list} pending={pending} onForce={conflict.force} /></div><IconButton icon={X} label="Fermer" onClick={() => setConflict(null)} /></div>}
      {view === "day" && <DayStrip date={date} sessions={sessions} />}

      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          {view === "month" ? <Month date={date} sessions={list} onSelect={select} /> : (
            <>
              <TimeGrid days={days} sessions={list} now={now} onSelect={select} onCreate={(d, m) => { if (!suppress.current) setCreate({ date: d, startMin: m }); }} />
              {!list.length && <div className="panel mt-3"><Empty action={<Button icon={CalendarPlus} onClick={() => setCreate({ date, startMin: 1080 })}>Planifier une séance</Button>}>{n ? "Aucune séance ne correspond aux filtres." : `Aucune séance ${view === "day" ? "ce jour" : "cette semaine"}.`}</Empty></div>}
            </>
          )}
        </div>
        {side && <MemberTray onClose={() => setSide(false)} />}
      </div>

      <SessionSheet session={sessions.find((s) => s.id === sel) ?? null} onClose={() => setSel(null)} />
      <Sheet open={!!create} onClose={() => setCreate(null)} title="Planifier une séance">{create && <SessionForm initial={create} close={() => setCreate(null)} />}</Sheet>
      <Sheet open={filters} onClose={() => setFilters(false)} title="Filtrer le planning">
        <div className="space-y-4">
          {selectBox("cat", "Catégorie", "Toutes", categories)}
          {selectBox("kind", "Type de séance", "Tous", (Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ id: k, name: KIND_LABEL[k] })))}
          {user.role === "admin" && selectBox("coach", "Intervenant", "Tous", staff)}
          {selectBox("space", "Espace ou ressource", "Tous", spaces)}
          <Button variant="primary" className="w-full" onClick={() => setFilters(false)}>{`Afficher ${list.length} séance${list.length > 1 ? "s" : ""}`}</Button>
        </div>
      </Sheet>
    </DndContext>
  );
}

function DuplicateForm({ monday, close }: { monday: string; close: () => void }) {
  return <AutoForm initial={{ weeks: 1, withMembers: true }} submit="Dupliquer" onDone={close} done={(d) => { const x = d as { created: number; skipped: number }; return `${x.created} séance(s) créée(s)${x.skipped ? `, ${x.skipped} ignorée(s) car le créneau est déjà pris` : ""}.`; }} onSubmit={(v) => copyWeek({ monday, weeks: v.weeks, withMembers: v.withMembers })}
    fields={[{ name: "weeks", label: "Nombre de semaines suivantes", type: "number", required: true, help: `Copie la semaine du ${fmtDate(monday)}. Les créneaux déjà occupés sont ignorés.` }, { name: "withMembers", label: "Copier aussi les inscrits", type: "toggle" }]} />;
}

function DayStrip({ date, sessions }: { date: string; sessions: PlanningSession[] }) {
  const { today, cat } = useApp();
  const router = useRouter();
  const m = startOfWeek(date);
  return (
    <div className="mb-3 grid grid-cols-7 gap-1 md:hidden">
      {Array.from({ length: 7 }, (_, i) => addDays(m, i)).map((d) => (
        <button key={d} type="button" aria-current={d === date ? "date" : undefined} onClick={() => router.push(href("day", d))} className={cx("flex min-h-14 flex-col items-center justify-center rounded-md text-xs", d === date ? "bg-ink text-bg" : "bg-surface")}>
          <span className={d === date ? "" : "text-soft"}>{fmtDate(d, { weekday: "short" }).replace(".", "")}</span><b className={cx("num text-base", d === today && d !== date && "underline decoration-gold decoration-3 underline-offset-4")}>{Number(d.slice(8))}</b>
          {d === date && <span className="flex h-1 gap-0.5">{[...new Set(sessions.map((s) => s.categoryId))].slice(0, 4).map((c) => <span key={c ?? 0} className="w-1.5 rounded-full" style={{ background: cat(c).color }} />)}</span>}
        </button>))}
    </div>
  );
}

/** Répartit les séances simultanées en colonnes côte à côte. */
function lanes(list: PlanningSession[]) {
  const out: { s: PlanningSession; lane: number; of: number }[] = [];
  let group: typeof out = [], end = -1;
  const flush = () => { const n = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => { g.of = n; }); out.push(...group); group = []; };
  for (const s of [...list].sort((a, b) => a.startMin - b.startMin || b.duration - a.duration)) {
    if (s.startMin >= end) { flush(); end = -1; }
    const busy = new Set(group.filter((g) => g.s.startMin + Math.max(g.s.duration, 28) > s.startMin).map((g) => g.lane));
    let lane = 0;
    while (busy.has(lane)) lane++;
    group.push({ s, lane, of: 1 });
    end = Math.max(end, s.startMin + Math.max(s.duration, 28));
  }
  flush();
  return out;
}

function TimeGrid({ days, sessions, now, onSelect, onCreate }: { days: string[]; sessions: PlanningSession[]; now: number; onSelect: (id: number) => void; onCreate: (d: string, m: number) => void }) {
  const { cfg, today } = useApp();
  const from = Math.floor(Math.min(cfg.dayStart, ...sessions.map((s) => s.startMin)) / 60) * 60, to = Math.ceil(Math.max(cfg.dayEnd, ...sessions.map((s) => s.startMin + s.duration)) / 60) * 60;
  const ref = useRef<HTMLDivElement>(null);
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
  const first = Math.min(...sessions.map((s) => s.startMin), 1440);
  const key = days[0] + days.length;
  useEffect(() => { if (ref.current) ref.current.scrollTop = Math.max(0, ((days.includes(today) ? Math.min(now, 1200) - 60 : first < 1440 ? first - 30 : 480) - from) * PX); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const wide = days.length > 1;
  return (
    <div ref={ref} className="panel relative max-h-[calc(100dvh-13rem)] min-h-96 overflow-auto overscroll-contain md:max-h-[calc(100dvh-14rem)]">
      <div className={cx(wide && "min-w-[56rem]")}>
        {wide && <div className="sticky top-0 z-10 grid border-b border-line bg-surface" style={{ gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))` }}><span className="sticky start-0 bg-surface" />{days.map((d) => <Link key={d} href={href("day", d)} className={cx("border-s border-line py-2 text-center text-sm hover:underline", d === today && "font-bold")}><span className="text-soft">{fmtDate(d, { weekday: "short" }).replace(".", "")}</span> <span className={cx("num font-bold", d === today && "rounded bg-gold px-1.5 text-goldink")}>{Number(d.slice(8))}</span></Link>)}</div>}
        <div className="grid" style={{ gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))`, height: (to - from) * PX }}>
          <div className="num sticky start-0 z-[5] bg-surface text-end text-xs text-soft">{hours.map((h, i) => <span key={h} className="absolute end-2" style={{ top: (h - from) * PX + (i ? -8 : 2) }}>{fmtTime(h)}</span>)}</div>
          {days.map((d) => <DayColumn key={d} d={d} onCreate={(y) => onCreate(d, Math.floor((from + y / PX) / 30) * 30)}>
            {hours.map((h) => <span key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: (h - from) * PX }} />)}
            {d === today && now >= from && now <= to && <span className="pointer-events-none absolute inset-x-0 z-[4] border-t-2 border-gold" style={{ top: (now - from) * PX }} />}
            {lanes(sessions.filter((s) => s.date === d)).map(({ s, lane, of }) => <Block key={s.id} s={s} top={(s.startMin - from) * PX} height={Math.max(26, s.duration * PX - 2)} lane={lane} of={of} narrow={wide && of > 1} onClick={() => onSelect(s.id)} />)}
          </DayColumn>)}
        </div>
      </div>
    </div>
  );
}
function DayColumn({ d, children, onCreate }: { d: string; children: ReactNode; onCreate: (y: number) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `d${d}` });
  return <div ref={setNodeRef} data-day={d} onClick={(e) => { if (e.target === e.currentTarget) onCreate(e.clientY - e.currentTarget.getBoundingClientRect().top); }} className={cx("relative border-s border-line", isOver && "bg-gold/8")}>{children}</div>;
}
function Block({ s, top, height, lane, of, narrow, onClick }: { s: PlanningSession; top: number; height: number; lane: number; of: number; narrow: boolean; onClick: () => void }) {
  const { cat } = useApp();
  const drag = useDraggable({ id: `m${s.id}`, data: { type: "session", s } }), drop = useDroppable({ id: `s${s.id}` });
  const c = cat(s.categoryId).color, n = seats(s), tight = height < 44;
  return (
    <button
      type="button" ref={(el) => { drag.setNodeRef(el); drop.setNodeRef(el); }} {...drag.listeners} data-session={s.id} onClick={onClick}
      aria-label={`${fmtTime(s.startMin)}, ${sessionTitle(s)}, ${KIND_SHORT[s.kind]}, ${n.taken} sur ${s.capacity}`} title={`${sessionTitle(s)}, ${fmtTime(s.startMin)} à ${fmtTime(s.startMin + s.duration)}`}
      className={cx("absolute flex touch-manipulation flex-col justify-start overflow-hidden rounded-md border-s-5 px-1.5 text-start text-xs leading-tight select-none", tight ? "py-0.5" : "py-1", drag.isDragging && "z-20 opacity-85 shadow-xl", drop.isOver && !drag.isDragging && "outline-2 outline-gold")}
      style={{ top, height, insetInlineStart: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`, borderColor: c, background: `color-mix(in srgb, ${c} 20%, var(--surface))`, transform: drag.transform ? `translate(${drag.transform.x}px, ${drag.transform.y}px)` : undefined, WebkitTouchCallout: "none" }}
    >
      {tight ? <span className="block truncate"><b className="num">{fmtTime(s.startMin)}</b> {sessionTitle(s)}</span> : <>
        <span className="num flex justify-between gap-1"><b>{fmtTime(s.startMin)}</b><span className={cx(narrow && "hidden", n.taken >= s.capacity && "font-bold")}>{n.taken}/{s.capacity}{n.waiting > 0 && `+${n.waiting}`}</span></span>
        <b className="block truncate">{sessionTitle(s)}</b>{height > 56 && <span className="block truncate opacity-80">{KIND_SHORT[s.kind]}{s.coachName && `, ${s.coachName}`}</span>}
      </>}
    </button>
  );
}

function Month({ date, sessions, onSelect }: { date: string; sessions: PlanningSession[]; onSelect: (id: number) => void }) {
  const { today } = useApp();
  const router = useRouter();
  const a = startOfWeek(startOfMonth(date)), end = endOfMonth(date), last = addDays(end, 7 - weekday(end));
  const days: string[] = [];
  for (let d = a; d <= last; d = addDays(d, 1)) days.push(d);
  const [day, setDay] = useState(today >= startOfMonth(date) && today <= end ? today : startOfMonth(date));
  const ofDay = sessions.filter((s) => s.date === day);
  return (
    <>
      <div className="panel overflow-hidden">
        <div className="grid grid-cols-7 border-b border-line text-center text-sm text-soft">{days.slice(0, 7).map((d) => <span key={d} className="py-2">{fmtDate(d, { weekday: "short" }).replace(".", "")}</span>)}</div>
        <div className="grid grid-cols-7">{days.map((d) => <MonthCell key={d} d={d} out={d < startOfMonth(date) || d > end} picked={d === day} list={sessions.filter((s) => s.date === d)} onSelect={onSelect} onDay={() => (window.innerWidth < 768 ? setDay(d) : router.push(href("day", d)))} />)}</div>
      </div>
      <section className="panel mt-4 md:hidden"><h2 className="px-4 pt-4 pb-2 first-letter:uppercase">{fmtLong(day)}</h2>{ofDay.length ? <ul>{ofDay.map((s) => <SessionRow key={s.id} s={s} onClick={() => onSelect(s.id)} />)}</ul> : <Empty>Aucune séance ce jour.</Empty>}</section>
    </>
  );
}
function MonthCell({ d, out, picked, list, onSelect, onDay }: { d: string; out: boolean; picked: boolean; list: PlanningSession[]; onSelect: (id: number) => void; onDay: () => void }) {
  const { today, cat } = useApp();
  const { setNodeRef, isOver } = useDroppable({ id: `d${d}` });
  return (
    <div ref={setNodeRef} data-day={d} className={cx("relative min-h-14 border-t border-s border-line p-1 first:border-s-0 md:min-h-28 [&:nth-child(7n+1)]:border-s-0", out && "bg-raised/60 text-soft", isOver && "bg-gold/10", picked && "max-md:bg-raised")}>
      <button type="button" onClick={onDay} aria-label={fmtLong(d)} className="num mb-0.5 grid min-h-7 w-full justify-items-center text-sm font-semibold after:absolute after:inset-0 md:w-fit md:min-w-7 md:after:hidden"><span className={cx("grid min-w-6 place-items-center rounded px-1", d === today && "bg-gold text-goldink")}>{Number(d.slice(8))}</span></button>
      <div className="flex flex-wrap justify-center gap-0.5 md:hidden">{list.slice(0, 8).map((s) => <span key={s.id} className="h-2 w-1 rounded-full" style={{ background: cat(s.categoryId).color }} />)}</div>
      <div className="hidden space-y-0.5 md:block">{list.slice(0, 5).map((s) => <MonthChip key={s.id} s={s} onClick={() => onSelect(s.id)} />)}{list.length > 5 && <button type="button" onClick={onDay} className="px-1 text-xs font-semibold text-soft hover:text-ink">+{list.length - 5} autres</button>}</div>
    </div>
  );
}
function MonthChip({ s, onClick }: { s: PlanningSession; onClick: () => void }) {
  const { cat } = useApp();
  const drag = useDraggable({ id: `m${s.id}`, data: { type: "session", s } }), drop = useDroppable({ id: `s${s.id}` }), c = cat(s.categoryId).color;
  return <button type="button" ref={(el) => { drag.setNodeRef(el); drop.setNodeRef(el); }} {...drag.listeners} data-session={s.id} onClick={onClick} className={cx("block w-full truncate rounded-sm border-s-4 px-1 py-px text-start text-xs", drag.isDragging && "relative z-20 opacity-85")} style={{ borderColor: c, background: `color-mix(in srgb, ${c} 20%, var(--surface))`, transform: drag.transform ? `translate(${drag.transform.x}px, ${drag.transform.y}px)` : undefined }}><b className="num">{fmtTime(s.startMin)}</b> {sessionTitle(s)}</button>;
}

function MemberTray({ onClose }: { onClose: () => void }) {
  const { members } = useApp();
  const [q, setQ] = useState("");
  const list = members.filter((m) => fold(m.name).includes(fold(q)));
  return (
    <aside className="panel sticky top-4 hidden w-60 shrink-0 lg:block">
      <div className="flex items-center justify-between ps-4 pt-1"><h2>Adhérents</h2><IconButton icon={X} label="Fermer" onClick={onClose} /></div>
      <p className="px-4 pb-2 text-sm text-soft">Glissez un nom sur une séance pour l&apos;inscrire.</p>
      <div className="px-3 pb-2"><input className="field" placeholder="Rechercher" aria-label="Rechercher un adhérent" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ul className="max-h-[calc(100dvh-24rem)] overflow-y-auto px-2 pb-2">{list.map((m) => <TrayItem key={m.id} m={m} />)}</ul>
    </aside>
  );
}
function TrayItem({ m }: { m: { id: number; name: string; categoryId: number } }) {
  const { setNodeRef, listeners, transform, isDragging } = useDraggable({ id: `p${m.id}`, data: { type: "member", id: m.id } });
  // Pendant le glissement, l'élément passe en position fixe pour sortir de la liste défilante
  const [box, setBox] = useState<DOMRect | null>(null);
  return <li ref={(el) => { setNodeRef(el); }} data-member={m.id} onMouseDownCapture={(e) => setBox(e.currentTarget.getBoundingClientRect())} {...listeners} className={cx("flex min-h-10 cursor-grab items-center gap-2.5 rounded-md px-2 text-sm font-medium hover:bg-raised", isDragging && "pointer-events-none z-50 bg-raised shadow-xl")} style={isDragging && box && transform ? { position: "fixed", top: box.top + transform.y, left: box.left + transform.x, width: box.width } : undefined}><Avatar name={m.name} categoryId={m.categoryId} size={26} />{m.name}</li>;
}
