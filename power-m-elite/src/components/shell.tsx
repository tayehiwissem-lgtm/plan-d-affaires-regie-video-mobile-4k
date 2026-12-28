"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Banknote, CalendarDays, CalendarPlus, ChevronRight, House, Inbox, LogOut, Menu, Moon, Plus, ReceiptText, Settings, Snowflake, Sun, UserPlus, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";
import { logoutAction } from "@/actions/account";
import { ROLE_LABEL, type Role } from "@/lib/domain";
import { EMBED } from "@/lib/embed";
import { fileUrl } from "@/lib/file-url";
import { useApp } from "./app-context";
import { CollectForm, ExpenseForm } from "./forms/money";
import { MemberForm } from "./forms/member";
import { SessionForm } from "./forms/session";
import { Logo, Mark } from "./logo";
import { Button, cx, IconButton, Sheet } from "./ui";

const NAV: { href: string; label: string; icon: LucideIcon; roles: Role[] }[] = [
  { href: "/", label: "Accueil", icon: House, roles: ["admin", "coach"] },
  { href: "/planning", label: "Planning", icon: CalendarDays, roles: ["admin", "coach", "practitioner"] },
  { href: "/adherents", label: "Adhérents", icon: Users, roles: ["admin", "coach", "practitioner"] },
  { href: "/finances", label: "Finances", icon: Wallet, roles: ["admin"] },
  { href: "/extras", label: "Extras", icon: Snowflake, roles: ["admin", "practitioner"] },
  { href: "/demandes", label: "Demandes", icon: Inbox, roles: ["admin", "coach", "practitioner"] },
  { href: "/parametres", label: "Paramètres", icon: Settings, roles: ["admin"] },
  { href: "/compte", label: "Mon compte", icon: UserRound, roles: ["admin", "coach", "practitioner"] },
];
type Quick = "member" | "session" | "pay" | "expense";
const QUICK: { key: Quick; label: string; icon: LucideIcon; roles: Role[] }[] = [
  { key: "member", label: "Nouvel adhérent", icon: UserPlus, roles: ["admin", "coach"] },
  { key: "session", label: "Planifier une séance", icon: CalendarPlus, roles: ["admin", "coach", "practitioner"] },
  { key: "pay", label: "Encaisser un paiement", icon: Banknote, roles: ["admin"] },
  { key: "expense", label: "Ajouter une dépense", icon: ReceiptText, roles: ["admin"] },
];

export function ThemeButton() {
  const [dark, setDark] = useState(true);
  useEffect(() => setDark(document.documentElement.dataset.theme !== "light"), []);
  return <IconButton icon={dark ? Sun : Moon} label={dark ? "Passer en mode clair" : "Passer en mode sombre"} onClick={() => {
    const v = dark ? "light" : "dark";
    document.documentElement.dataset.theme = v;
    document.cookie = `theme=${v};path=/;max-age=31536000;samesite=lax`;
    setDark(!dark);
  }} />;
}
export function GymLogo({ className }: { className?: string }) {
  const { cfg } = useApp();
  // eslint-disable-next-line @next/next/no-img-element
  return cfg.logoFileId ? <img src={fileUrl(cfg.logoFileId)} alt={cfg.gymName} className={cx(className, "object-contain")} /> : <Logo className={className} title={cfg.gymName} />;
}

export function QuickActions({ sheet, setSheet }: { sheet: Quick | "menu" | null; setSheet: (s: Quick | "menu" | null) => void }) {
  const { user, t } = useApp();
  const list = QUICK.filter((q) => q.roles.includes(user.role));
  const close = () => setSheet(null);
  return (
    <>
      <Sheet open={sheet === "menu"} onClose={close} title="Que voulez-vous faire ?">
        <ul className="grid gap-2 sm:grid-cols-2">{list.map((q) => <li key={q.key}><button type="button" onClick={() => setSheet(q.key)} className="flex min-h-16 w-full items-center gap-4 rounded-lg bg-raised px-4 text-start font-semibold hover:brightness-95"><q.icon className="size-6 shrink-0" />{t(q.label)}</button></li>)}</ul>
      </Sheet>
      {list.map((q) => (
        <Sheet key={q.key} open={sheet === q.key} onClose={close} title={q.label}>
          {q.key === "member" ? <MemberForm close={close} /> : q.key === "session" ? <SessionForm close={close} /> : q.key === "pay" ? <CollectForm close={close} /> : <ExpenseForm close={close} />}
        </Sheet>
      ))}
    </>
  );
}
/** Raccourcis visibles sur l'accueil */
export function QuickBar() {
  const { user } = useApp();
  const [sheet, setSheet] = useState<Quick | "menu" | null>(null);
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {QUICK.filter((q) => q.roles.includes(user.role)).map((q, i) => <Button key={q.key} icon={q.icon} variant={i === 0 ? "primary" : "secondary"} onClick={() => setSheet(q.key)} className="!justify-start !whitespace-normal text-start">{q.label}</Button>)}
      </div>
      <QuickActions sheet={sheet} setSheet={setSheet} />
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, t, demo, requests } = useApp();
  const path = usePathname();
  const [sheet, setSheet] = useState<Quick | "menu" | null>(null);
  const [more, setMore] = useState(false);
  const nav = NAV.filter((n) => n.roles.includes(user.role) && !(EMBED && (n.href === "/demandes" || n.href === "/compte")));
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const main = nav.slice(0, 3), rest = nav.slice(3);
  const dot = (h: string) => h === "/demandes" && requests > 0 && <span className="num ms-auto rounded bg-gold px-1.5 text-xs font-bold text-goldink">{requests}</span>;
  useEffect(() => setMore(false), [path]);
  return (
    <div className="min-h-dvh md:ps-60">
      <aside className="slats fixed inset-y-0 start-0 z-20 hidden w-60 flex-col border-e border-line bg-surface md:flex">
        <Link href="/" className="px-5 pt-6 pb-5"><GymLogo className="h-28 w-auto max-w-full" /></Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {nav.map((n) => <Link key={n.href} href={n.href} aria-current={on(n.href) ? "page" : undefined} className={cx("flex min-h-11 items-center gap-3 rounded-md px-3 font-semibold", on(n.href) ? "bg-ink text-bg" : "text-soft hover:bg-raised hover:text-ink")}><n.icon className="size-5" />{t(n.label)}{dot(n.href)}</Link>)}
        </nav>
        <div className="space-y-3 border-t border-line p-3">
          <Button variant="primary" icon={Plus} className="w-full" onClick={() => setSheet("menu")}>Ajouter</Button>
          <div className="flex items-center"><p className="min-w-0 flex-1 ps-1 leading-tight"><b className="block truncate text-sm">{user.name}</b><span className="text-xs text-soft">{ROLE_LABEL[user.role]}</span></p>{!EMBED && <><ThemeButton /><form action={logoutAction}><IconButton type="submit" icon={LogOut} label="Se déconnecter" /></form></>}</div>
        </div>
      </aside>

      <header className="slats sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-surface px-3 pt-[env(safe-area-inset-top)] box-content md:hidden">
        <Mark className="h-10" /><b className="wide min-w-0 flex-1 truncate">Power M Elite</b>{!EMBED && <ThemeButton />}
      </header>

      {demo && <p className="border-b border-line bg-gold px-4 py-1.5 text-center text-sm font-semibold text-goldink">Données de démonstration{user.role === "admin" && <>. <Link href="/parametres?onglet=donnees" className="underline">Les remplacer par vos données</Link></>}</p>}
      <main className="mx-auto max-w-7xl px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12">{children}</main>

      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {main.slice(0, 2).map((n) => <Tab key={n.href} {...n} on={on(n.href)} />)}
        <button type="button" onClick={() => setSheet("menu")} aria-label="Ajouter" className="grid place-items-center"><span className="grid size-12 place-items-center rounded-xl bg-gold text-goldink"><Plus className="size-7" /></span></button>
        {main.slice(2).map((n) => <Tab key={n.href} {...n} on={on(n.href)} />)}
        <button type="button" onClick={() => setMore(true)} className="relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-soft"><Menu className="size-6" />{t("Plus")}{requests > 0 && <span className="absolute end-5 top-2.5 size-2.5 rounded-full bg-gold" />}</button>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="Menu">
        <ul className="divide-y divide-line">{rest.map((n) => <li key={n.href}><Link href={n.href} className="flex min-h-13 items-center gap-4 font-semibold"><n.icon className="size-5 text-soft" />{t(n.label)}{dot(n.href)}<ChevronRight className={cx("size-4 text-soft rtl:rotate-180", !(n.href === "/demandes" && requests) && "ms-auto")} /></Link></li>)}</ul>
        {!EMBED && <form action={logoutAction} className="mt-4"><Button type="submit" icon={LogOut} className="w-full">Se déconnecter</Button></form>}
      </Sheet>
      <QuickActions sheet={sheet} setSheet={setSheet} />
    </div>
  );
}
function Tab({ href, label, icon: I, on }: { href: string; label: string; icon: LucideIcon; on: boolean }) {
  const { t } = useApp();
  return <Link href={href} aria-current={on ? "page" : undefined} className={cx("flex min-h-16 flex-col items-center justify-center gap-1 border-t-3 text-xs font-semibold", on ? "border-gold text-ink" : "border-transparent text-soft")}><I className="size-6" />{t(label)}</Link>;
}
