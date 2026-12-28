// Parcours complets dans un vrai navigateur, sur une base jetable.
// Prérequis : `npm run build` et Playwright (npm i -D playwright && npx playwright install chromium).
// Avec E2E_DATABASE_URL, le test s'exécute sur ce PostgreSQL (base vide obligatoire).
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const PORT = process.env.E2E_PORT ?? "3199", BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(path.join(tmpdir(), "pme-e2e-"));
const env = { ...process.env, NODE_ENV: "production", PGLITE_DIR: path.join(dir, "pg"), DATABASE_URL: process.env.E2E_DATABASE_URL ?? "" };
execFileSync("npx", ["tsx", "scripts/setup.ts", "--demo"], { env, stdio: "inherit" });
const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", PORT], { env, stdio: ["ignore", "ignore", "pipe"] });
let serverErrors = "";
server.stderr.on("data", (d) => (serverErrors += d));
for (let i = 0; ; i++) {
  if (await fetch(BASE + "/login").then((r) => r.ok, () => false)) break;
  assert(i < 60, "Le serveur ne démarre pas.\n" + serverErrors);
  await new Promise((r) => setTimeout(r, 250));
}

const browser = await chromium.launch();
const problems = [];
let passed = 0;
async function check(name, fn) {
  const t = Date.now();
  try { await fn(); passed++; console.log(`  ok  ${name} (${Date.now() - t} ms)`); }
  catch (e) { problems.push(name); if (process.env.E2E_SHOTS) await admin.screenshot({ path: path.join(process.env.E2E_SHOTS, `echec-${problems.length}.png`) }).catch(() => {}); console.log(`  ÉCHEC  ${name}\n${e.stack?.slice(0, 1200)}`); }
}
const errors = [];
async function open(email, password = "demo-elite", mobile = false) {
  const ctx = await browser.newContext({ locale: "fr-FR", timezoneId: "Africa/Tunis", viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 }, isMobile: mobile, hasTouch: mobile, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(`${email} ${page.url()} ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/status of (4\d\d)/.test(m.text())) errors.push(`${email} ${page.url()} ${m.text()}`); });
  await page.goto(BASE + "/login");
  await login(page, email, password);
  return page;
}
async function login(page, email, password) {
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", password);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const sheet = (p) => p.locator("dialog[open]").last();
const toast = (p, text) => p.getByText(text).first().waitFor();
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("sv-SE", { timeZone: "Africa/Tunis" });
/** Les redirections de droits se terminent après le premier affichage. */
const at = (p, pathname) => p.waitForURL((u) => u.pathname === pathname);
const status = (p, url) => p.evaluate(async (u) => (await fetch(u)).status, url);

const admin = await open("malek@demo.tn");
let memberUrl = "";

await check("un mauvais mot de passe est refusé", async () => {
  const c = await browser.newContext(), p = await c.newPage();
  await p.goto(BASE + "/login");
  await p.fill("input[name=email]", "malek@demo.tn"); await p.fill("input[name=password]", "faux");
  await p.getByRole("button", { name: "Se connecter", exact: true }).click();
  await p.getByRole("alert").filter({ hasText: "incorrect" }).waitFor();
  await p.goto(BASE + "/finances"); assert.match(p.url(), /login/);
  await c.close();
});
await check("créer un adhérent, vendre un pack, encaisser le solde", async () => {
  const p = admin;
  await p.goto(BASE + "/");
  await p.getByRole("button", { name: "Nouvel adhérent" }).first().click();
  const s = sheet(p);
  await s.getByLabel(/^Prénom/).fill("Essai"); await s.getByLabel(/^Nom/).fill("Parcours"); await s.getByLabel("Téléphone").fill("20 123 456");
  await s.getByRole("button", { name: "Soir", exact: true }).click();
  await s.getByRole("button", { name: "Créer l'adhérent" }).click();
  await p.waitForURL(/adherents\/\d+/); memberUrl = p.url();
  await p.getByRole("button", { name: "Packs", exact: true }).click();
  await p.getByRole("button", { name: "Vendre une offre" }).click();
  await sheet(p).getByLabel("Offre", { exact: true }).selectOption({ index: 1 });
  await sheet(p).getByLabel(/^Prix convenu/).fill("300"); await sheet(p).getByLabel(/^Versé aujourd'hui/).fill("100");
  await sheet(p).getByText("Reste à payer").waitFor();
  await sheet(p).getByRole("button", { name: "Valider la vente" }).click();
  await toast(p, "Pack activé");
  await p.goto(BASE + "/adherents?paiement=overdue");
  await p.getByText("Essai Parcours").first().waitFor();
  await p.goto(BASE + "/");
  await p.getByRole("button", { name: "Encaisser un paiement" }).click();
  await sheet(p).getByLabel("Rechercher une facture").fill("parcours");
  await sheet(p).getByRole("button", { name: /Essai Parcours/ }).click();
  assert.equal(await sheet(p).getByLabel(/^Montant/).inputValue(), "200");
  await sheet(p).getByRole("button", { name: "Enregistrer le versement" }).click();
  await toast(p, "Versement enregistré");
  await p.goto(memberUrl + "?onglet=paiements");
  await p.getByText("Soldée").first().waitFor();
});
await check("planifier, glisser la séance puis un adhérent, persister", async () => {
  const p = admin;
  await p.goto(`${BASE}/planning?vue=week&date=${day(21)}`);
  await p.getByRole("button", { name: "Planifier une séance" }).first().click();
  const s = sheet(p), d = await s.getByLabel(/^Date/).inputValue();
  await s.getByLabel(/^Heure/).fill("07:00"); await s.getByLabel("Nom de la séance").fill("Séance glissée");
  await s.getByLabel("Espace").selectOption(""); await s.getByLabel("Intervenant").selectOption("");
  await s.getByRole("button", { name: "Planifier", exact: true }).click();
  await toast(p, "Séance planifiée");
  const block = p.locator("[data-session]").filter({ hasText: "Séance glissée" });
  await block.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const days = await p.locator("[data-day]").evaluateAll((l) => l.map((e) => e.getAttribute("data-day")));
  const target = days.find((x) => x !== d && Math.abs(days.indexOf(x) - days.indexOf(d)) === 1);
  const a = await block.boundingBox(), t = await p.locator(`[data-day="${target}"]`).boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + 8); await p.mouse.down();
  await p.mouse.move(a.x + 30, a.y + 30, { steps: 4 }); await p.mouse.move(t.x + t.width / 2, a.y + 8 + 63, { steps: 8 }); await p.mouse.up();
  await toast(p, "Séance déplacée");
  await p.reload();
  const moved = p.locator(`[data-day="${target}"] [data-session]`).filter({ hasText: "Séance glissée" });
  assert.match(await moved.textContent(), /08:00/);
  await p.getByRole("button", { name: "Glisser des adhérents" }).click();
  await p.locator("aside").getByLabel("Rechercher un adhérent").fill("essai");
  await moved.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const m = await p.locator("[data-member]").first().boundingBox(), b = await moved.boundingBox();
  await p.mouse.move(m.x + 60, m.y + 15); await p.mouse.down();
  await p.mouse.move(m.x + 40, m.y + 40, { steps: 4 }); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 }); await p.mouse.up();
  await toast(p, "Adhérent inscrit");
  await p.reload(); await moved.click();
  await sheet(p).getByRole("link", { name: "Essai Parcours" }).waitFor();
});
await check("signaler un conflit puis passer outre", async () => {
  const p = admin;
  for (const [i, title] of [[0, "Conflit A"], [1, "Conflit B"]]) {
    await p.goto(`${BASE}/planning?vue=day&date=${day(24)}`);
    await p.getByRole("button", { name: "Planifier une séance" }).first().click();
    const s = sheet(p);
    await s.getByLabel(/^Heure/).fill("06:15"); await s.getByLabel("Nom de la séance").fill(title);
    await s.getByLabel("Intervenant").selectOption({ index: 1 });
    await s.getByRole("button", { name: "Planifier", exact: true }).click();
    if (i) { await s.getByRole("button", { name: "Planifier quand même" }).click(); }
    await toast(p, "Séance planifiée");
  }
  await p.locator("[data-session]").filter({ hasText: "Conflit" }).nth(1).waitFor();
});
await check("pointer une présence débite le pack et l'annulation le recrédite", async () => {
  const p = admin;
  await p.goto(`${BASE}/planning?vue=day&date=${day(0)}`);
  await p.getByRole("button", { name: "Planifier une séance" }).first().click();
  const s = sheet(p);
  await s.getByRole("button", { name: "Coaching en groupe" }).click();
  await s.getByLabel(/^Heure/).fill("06:00"); await s.getByLabel("Nom de la séance").fill("Pointage");
  await s.getByLabel("Espace").selectOption(""); await s.getByLabel("Intervenant").selectOption("");
  await s.getByLabel("Rechercher un adhérent").fill("essai"); await s.getByRole("button", { name: /Essai Parcours/ }).click();
  await s.getByRole("button", { name: "Planifier", exact: true }).click();
  await toast(p, "Séance planifiée");
  await p.locator("[data-session]").filter({ hasText: "Pointage" }).click();
  const left = async () => Number((await sheet(p).getByText(/séances? restantes?/).first().textContent()).match(/\d+/)[0]);
  const before = await left(), present = sheet(p).getByRole("button", { name: "Présent", exact: true });
  await present.click(); await p.waitForFunction((n) => document.querySelector("dialog[open]").textContent.includes(`${n} séances restantes`), before - 1);
  await present.click(); await p.waitForFunction((n) => document.querySelector("dialog[open]").textContent.includes(`${n} séances restantes`), before);
});
await check("geler un pack repousse l'échéance", async () => {
  const p = admin;
  await p.goto(memberUrl + "?onglet=packs");
  await p.getByRole("button", { name: "Geler", exact: true }).click();
  await sheet(p).getByRole("button", { name: "Geler le pack" }).click();
  await toast(p, "Nouvelle échéance");
  await p.getByRole("button", { name: "Reprendre maintenant" }).click();
  await toast(p, "Pack réactivé");
});
await check("suivi : mesure, performance, objectif, plan PDF", async () => {
  const p = admin;
  await p.goto(memberUrl + "?onglet=suivi");
  await p.getByRole("button", { name: "Nouvelle mesure" }).click();
  await sheet(p).getByLabel("Poids").fill("72,5"); await sheet(p).getByRole("button", { name: "Enregistrer les mesures" }).click(); await toast(p, "Mesures enregistrées");
  await p.getByRole("button", { name: "Nouveau résultat" }).click();
  await sheet(p).getByLabel(/^Résultat/).fill("40"); await sheet(p).getByRole("button", { name: "Enregistrer le résultat" }).click(); await toast(p, "Résultat enregistré");
  await p.goto(memberUrl + "?onglet=extras");
  await p.getByRole("button", { name: "Nouvelle consultation" }).click();
  await sheet(p).getByLabel(/^Titre/).fill("Plan test");
  await sheet(p).locator("input[type=file]").setInputFiles({ name: "plan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") });
  await sheet(p).getByRole("link", { name: /plan\.pdf/ }).waitFor();
  await sheet(p).getByRole("button", { name: "Enregistrer", exact: true }).click(); await toast(p, "Enregistré.");
  const url = await p.getByRole("link", { name: "plan.pdf" }).getAttribute("href");
  assert.equal(await status(p, url), 200);
});
await check("dépense avec justificatif, règlement, dépense récurrente, prêt", async () => {
  const p = admin;
  await p.goto(BASE + "/finances?onglet=depenses");
  await p.getByRole("button", { name: "Dépense", exact: true }).click();
  let s = sheet(p);
  await s.getByLabel(/^Libellé/).fill("Kettlebells"); await s.getByLabel(/^Montant/).fill("185,500"); await s.getByLabel("Déjà payée").uncheck();
  await s.getByRole("button", { name: "Ajouter la dépense" }).click(); await toast(p, "Dépense enregistrée");
  const li = p.locator("li").filter({ hasText: "Kettlebells" });
  await li.getByRole("button", { name: "Régler" }).click(); await sheet(p).getByRole("button", { name: "Marquer comme réglée" }).click(); await toast(p, "Dépense réglée");
  await li.getByRole("button").first().click(); await sheet(p).getByRole("button", { name: "Supprimer la dépense" }).click(); await sheet(p).getByRole("button", { name: /Supprimer|Confirmer/ }).last().click(); await toast(p, "Dépense supprimée");
  await p.locator("section").filter({ hasText: "Dépenses récurrentes" }).last().getByRole("button", { name: "Ajouter" }).click();
  s = sheet(p); await s.getByLabel(/^Libellé/).fill("Assurance"); await s.getByLabel(/^Montant/).fill("60"); await s.getByRole("button", { name: "Enregistrer", exact: true }).click(); await toast(p, "récurrente enregistrée");
  await p.goto(BASE + "/finances?onglet=financement");
  await p.getByRole("button", { name: "Ajouter un financement" }).click();
  s = sheet(p); await s.getByLabel("Nature").selectOption("loan"); await s.getByLabel(/^Libellé/).fill("Prêt test"); await s.getByLabel(/^Montant/).fill("1200"); await s.getByLabel("Durée").fill("12"); await s.getByRole("button", { name: "Enregistrer", exact: true }).click(); await toast(p, "Financement enregistré");
  const loan = p.locator("li").filter({ hasText: "Prêt test" });
  await loan.getByRole("button", { name: "Échéancier" }).click(); assert.equal(await loan.locator("tbody tr").count(), 12);
});
await check("factures PDF, lien public, rapport et exports", async () => {
  const p = admin;
  for (const u of ["/api/export/adherents?format=csv", "/api/export/adherents?format=xlsx", `/api/export/recettes?from=${day(-30)}&to=${day(0)}&format=xlsx`, `/api/export/depenses?from=${day(-30)}&to=${day(0)}&format=csv`, `/api/report?from=${day(-30)}&to=${day(0)}`, "/api/invoice/1"]) assert.equal(await status(p, u), 200, u);
  assert.equal(await p.evaluate(async () => (await (await fetch("/api/invoice/1")).text()).slice(0, 4)), "%PDF");
  assert.equal((await fetch(BASE + "/api/invoice/1")).status, 401);
  assert.equal((await fetch(BASE + "/r/inconnu")).status, 404);
});
await check("paramètres : catégorie, offre, mode de paiement", async () => {
  const p = admin;
  await p.goto(BASE + "/parametres?onglet=categories");
  await p.getByRole("button", { name: "Ajouter" , exact: true }).last().click();
  await sheet(p).getByLabel(/^Nom/).fill("Juniors"); await sheet(p).getByRole("button", { name: "Enregistrer", exact: true }).click(); await toast(p, "Catégorie enregistrée");
  await p.goto(BASE + "/adherents"); await p.getByRole("button", { name: "Nouvel adhérent" }).first().click(); await sheet(p).getByLabel("Catégorie").selectOption({ label: "Juniors" });
  await p.goto(BASE + "/parametres?onglet=offres");
  await p.getByRole("button", { name: "Créer une offre" }).click();
  await sheet(p).getByLabel(/^Nom/).fill("Pack été"); await sheet(p).getByLabel(/^Séances incluses/).fill("8"); await sheet(p).getByLabel(/^Prix/).fill("99"); await sheet(p).getByRole("button", { name: "Enregistrer l'offre" }).click(); await toast(p, "Offre enregistrée");
  await p.goto(BASE + "/parametres?onglet=listes");
  const pay = p.locator("section").filter({ has: p.getByRole("heading", { name: "Modes de paiement" }) });
  await pay.getByRole("button", { name: "Ajouter" }).click(); await pay.getByLabel("Mode de paiement").last().fill("Mandat"); await pay.getByRole("button", { name: "Enregistrer" }).click(); await toast(p, "Modes de paiement enregistrés");
  await p.reload(); assert.equal(await pay.getByLabel("Mode de paiement").last().inputValue(), "Mandat");
});

await Promise.all([
  check("coach : ses séances, aucune donnée financière", async () => {
    const p = await open("coach@demo.tn", undefined, true);
    for (const u of ["/finances", "/parametres", "/extras"]) { await p.goto(BASE + u); await at(p, "/"); }
    for (const u of ["/api/invoice/1", "/api/backup", `/api/report?from=${day(-30)}&to=${day(0)}`, `/api/export/recettes?from=${day(-30)}&to=${day(0)}&format=csv`]) assert.equal(await status(p, u), 403, u);
    await p.goto(BASE + "/adherents");
    const html = await p.content();
    assert(!/\\?"balance\\?":\d/.test(html), "solde envoyé au coach"); assert(!/\\?"openInvoices\\?":\[\{/.test(html), "factures envoyées au coach");
    await p.goto(BASE + "/planning?vue=week");
    assert(!(await p.content()).includes("Ines Cherif, "), "séance d'un autre coach");
    const csv = await p.evaluate(async () => (await fetch("/api/export/adherents?format=csv")).text()); assert(!/Solde/i.test(csv.split("\n")[0]), "solde dans l'export du coach");
  }),
  check("kiné : uniquement les adhérents de sa spécialité", async () => {
    const p = await open("kine@demo.tn");
    await p.goto(BASE + "/adherents");
    const n = await p.locator('a[href^="/adherents/"]').count(); assert(n > 0 && n < 40, String(n));
    await p.goto(memberUrl); assert.equal(await p.getByRole("heading", { name: "Essai Parcours" }).count(), 0);
    await p.goto(BASE + "/finances"); await at(p, "/planning");
  }),
  check("adhérent : son espace, puis demande acceptée par la direction", async () => {
    const p = await open("adherent@demo.tn", undefined, true);
    assert.equal(new URL(p.url()).pathname, "/portail");
    for (const u of ["/finances", "/adherents/1", "/planning"]) { await p.goto(BASE + u); await at(p, "/portail"); }
    const seen = []; for (let i = 1; i < 30; i++) seen.push(await status(p, `/api/invoice/${i}`)); assert(seen.includes(404) && seen.filter((x) => x === 200).length < 5);
    await p.goto(BASE + "/portail");
    await p.getByRole("button", { name: "Demander un créneau" }).click();
    await sheet(p).getByLabel(/^Date/).fill(day(26)); await sheet(p).getByLabel(/^Heure/).fill("07:30"); await sheet(p).getByLabel("Message").fill("Avant le travail");
    await sheet(p).getByRole("button", { name: "Envoyer la demande" }).click(); await toast(p, "Demande envoyée");
    await admin.goto(BASE + "/demandes");
    const row = admin.locator("li").filter({ hasText: "Avant le travail" });
    await row.getByRole("button", { name: "Accepter" }).click(); await sheet(admin).getByLabel("Message à l'adhérent").fill("Confirmé"); await sheet(admin).getByRole("button", { name: "Accepter et planifier" }).click(); await toast(admin, "Séance planifiée");
    await p.reload(); await p.getByRole("button", { name: "Séances" }).click(); await p.getByText("Confirmé").waitFor(); await p.getByText("07:30").first().waitFor();
  }),
  check("mobile : déplacer une séance par appui long", async () => {
    const p = await open("coach2@demo.tn", undefined, true);
    await p.goto(`${BASE}/planning?vue=day&date=${day(30)}`);
    await p.getByRole("button", { name: "Ajouter" }).last().click(); await sheet(p).getByRole("button", { name: "Planifier une séance" }).click();
    const s = sheet(p); await s.getByLabel(/^Date/).fill(day(30)); await s.getByLabel(/^Heure/).fill("06:30"); await s.getByLabel("Nom de la séance").fill("Tactile"); await s.getByLabel("Espace").selectOption(""); await s.getByRole("button", { name: "Planifier", exact: true }).click(); await toast(p, "Séance planifiée");
    const b = p.locator("[data-session]").filter({ hasText: "Tactile" }); await b.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    const r = await b.boundingBox(), cdp = await p.context().newCDPSession(p), at = (y) => [{ x: r.x + 60, y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(r.y + 12) }); await p.waitForTimeout(450);
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(r.y + 12 + i * 63 / 8) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await toast(p, "Séance déplacée"); await p.reload(); assert.match(await b.textContent(), /07:30/);
  }),
]);
await check("compte créé, mot de passe provisoire imposé puis changé", async () => {
  await admin.goto(BASE + "/parametres?onglet=comptes");
  await admin.locator("main").getByRole("button", { name: "Ajouter" }).click();
  await sheet(admin).getByLabel(/^Nom/).fill("Coach Test"); await sheet(admin).getByLabel(/^Email/).fill("test@exemple.tn"); await sheet(admin).getByRole("button", { name: "Créer le compte" }).click();
  const pw = await sheet(admin).locator("dd").last().textContent();
  const p = await open("test@exemple.tn", pw);
  await p.goto(BASE + "/planning"); await at(p, "/compte");
  await p.getByLabel(/^Mot de passe provisoire/).fill(pw); await p.getByLabel(/^Nouveau mot/).fill("nouveau-secret"); await p.getByLabel(/^Répétez/).fill("nouveau-secret"); await p.getByRole("button", { name: "Changer le mot de passe" }).click();
  await p.waitForURL((u) => u.pathname === "/"); await p.getByText("Bonjour Coach Test").waitFor();
});
await check("sauvegarder, restaurer, puis supprimer la démonstration", async () => {
  const p = admin;
  await p.goto(BASE + "/parametres?onglet=donnees");
  const dl = p.waitForEvent("download"); await p.getByRole("link", { name: "Télécharger la sauvegarde" }).click();
  const f = path.join(dir, "backup.json"); await (await dl).saveAs(f); assert.equal(JSON.parse(readFileSync(f, "utf8")).app, "power-m-elite");
  await p.locator('input[type=file][accept*="json"]').setInputFiles(f);
  await sheet(p).getByRole("button", { name: "Remplacer les données" }).click();
  await p.waitForURL(/login/); await login(p, "malek@demo.tn", "demo-elite");
  await p.goto(memberUrl); await p.getByRole("heading", { name: "Essai Parcours" }).waitFor();
  await p.goto(BASE + "/parametres?onglet=donnees");
  await p.getByRole("button", { name: "Supprimer la démonstration" }).click();
  await sheet(p).getByLabel(/^Votre email/).fill("direction@exemple.tn"); await sheet(p).getByLabel(/^Nouveau mot/).fill("vrai-secret-1"); await sheet(p).getByRole("button", { name: "Supprimer et continuer" }).click();
  await toast(p, "La salle est prête");
  await p.goto(BASE + "/adherents"); assert.equal(await p.getByText("Amira Ben Salah").count(), 0); await p.getByText("Essai Parcours").first().waitFor();
  for (const u of ["/", "/planning", "/finances", "/finances?onglet=previsionnel", "/extras", "/demandes"]) { const r = await p.goto(BASE + u); assert.equal(r.status(), 200, u); }
  assert.equal(await p.getByText("Données de démonstration").count(), 0);
});
await check("aucune erreur de navigateur ni de serveur", async () => { assert.deepEqual(errors, []); assert.equal(serverErrors.trim(), ""); });

await browser.close();
server.kill();
rmSync(dir, { recursive: true, force: true });
console.log(problems.length ? `\n${problems.length} échec(s) : ${problems.join(" ; ")}` : `\n${passed} parcours réussis.`);
process.exit(problems.length ? 1 : 0);
