"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fmtDate, fmtShort } from "@/lib/dates";
import { useApp } from "./app-context";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    if (ref.current) o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}
function ticks(min: number, max: number, n = 4) {
  const span = max - min || Math.abs(max) || 1, p = 10 ** Math.floor(Math.log10(span / n)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => span / s <= n) ?? p * 10;
  const a = Math.floor(min / step) * step, out = [];
  for (let v = a; v < max + step * 0.999; v += step) out.push(+v.toFixed(6));
  return out;
}
const Tip = ({ x, w, children }: { x: number; w: number; children: ReactNode }) => <div role="status" className="pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-md bg-ink px-3 py-2 text-sm text-bg shadow-lg" style={x > w / 2 ? { right: w - x + 10 } : { left: x + 10 }}>{children}</div>;
const Key = ({ color, label, dash }: { color: string; label: string; dash?: boolean }) => <span className="inline-flex items-center gap-2 text-sm text-soft"><svg width="16" height="10" aria-hidden>{dash ? <line x1="0" x2="16" y1="5" y2="5" stroke={color} strokeWidth="2.5" strokeDasharray="4 3" /> : <rect width="12" height="10" rx="2" fill={color} />}</svg>{label}</span>;
function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return <details className="mt-3 text-sm"><summary className="w-fit font-semibold text-soft hover:text-ink">Voir les chiffres</summary><div className="mt-2 max-h-72 overflow-auto"><table className="num w-full"><thead><tr>{head.map((h, i) => <th key={h} className={`py-1 pe-3 font-semibold ${i ? "text-end" : "text-start"}`}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`py-1 pe-3 ${j ? "text-end" : ""}`}>{c}</td>)}</tr>)}</tbody></table></div></details>;
}

export function IncomeExpenseChart({ data }: { data: { label: string; income: number; expense: number }[] }) {
  const { money } = useApp();
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const H = 240, L = 52, B = 24, T = 8;
  const ys = ticks(0, Math.max(...data.flatMap((d) => [d.income, d.expense]), 1000)), top = ys.at(-1)!;
  const y = (v: number) => T + (H - T - B) * (1 - v / top), slot = (w - L) / data.length, bw = Math.min(22, Math.max(2, slot * 0.36));
  const every = Math.ceil(data.length / Math.max(1, Math.floor((w - L) / 58)));
  const bar = (v: number, x: number, c: string) => { const h = H - B - y(v), r = Math.min(4, bw / 2, h); return h > 0 && <path fill={c} d={`M${x} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />; };
  return (
    <div>
      <div className="mb-3 flex gap-5"><Key color="var(--income)" label="Encaissements" /><Key color="var(--expense)" label="Dépenses" /></div>
      <div ref={ref} className="relative" onPointerLeave={() => setHover(null)}>
        <svg width={w} height={H} role="img" aria-label="Encaissements et dépenses par période" className="block max-w-full">
          {ys.map((v) => <g key={v}><line x1={L} x2={w} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v ? 0.7 : 1.2} /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11.5" fill="var(--soft)" className="num">{new Intl.NumberFormat("fr-FR").format(v / 1000)}</text></g>)}
          {data.map((d, i) => { const cx = L + slot * (i + 0.5); return (
            <g key={i}>
              <rect x={L + slot * i} y={T} width={slot} height={H - T - B} fill={hover === i ? "var(--slat)" : "transparent"} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
              <g pointerEvents="none">{bar(d.income, cx - bw - 1, "var(--income)")}{bar(d.expense, cx + 1, "var(--expense)")}</g>
              {i % every === 0 && <text x={cx} y={H - 7} textAnchor="middle" fontSize="11.5" fill="var(--soft)">{d.label}</text>}
            </g>); })}
        </svg>
        {hover !== null && data[hover] && <Tip x={L + slot * (hover + 0.5)} w={w}><b>{data[hover].label}</b><p className="num">Encaissé {money(data[hover].income)}</p><p className="num">Dépensé {money(data[hover].expense)}</p></Tip>}
      </div>
      <DataTable head={["Période", "Encaissements", "Dépenses"]} rows={data.map((d) => [d.label, money(d.income), money(d.expense)])} />
    </div>
  );
}

/** Classement horizontal : une seule teinte, ou la couleur propre à chaque catégorie d'adhérents. */
export function RankBars({ rows, empty }: { rows: { label: string; value: number; color?: string }[]; empty: string }) {
  const { money } = useApp();
  const max = Math.max(...rows.map((r) => r.value), 1), sum = rows.reduce((s, r) => s + r.value, 0);
  if (!rows.length) return <p className="py-3 text-soft">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <p className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{r.label}</span><span className="num shrink-0"><b>{money(r.value)}</b> <span className="text-soft">{Math.round((r.value / sum) * 100)} %</span></span></p>
          <div className="h-2.5"><div className="h-full rounded-e" style={{ width: `${Math.max(1, (r.value / max) * 100)}%`, background: r.color ?? "var(--stone)" }} /></div>
        </li>
      ))}
    </ul>
  );
}

export type LinePoint = { date: string; value: number | null; planned?: number | null };
export function LineChart({ points, format, label, height = 200, zero, color = "var(--ink)", plannedLabel, valueLabel }: { points: LinePoint[]; format: (v: number) => string; label: string; height?: number; zero?: boolean; color?: string; plannedLabel?: string; valueLabel?: string }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const vals = points.flatMap((p) => [p.value, p.planned]).filter((v): v is number => v != null);
  if (vals.length < 2) return null;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (lo === hi) { lo -= 1; hi += 1; }
  const ys = ticks(lo, hi, 3), a = ys[0], b = ys.at(-1)!, B = 22, T = 10, R = 10;
  const L = Math.max(...ys.map((v) => format(v).length)) * 6.6 + 10;
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points.at(-1)!.date) || t0 + 1;
  const x = (d: string) => L + ((w - L - R) * (Date.parse(d) - t0)) / (t1 - t0 || 1), y = (v: number) => T + (height - T - B) * (1 - (v - a) / (b - a));
  const path = (k: "value" | "planned") => points.filter((p) => p[k] != null).map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p[k]!).toFixed(1)}`).join("");
  const p = hover !== null ? points[hover] : null, pv = p ? p.value ?? p.planned! : 0;
  const labels = [0, Math.floor((points.length - 1) / 2), points.length - 1].filter((v, i, l) => l.indexOf(v) === i && (w > 330 || i !== 1));
  return (
    <div>
      {plannedLabel && <div className="mb-3 flex flex-wrap gap-5"><Key color={color} label={valueLabel ?? "Réel"} /><Key color={color} dash label={plannedLabel} /></div>}
      <div ref={ref} className="relative touch-pan-y" onPointerLeave={() => setHover(null)} onPointerMove={(e) => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; let best = 0; points.forEach((q, i) => { if (Math.abs(x(q.date) - px) < Math.abs(x(points[best].date) - px)) best = i; }); setHover(best); }}>
        <svg width={w} height={height} role="img" aria-label={label} className="block max-w-full">
          {ys.map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={v === 0 && zero ? 1.4 : 0.7} /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11.5" fill="var(--soft)" className="num">{format(v)}</text></g>)}
          {labels.map((i) => <text key={i} x={x(points[i].date)} y={height - 5} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="11.5" fill="var(--soft)">{fmtShort(points[i].date)}</text>)}
          {p && <line x1={x(p.date)} x2={x(p.date)} y1={T} y2={height - B} stroke="var(--soft)" strokeWidth="1" />}
          <path d={path("value")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          <path d={path("planned")} fill="none" stroke={color} strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" />
          {points.length <= 14 && points.map((q, i) => q.value != null && <circle key={i} cx={x(q.date)} cy={y(q.value)} r="4" fill={color} stroke="var(--surface)" strokeWidth="2" />)}
          {p && <circle cx={x(p.date)} cy={y(pv)} r="5" fill={color} stroke="var(--surface)" strokeWidth="2" />}
        </svg>
        {p && <Tip x={x(p.date)} w={w}><b>{fmtDate(p.date)}</b><p className="num">{format(pv)}{p.value == null && " prévu"}</p></Tip>}
      </div>
      <DataTable head={["Date", label]} rows={points.map((q) => [fmtDate(q.date), format(q.value ?? q.planned!) + (q.value == null ? " (prévu)" : "")])} />
    </div>
  );
}
