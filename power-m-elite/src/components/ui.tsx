"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, Loader2, X, type LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/domain";
import { fileUrl } from "@/lib/file-url";
import type { Result } from "@/server/action";
import { useApp, useRun } from "./app-context";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
type Variant = "primary" | "secondary" | "ghost" | "danger";
const VAR: Record<Variant, string> = {
  primary: "bg-gold text-goldink hover:brightness-105", secondary: "border border-line bg-surface text-ink hover:bg-raised", ghost: "text-ink hover:bg-raised", danger: "border border-bad/50 text-bad hover:bg-bad/10",
};
export const btn = (v: Variant = "secondary", small = false) => cx("inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-[filter,background-color] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap", small ? "min-h-9 px-3 text-sm" : "min-h-11 px-4", VAR[v]);

export function Button({ variant = "secondary", small, icon: I, pending, children, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean; icon?: LucideIcon; pending?: boolean }) {
  const { t } = useApp();
  return (
    <button type="button" {...p} disabled={p.disabled || pending} className={cx(btn(variant, small), className)}>
      {pending ? <Loader2 className="size-4.5 animate-spin" /> : I && <I className="size-4.5 shrink-0" />}
      {typeof children === "string" ? t(children) : children}
    </button>
  );
}
export function IconButton({ icon: I, label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  const { t } = useApp();
  return <button type="button" aria-label={t(label)} title={t(label)} {...p} className={cx("grid size-10 shrink-0 place-items-center rounded-md text-soft hover:bg-raised hover:text-ink disabled:opacity-40", className)}><I className="size-5" /></button>;
}
export function LinkButton({ href, variant = "secondary", small, icon: I, children, className, external }: { href: string; variant?: Variant; small?: boolean; icon?: LucideIcon; children?: ReactNode; className?: string; external?: boolean }) {
  const c = cx(btn(variant, small), className), body = <>{I && <I className="size-4.5 shrink-0" />}{children}</>;
  return external || href.startsWith("/api") ? <a href={href} target={href.startsWith("tel:") ? undefined : "_blank"} rel="noreferrer" className={c}>{body}</a> : <Link href={href} className={c}>{body}</Link>;
}

export function Sheet({ open, onClose, title, children, large }: { open: boolean; onClose: () => void; title: string; children: ReactNode; large?: boolean }) {
  const { t } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  if (!open) return null;
  return (
    <dialog ref={ref} className={cx("sheet", large && "large")} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <header className="flex items-center gap-3 border-b border-line py-2 ps-5 pe-2">
        <h2 className="min-w-0 flex-1 truncate">{t(title)}</h2>
        <IconButton icon={X} label="Fermer" onClick={onClose} />
      </header>
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  );
}
/** Bouton qui ouvre une fenêtre ; le contenu reçoit la fonction de fermeture. */
export function SheetButton({ label, title, children, large, iconOnly, trigger, ...b }: { label: string; title?: string; children: (close: () => void) => ReactNode; large?: boolean; variant?: Variant; small?: boolean; icon?: LucideIcon; iconOnly?: boolean; className?: string; trigger?: (open: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger ? trigger(() => setOpen(true)) : iconOnly && b.icon ? <IconButton icon={b.icon} label={label} className={b.className} onClick={() => setOpen(true)} /> : <Button {...b} onClick={() => setOpen(true)}>{label}</Button>}
      <Sheet open={open} onClose={() => setOpen(false)} title={title ?? label} large={large}>{open && children(() => setOpen(false))}</Sheet>
    </>
  );
}
/** Action sensible : la confirmation nomme ce qui va se passer. */
export function ConfirmButton<T>({ label, title, message, action, done, onDone, confirm, ...b }: { label: string; title?: string; message: string; action: () => Promise<Result<T>>; done?: string | ((d: T) => string); onDone?: () => void; confirm?: string; variant?: Variant; small?: boolean; icon?: LucideIcon; iconOnly?: boolean; className?: string }) {
  const { run, pending } = useRun();
  return (
    <SheetButton label={label} title={title ?? label} {...b}>
      {(close) => (
        <div className="space-y-5">
          <p className="flex gap-3"><AlertTriangle className="size-5 shrink-0 text-warn" />{message}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={close}>Annuler</Button>
            <Button variant="danger" pending={pending} onClick={async () => { if ((await run(action(), done)).ok) { close(); onDone?.(); } }}>{confirm ?? label}</Button>
          </div>
        </div>
      )}
    </SheetButton>
  );
}

const TONE: Record<Tone, string> = { good: "text-good bg-good/12", warn: "text-warn bg-warn/14", bad: "text-bad bg-bad/12", mute: "text-soft bg-raised", info: "text-info bg-info/12" };
export function Badge({ tone = "mute", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap", TONE[tone])}>{children}</span>;
}
/** Une couleur configurable peut être claire ou foncée : le texte s'adapte. */
export const inkOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#12161c" : "#ffffff";
};
export function CatChip({ id, solid }: { id: number | null | undefined; solid?: boolean }) {
  const { cat } = useApp();
  const c = cat(id);
  if (solid) return <span className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap" style={{ background: c.color, color: inkOn(c.color) }}>{c.name}</span>;
  return <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap"><span className="h-3.5 w-1 rounded-full" style={{ background: c.color }} />{c.name}</span>;
}
export function Avatar({ name, photo, categoryId, size = 40 }: { name: string; photo?: number | null; categoryId?: number; size?: number }) {
  const { cat } = useApp();
  const color = cat(categoryId).color;
  const style = { width: size, height: size, borderRadius: size > 60 ? 12 : 8 };
  // eslint-disable-next-line @next/next/no-img-element
  if (photo) return <img src={fileUrl(photo)} alt="" loading="lazy" className="shrink-0 object-cover" style={{ ...style, boxShadow: `inset 0 -3px ${color}` }} />;
  return <span aria-hidden className="wide grid shrink-0 place-items-center font-bold" style={{ ...style, background: color, color: inkOn(color), fontSize: size * 0.34 }}>{name.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>;
}
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  const { t } = useApp();
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h1>{t(title)}</h1>{sub && <p className="mt-1 text-soft first-letter:uppercase">{sub}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}
export function Panel({ title, action, children, className, flush }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  const { t } = useApp();
  return (
    <section className={cx("panel min-w-0", className)}>
      {title && <div className="flex min-h-14 items-center justify-between gap-3 px-4 pt-2 md:px-5"><h2>{t(title)}</h2>{action}</div>}
      <div className={flush ? "pb-1" : cx("px-4 pb-4 md:px-5 md:pb-5", !title && "pt-4 md:pt-5")}>{children}</div>
    </section>
  );
}
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col items-start gap-3 px-4 py-6 text-soft md:px-5"><p className="max-w-prose">{children}</p>{action}</div>;
}
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const { t } = useApp();
  return (
    <div role="group" aria-label={t(label)} className="noscroll flex max-w-full overflow-x-auto rounded-md border border-line bg-raised p-0.5">
      {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className={cx("min-h-9 flex-1 rounded px-3 text-sm font-semibold whitespace-nowrap", o.value === value ? "bg-ink text-bg" : "text-soft hover:text-ink")}>{t(o.label)}</button>)}
    </div>
  );
}
export function TabLinks({ tabs, current }: { tabs: { href: string; label: string; key: string }[]; current: string }) {
  const { t } = useApp();
  const ref = useRef<HTMLElement>(null);
  // Sur téléphone, l'onglet actif peut être hors de l'écran
  useEffect(() => { const a = ref.current?.querySelector<HTMLElement>("[aria-current]"); if (a) ref.current!.scrollLeft = a.offsetLeft - (ref.current!.clientWidth - a.offsetWidth) / 2; }, [current]);
  return (
    <nav ref={ref} className="noscroll relative -mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0">
      {tabs.map((x) => <Link key={x.key} href={x.href} scroll={false} aria-current={x.key === current ? "page" : undefined} className={cx("-mb-px border-b-3 px-3 py-2.5 font-semibold whitespace-nowrap", x.key === current ? "border-gold text-ink" : "border-transparent text-soft hover:text-ink")}>{t(x.label)}</Link>)}
    </nav>
  );
}
/** Barre de séances consommées */
export function Meter({ used, total }: { used: number; total: number | null }) {
  if (total === null) return <p className="text-sm text-soft"><b className="num text-ink">{used}</b> effectuées, accès illimité</p>;
  const pct = total ? Math.min(100, (used / total) * 100) : 100;
  return (
    <div>
      <p className="num mb-1.5 flex justify-between text-sm text-soft"><span>{used} sur {total} effectuées</span><b className="text-ink">{Math.max(0, total - used)} restantes</b></p>
      <div className="h-2 overflow-hidden rounded-full bg-raised"><div className={cx("h-full", total - used <= 0 ? "bg-bad" : "bg-gold")} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
export function Stat({ label, value, note, href, tone }: { label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: "bad" | "good" | "warn" }) {
  const { t } = useApp();
  const body = <><p className="text-sm text-soft">{t(label)}</p><p className={cx("num wide mt-1 text-lg font-bold whitespace-nowrap sm:text-xl xl:text-2xl", tone === "bad" && "text-bad", tone === "good" && "text-good", tone === "warn" && "text-warn")}>{value}</p>{note && <p className="mt-0.5 text-sm text-soft">{note}</p>}</>;
  return href ? <Link href={href} className="block bg-surface p-4 hover:bg-raised">{body}</Link> : <div className="bg-surface p-4">{body}</div>;
}
/** Bandeau d'indicateurs : un seul bloc divisé, pas une rangée de cartes. */
export const Stats = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx("mb-5 grid gap-px overflow-hidden max-md:[&>*:last-child:nth-child(odd)]:col-span-2 rounded-[10px] border border-line bg-line", className ?? "grid-cols-2 lg:grid-cols-4")}>{children}</div>;
export function FormError({ children }: { children?: ReactNode }) {
  return children ? <p role="alert" className="flex gap-2 rounded-md bg-bad/12 px-3 py-2.5 font-medium text-bad"><AlertTriangle className="size-5 shrink-0" /><span>{children}</span></p> : null;
}
export const waLink = (phone: string, prefix: string, text?: string) => {
  let d = phone.replace(/\D/g, "").replace(/^00/, "");
  if (!phone.trim().startsWith("+") && !phone.trim().startsWith("00") && !(d.startsWith(prefix) && d.length > prefix.length + 7)) d = prefix + d.replace(/^0/, "");
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
