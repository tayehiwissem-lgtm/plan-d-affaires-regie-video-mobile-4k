"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, LayoutGrid, MessageCircle, Phone, Search, SlidersHorizontal, Table2, UserPlus, X } from "lucide-react";
import { useApp } from "@/components/app-context";
import { MemberForm } from "@/components/forms/member";
import { fold } from "@/components/member-picker";
import { Avatar, Badge, Button, CatChip, cx, Empty, IconButton, inkOn, LinkButton, PageHead, Segmented, Sheet, SheetButton, waLink } from "@/components/ui";
import { DAYS, fmtDate } from "@/lib/dates";
import { COACHING_LABEL, PAY_LABEL, SERVICE_LABEL, STATUS_LABEL, STATUS_TONE, type MemberStatus, type PayStatus, type Service } from "@/lib/domain";
import type { MemberRow } from "@/server/members";

type Filters = { cats: number[]; ranges: string[]; types: string[]; days: number[]; options: string[]; packs: string[]; pay: string[]; status: string[] };
const NONE: Filters = { cats: [], ranges: [], types: [], days: [], options: [], packs: [], pay: [], status: [] };
const SORTS = { name: "Ordre alphabétique", cat: "Catégorie", end: "Date d'expiration", left: "Séances restantes", last: "Dernière présence", balance: "Solde restant dû" } as const;
type Sort = keyof typeof SORTS;

export function MembersScreen({ rows, initial }: { rows: MemberRow[]; initial: Partial<Filters> }) {
  const { categories, cfg, user, money, t } = useApp();
  const router = useRouter();
  const admin = user.role === "admin", edit = admin || user.role === "coach";
  const [q, setQ] = useState("");
  const [f, setF] = useState<Filters>({ ...NONE, ...initial });
  const [sort, setSort] = useState<Sort>("name");
  const [desc, setDesc] = useState(false);
  const [view, setView] = useState<"table" | "cards">("table");
  const [open, setOpen] = useState(false);
  useEffect(() => { try { if (localStorage.getItem("vue-adherents") === "cards") setView("cards"); } catch { /* préférence facultative */ } }, []);
  const toggle = (k: keyof Filters, v: string | number) => setF((o) => ({ ...o, [k]: (o[k] as unknown[]).includes(v) ? (o[k] as unknown[]).filter((x) => x !== v) : [...o[k], v] }));
  const count = Object.values(f).reduce((s, l) => s + l.length, 0);
  const packs = useMemo(() => [...new Set(rows.map((r) => r.pack && r.pack.state !== "expired" ? r.pack.name : null).filter((x): x is string => !!x))].sort(), [rows]);

  const list = useMemo(() => {
    const w = fold(q).split(/\s+/).filter(Boolean), pos = new Map(categories.map((c, i) => [c.id, i])), any = (l: unknown[], v: unknown[]) => !l.length || l.some((x) => v.includes(x));
    const out = rows.filter((m) => w.every((x) => fold(m.name + " " + m.email).includes(x) || m.phone.replace(/\s/g, "").includes(x)) && any(f.cats, [m.categoryId]) && any(f.ranges, m.timePrefs) && any(f.types, [m.coachingType]) && any(f.days, m.dayPrefs)
      && any(f.options, m.options) && any(f.packs, [m.pack && m.pack.state !== "expired" ? m.pack.name : null]) && any(f.pay, [m.payStatus]) && any(f.status, [m.status]));
    const key: Record<Sort, (m: MemberRow) => string | number> = {
      name: (m) => fold(m.name), cat: (m) => pos.get(m.categoryId) ?? 99, end: (m) => m.pack?.endDate ?? "9999", left: (m) => (m.pack ? m.pack.remaining ?? 9998 : 9999), last: (m) => m.lastPresence ?? "0000", balance: (m) => -(m.balance ?? 0),
    };
    const k = key[sort];
    return out.sort((a, b) => { const x = k(a), y = k(b); return (x < y ? -1 : x > y ? 1 : fold(a.name).localeCompare(fold(b.name))) * (desc ? -1 : 1); });
  }, [rows, q, f, sort, desc, categories]);

  const Chips = ({ k, title, items }: { k: keyof Filters; title: string; items: { v: string | number; l: string; c?: string }[] }) => (
    <fieldset><legend className="mb-2 font-semibold">{t(title)}</legend><div className="flex flex-wrap gap-2">{items.map((i) => { const on = (f[k] as unknown[]).includes(i.v); return <button key={i.v} type="button" aria-pressed={on} onClick={() => toggle(k, i.v)} className={cx("min-h-10 rounded-md border px-3 text-sm font-semibold", on ? "border-transparent bg-ink text-bg" : "border-line bg-raised")} style={on && i.c ? { background: i.c, color: inkOn(i.c) } : undefined}>{t(i.l)}</button>; })}</div></fieldset>
  );
  const exp = (fmt: string) => `/api/export/adherents?format=${fmt}&ids=${list.map((m) => m.id).join(",")}`;
  const head = (k: Sort, label: string, cls = "") => <th scope="col" aria-sort={sort === k ? (desc ? "descending" : "ascending") : undefined} className={cx("p-0 text-start", cls)}><button type="button" onClick={() => { if (sort === k) setDesc(!desc); else { setSort(k); setDesc(false); } }} className="min-h-11 w-full px-3 text-start text-sm font-semibold whitespace-nowrap text-soft hover:text-ink">{t(label)}{sort === k && <span aria-hidden>{desc ? " ↓" : " ↑"}</span>}</button></th>;

  return (
    <>
      <PageHead title="Adhérents" sub={list.length === rows.length ? `${rows.length} adhérents` : `${list.length} sur ${rows.length} adhérents`}>
        {edit && list.length > 0 && <SheetButton label="Exporter" icon={FileSpreadsheet}>{() => <div className="space-y-4"><p>L&apos;export contient les {list.length} adhérents affichés, dans l&apos;ordre du tri actuel.</p><div className="flex flex-wrap gap-2"><LinkButton href={exp("xlsx")} variant="primary">Excel (.xlsx)</LinkButton><LinkButton href={exp("csv")}>CSV</LinkButton></div></div>}</SheetButton>}
        {edit && <SheetButton label="Nouvel adhérent" icon={UserPlus} variant="primary">{(close) => <MemberForm close={close} />}</SheetButton>}
      </PageHead>

      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-soft" /><input className="field !bg-surface ps-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Nom, téléphone ou email")} aria-label={t("Rechercher")} /></div>
        <Button icon={SlidersHorizontal} onClick={() => setOpen(true)}>{count ? `Filtres (${count})` : "Filtres"}</Button>
        <select aria-label="Trier par" className="field !w-auto !bg-surface font-semibold" value={sort} onChange={(e) => { setSort(e.target.value as Sort); setDesc(false); }}>{(Object.keys(SORTS) as Sort[]).filter((s) => admin || s !== "balance").map((s) => <option key={s} value={s}>{t(SORTS[s])}</option>)}</select>
        <div className="hidden rounded-md border border-line bg-surface p-0.5 md:flex">{([["table", Table2, "Tableau"], ["cards", LayoutGrid, "Cartes"]] as const).map(([v, I, l]) => <IconButton key={v} icon={I} label={l} aria-pressed={view === v} onClick={() => { setView(v); try { localStorage.setItem("vue-adherents", v); } catch { /* préférence facultative */ } }} className={view === v ? "!bg-ink !text-bg" : ""} />)}</div>
      </div>
      <div className="noscroll -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        {categories.filter((c) => rows.some((m) => m.categoryId === c.id)).map((c) => { const on = f.cats.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle("cats", c.id)} className="flex min-h-10 shrink-0 items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm font-semibold" style={on ? { background: c.color, borderColor: c.color, color: inkOn(c.color) } : undefined}><span className="h-4 w-1 rounded-full" style={{ background: on ? "currentColor" : c.color }} />{c.name}<span className="num font-normal opacity-75">{rows.filter((m) => m.categoryId === c.id).length}</span></button>; })}
        {count > 0 && <button type="button" onClick={() => setF(NONE)} className="flex min-h-10 shrink-0 items-center gap-1.5 px-2 text-sm font-semibold underline"><X className="size-4" />Effacer les filtres</button>}
      </div>

      {!list.length ? <div className="panel"><Empty action={count || q ? <Button onClick={() => { setF(NONE); setQ(""); }}>Effacer la recherche et les filtres</Button> : undefined}>{rows.length ? "Aucun adhérent ne correspond à ces critères." : edit ? "Ajoutez votre premier adhérent pour commencer à planifier et encaisser." : "Aucun adhérent n'a encore souscrit à votre option."}</Empty></div> : (
        <>
          <div className={cx("panel overflow-x-auto", view === "table" ? "hidden md:block" : "hidden")}>
            <table className="w-full">
              <thead className="border-b border-line"><tr>{head("name", "Adhérent")}{head("cat", "Catégorie")}<th scope="col" className="px-3 text-start text-sm font-semibold text-soft">{t("Pack")}</th>{head("end", "Fin")}{head("left", "Restantes")}{head("last", "Dernière présence", "max-xl:hidden")}{admin && head("balance", "Solde dû")}<th scope="col" className="px-3 text-start text-sm font-semibold text-soft">{t("Statut")}</th></tr></thead>
              <tbody>{list.map((m) => (
                <tr key={m.id} onClick={() => router.push(`/adherents/${m.id}`)} className="cursor-pointer border-t border-line first:border-t-0 hover:bg-raised">
                  <td className="p-3"><Link href={`/adherents/${m.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3"><Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={34} /><span><b className="block leading-tight">{m.name}</b><span className="num text-sm text-soft">{m.phone}</span></span></Link></td>
                  <td className="px-3"><CatChip id={m.categoryId} solid /></td><td className="px-3 text-sm">{m.pack?.name ?? <span className="text-soft">Aucun</span>}</td><td className="num px-3 text-sm whitespace-nowrap">{fmtDate(m.pack?.endDate)}</td>
                  <td className={cx("num px-3 text-sm", m.pack?.remaining != null && m.pack.remaining <= cfg.lowSessions && m.pack.state !== "expired" && "font-bold text-warn")}>{m.pack ? m.pack.remaining ?? "Illimité" : ""}</td><td className="num px-3 text-sm max-xl:hidden">{fmtDate(m.lastPresence)}</td>
                  {admin && <td className={cx("num px-3 text-sm whitespace-nowrap", m.payStatus === "overdue" ? "font-bold text-bad" : !m.balance && "text-soft")}>{money(m.balance ?? 0)}</td>}<td className="px-3"><Badge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Badge></td>
                </tr>))}</tbody>
            </table>
          </div>
          <ul className={cx("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>{list.map((m) => <MemberCard key={m.id} m={m} />)}</ul>
        </>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Filtrer les adhérents">
        <div className="space-y-5">
          <Chips k="cats" title="Catégorie" items={categories.map((c) => ({ v: c.id, l: c.name, c: c.color }))} />
          <Chips k="status" title="Statut" items={(Object.keys(STATUS_LABEL) as MemberStatus[]).filter((s) => admin || s !== "unpaid").map((s) => ({ v: s, l: STATUS_LABEL[s] }))} />
          <Chips k="types" title="Type de coaching" items={(["group", "private", "mixed"] as const).map((v) => ({ v, l: COACHING_LABEL[v] }))} />
          <Chips k="ranges" title="Plage horaire" items={cfg.timeRanges.map((r) => ({ v: r.key, l: r.label }))} />
          <Chips k="days" title="Jours préférés" items={DAYS.map((d, i) => ({ v: i + 1, l: d }))} />
          <Chips k="options" title="Option active" items={(["nutrition", "kine", "ice"] as Service[]).map((v) => ({ v, l: SERVICE_LABEL[v] }))} />
          {packs.length > 0 && <Chips k="packs" title="Pack en cours" items={packs.map((v) => ({ v, l: v }))} />}
          {admin && <Chips k="pay" title="Paiement" items={(Object.keys(PAY_LABEL) as PayStatus[]).map((v) => ({ v, l: PAY_LABEL[v] }))} />}
          <div className="sticky -bottom-5 -mx-5 -mb-5 flex gap-2 border-t border-line bg-surface px-5 py-3"><Button className="flex-1" onClick={() => setF(NONE)}>Tout effacer</Button><Button className="flex-1" variant="primary" onClick={() => setOpen(false)}>{`Afficher ${list.length} résultat${list.length > 1 ? "s" : ""}`}</Button></div>
        </div>
      </Sheet>
    </>
  );
}

function MemberCard({ m }: { m: MemberRow }) {
  const { cat, money, cfg } = useApp();
  return (
    <li className="panel relative overflow-hidden ps-1.5">
      <span className="absolute inset-y-0 start-0 w-1.5" style={{ background: cat(m.categoryId).color }} />
      <div className="flex items-start gap-3 p-3.5">
        <Avatar name={m.name} photo={m.photo} categoryId={m.categoryId} size={46} />
        <div className="min-w-0 flex-1">
          <Link href={`/adherents/${m.id}`} className="block truncate font-bold after:absolute after:inset-0">{m.name}</Link>
          <p className="truncate text-sm text-soft">{cat(m.categoryId).name}, {COACHING_LABEL[m.coachingType].toLowerCase()}</p>
          <p className="mt-1.5 truncate text-sm">{m.pack ? <>{m.pack.name}<span className="num text-soft">, {m.pack.state === "expired" ? "terminé" : m.pack.remaining === null ? "illimité" : `${m.pack.remaining} rest.`}, {fmtDate(m.pack.endDate)}</span></> : <span className="text-soft">Aucun pack</span>}</p>
        </div>
        <Badge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Badge>
      </div>
      <div className="flex min-h-12 items-center border-t border-line ps-3.5">
        <span className="flex flex-1 flex-wrap items-center gap-x-3 text-sm">{m.balance ? <b className={cx("num", m.payStatus === "overdue" && "text-bad")}>{money(m.balance)} dus</b> : null}{m.options.length > 0 && <span className="text-soft">{m.options.map((o) => ({ nutrition: "Nutrition", kine: "Kiné", ice: "Glace", coaching: "" })[o]).join(", ")}</span>}</span>
        {m.phone && <><a href={`tel:${m.phone.replace(/\s/g, "")}`} aria-label={`Appeler ${m.name}`} className="relative z-10 grid size-12 place-items-center text-soft hover:text-ink"><Phone className="size-5" /></a><a href={waLink(m.phone, cfg.phonePrefix)} target="_blank" rel="noreferrer" aria-label={`Écrire à ${m.name} sur WhatsApp`} className="relative z-10 grid size-12 place-items-center text-soft hover:text-ink"><MessageCircle className="size-5" /></a></>}
      </div>
    </li>
  );
}
