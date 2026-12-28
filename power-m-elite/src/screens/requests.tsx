"use client";
import Link from "next/link";
import { useState } from "react";
import { answerRequest } from "@/actions/planning";
import { useApp, useRun } from "@/components/app-context";
import { AutoForm, type Values } from "@/components/form";
import { ConflictBox, conflictsOf, useSessionDefaults, type ConflictList } from "@/components/forms/session";
import { Avatar, Badge, Empty, PageHead, Panel, SheetButton } from "@/components/ui";
import { fmtLong, fmtTime } from "@/lib/dates";
import { KIND_LABEL, type Kind } from "@/lib/domain";

export type RequestRow = { id: number; memberId: number; name: string; categoryId: number; kind: Kind; date: string; startMin: number; message: string; status: "pending" | "accepted" | "declined" | "cancelled"; reply: string };
export const REQ = { pending: ["warn", "En attente"], accepted: ["good", "Acceptée"], declined: ["bad", "Refusée"], cancelled: ["mute", "Annulée"] } as const;

export function RequestsScreen({ rows }: { rows: RequestRow[] }) {
  const open = rows.filter((r) => r.status === "pending"), done = rows.filter((r) => r.status !== "pending");
  const item = (r: RequestRow) => (
    <li key={r.id} className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 first:border-t-0 md:px-5">
      <Avatar name={r.name} categoryId={r.categoryId} size={40} />
      <div className="min-w-0 flex-1 basis-52"><Link href={`/adherents/${r.memberId}`} className="font-bold hover:underline">{r.name}</Link><p>{KIND_LABEL[r.kind]}, {fmtLong(r.date)} à {fmtTime(r.startMin)}</p>{r.message && <p className="text-sm text-soft">« {r.message} »</p>}{r.reply && <p className="text-sm text-soft">Réponse : {r.reply}</p>}</div>
      {r.status === "pending" ? <div className="flex gap-2"><SheetButton small label="Refuser">{(close) => <AutoForm submit="Refuser la demande" done="Demande refusée." onDone={close} onSubmit={(v) => answerRequest({ id: r.id, accept: false, reply: v.reply, date: r.date, startMin: r.startMin, duration: 30 })} fields={[{ name: "reply", label: "Message à l'adhérent", type: "textarea", rows: 3, placeholder: "Proposez un autre créneau" }]} />}</SheetButton><SheetButton small variant="primary" label="Accepter" title="Accepter et planifier">{(close) => <Accept r={r} close={close} />}</SheetButton></div> : <Badge tone={REQ[r.status][0]}>{REQ[r.status][1]}</Badge>}
    </li>
  );
  return (
    <>
      <PageHead title="Demandes" sub="Créneaux demandés depuis le portail adhérent" />
      <div className="space-y-5"><Panel title="À traiter" flush>{open.length ? <ul>{open.map(item)}</ul> : <Empty>Toutes les demandes sont traitées.</Empty>}</Panel>{done.length > 0 && <Panel title="Déjà traitées" flush><ul>{done.map(item)}</ul></Panel>}</div>
    </>
  );
}
function Accept({ r, close }: { r: RequestRow; close: () => void }) {
  const { staff, spaces, user } = useApp();
  const d = useSessionDefaults()(r.kind);
  const { run, pending } = useRun();
  const [c, setC] = useState<ConflictList>([]);
  const [last, setLast] = useState<Values>({});
  const send = async (v: Values, force = false) => {
    setLast(v);
    const x = await answerRequest({ id: r.id, accept: true, reply: v.reply, date: v.date, startMin: v.startMin, duration: v.duration, coachId: v.coachId, spaceId: v.spaceId, force });
    setC(x.ok ? [] : conflictsOf(x.data));
    return x;
  };
  return (
    <AutoForm initial={{ date: r.date, startMin: r.startMin, duration: d.duration, coachId: d.coachId, spaceId: d.spaceId, reply: "" }} submit="Accepter et planifier" done="Séance planifiée." onDone={close} onSubmit={(v) => send(v)}
      fields={[{ name: "date", label: "Date", type: "date", required: true, half: true }, { name: "startMin", label: "Heure", type: "time", required: true, half: true }, { name: "duration", label: "Durée", type: "number", suffix: "min", required: true, half: true }, { name: "spaceId", label: "Espace", type: "select", numeric: true, half: true, empty: "Sans espace", options: spaces.map((s) => ({ value: s.id, label: s.name })) },
        { name: "coachId", label: "Intervenant", type: "select", numeric: true, empty: "Non assigné", show: () => user.role === "admin", options: staff.map((s) => ({ value: s.id, label: s.name })) }, { name: "reply", label: "Message à l'adhérent", type: "textarea", rows: 2 }]}>
      {() => c.length > 0 && <ConflictBox list={c} pending={pending} onForce={user.role === "admin" ? async () => { if ((await run(send(last, true), "Séance planifiée.")).ok) close(); } : undefined} />}
    </AutoForm>
  );
}
