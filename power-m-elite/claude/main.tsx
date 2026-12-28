import "@fontsource-variable/archivo/wdth.css";
import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { eq } from "drizzle-orm";
import { bookingRequests, users } from "@/db/schema";
import { getDb, type DB } from "@/db";
import { Logo } from "@/components/logo";
import { todayIn } from "@/lib/dates";
import { noEmail } from "@/lib/embed";
import { seedCatalog, seedDemo } from "@/server/seed";
import { errorText } from "./action";
import { api } from "./api";
import { getUser } from "./auth";
import { openDb } from "./db";
import { bindFiles } from "./files";
import { bindSample } from "./ocr";
import { App, notify, rerender } from "./render";
import { startRouter } from "./router";
import { commit, openStore, sync, type Store } from "./store";
import type { Downloads, Files, Sample, Viewer } from "./types";

const root: Root = createRoot(document.getElementById("app")!);
const theme = document.documentElement.dataset;
const light = matchMedia("(prefers-color-scheme: light)");
let own = !theme.theme;
/** Sans thème imposé par Claude, la page suit celui de l'appareil. */
const follow = () => { if (!theme.theme) own = true; if (own) { const v = light.matches ? "light" : "dark"; if (theme.theme !== v) theme.theme = v; } };
follow();
light.addEventListener("change", follow);
new MutationObserver(() => { if (theme.theme && theme.theme !== (light.matches ? "light" : "dark")) own = false; follow(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });
const bar = document.getElementById("bar"), step = document.getElementById("step");
const progress = (p: number, text?: string) => { if (bar) bar.style.width = `${Math.round(p * 100)}%`; if (text && step) step.textContent = text; };
const Frame = ({ title, children }: { title: string; children: React.ReactNode }) => <main className="slats grid min-h-dvh place-items-center p-5"><div className="w-full max-w-md space-y-5"><Logo className="h-32 w-auto" title="Power M Elite" /><h1>{title}</h1>{children}</div></main>;

/** Moteur de base de données, livré avec la page sous forme compressée. */
async function engine() {
  const names = ["pglite", "data", "initdb"], sizes: number[] = await fetch("engine/sizes.json").then((r) => r.json());
  const got = [0, 0, 0], total = sizes.reduce((a, b) => a + b, 0);
  const load = async (n: string, i: number) => {
    const r = await fetch(`engine/${n}.txt`);
    if (!r.ok || !r.body) throw new Error(`engine/${n} ${r.status}`);
    const parts: Uint8Array[] = [], reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got[i] += value.length; progress((got.reduce((a, b) => a + b, 0) / total) * 0.75); }
    const bin = atob(await new Blob(parts as BlobPart[]).text()), u = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  };
  const [wasm, data, initdb] = await Promise.all(names.map(load));
  return { wasm: await WebAssembly.compile(wasm), initdb: await WebAssembly.compile(initdb), data: new Blob([data]) };
}
async function start() {
  startRouter();
  root.render(<App first={<div />} />);
}
function Setup() {
  const [busy, setBusy] = useState(""), [error, setError] = useState(""), [name, setName] = useState("Coach Malek");
  const run = async (kind: "demo" | "empty") => {
    setBusy(kind); setError("");
    try {
      await commit(async (tx) => {
        if ((await tx.select({ id: users.id }).from(users).limit(1)).length) return;
        if (kind === "demo") {
          await seedDemo(tx as DB, todayIn("Africa/Tunis"));
          await tx.delete(bookingRequests);
          await tx.delete(users).where(eq(users.role, "member"));
        } else {
          await seedCatalog(tx);
          await tx.insert(users).values({ name: name.trim() || "Direction", email: noEmail(), role: "admin", passwordHash: "-" });
        }
      }, 180000);
      await start();
    } catch (e) { console.warn(e); setError(errorText(e)); setBusy(""); }
  };
  const b = "min-h-12 w-full rounded-md px-4 font-semibold disabled:opacity-50";
  return <Frame title="Préparer votre salle">
    <p className="text-soft">Vos données seront enregistrées dans cette page, sur votre compte Claude. Vous les retrouverez sur votre téléphone et votre ordinateur.</p>
    <section className="panel space-y-3 p-4"><h2>Commencer avec mes données</h2><p className="text-soft">Les catégories, les offres et les espaces sont prêts et modifiables. Aucun adhérent.</p>
      <label className="block font-semibold" htmlFor="setup-name">Nom de la personne qui dirige</label><input id="setup-name" className="field" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      <button type="button" disabled={!!busy} onClick={() => run("empty")} className={`${b} bg-gold text-goldink`}>{busy === "empty" ? "Préparation en cours…" : "Commencer avec mes données"}</button></section>
    <section className="panel space-y-3 p-4"><h2>Découvrir avec des exemples</h2><p className="text-soft">28 adhérents fictifs, un planning et des finances. Vous les effacerez en une fois.</p>
      <button type="button" disabled={!!busy} onClick={() => run("demo")} className={`${b} border border-line bg-surface`}>{busy === "demo" ? "Création des exemples, une minute au plus…" : "Charger les exemples"}</button></section>
    {error && <p role="alert" className="rounded-md bg-bad/12 p-3 font-medium text-bad">{error}</p>}
  </Frame>;
}
const stop = (title: string, text: string) => root.render(<Frame title={title}><p className="text-soft">{text}</p><button type="button" onClick={() => location.reload()} className="min-h-12 rounded-md bg-gold px-4 font-semibold text-goldink">Réessayer</button></Frame>);

/* Les liens vers des fichiers passent par l'enregistrement proposé par Claude */
const nativeFetch = window.fetch.bind(window);
window.fetch = ((u: RequestInfo | URL, i?: RequestInit) => (typeof u === "string" && u.startsWith("/api/") ? api(u, i) : nativeFetch(u, i))) as typeof fetch;
let downloads: Downloads | null = null, saving = false;
addEventListener("click", (e) => {
  const a = (e.target as Element).closest?.("a"), href = a?.getAttribute("href");
  if (!href?.startsWith("/api/")) return;
  e.preventDefault();
  if (saving) return;
  if (!downloads) return notify("L'enregistrement de fichiers n'est pas disponible dans cette application. Ouvrez la page dans un navigateur.", true);
  saving = true;
  void (async () => {
    try {
      const r = await api(href);
      if (!r.ok) throw { text: (await r.json()).error };
      const filename = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "document.pdf";
      await downloads!.save({ filename, data: await r.blob() });
      notify("Fichier enregistré.");
    } catch (x) {
      const { code, text } = x as { code?: string; text?: string };
      if (code !== "declined") notify(text ?? (code === "host_unavailable" ? "Cette application ne peut pas enregistrer de fichier. Ouvrez la page dans un navigateur." : "Le fichier n'a pas pu être enregistré. Réessayez."), true);
    } finally { saving = false; }
  })();
}, true);

async function boot() {
  const use = <T,>(n: string) => (window.claude ? window.claude.use(n) : Promise.resolve(null)).catch(() => null) as Promise<T | null>;
  const slow = setTimeout(() => progress(0.05, "Connexion à vos données, un peu plus longue que d'habitude…"), 12000);
  const eng = engine();
  eng.catch(() => {});
  const [db, viewer, files, dl] = await Promise.all([use<Store>("db"), use<Viewer>("user"), use<Files>("assets"), use<Downloads>("downloads")]);
  clearTimeout(slow);
  if (!db) return stop("Vos données ne sont pas accessibles ici", "Ouvrez cette page depuis claude.ai ou l'application Claude, connecté à votre compte.");
  if (viewer && (await Promise.resolve(viewer.canEdit()).catch(() => null)) === false) return stop("Page réservée à la direction", "Votre compte n'a pas accès aux données de la salle. Demandez à la direction de vous donner le rôle Éditeur.");
  bindFiles(files); downloads = dl;
  void use<Sample>("sample").then(bindSample);
  const m = await eng;
  progress(0.8, "Ouverture de la base…");
  await openDb(m);
  progress(0.92, "Lecture de vos données…");
  await openStore(db, () => void rerender());
  progress(1);
  if (await getUser()) await start(); else root.render(<Setup />);
  let seen = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { seen = Date.now(); return; }
    if (Date.now() - seen > 60000) void getUser().then((u) => u && sync().then(rerender)).catch(() => {});
  });
}
boot().catch((e) => { console.error(e); stop("La salle n'a pas pu s'ouvrir", "Vos données sont intactes. Vérifiez votre connexion, puis réessayez."); });
