import { Component, Fragment, useEffect, useState, type ReactElement, type ReactNode } from "react";
import AppLayout from "@/app/(app)/layout";
import Home from "@/app/(app)/page";
import Members from "@/app/(app)/adherents/page";
import Member from "@/app/(app)/adherents/[id]/page";
import Planning from "@/app/(app)/planning/page";
import Finances from "@/app/(app)/finances/page";
import Extras from "@/app/(app)/extras/page";
import Parametres from "@/app/(app)/parametres/page";
import ErrorPage from "@/app/(app)/error";
import { useApp } from "@/components/app-context";
import { getDb } from "@/db";
import { todayIn } from "@/lib/dates";
import { generateRecurring } from "@/server/finance";
import { getSettings } from "@/server/settings";
import { refreshFiles } from "./files";
import { bindRouter, currentPath, router } from "./router";
import { NotFound, PathContext, Redirect } from "./shims/navigation";
import { commit } from "./store";

type Q = Record<string, string | undefined>;
async function page(path: string): Promise<ReactNode> {
  const u = new URL(path, "https://app.local"), searchParams = Promise.resolve(Object.fromEntries(u.searchParams) as Q), seg = u.pathname.split("/").filter(Boolean);
  switch (seg[0]) {
    case undefined: return Home();
    case "adherents": return seg[1] ? Member({ params: Promise.resolve({ id: seg[1] }), searchParams }) : Members({ searchParams });
    case "planning": return Planning({ searchParams });
    case "finances": return Finances({ searchParams });
    case "extras": return Extras({ searchParams });
    case "parametres": return Parametres({ searchParams });
  }
  throw new NotFound();
}
/** Les dépenses récurrentes arrivées à échéance sont créées par une écriture normale, jamais pendant l'affichage. */
class Undo extends Error {}
async function recurring() {
  const db = await getDb(), today = todayIn((await getSettings()).timezone);
  let due = false;
  await db.transaction(async (tx) => {
    await generateRecurring(tx, today);
    due = (await tx.execute("select 1 from _changes limit 1")).rows.length > 0;
    throw new Undo();
  }).catch((e) => { if (!(e instanceof Undo)) throw e; });
  if (due) await commit((tx) => generateRecurring(tx, today));
}
const Missing = () => <div className="space-y-3 py-10"><h1>Page introuvable</h1><p className="text-soft">Cet élément n&apos;existe pas ou a été supprimé.</p><button onClick={() => router.push("/")} className="min-h-11 rounded-md bg-gold px-4 font-semibold text-goldink">Revenir à l&apos;accueil</button></div>;
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <ErrorPage error={new Error()} reset={() => { this.setState({ bad: false }); router.refresh(); }} /> : this.props.children; }
}
/** Messages venant de l'extérieur des écrans (téléchargements). */
let say: (text: string, bad?: boolean) => void = () => {};
export const notify = (text: string, bad?: boolean) => say(text, bad);
function Bridge() { const { toast } = useApp(); useEffect(() => { say = toast; }, [toast]); return null; }

let set: (e: ReactElement) => void = () => {};
let turn = 0;
export async function go(path: string, o: { scroll?: boolean } = {}): Promise<void> {
  const mine = ++turn;
  let body: ReactNode;
  try {
    if (path === "/" || path.startsWith("/finances")) await recurring().catch((e) => console.warn("Dépenses récurrentes reportées", e));
    await refreshFiles();
    body = await page(path);
  } catch (e) {
    if (e instanceof Redirect) return router.replace(e.to);
    if (!(e instanceof NotFound)) console.error(e);
    body = e instanceof NotFound ? <Missing /> : <ErrorPage error={e as Error} reset={() => router.refresh()} />;
  }
  const name = path.split("?")[0];
  const el = await AppLayout({ children: <><Bridge /><Guard key={name}><Fragment>{body}</Fragment></Guard></> });
  if (mine !== turn) return;
  set(<PathContext.Provider value={path}>{el}</PathContext.Provider>);
  if (o.scroll !== false) scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 0));
}
export const rerender = () => go(currentPath(), { scroll: false });
export function App({ first }: { first: ReactElement }) {
  const [el, setEl] = useState(first);
  useEffect(() => { set = setEl; bindRouter(go); void rerender(); }, []);
  return el;
}
