"use client";
import { fileUrl } from "@/lib/file-url";
import { useId, useRef, useState, type ReactNode } from "react";
import { Camera, FileText, Trash2 } from "lucide-react";
import { fmtTime, parseTime } from "@/lib/dates";
import { moneyInput, parseMoney } from "@/lib/money";
import type { Result } from "@/server/action";
import { useApp, useRun } from "./app-context";
import { Button, cx, FormError } from "./ui";

type Base = { name: string; label: string; help?: ReactNode; half?: boolean; show?: (v: Values) => boolean };
export type Field =
  | (Base & { type?: "text" | "email" | "tel" | "password" | "date" | "color"; required?: boolean; placeholder?: string; autoComplete?: string })
  | (Base & { type: "textarea"; rows?: number; placeholder?: string })
  | (Base & { type: "number"; suffix?: string; required?: boolean; step?: number })
  | (Base & { type: "money"; required?: boolean })
  | (Base & { type: "time"; required?: boolean })
  | (Base & { type: "select"; options: { value: string | number; label: string }[]; empty?: string; numeric?: boolean })
  | (Base & { type: "toggle" })
  | (Base & { type: "chips"; options: { value: string | number; label: string }[] })
  | (Base & { type: "file"; purpose: "photo" | "logo" | "receipt" | "document"; accept: string; onUploaded?: (id: number, set: (v: Values) => void) => void })
  | (Base & { type: "custom"; render: (v: Values, set: (v: Values) => void) => ReactNode });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Values = Record<string, any>;

/** Les champs gardent la saisie brute ; la conversion a lieu à l'envoi. */
const toRaw = (f: Field, v: unknown) => (f.type === "money" ? moneyInput(v as number) : f.type === "time" ? (v == null ? "" : fmtTime(v as number)) : f.type === "chips" ? v ?? [] : f.type === "toggle" ? !!v : f.type === "file" || f.type === "custom" ? v ?? null : v == null ? "" : String(v));
export function fromRaw(f: Field, v: unknown) {
  if (f.type === "money") return v === "" ? NaN : parseMoney(v as string);
  if (f.type === "number") return v === "" ? null : Number(String(v).replace(",", "."));
  if (f.type === "time") return v ? parseTime(v as string) : null;
  if (f.type === "select" && f.numeric) return v === "" ? null : Number(v);
  return v;
}

export function AutoForm<T>({ fields, initial = {}, submit, onSubmit, done, onDone, children, extra, inPage }: {
  fields: Field[]; initial?: Values; submit: string; onSubmit: (v: Values) => Promise<Result<T>>; done?: string | ((d: T) => string); onDone?: (d: T) => void;
  /** Contenu dépendant de la saisie, affiché avant le bouton */
  children?: (v: Values, set: (v: Values) => void) => ReactNode; extra?: ReactNode;
  /** Formulaire posé dans une page plutôt que dans un volet : le bouton suit le contenu */
  inPage?: boolean;
}) {
  const { t } = useApp();
  const id = useId();
  const [raw, setRaw] = useState<Values>(() => ({ ...initial, ...Object.fromEntries(fields.map((f) => [f.name, toRaw(f, initial[f.name])])) }));
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(0);
  const { run, pending } = useRun();
  const set = (v: Values) => setRaw((o) => ({ ...o, ...v }));
  const visible = fields.filter((f) => !f.show || f.show(raw));
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        for (const f of visible) if ("required" in f && f.required && (raw[f.name] === "" || raw[f.name] == null)) {
          document.getElementById(id + f.name)?.focus();
          return setError(`${t(f.label)} : champ obligatoire.`);
        }
        const v: Values = { ...raw };
        for (const f of fields) v[f.name] = fromRaw(f, raw[f.name]);
        const r = await run(onSubmit(v), done);
        if (r.ok) onDone?.(r.data);
        else setError(r.error);
      }}
      className="space-y-5"
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {visible.map((f) => (
          <div key={f.name} className={cx("min-w-0", !f.half && "col-span-2")}>
            <Control f={f} id={id + f.name} value={raw[f.name]} set={set} raw={raw} busy={(n) => setUploading((x) => x + n)} />
            {f.help && <p className="mt-1.5 text-sm text-soft">{typeof f.help === "string" ? t(f.help) : f.help}</p>}
          </div>
        ))}
      </div>
      {children?.(raw, set)}
      <FormError>{error}</FormError>
      <div className={inPage ? "flex flex-wrap gap-2" : "sticky -bottom-5 -mx-5 -mb-5 flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-5 py-3"}>
        {extra}
        <Button type="submit" variant="primary" pending={pending} disabled={uploading > 0} className="max-sm:flex-1">{uploading ? "Envoi du fichier…" : submit}</Button>
      </div>
    </form>
  );
}

function Control({ f, id, value, set, raw, busy }: { f: Field; id: string; value: any; set: (v: Values) => void; raw: Values; busy: (n: number) => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { t, cfg } = useApp();
  const label = <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{t(f.label)}{"required" in f && f.required && <span className="text-soft font-normal"> (obligatoire)</span>}</label>;
  const on = (e: { target: { value: string } }) => set({ [f.name]: e.target.value });
  switch (f.type) {
    case "custom": return <>{f.label && <p className="mb-1.5 text-sm font-semibold">{t(f.label)}</p>}{f.render(raw, set)}</>;
    case "textarea": return <>{label}<textarea id={id} className="field" rows={f.rows ?? 3} value={value} placeholder={f.placeholder} onChange={on} /></>;
    case "select": return <>{label}<select id={id} className="field" value={value} onChange={on}>{f.empty !== undefined && <option value="">{t(f.empty)}</option>}{f.options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></>;
    case "toggle": return (
      <label className="flex min-h-11 items-center justify-between gap-4 font-semibold">
        <span>{t(f.label)}</span>
        <input id={id} type="checkbox" role="switch" checked={value} onChange={(e) => set({ [f.name]: e.target.checked })} className="relative h-6.5 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition-colors before:absolute before:top-0.75 before:start-0.75 before:size-5 before:rounded-full before:bg-surface before:transition-transform checked:bg-gold checked:before:translate-x-4.5 rtl:checked:before:-translate-x-4.5" />
      </label>
    );
    case "chips": return (
      <fieldset><legend className="mb-1.5 text-sm font-semibold">{t(f.label)}</legend>
        <div className="flex flex-wrap gap-2">{f.options.map((o) => { const sel = value.includes(o.value); return <button key={o.value} type="button" aria-pressed={sel} onClick={() => set({ [f.name]: sel ? value.filter((x: unknown) => x !== o.value) : [...value, o.value] })} className={cx("min-h-10 rounded-md border px-3 text-sm font-semibold", sel ? "border-ink bg-ink text-bg" : "border-line bg-raised")}>{t(o.label)}</button>; })}</div>
      </fieldset>
    );
    case "file": return <><p className="mb-1.5 text-sm font-semibold">{t(f.label)}</p><FileControl f={f} value={value} set={set} busy={busy} /></>;
    case "color": return <>{label}<div className="flex gap-2"><input type="color" aria-label={t(f.label)} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#888888"} onChange={on} className="h-11 w-14 shrink-0 cursor-pointer rounded-md border border-line bg-raised p-1" /><input id={id} className="field num" value={value} onChange={on} /></div></>;
    case "money": case "number": return <>{label}<div className="relative"><input id={id} inputMode="decimal" className="field num pe-14" value={value} onChange={on} /><span className="pointer-events-none absolute inset-y-0 end-3 grid place-items-center text-sm text-soft">{f.type === "money" ? cfg.currencySymbol : f.suffix}</span></div></>;
    default: return <>{label}<input id={id} type={f.type ?? "text"} className="field" value={value} onChange={on} placeholder={"placeholder" in f ? f.placeholder : undefined} autoComplete={"autoComplete" in f ? f.autoComplete : "off"} step={f.type === "time" ? 300 : undefined} /></>;
  }
}

/** Réduit les photos avant l'envoi : une photo de téléphone de 6 Mo devient ~300 Ko. */
async function shrink(file: File, max: number, png: boolean) {
  if (!file.type.startsWith("image/")) return file;
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!img) return file;
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, png ? "image/png" : "image/jpeg", 0.82));
  return b ? new File([b], file.name.replace(/\.\w+$/, "") + (png ? ".png" : ".jpg"), { type: b.type }) : file;
}
function FileControl({ f, value, set, busy }: { f: Extract<Field, { type: "file" }>; value: number | null; set: (v: Values) => void; busy: (n: number) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [load, setLoad] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <input ref={ref} type="file" accept={f.accept} hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setErr(""); setLoad(true); busy(1);
        try {
          const body = new FormData();
          body.set("file", await shrink(file, f.purpose === "photo" ? 640 : f.purpose === "logo" ? 800 : 1800, f.purpose === "logo"));
          body.set("purpose", f.purpose);
          const r = await fetch("/api/files", { method: "POST", body });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error);
          set({ [f.name]: j.id }); setName(file.name);
          f.onUploaded?.(j.id, set);
        } catch (x) { setErr(x instanceof Error && x.message && !(x instanceof TypeError) ? x.message : "Envoi interrompu. Réessayez."); } finally { setLoad(false); busy(-1); }
      }} />
      {value && (f.purpose === "photo" || f.purpose === "logo") && <img src={fileUrl(value)} alt="" className="size-16 rounded-lg bg-raised object-contain" /> /* eslint-disable-line @next/next/no-img-element */}
      {value && f.purpose !== "photo" && f.purpose !== "logo" && <a href={`/api/files/${value}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 font-semibold underline"><FileText className="size-5" />{name || "Voir le fichier"}</a>}
      <Button icon={Camera} pending={load} onClick={() => ref.current?.click()}>{value ? "Remplacer" : f.purpose === "document" ? "Choisir un PDF" : "Ajouter une photo"}</Button>
      {value && <Button variant="ghost" icon={Trash2} onClick={() => { set({ [f.name]: null }); setName(""); }}>Retirer</Button>}
      {err && <p role="alert" className="w-full text-sm font-medium text-bad">{err}</p>}
    </div>
  );
}
