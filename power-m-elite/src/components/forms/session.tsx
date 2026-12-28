"use client";
import { useState } from "react";
import { removeSession, saveSession } from "@/actions/planning";
import { addDays, addMonths, DAYS, fmtDate, weekday } from "@/lib/dates";
import { KIND_LABEL, type Kind } from "@/lib/domain";
import { useApp, useRun } from "../app-context";
import { AutoForm, type Values } from "../form";
import { MemberPicker } from "../member-picker";
import { Button } from "../ui";

export const kindsFor = (role: string, specialty: string | null): Kind[] => (role === "admin" ? ["group", "private", "kine", "ice", "nutrition"] : role === "coach" ? ["group", "private", "ice"] : [specialty as Kind]);
const DUR: Record<Kind, number> = { group: 60, private: 60, kine: 45, ice: 15, nutrition: 30 };
export type ConflictList = { message: string }[];
export const conflictsOf = (d: unknown): ConflictList => (d as { conflicts?: ConflictList } | undefined)?.conflicts ?? [];

export function useSessionDefaults() {
  const { spaces, staff, cfg, user } = useApp();
  return (kind: Kind) => {
    const sk = kind === "kine" ? "kine" : kind === "ice" ? "ice" : kind === "nutrition" ? "office" : "room";
    const rooms = spaces.filter((s) => s.kind === sk);
    const space = kind === "private" ? rooms.reduce<(typeof rooms)[number] | undefined>((a, b) => (!a || b.capacity < a.capacity ? b : a), undefined) : rooms[0];
    const coach = user.role !== "admin" ? user.id : kind === "kine" || kind === "nutrition" ? staff.find((s) => s.specialty === kind)?.id : user.id;
    return { duration: kind === "ice" ? cfg.iceDurations[0] : DUR[kind], spaceId: space?.id ?? "", capacity: kind === "group" || kind === "ice" ? space?.capacity ?? 10 : 1, coachId: coach ?? "" };
  };
}

export function SessionForm({ initial, close }: { initial?: Values; close: () => void }) {
  const { spaces, staff, categories, today, user, cfg } = useApp();
  const kinds = kindsFor(user.role, user.specialty);
  const defaults = useSessionDefaults();
  const [conflicts, setConflicts] = useState<ConflictList>([]);
  const [last, setLast] = useState<Values | null>(null);
  const { run, pending } = useRun();
  const edit = !!initial?.id;
  const kind: Kind = initial?.kind ?? kinds[0];
  const send = async (v: Values, force = false) => {
    setLast(v);
    const r = await saveSession({
      id: initial?.id, kind: v.kind, title: v.title, date: v.date, startMin: v.startMin, duration: v.duration, coachId: v.coachId, spaceId: v.spaceId, categoryId: v.categoryId, capacity: v.capacity, notes: v.notes,
      weekdays: v.repeat ? v.weekdays : [], until: v.repeat ? v.until : null, memberIds: v.memberIds ?? [], scope: v.scope ?? "one", force,
    });
    setConflicts(r.ok ? [] : conflictsOf(r.data));
    return r;
  };
  const done = (d: { count: number }) => (edit ? "Séance modifiée." : d.count > 1 ? `${d.count} séances planifiées.` : "Séance planifiée.");
  return (
    <AutoForm
      initial={{ kind, title: "", date: today, startMin: 18 * 60, categoryId: "", notes: "", ...defaults(kind), memberIds: [], repeat: false, weekdays: [weekday(initial?.date ?? today)], until: addDays(addMonths(initial?.date ?? today, 3), 0), scope: "one", ...initial }}
      submit={edit ? "Enregistrer" : "Planifier"} done={done} onDone={close} onSubmit={(v) => send(v)}
      fields={[
        { name: "kind", label: "Type de séance", type: "custom", render: (v, set) => (
          <div className="flex flex-wrap gap-2">{kinds.map((k) => <button key={k} type="button" aria-pressed={v.kind === k} onClick={() => { const d = defaults(k); set(edit ? { kind: k } : { kind: k, duration: String(d.duration), spaceId: String(d.spaceId), capacity: String(d.capacity), coachId: String(d.coachId) }); }} className={`min-h-10 rounded-md border px-3 text-sm font-semibold ${v.kind === k ? "border-ink bg-ink text-bg" : "border-line bg-raised"}`}>{KIND_LABEL[k]}</button>)}</div>) },
        { name: "date", label: "Date", type: "date", required: true, half: true }, { name: "startMin", label: "Heure", type: "time", required: true, half: true },
        { name: "duration", label: "Durée", type: "number", suffix: "min", required: true, half: true, show: (v) => v.kind !== "ice" }, { name: "duration", label: "Durée", type: "select", numeric: true, half: true, show: (v) => v.kind === "ice", options: [...new Set([...cfg.iceDurations, ...(initial?.kind === "ice" ? [initial.duration as number] : [])])].map((d) => ({ value: d, label: `${d} minutes` })) },
        { name: "capacity", label: "Places", type: "number", required: true, half: true, help: "Au-delà : liste d'attente." },
        { name: "coachId", label: "Intervenant", type: "select", numeric: true, empty: "Non assigné", half: true, show: () => user.role === "admin", options: staff.map((s) => ({ value: s.id, label: s.name })) },
        { name: "spaceId", label: "Espace", type: "select", numeric: true, empty: "Sans espace", half: true, options: spaces.map((s) => ({ value: s.id, label: s.name })) },
        { name: "categoryId", label: "Catégorie", type: "select", numeric: true, empty: "Toutes catégories", half: true, options: categories.filter((c) => !c.archived || c.id === initial?.categoryId).map((c) => ({ value: c.id, label: c.name })) },
        { name: "title", label: "Nom de la séance", placeholder: "Facultatif", half: true },
        ...(edit ? [] : [
          { name: "memberIds", label: "Adhérents inscrits", type: "custom" as const, render: (v: Values, set: (v: Values) => void) => <MemberPicker multiple value={v.memberIds} onChange={(l) => set({ memberIds: l })} /> },
          { name: "repeat", label: "Répéter chaque semaine", type: "toggle" as const },
          { name: "weekdays", label: "Jours", type: "chips" as const, options: DAYS.map((d, i) => ({ value: i + 1, label: d.slice(0, 3) })), show: (v: Values) => v.repeat }, { name: "until", label: "Jusqu'au", type: "date" as const, show: (v: Values) => v.repeat },
        ]),
        { name: "notes", label: "Notes", type: "textarea", rows: 2 },
        ...(initial?.seriesId ? [{ name: "scope", label: "Appliquer à", type: "select" as const, options: [{ value: "one", label: "Cette séance seulement" }, { value: "following", label: "Cette séance et les suivantes" }] }] : []),
      ]}
    >
      {() => conflicts.length > 0 && <ConflictBox list={conflicts} pending={pending} onForce={user.role === "admin" && last ? async () => { const r = await run(send(last, true), done); if (r.ok) close(); } : undefined} />}
    </AutoForm>
  );
}

export function ConflictBox({ list, onForce, pending }: { list: ConflictList; onForce?: () => void; pending?: boolean }) {
  return (
    <div className="rounded-md bg-warn/14 p-3">
      <ul className="space-y-1">{list.slice(0, 5).map((c, i) => <li key={i}>{c.message}</li>)}</ul>
      {list.length > 5 && <p className="mt-1 text-soft">et {list.length - 5} autres conflits</p>}
      {onForce && <Button small className="mt-3" pending={pending} onClick={onForce}>Planifier quand même</Button>}
    </div>
  );
}

export function DeleteSession({ id, series, date, onDone }: { id: number; series: boolean; date: string; onDone: () => void }) {
  const { run, pending } = useRun();
  const del = async (scope: "one" | "following") => { if ((await run(removeSession({ id, scope }), (d) => (d.count > 1 ? `${d.count} séances supprimées.` : "Séance supprimée."))).ok) onDone(); };
  return (
    <div className="space-y-4">
      <p>La séance du {fmtDate(date)} et ses inscriptions seront supprimées.</p>
      <div className="flex flex-wrap gap-2"><Button variant="danger" pending={pending} onClick={() => del("one")}>Supprimer cette séance</Button>{series && <Button variant="danger" pending={pending} onClick={() => del("following")}>Supprimer aussi les suivantes</Button>}</div>
    </div>
  );
}
