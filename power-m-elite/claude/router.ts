/** Navigation interne. L'adresse ne garde qu'une ancre simple (#planning, #adherents-12), seule forme transmise par Claude. */
type Go = (path: string, o?: { scroll?: boolean }) => Promise<void>;
let show: Go = async () => {};
export const bindRouter = (go: Go) => { show = go; };

const DEEP = { finances: "onglet", parametres: "onglet", extras: "service", adherents: "onglet" } as const;
export function hashOf(path: string) {
  const u = new URL(path, "https://app.local"), seg = u.pathname.split("/").filter(Boolean);
  const key = DEEP[seg[0] as keyof typeof DEEP], v = key && u.searchParams.get(key);
  return "#" + ([...seg, ...(v ? [v] : [])].join("-") || "accueil");
}
export function pathOf(hash: string) {
  const [a, b, c] = hash.replace(/^#/, "").split("-");
  if (a === "adherents") return /^\d+$/.test(b ?? "") ? `/adherents/${b}${c ? `?onglet=${c}` : ""}` : "/adherents";
  if (a === "finances" || a === "parametres" || a === "extras") return `/${a}${b ? `?${DEEP[a]}=${b}` : ""}`;
  return a === "planning" ? "/planning" : "/";
}
let current = "/";
export const currentPath = () => current;
const record = (path: string, replace?: boolean) => {
  try { history[replace ? "replaceState" : "pushState"]({ path }, "", hashOf(path)); } catch { /* l'écran change même si l'adresse ne suit pas */ }
};
export const router = {
  push(path: string, o?: { scroll?: boolean }) { record(path); current = path; void show(path, o); },
  replace(path: string, o?: { scroll?: boolean }) { record(path, true); current = path; void show(path, { scroll: false, ...o }); },
  refresh() { void show(current, { scroll: false }); },
  back() { history.back(); },
  prefetch() {},
};
export function startRouter() {
  current = (history.state as { path?: string } | null)?.path ?? pathOf(location.hash);
  const sync = () => {
    const p = (history.state as { path?: string } | null)?.path ?? pathOf(location.hash);
    if (p !== current) { current = p; void show(p); }
  };
  addEventListener("popstate", sync);
  addEventListener("hashchange", sync);
}
