"use client";
import { useState } from "react";
import { CheckCircle2, Circle, FileText, Plus, Trash2 } from "lucide-react";
import { deleteFollowUp, saveGoal, saveKpiResult, saveMeasurement, saveNote, toggleGoal } from "@/actions/members";
import { fmtDate } from "@/lib/dates";
import { MEASURES } from "@/lib/domain";
import type { MemberDetail } from "@/server/member-detail";
import { useApp, useRun } from "./app-context";
import { LineChart } from "./charts";
import { AutoForm } from "./form";
import { Badge, ConfirmButton, Empty, IconButton, LinkButton, Panel, SheetButton } from "./ui";

const nf = (u: string) => (v: number) => `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(v)}${u ? ` ${u}` : ""}`;

export function MeasuresPanel({ d, canEdit, title = "Poids et mensurations" }: { d: MemberDetail; canEdit?: boolean; title?: string }) {
  const { today } = useApp();
  const have = MEASURES.filter(([k]) => d.measurements.some((m) => m[k] !== null));
  const [key, setKey] = useState<(typeof MEASURES)[number][0]>("weight");
  const cur = have.find(([k]) => k === key) ?? have[0];
  const pts = cur ? d.measurements.filter((m) => m[cur[0]] !== null).map((m) => ({ date: m.date, value: m[cur[0]]! })) : [];
  const delta = pts.length > 1 ? pts.at(-1)!.value - pts[0].value : 0;
  const last = d.measurements.at(-1), h = d.measurements.findLast((m) => m.height)?.height, w = d.measurements.findLast((m) => m.weight)?.weight;
  return (
    <Panel title={title} action={canEdit && (
      <SheetButton small icon={Plus} label="Nouvelle mesure">{(close) => (
        <AutoForm submit="Enregistrer les mesures" done="Mesures enregistrées." onDone={close} initial={{ date: today }} onSubmit={(v) => saveMeasurement({ memberId: d.row.id, ...v } as never)}
          fields={[{ name: "date", label: "Date", type: "date", required: true }, ...MEASURES.map(([name, label, suffix]) => ({ name, label, suffix, type: "number" as const, half: true })), { name: "note", label: "Commentaire", type: "textarea", rows: 2 }]} />)}</SheetButton>)}>
      {!cur ? <p className="py-2 text-soft">Aucune mesure. La première servira de point de départ pour la courbe.</p> : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">{have.map(([k, l]) => <button key={k} type="button" aria-pressed={cur[0] === k} onClick={() => setKey(k)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${cur[0] === k ? "bg-ink text-bg" : "bg-raised"}`}>{l}</button>)}</div>
          <p className="mb-2"><b className="num wide text-xl">{nf(cur[2])(pts.at(-1)!.value)}</b>{pts.length > 1 && <span className="num ms-2 text-soft">{delta > 0 ? "+" : ""}{nf(cur[2])(delta)} depuis le {fmtDate(pts[0].date)}</span>}{cur[0] === "weight" && h && w && <span className="num ms-3 text-soft">IMC {nf("")(+(w / (h / 100) ** 2).toFixed(1))}</span>}</p>
          <LineChart points={pts} format={nf(cur[2])} label={cur[1]} />
          {pts.length < 2 && <p className="text-soft">La courbe apparaît à partir de deux mesures.</p>}
          {canEdit && last && <div className="mt-2 flex items-center justify-between text-sm text-soft"><span>Dernière mesure le {fmtDate(last.date)}{last.note && ` : ${last.note}`}</span><ConfirmButton iconOnly icon={Trash2} label="Supprimer la dernière mesure" confirm="Supprimer" message={`Les mesures du ${fmtDate(last.date)} seront supprimées.`} action={() => deleteFollowUp({ memberId: d.row.id, type: "measurement", id: last.id })} done="Mesures supprimées." /></div>}
        </>
      )}
    </Panel>
  );
}

export function KpiPanel({ d, canEdit }: { d: MemberDetail; canEdit?: boolean }) {
  const { today } = useApp();
  const [id, setId] = useState<number | null>(null);
  const k = d.kpis.find((x) => x.id === id) ?? d.kpis.find((x) => d.kpiResults.some((r) => r.kpiId === x.id)) ?? d.kpis[0];
  const res = k ? d.kpiResults.filter((r) => r.kpiId === k.id) : [];
  const delta = res.length > 1 ? res.at(-1)!.value - res[0].value : 0, better = k && delta !== 0 && delta > 0 === k.higherIsBetter;
  return (
    <Panel title="Performance" action={canEdit && k && (
      <SheetButton small icon={Plus} label="Nouveau résultat">{(close) => <AutoForm submit="Enregistrer le résultat" done="Résultat enregistré." onDone={close} initial={{ kpiId: k.id, date: today }} onSubmit={(v) => saveKpiResult({ memberId: d.row.id, kpiId: v.kpiId, date: v.date, value: v.value })}
        fields={[{ name: "kpiId", label: "Indicateur", type: "select", numeric: true, options: d.kpis.map((x) => ({ value: x.id, label: `${x.name}${x.unit && ` (${x.unit})`}` })) }, { name: "value", label: "Résultat", type: "number", required: true, half: true }, { name: "date", label: "Date", type: "date", required: true, half: true }]} />}</SheetButton>)}>
      {!k ? <p className="py-2 text-soft">Aucun indicateur pour cette catégorie. Ajoutez-en dans Paramètres, onglet Listes.</p> : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">{d.kpis.map((x) => <button key={x.id} type="button" aria-pressed={x.id === k.id} onClick={() => setId(x.id)} className={`min-h-9 rounded-md px-3 text-sm font-semibold ${x.id === k.id ? "bg-ink text-bg" : "bg-raised"}`}>{x.name}</button>)}</div>
          {res.length ? <p className="mb-2 flex flex-wrap items-center gap-2"><b className="num wide text-xl">{nf(k.unit)(res.at(-1)!.value)}</b>{res.length > 1 && <Badge tone={better ? "good" : delta === 0 ? "mute" : "warn"}>{delta > 0 ? "+" : ""}{nf(k.unit)(delta)} {better ? "en progrès" : delta === 0 ? "stable" : "en recul"}</Badge>}</p> : <p className="text-soft">Pas encore de résultat pour « {k.name} ».</p>}
          <LineChart points={res.map((r) => ({ date: r.date, value: r.value }))} format={nf(k.unit)} label={k.name} />
          {canEdit && res.length > 0 && <div className="flex justify-end"><ConfirmButton iconOnly icon={Trash2} label="Supprimer le dernier résultat" confirm="Supprimer" message={`Le résultat du ${fmtDate(res.at(-1)!.date)} sera supprimé.`} action={() => deleteFollowUp({ memberId: d.row.id, type: "kpi", id: res.at(-1)!.id })} done="Résultat supprimé." /></div>}
        </>
      )}
    </Panel>
  );
}

export function GoalsPanel({ d, canEdit }: { d: MemberDetail; canEdit?: boolean }) {
  const { run } = useRun();
  return (
    <Panel title="Objectifs" action={canEdit && <SheetButton small icon={Plus} label="Ajouter un objectif">{(close) => <AutoForm submit="Ajouter l'objectif" done="Objectif ajouté." onDone={close} onSubmit={(v) => saveGoal({ memberId: d.row.id, title: v.title, targetDate: v.targetDate })} fields={[{ name: "title", label: "Objectif", required: true }, { name: "targetDate", label: "À atteindre avant le", type: "date" }]} />}</SheetButton>}>
      {!d.goals.length && <p className="py-2 text-soft">Aucun objectif fixé.</p>}
      <ul>{d.goals.map((g) => (
        <li key={g.id} className="flex items-center gap-1">
          <button type="button" disabled={!canEdit} onClick={() => run(toggleGoal({ id: g.id, memberId: d.row.id, done: !g.doneOn }), g.doneOn ? "Objectif rouvert." : "Objectif atteint, bravo !")} aria-label={g.doneOn ? "Rouvrir l'objectif" : "Marquer comme atteint"} className="grid size-10 shrink-0 place-items-center">{g.doneOn ? <CheckCircle2 className="size-5.5 text-good" /> : <Circle className="size-5.5 text-soft" />}</button>
          <span className="min-w-0 flex-1 py-1.5"><span className={g.doneOn ? "text-soft line-through" : "font-medium"}>{g.title}</span><span className={`block text-sm ${!g.doneOn && g.targetDate && g.targetDate < d.today ? "text-warn" : "text-soft"}`}>{g.doneOn ? `Atteint le ${fmtDate(g.doneOn)}` : g.targetDate ? `Avant le ${fmtDate(g.targetDate)}` : ""}</span></span>
          {canEdit && <IconButton icon={Trash2} label="Supprimer l'objectif" onClick={() => run(deleteFollowUp({ memberId: d.row.id, type: "goal", id: g.id }), "Objectif supprimé.")} />}
        </li>))}</ul>
    </Panel>
  );
}

const NOTE = { progress: { title: "Notes et bilans du coach", add: "Nouveau bilan", empty: "Aucun bilan. Notez l'évolution après une séance ou en fin de mois." }, nutrition: { title: "Consultations et plans alimentaires", add: "Nouvelle consultation", empty: "Aucune consultation enregistrée." }, kine: { title: "Comptes rendus de kinésithérapie", add: "Nouveau compte rendu", empty: "Aucun compte rendu enregistré." } } as const;
export function NotesPanel({ d, kind, canEdit }: { d: MemberDetail; kind: keyof typeof NOTE; canEdit?: boolean }) {
  const { today } = useApp();
  const list = d.notes.filter((n) => n.kind === kind);
  return (
    <Panel title={NOTE[kind].title} flush action={canEdit && (
      <SheetButton small icon={Plus} label={NOTE[kind].add}>{(close) => (
        <AutoForm submit="Enregistrer" done="Enregistré." onDone={close} initial={{ date: today }} onSubmit={(v) => saveNote({ memberId: d.row.id, kind, date: v.date, title: v.title, content: v.content, recommendations: v.recommendations ?? "", fileId: v.fileId ?? null })}
          fields={[{ name: "title", label: kind === "kine" ? "Type d'intervention ou de rééducation" : "Titre", required: true, placeholder: kind === "progress" ? "Bilan mensuel" : kind === "nutrition" ? "Consultation de suivi" : "Rééducation de l'épaule" }, { name: "date", label: "Date", type: "date", required: true }, { name: "content", label: "Notes", type: "textarea", rows: 4 }, ...(kind === "progress" ? [] : [{ name: "recommendations", label: "Recommandations", type: "textarea" as const, rows: 3 }]), ...(kind === "progress" ? [] : [{ name: "fileId", label: kind === "nutrition" ? "Plan alimentaire (PDF)" : "Document (PDF)", type: "file" as const, purpose: "document" as const, accept: "application/pdf" }])]} />)}</SheetButton>)}>
      {!list.length && <Empty>{NOTE[kind].empty}</Empty>}
      <ul className="divide-y divide-line">{list.map((n) => (
        <li key={n.id} className="px-4 py-3 md:px-5">
          <div className="flex items-start gap-2"><p className="flex-1"><b>{n.title}</b><span className="block text-sm text-soft">{fmtDate(n.date)}{n.author && `, ${n.author}`}</span></p>{canEdit && <ConfirmButton iconOnly icon={Trash2} label="Supprimer" message={`« ${n.title} » du ${fmtDate(n.date)} sera supprimé${n.fileId ? " avec son document" : ""}.`} action={() => deleteFollowUp({ memberId: d.row.id, type: "note", id: n.id })} done="Supprimé." />}</div>
          {n.content && <p className="mt-1 max-w-prose whitespace-pre-line">{n.content}</p>}
          {n.recommendations && <p className="mt-2 max-w-prose rounded-md bg-raised px-3 py-2 whitespace-pre-line"><b>Recommandations : </b>{n.recommendations}</p>}
          {n.fileId && <LinkButton small className="mt-2" icon={FileText} href={`/api/files/${n.fileId}`}>{n.file ?? "Document"}</LinkButton>}
        </li>))}</ul>
    </Panel>
  );
}
