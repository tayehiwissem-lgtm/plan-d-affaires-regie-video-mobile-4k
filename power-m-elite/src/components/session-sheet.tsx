"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, CheckCheck, Clock3, MapPin, MessageCircle, Pencil, Trash2, UserMinus, UserRound } from "lucide-react";
import { bookMember, mark, unbookMember } from "@/actions/planning";
import { fmtLong, fmtTime } from "@/lib/dates";
import { HOLDING, KIND_LABEL } from "@/lib/domain";
import type { PlanningBooking, PlanningSession } from "@/server/planning";
import { useApp, useRun } from "./app-context";
import { ConflictBox, conflictsOf, DeleteSession, SessionForm, type ConflictList } from "./forms/session";
import { MemberPicker } from "./member-picker";
import { Avatar, Button, CatChip, cx, IconButton, Sheet, waLink } from "./ui";

export const sessionTitle = (s: { kind: PlanningSession["kind"]; title: string; bookings: PlanningBooking[] }) => (s.title && s.kind !== "private" ? s.title : s.kind !== "group" && s.bookings.length ? s.bookings.slice(0, 2).map((b) => b.name).join(", ") + (s.bookings.length > 2 ? ` +${s.bookings.length - 2}` : "") : s.title || KIND_LABEL[s.kind]);
export const seats = (s: PlanningSession) => ({ taken: s.bookings.filter((b) => HOLDING.includes(b.status)).length, waiting: s.bookings.filter((b) => b.status === "waitlist").length, checked: s.bookings.filter((b) => ["present", "excused", "unexcused"].includes(b.status)).length });

const MARKS = [["present", "Présent", "bg-good text-surface"], ["excused", "Excusé", "bg-info text-surface"], ["unexcused", "Non excusé", "bg-bad text-surface"]] as const;

export function SessionSheet({ session: s, onClose }: { session: PlanningSession | null; onClose: () => void }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const close = () => { setMode("view"); onClose(); };
  return (
    <Sheet open={!!s} onClose={mode === "view" ? close : () => setMode("view")} title={!s ? "" : mode === "edit" ? "Modifier la séance" : mode === "delete" ? "Supprimer la séance" : sessionTitle(s)}>
      {s && (mode === "edit" ? <SessionForm initial={{ ...s }} close={() => setMode("view")} /> : mode === "delete" ? <DeleteSession id={s.id} series={!!s.seriesId} date={s.date} onDone={close} /> : <Detail key={s.id} s={s} edit={() => setMode("edit")} del={() => setMode("delete")} />)}
    </Sheet>
  );
}

function Detail({ s, edit, del }: { s: PlanningSession; edit: () => void; del: () => void }) {
  const { today, user, toast } = useApp();
  const { run, pending } = useRun();
  const [conflict, setConflict] = useState<{ id: number; list: ConflictList } | null>(null);
  const n = seats(s), open = s.date <= today;
  const active = s.bookings.filter((b) => b.status !== "waitlist"), wait = s.bookings.filter((b) => b.status === "waitlist");
  const todo = active.filter((b) => b.status === "booked");
  const check = async (ids: number[], status: "booked" | "present" | "excused" | "unexcused") => {
    const r = await run(mark({ sessionId: s.id, bookingIds: ids, status }));
    if (r.ok) toast(r.data.uncovered ? `Pointage enregistré. ${r.data.uncovered > 1 ? `${r.data.uncovered} adhérents n'ont` : "Cet adhérent n'a"} pas de pack valable pour cette séance.` : "Pointage enregistré.", r.data.uncovered > 0);
  };
  const add = async (memberId: number, force = false) => {
    const r = await run(bookMember({ sessionId: s.id, memberId, force }), (d) => (d.status === "waitlist" ? "Séance complète : ajouté en liste d'attente." : "Adhérent inscrit."));
    setConflict(r.ok || !conflictsOf(r.data).length ? null : { id: memberId, list: conflictsOf(r.data) });
  };
  return (
    <div className="space-y-5">
      <div className="space-y-1.5 text-soft">
        <p className="flex flex-wrap gap-x-4 gap-y-1"><span className="inline-flex items-center gap-1.5"><Clock3 className="size-4" /><span className="first-letter:uppercase">{fmtLong(s.date)}, {fmtTime(s.startMin)} à {fmtTime(s.startMin + s.duration)}</span></span>{s.spaceName && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{s.spaceName}</span>}{s.coachName && <span className="inline-flex items-center gap-1.5"><UserRound className="size-4" />{s.coachName}</span>}</p>
        <p className="flex flex-wrap items-center gap-4"><CatChip id={s.categoryId} /><span>{KIND_LABEL[s.kind]}</span><span className="num">{n.taken} sur {s.capacity} places</span></p>
        {s.notes && <p className="text-ink">{s.notes}</p>}
      </div>

      <section>
        <div className="mb-1 flex min-h-10 items-center justify-between gap-3"><h3>Inscrits</h3>{open && todo.length > 1 && <Button small variant="primary" icon={CheckCheck} pending={pending} onClick={() => check(todo.map((b) => b.id), "present")}>Tous présents</Button>}</div>
        {!open && active.length > 0 && <p className="mb-2 text-sm text-soft">Le pointage s&apos;ouvre le jour de la séance.</p>}
        {!active.length && <p className="py-2 text-soft">Aucun inscrit. Ajoutez un adhérent ci-dessous.</p>}
        <ul className="divide-y divide-line">
          {active.map((b) => (
            <li key={b.id} className="py-3">
              <div className="flex items-center gap-3">
                <Avatar name={b.name} photo={b.photo} categoryId={b.categoryId} size={36} />
                <div className="min-w-0 flex-1"><Link href={`/adherents/${b.memberId}`} className="block truncate font-semibold hover:underline">{b.name}</Link><p className={cx("text-sm", b.covered ? "text-soft" : "text-bad")}>{b.covered ? (b.remaining === null ? "Accès illimité" : `${b.remaining} séance${b.remaining > 1 ? "s" : ""} restante${b.remaining > 1 ? "s" : ""}`) : "Aucun pack valable"}</p></div>
                {b.phone && <Wa phone={b.phone} />}
                <IconButton icon={UserMinus} label={`Désinscrire ${b.name}`} disabled={pending} onClick={() => run(unbookMember({ sessionId: s.id, bookingId: b.id }), (d) => (d.promoted ? "Désinscrit. Le premier de la liste d'attente prend la place." : "Adhérent désinscrit."))} />
              </div>
              {b.alert && <p className="mt-2 rounded bg-warn/14 px-2.5 py-1.5 text-sm">{b.alert}</p>}
              {open && <div role="group" aria-label={`Pointage de ${b.name}`} className="mt-2 grid grid-cols-3 gap-1.5">{MARKS.map(([v, l, c]) => <button key={v} type="button" disabled={pending} aria-pressed={b.status === v} onClick={() => check([b.id], b.status === v ? "booked" : v)} className={cx("flex min-h-11 items-center justify-center gap-1.5 rounded-md text-sm font-semibold", b.status === v ? c : "bg-raised hover:brightness-95")}>{b.status === v && <Check className="size-4" />}{l}</button>)}</div>}
            </li>
          ))}
        </ul>
        {wait.length > 0 && <><h3 className="mt-4 mb-1">Liste d&apos;attente</h3><ol className="divide-y divide-line">{wait.map((b, i) => <li key={b.id} className="flex items-center gap-3 py-2"><span className="num w-5 text-soft">{i + 1}</span><span className="flex-1 font-medium">{b.name}</span><IconButton icon={UserMinus} label={`Retirer ${b.name}`} onClick={() => run(unbookMember({ sessionId: s.id, bookingId: b.id }), "Retiré de la liste d'attente.")} /></li>)}</ol></>}
      </section>

      <section><h3 className="mb-2">Inscrire un adhérent</h3>
        {conflict && <div className="mb-3"><ConflictBox list={conflict.list} pending={pending} /> {user.role === "admin" && <Button small className="mt-2" onClick={() => add(conflict.id, true)}>Inscrire quand même</Button>}</div>}
        <MemberPicker value={[]} exclude={s.bookings.map((b) => b.memberId)} onChange={([id]) => id && add(id)} />
      </section>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4"><Button icon={Pencil} onClick={edit}>Modifier</Button><Button icon={Trash2} variant="danger" onClick={del}>Supprimer</Button></div>
    </div>
  );
}
function Wa({ phone }: { phone: string }) {
  const { cfg } = useApp();
  return <a href={waLink(phone, cfg.phonePrefix)} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp" className="grid size-10 shrink-0 place-items-center rounded-md text-soft hover:bg-raised"><MessageCircle className="size-5" /></a>;
}
