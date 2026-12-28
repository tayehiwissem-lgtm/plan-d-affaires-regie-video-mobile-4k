"use client";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useApp } from "./app-context";
import { Avatar, cx, IconButton } from "./ui";

export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Recherche d'adhérents, sans tenir compte des accents ni de l'ordre nom/prénom. */
export function MemberPicker({ value, onChange, multiple, exclude, placeholder = "Rechercher un adhérent" }: { value: number[]; onChange: (ids: number[]) => void; multiple?: boolean; exclude?: number[]; placeholder?: string }) {
  const { members, t } = useApp();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const w = fold(q).split(/\s+/).filter(Boolean);
    return members.filter((m) => !exclude?.includes(m.id) && !value.includes(m.id) && w.every((x) => fold(m.name).includes(x) || m.phone.replace(/\s/g, "").includes(x))).slice(0, q ? 8 : 5);
  }, [q, members, exclude, value]);
  const sel = value.map((id) => members.find((m) => m.id === id)).filter((m) => !!m);
  return (
    <div>
      {sel.length > 0 && <ul className="mb-2 flex flex-wrap gap-2">{sel.map((m) => <li key={m.id} className="flex items-center gap-2 rounded-md bg-raised ps-1.5"><Avatar name={m.name} categoryId={m.categoryId} size={28} /><span className="text-sm font-semibold">{m.name}</span><IconButton icon={X} label={`Retirer ${m.name}`} onClick={() => onChange(value.filter((x) => x !== m.id))} /></li>)}</ul>}
      {(multiple || !sel.length) && (
        <>
          <div className="relative"><Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4.5 text-soft" /><input className="field ps-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(placeholder)} aria-label={t(placeholder)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (list[0]) { onChange(multiple ? [...value, list[0].id] : [list[0].id]); setQ(""); } } }} /></div>
          <ul className="mt-1 max-h-60 overflow-y-auto">
            {list.map((m) => <li key={m.id}><button type="button" onClick={() => { onChange(multiple ? [...value, m.id] : [m.id]); setQ(""); }} className={cx("flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-start hover:bg-raised")}><Avatar name={m.name} categoryId={m.categoryId} size={30} /><span className="font-medium">{m.name}</span></button></li>)}
            {!list.length && <li className="px-2 py-3 text-soft">{members.length ? "Aucun adhérent ne correspond." : "Aucun adhérent pour le moment."}</li>}
          </ul>
        </>
      )}
    </div>
  );
}
