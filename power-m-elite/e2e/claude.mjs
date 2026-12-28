// Parcours de la version artefact, sur une imitation du stockage de Claude. Prérequis : npm run build:claude et Playwright.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { cloud } from "./cloud.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const DIR = path.join(import.meta.dirname, "../dist-claude"), shots = process.env.E2E_SHOTS;
const browser = await chromium.launch();
const problems = [], errors = [];
let passed = 0, last;
async function check(name, fn) {
  const t = Date.now();
  try { await fn(); passed++; console.log(`  ok  ${name} (${Date.now() - t} ms)`); }
  catch (e) { problems.push(name); if (shots) await last?.screenshot({ path: path.join(shots, `echec-${problems.length}.png`) }).catch(() => {}); console.log(`  ÉCHEC  ${name}\n${e.stack?.slice(0, 1000)}`); }
}
async function open(c, { mobile = false, light = false } = {}) {
  const ctx = await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Tunis", viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 }, isMobile: mobile, hasTouch: mobile, colorScheme: light ? "light" : "dark" });
  const p = await c.device(ctx);
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await p.goto(c.url);
  last = p;
  return p;
}
const home = (p) => p.getByRole("heading", { name: /^Bonjour/ }).waitFor({ timeout: 40000 });
const demo = async (p) => { await p.getByRole("button", { name: "Charger les exemples" }).click({ timeout: 30000 }); await home(p); };
const nav = async (p, to) => { last = p; await p.evaluate((x) => { history.pushState({ path: x }, ""); dispatchEvent(new PopStateEvent("popstate")); }, to); await p.waitForTimeout(350); };
const reload = async (p) => { await p.reload(); await p.locator("main h1").first().waitFor({ timeout: 40000 }); };
const sheet = (p) => p.locator("dialog[open]").last();
const toast = (p, text) => p.getByText(text).first().waitFor();
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE", { timeZone: "Africa/Tunis" });
const until = async (f, what) => { for (let i = 0; i < 80; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`Attendu : ${what}`); };
async function newMember(p, first, lastName) {
  await nav(p, "/");
  await p.getByRole("button", { name: "Nouvel adhérent" }).first().click();
  await sheet(p).getByLabel(/^Prénom/).fill(first); await sheet(p).getByLabel(/^Nom/).fill(lastName); await sheet(p).getByLabel("Téléphone").fill("20 123 456");
  await sheet(p).getByRole("button", { name: "Créer l'adhérent" }).click();
}

const c = await cloud(DIR), a = await open(c);
let member = "";
await check("premier lancement : rien n'est écrit sans choix, puis exemples", async () => {
  await a.getByRole("button", { name: "Charger les exemples" }).waitFor({ timeout: 30000 });
  assert.equal(c.docs.size, 0);
  await demo(a); assert(c.docs.size > 0);
  await nav(a, "/adherents"); await a.getByText("Données de démonstration").waitFor();
  await a.getByText("28 adhérents", { exact: true }).waitFor();
});
await check("adhérent, vente, solde, puis rechargement", async () => {
  await newMember(a, "Essai", "Parcours");
  await a.getByRole("heading", { name: "Essai Parcours" }).waitFor();
  member = await a.evaluate(() => history.state.path);
  assert.match(await a.evaluate(() => location.hash), /^#adherents-\d+$/);
  await a.getByRole("button", { name: "Packs", exact: true }).click(); await a.getByRole("button", { name: "Vendre une offre" }).click();
  await sheet(a).getByLabel("Offre", { exact: true }).selectOption({ index: 1 }); await sheet(a).getByLabel(/^Prix convenu/).fill("300"); await sheet(a).getByLabel(/^Versé aujourd'hui/).fill("100");
  await sheet(a).getByRole("button", { name: "Valider la vente" }).click(); await toast(a, "Pack activé");
  await nav(a, "/"); await a.getByRole("button", { name: "Encaisser un paiement" }).click();
  await sheet(a).getByLabel("Rechercher une facture").fill("parcours"); await sheet(a).getByRole("button", { name: /Essai Parcours/ }).click();
  await sheet(a).getByRole("button", { name: "Enregistrer le versement" }).click(); await toast(a, "Versement enregistré");
  await nav(a, member + "?onglet=paiements"); await reload(a);
  await a.getByRole("heading", { name: "Essai Parcours" }).waitFor(); await a.getByText("Soldée").first().waitFor();
});
await check("planning : glisser une séance, pointer, recharger", async () => {
  await nav(a, `/planning?vue=week&date=${day(21)}`);
  await a.getByRole("button", { name: "Planifier une séance" }).first().click();
  const s = sheet(a), d = await s.getByLabel(/^Date/).inputValue();
  await s.getByLabel(/^Heure/).fill("07:00"); await s.getByLabel("Nom de la séance").fill("Séance glissée"); await s.getByLabel("Espace").selectOption(""); await s.getByLabel("Intervenant").selectOption("");
  await s.getByRole("button", { name: "Planifier", exact: true }).click(); await toast(a, "Séance planifiée");
  const block = a.locator("[data-session]").filter({ hasText: "Séance glissée" });
  await block.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const days = await a.locator("[data-day]").evaluateAll((l) => l.map((e) => e.getAttribute("data-day"))), target = days.find((x) => Math.abs(days.indexOf(x) - days.indexOf(d)) === 1);
  const b = await block.boundingBox(), t = await a.locator(`[data-day="${target}"]`).boundingBox();
  await a.mouse.move(b.x + b.width / 2, b.y + 8); await a.mouse.down(); await a.mouse.move(b.x + 30, b.y + 30, { steps: 4 }); await a.mouse.move(t.x + t.width / 2, b.y + 71, { steps: 8 }); await a.mouse.up();
  await toast(a, "Séance déplacée"); await reload(a);
  assert.match(await a.locator(`[data-day="${target}"] [data-session]`).filter({ hasText: "Séance glissée" }).textContent(), /08:00/);
  await nav(a, `/planning?vue=day&date=${day(0)}`); await a.getByRole("button", { name: "Planifier une séance" }).first().click();
  const q = sheet(a); await q.getByRole("button", { name: "Coaching en groupe" }).click(); await q.getByLabel(/^Heure/).fill("06:00"); await q.getByLabel("Nom de la séance").fill("Pointage"); await q.getByLabel("Espace").selectOption(""); await q.getByLabel("Intervenant").selectOption("");
  await q.getByLabel("Rechercher un adhérent").fill("essai"); await q.getByRole("button", { name: /Essai Parcours/ }).click(); await q.getByRole("button", { name: "Planifier", exact: true }).click(); await toast(a, "Séance planifiée");
  await a.locator("[data-session]").filter({ hasText: "Pointage" }).click();
  const left = async () => Number((await sheet(a).getByText(/séances? restantes?/).first().textContent()).match(/\d+/)[0]), n = await left();
  await sheet(a).getByRole("button", { name: "Présent", exact: true }).click(); await until(async () => (await left()) === n - 1, "séance débitée");
});
await check("deux appareils se synchronisent, y compris en même temps", async () => {
  const b = await open(c, { mobile: true, light: true });
  await home(b);
  await nav(a, "/adherents"); await newMember(b, "Depuis", "Téléphone"); await b.getByRole("heading", { name: "Depuis Téléphone" }).waitFor();
  await a.getByText("Depuis Téléphone").first().waitFor();
  await Promise.all([newMember(a, "Double", "Un"), newMember(b, "Double", "Deux")]);
  await Promise.all([a.getByRole("heading", { name: "Double Un" }).waitFor(), b.getByRole("heading", { name: "Double Deux" }).waitFor()]);
  for (const p of [a, b]) { await nav(p, "/adherents"); for (const n of ["Double Un", "Double Deux"]) await p.getByText(n).filter({ visible: true }).first().waitFor(); }
  assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "débordement horizontal");
  await b.context().close();
});
await check("écriture refusée : message clair, rien de changé", async () => {
  c.state.fail = true;
  await newMember(a, "Jamais", "Enregistré"); await sheet(a).getByRole("alert").filter({ hasText: "Rien n'a été enregistré" }).waitFor({ timeout: 15000 });
  c.state.fail = false;
  await sheet(a).getByRole("button", { name: "Fermer" }).click(); await nav(a, "/adherents"); assert.equal(await a.getByText("Jamais Enregistré").count(), 0);
  await newMember(a, "Après", "Coupure"); await a.getByRole("heading", { name: "Après Coupure" }).waitFor();
});
await check("photo, justificatif lu, PDF, exports", async () => {
  await nav(a, "/finances?onglet=depenses"); await a.getByRole("button", { name: "Dépense", exact: true }).click();
  const png = Buffer.from(await a.evaluate(() => { const x = document.createElement("canvas"); x.width = x.height = 40; x.getContext("2d").fillRect(0, 0, 40, 40); return x.toDataURL().split(",")[1]; }), "base64");
  await sheet(a).locator("input[type=file]").setInputFiles({ name: "ticket.png", mimeType: "image/png", buffer: png });
  await until(async () => (await sheet(a).getByLabel(/^Montant/).inputValue()).startsWith("12,5"), "montant lu"); assert.equal(c.blobs.size, 1);
  await sheet(a).getByRole("button", { name: "Ajouter la dépense" }).click(); await toast(a, "Dépense enregistrée");
  await nav(a, "/parametres"); await a.locator("input[type=file]").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await a.locator('main img[src^="/_blob/"]').waitFor(); await a.locator("main").getByRole("button", { name: "Enregistrer", exact: true }).click(); await toast(a, "Informations enregistrées");
  await nav(a, member + "?onglet=paiements"); await a.getByRole("button", { name: /Pack|Mensualité/ }).last().click();
  await sheet(a).getByRole("link", { name: "Télécharger le PDF" }).click(); await until(() => c.saved.length === 1, "PDF");
  assert.equal(c.saved[0].data.subarray(0, 4).toString(), "%PDF"); assert.match(c.saved[0].filename, /^F-.*\.pdf$/);
  assert.match(await sheet(a).getByRole("link", { name: "WhatsApp" }).getAttribute("href"), /^https:\/\/wa\.me\/216/); await sheet(a).getByRole("button", { name: "Fermer" }).click();
  await nav(a, "/parametres?onglet=donnees");
  await a.getByRole("link", { name: /Excel/ }).click(); await until(() => c.saved.length === 2, "Excel"); assert.equal(c.saved[1].data.subarray(0, 2).toString(), "PK");
  await a.waitForTimeout(200); await a.getByRole("link", { name: /CSV/ }).click(); await until(() => c.saved.length === 3, "CSV"); assert.match(c.saved[2].data.toString(), /Parcours;Essai/);
});
await check("équipe sans mot de passe, aucun écran de compte", async () => {
  await nav(a, "/parametres?onglet=comptes"); await a.locator("main").getByRole("button", { name: "Ajouter" }).click();
  await sheet(a).getByLabel(/^Nom/).fill("Coach Équipe"); await sheet(a).getByRole("button", { name: "Ajouter à l'équipe" }).click(); await toast(a, "Équipe enregistrée");
  await a.locator("main").getByText("Coach Équipe").waitFor();
  assert(!/sans-email|mot de passe|portail/i.test(await a.locator("body").innerText()));
  assert.equal(await a.getByRole("link", { name: /Demandes|Mon compte/ }).count(), 0); assert.equal(await a.getByRole("button", { name: "Se déconnecter" }).count(), 0);
});
await check("consolidation : 45 écritures, puis données identiques", async () => {
  await nav(a, member);
  for (let i = 0; i < 45; i++) { await a.getByRole("button", { name: /^(Suspendre|Réactiver) l'adhérent$/ }).click(); await a.getByRole("button", { name: i % 2 ? "Suspendre l'adhérent" : "Réactiver l'adhérent", exact: true }).waitFor(); }
  await until(() => c.docs.has("meta/state") && [...c.docs.keys()].filter((k) => k.startsWith("log/")).length < 20, "journal rangé");
  await reload(a); await a.getByRole("button", { name: "Réactiver l'adhérent" }).waitFor();
  await nav(a, "/adherents"); await a.getByText("Double Deux").first().waitFor();
});
await check("sauvegarder, restaurer, supprimer la démonstration", async () => {
  await nav(a, "/parametres?onglet=donnees"); const n = c.saved.length;
  await a.getByRole("link", { name: "Télécharger la sauvegarde" }).click(); await until(() => c.saved.length > n, "sauvegarde");
  const f = c.saved.at(-1); assert.equal(JSON.parse(f.data).app, "power-m-elite"); assert(JSON.parse(f.data).data.files.every((x) => /^(\x89PNG|\xff\xd8\xff)/.test(Buffer.from(x.data, "base64").toString("latin1"))), "fichiers dans la sauvegarde");
  await a.locator('input[type=file][accept*="json"]').setInputFiles({ name: "s.json", mimeType: "application/json", buffer: f.data });
  await sheet(a).getByRole("button", { name: "Remplacer les données" }).click(); await toast(a, "Sauvegarde restaurée");
  await reload(a); await a.locator('img[src^="/_blob/"]').first().waitFor(); assert.equal(c.blobs.size, 2);
  await nav(a, "/parametres?onglet=donnees"); await a.getByRole("button", { name: "Supprimer la démonstration" }).click(); await sheet(a).getByRole("button", { name: "Supprimer et continuer" }).click(); await toast(a, "La salle est prête");
  await reload(a); await nav(a, "/adherents"); await a.getByText("Essai Parcours").first().waitFor();
  assert.equal(await a.getByText("Amira Ben Salah").count(), 0); assert.equal(await a.getByText("Données de démonstration").count(), 0);
});
await check("démarrer à vide, tous les écrans, puis première vente", async () => {
  const e = await cloud(DIR), p = await open(e, { mobile: true });
  await p.getByLabel(/^Nom de la personne/).fill("Malek"); await p.getByRole("button", { name: "Commencer avec mes données" }).click({ timeout: 30000 }); await home(p);
  for (const u of ["/planning", "/adherents", "/finances", "/finances?onglet=recettes", "/finances?onglet=depenses", "/finances?onglet=financement", "/finances?onglet=previsionnel", "/extras", "/extras?service=kine", "/extras?service=ice", "/parametres", "/parametres?onglet=offres"]) {
    await nav(p, u); await p.locator("main h1").waitFor(); assert(!/introuvable|n'a pas pu/i.test(await p.locator("main").innerText()), u); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `débordement ${u}`);
  }
  await newMember(p, "Premier", "Client"); await p.getByRole("heading", { name: "Premier Client" }).waitFor();
  await p.goBack(); await home(p); await e.close();
});
await check("aucune erreur de navigateur", async () => assert.deepEqual(errors, []));
await browser.close(); c.close();
console.log(problems.length ? `\n${problems.length} échec(s) : ${problems.join(" ; ")}` : `\n${passed} parcours réussis.`);
process.exit(problems.length ? 1 : 0);
