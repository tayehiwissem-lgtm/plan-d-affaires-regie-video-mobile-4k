import { eq, isNull, lte, and } from "drizzle-orm";
import type { DB, Tx } from "@/db";
import * as t from "@/db/schema";
import { addDays, addMonths, startOfMonth, startOfWeek, weekday } from "@/lib/dates";
import type { Kind } from "@/lib/domain";
import { hashPassword } from "./auth";
import { amortize, generateRecurring } from "./finance";
import { createSessions, setAttendance } from "./planning";
import { getSettings, nextNumber } from "./settings";
import { addPayment, freezeSub, loadSubs, sellPlan, shareToken } from "./subscriptions";

const DT = (n: number) => Math.round(n * 1000);
export const DEMO_PASSWORD = "demo-elite";

/** Catalogue de départ : tout est modifiable depuis Paramètres. */
export async function seedCatalog(tx: Tx) {
  await getSettings(tx);
  if ((await tx.select({ id: t.categories.id }).from(t.categories).limit(1)).length) return;
  const cats = await tx.insert(t.categories).values([
    { name: "Femmes", color: "#E11D48", position: 1 }, { name: "Athlètes", color: "#2563EB", position: 2 },
    { name: "Arbitres de foot", color: "#D97706", position: 3 }, { name: "Sédentaires", color: "#0D9488", position: 4 },
  ]).returning();
  const [F, A, R, S] = cats.map((c) => c.id);
  await tx.insert(t.spaces).values([
    { name: "Plateau principal", kind: "room", capacity: 14, parallel: 2 }, { name: "Studio privé", kind: "room", capacity: 4 },
    { name: "Cabinet kiné", kind: "kine", capacity: 1 }, { name: "Bac bain de glace", kind: "ice", capacity: 2 }, { name: "Bureau nutrition", kind: "office", capacity: 1 },
  ]);
  const plans = await tx.insert(t.plans).values([
    { name: "Mensualité", service: "coaching", coachingType: "group", durationMonths: 1, sessions: 12, price: DT(120) },
    { name: "Pack 3 mois", service: "coaching", coachingType: "group", durationMonths: 3, sessions: 36, price: DT(330) },
    { name: "Pack 6 mois", service: "coaching", coachingType: "group", durationMonths: 6, sessions: null, price: DT(600), includedIce: 4 },
    { name: "Pack 12 mois Premium", service: "coaching", coachingType: "any", durationMonths: 12, sessions: null, price: DT(1150), includedIce: 12, includedKine: 2, includesNutrition: true },
    { name: "Carnet 10 séances", service: "coaching", coachingType: "group", durationMonths: 3, sessions: 10, price: DT(150) },
    { name: "Carnet 20 séances", service: "coaching", coachingType: "group", durationMonths: 6, sessions: 20, price: DT(270) },
    { name: "Coaching privé, 1 séance", service: "coaching", coachingType: "private", durationMonths: 1, sessions: 1, price: DT(45) },
    { name: "Coaching privé, 12 séances", service: "coaching", coachingType: "private", durationMonths: 3, sessions: 12, price: DT(460) },
    { name: "Suivi nutritionnel mensuel", service: "nutrition", durationMonths: 1, sessions: null, price: DT(90) },
    { name: "Bilan nutritionnel ponctuel", service: "nutrition", durationMonths: 1, sessions: 1, price: DT(50) },
    { name: "Kinésithérapie, 1 séance", service: "kine", durationMonths: 2, sessions: 1, price: DT(50) },
    { name: "Kinésithérapie, 8 séances", service: "kine", durationMonths: 4, sessions: 8, price: DT(360) },
    { name: "Bain de glace, 1 accès", service: "ice", durationMonths: 2, sessions: 1, price: DT(20) },
    { name: "Bain de glace, 10 accès", service: "ice", durationMonths: 6, sessions: 10, price: DT(160) },
  ].map((p, i) => ({ ...p, position: i + 1 })) as (typeof t.plans.$inferInsert)[]).returning();
  await tx.insert(t.planCategoryPrices).values([{ planId: plans[1].id, categoryId: R, price: DT(300) }, { planId: plans[2].id, categoryId: R, price: DT(540) }]);
  await tx.insert(t.expenseCategories).values(["Loyer", "Rémunérations coachs et praticiens", "Eau, électricité, internet", "Maintenance matériel sportif", "Entretien bain de glace", "Consommables", "Marketing et communication", "Impôts et charges", "Divers"].map((name, i) => ({ name, position: i + 1 })));
  await tx.insert(t.kpis).values(([
    [A, "Vitesse 30 m", "s", false], [A, "Squat, charge maximale", "kg", true], [A, "VMA", "km/h", true],
    [R, "Test Yo-Yo", "m", true], [R, "Sprint 40 m", "s", false], [R, "VMA", "km/h", true],
    [S, "Souplesse, doigts-sol", "cm", false], [S, "Équilibre sur un pied", "s", true], [S, "Gainage", "s", true],
    [F, "Hip thrust, charge", "kg", true], [F, "Gainage", "s", true], [F, "Pompes", "reps", true],
  ] as const).map(([categoryId, name, unit, higherIsBetter], i) => ({ categoryId, name, unit, higherIsBetter, position: i })));
}

/** Générateur déterministe : la démonstration est identique à chaque initialisation. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

const PEOPLE: [string, string, 0 | 1 | 2 | 3, "group" | "private" | "mixed", string, string][] = [
  // prénom, nom, catégorie, coaching, offre, scénario
  ["Amira", "Ben Salah", 0, "group", "Pack 3 mois", "ok"], ["Yasmine", "Trabelsi", 0, "mixed", "Pack 12 mois Premium", "ok"], ["Rania", "Gharbi", 0, "group", "Mensualité", "soon"], ["Salma", "Jaziri", 0, "group", "Mensualité", "unpaid"],
  ["Nour", "Hamdi", 0, "private", "Coaching privé, 12 séances", "ok"], ["Meriem", "Chaabane", 0, "group", "Pack 6 mois", "partial"], ["Hela", "Mansouri", 0, "group", "Carnet 10 séances", "low"], ["Sonia", "Ayari", 0, "group", "Mensualité", "expired"],
  ["Aymen", "Bouzid", 1, "group", "Pack 6 mois", "ok"], ["Skander", "Mejri", 1, "mixed", "Pack 12 mois Premium", "partial"], ["Firas", "Khelifi", 1, "group", "Pack 3 mois", "frozen"], ["Oussama", "Dridi", 1, "private", "Coaching privé, 12 séances", "low"],
  ["Malek", "Zouari", 1, "group", "Mensualité", "soon"], ["Rayen", "Ferchichi", 1, "group", "Carnet 20 séances", "ok"], ["Eya", "Sassi", 1, "group", "Pack 3 mois", "ok"],
  ["Hichem", "Labidi", 2, "group", "Pack 6 mois", "ok"], ["Nabil", "Karoui", 2, "group", "Pack 3 mois", "soon"], ["Walid", "Toumi", 2, "group", "Pack 3 mois", "frozen"], ["Karim", "Baccouche", 2, "mixed", "Pack 6 mois", "unpaid"], ["Anis", "Rekik", 2, "group", "Mensualité", "ok"], ["Sofiene", "Guesmi", 2, "group", "Carnet 10 séances", "expired"],
  ["Mourad", "Chebbi", 3, "group", "Mensualité", "ok"], ["Leila", "Oueslati", 3, "private", "Coaching privé, 12 séances", "partial"], ["Fethi", "Hammami", 3, "group", "Pack 3 mois", "ok"], ["Samira", "Belhaj", 3, "group", "Mensualité", "low"], ["Ridha", "Nasri", 3, "group", "Carnet 20 séances", "ok"], ["Imen", "Zribi", 3, "group", "Pack 3 mois", "unpaid"], ["Tarek", "Saidi", 3, "group", "Mensualité", "expired"],
];
const GOALS = [
  ["Tonification et renforcement du bas du corps", "Perdre 6 kg avant l'été", "Reprise après grossesse"],
  ["Préparation physique de la saison", "Gagner en explosivité", "Passer 150 kg au squat"],
  ["Réussir le test physique de la fédération", "Améliorer l'endurance et les sprints répétés", "Préparer le stage d'arbitrage"],
  ["Retrouver mobilité et posture", "Réduire les douleurs de dos", "Reprendre une activité régulière"],
];
const MEDICAL = ["Entorse de la cheville droite en 2024 : éviter les sauts à froid.", "Lombalgie : pas de flexion chargée.", "Asthme d'effort, inhalateur dans le sac.", "Tension élevée, efforts progressifs."];

export async function seedDemo(db: DB, today: string) {
  const r = rng(20261), pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const hash = await hashPassword(DEMO_PASSWORD);
  await db.transaction(async (tx) => {
    await seedCatalog(tx);
    const cfg = await getSettings(tx);
    await tx.update(t.settings).set({ address: "Adresse de la salle à compléter dans Paramètres", phone: "+216 20 000 000", invoiceFooter: "Document de démonstration, sans valeur comptable." });
    const cats = await tx.select().from(t.categories).orderBy(t.categories.position);
    const plans = await tx.select().from(t.plans);
    const plan = (n: string) => plans.find((p) => p.name === n)!;
    const [floor, studio, cab, bath, office] = await tx.select().from(t.spaces).orderBy(t.spaces.id);
    const u = (name: string, email: string, role: "admin" | "coach" | "practitioner", specialty: "kine" | "nutrition" | null = null) => ({ name, email: `${email}@demo.tn`, role, specialty, passwordHash: hash, demo: true, phone: "+216 20 000 001" });
    const [malek, sami, ines, kine, nutri] = await tx.insert(t.users).values([u("Coach Malek", "malek", "admin"), u("Sami Jlassi", "coach", "coach"), u("Ines Cherif", "coach2", "coach"), u("Olfa Maaloul", "kine", "practitioner", "kine"), u("Dorra Slimi", "nutrition", "practitioner", "nutrition")]).returning();
    const sale = { userId: malek.id };

    /* Adhérents et packs */
    const people: { id: number; cat: number; type: string }[] = [];
    for (const [i, [firstName, lastName, c, type, offer, sc]] of PEOPLE.entries()) {
      const p = plan(offer);
      const len = p.durationMonths;
      const joined = addDays(today, -Math.round(60 + r() * 260));
      const [m] = await tx.insert(t.members).values({
        firstName, lastName, phone: `+216 20 000 ${100 + i}`, email: `${firstName}.${lastName}`.toLowerCase().replace(/\s/g, "") + "@exemple.tn", birthDate: `${1972 + Math.floor(r() * 32)}-${String(1 + Math.floor(r() * 12)).padStart(2, "0")}-${String(1 + Math.floor(r() * 28)).padStart(2, "0")}`,
        categoryId: cats[c].id, coachingType: type, timePrefs: [...new Set([pick(cfg.timeRanges).key, c === 0 ? "matin" : "soir"])], dayPrefs: i % 2 ? [1, 3, 5] : [2, 4, 6], objectives: pick(GOALS[c]), medicalNotes: i % 4 === 1 ? MEDICAL[(i >> 2) % 4] : "",
        privateNotes: i % 6 === 0 ? "Très régulier, à solliciter pour le parrainage." : "", joinedOn: joined, demo: true,
      }).returning();
      people.push({ id: m.id, cat: c, type });
      // Historique : packs précédents pour nourrir les graphiques
      const start = sc === "soon" ? addDays(addMonths(today, -len), [3, 1, 5][i % 3]) : sc === "expired" ? addDays(addMonths(today, -len), -12) : addDays(today, -Math.min(len * 30 - 12, 8 + Math.floor(r() * 24) + (len > 1 ? 14 : 0)));
      const hist: string[] = [];
      for (let k = 1, d = start; k <= 5; k++) { d = addMonths(d, -Math.max(1, Math.min(len, 3))); if (d < addDays(today, -175)) break; hist.unshift(d); }
      if (sc !== "low") for (const d of hist) await sellPlan(tx, { memberId: m.id, planId: len > 3 ? plan("Mensualité").id : p.id, startDate: d, paid: len > 3 ? DT(120) : (await priceOf(tx, p.id, m.categoryId)), method: pick(cfg.paymentMethods) }, { today: d, ...sale });
      const price = await priceOf(tx, p.id, m.categoryId);
      const paid = sc === "unpaid" ? (len > 1 ? Math.round(price / 3000) * 1000 : 0) : sc === "partial" ? Math.round(price / 2000) * 1000 : price;
      const { subscription } = await sellPlan(tx, { memberId: m.id, planId: p.id, startDate: start, paid, method: paid ? pick(cfg.paymentMethods) : "", dueDate: sc === "partial" ? addDays(today, 6 + i) : undefined }, { today: start, ...sale });
      if (sc === "low") await tx.insert(t.sessionLedger).values({ subscriptionId: subscription.id, quantity: p.sessions! - 2, usedOn: addDays(today, -1), label: "Reprise du carnet papier", createdBy: malek.id });
      if (sc === "frozen") await freezeSub(tx, subscription.id, addDays(today, -4), addDays(today, 10), c === 2 ? "Stage d'arbitrage" : "Blessure à la cheville");
    }
    const by = (c: number, type?: string) => people.filter((p) => p.cat === c && (!type || p.type === type)).map((p) => p.id);

    /* Options */
    const extra = async (i: number, name: string, ago: number, paid = 1) => {
      const p = plan(name), d = addDays(today, -ago);
      await sellPlan(tx, { memberId: people[i].id, planId: p.id, startDate: d, paid: Math.round((p.price * paid) / 1000) * 1000, method: pick(cfg.paymentMethods), dueDate: paid < 1 ? addDays(today, 15) : undefined }, { today: d, ...sale });
    };
    for (const [i, ago] of [[0, 8], [2, 12], [8, 20], [21, 15], [24, 5]]) await extra(i, "Suivi nutritionnel mensuel", ago);
    for (const [i, ago, paid] of [[10, 25, 1], [17, 18, 0.5], [22, 30, 1], [25, 10, 1]]) await extra(i, "Kinésithérapie, 8 séances", ago, paid);
    for (const [i, ago] of [[11, 40], [15, 30], [13, 20]]) await extra(i, "Bain de glace, 10 accès", ago);
    await extra(12, "Bain de glace, 1 accès", 3);
    const nutritionIds = [0, 2, 8, 21, 24, 1, 9].map((i) => people[i].id);
    for (const [k, i] of [0, 2, 8, 21, 24].entries()) await tx.update(t.members).set({ nutritionGoal: ["Déficit modéré, 1 700 kcal", "Rééquilibrage et hydratation", "Prise de masse sèche, 3 100 kcal", "Réduire le sucre et le grignotage", "Perte de 5 kg en 3 mois"][k] }).where(eq(t.members.id, people[i].id));

    /* Planning : 5 semaines passées, semaine en cours, 3 à venir */
    const week = startOfWeek(today), first = addDays(week, -35), until = addDays(week, 27);
    const slot = async (kind: Kind, title: string, days: number[], startMin: number, duration: number, coachId: number, spaceId: number, categoryId: number | null, capacity: number, memberIds: number[]) =>
      createSessions(tx, { kind, title, date: first, startMin, duration, coachId, spaceId, categoryId, capacity, notes: "" }, { weekdays: days, until }, { memberIds, force: true, demo: true });
    const [F, A, R, S] = cats.map((c) => c.id);
    const g = (c: number) => people.filter((p) => p.cat === c && p.type !== "private").map((p) => p.id);
    await slot("group", "Renfo féminin", [1, 3, 5], 9 * 60, 60, ines.id, floor.id, F, 6, g(0));
    await slot("group", "Cross training athlètes", [1, 3, 5], 18 * 60, 75, sami.id, floor.id, A, 10, g(1));
    await slot("group", "Prépa arbitres", [2, 4], 19 * 60, 75, malek.id, floor.id, R, 10, g(2));
    await slot("group", "Mobilité et posture", [2, 4, 6], 10 * 60, 60, ines.id, floor.id, S, 8, g(3));
    await slot("group", "Circuit du soir", [1, 3], 19 * 60 + 30, 60, ines.id, floor.id, null, 12, [people[23].id, people[25].id, people[0].id]);
    await slot("private", "", [1, 4], 11 * 60, 60, malek.id, studio.id, F, 1, by(0, "private"));
    await slot("private", "", [2, 5], 17 * 60, 60, sami.id, studio.id, A, 1, by(1, "private"));
    await slot("private", "", [3, 6], 12 * 60, 45, malek.id, studio.id, S, 1, by(3, "private"));
    await slot("private", "Duo", [6], 9 * 60, 60, sami.id, studio.id, null, 2, [people[1].id, people[9].id]);
    await slot("kine", "", [2], 15 * 60, 45, kine.id, cab.id, A, 1, [people[10].id]);
    await slot("kine", "", [2], 16 * 60, 45, kine.id, cab.id, R, 1, [people[17].id]);
    await slot("kine", "", [4], 15 * 60, 45, kine.id, cab.id, S, 1, [people[22].id]);
    await slot("kine", "", [1], 14 * 60 + 30, 45, kine.id, cab.id, S, 1, [people[25].id]);
    await slot("ice", "Récupération", [3, 5], 19 * 60 + 20, 15, sami.id, bath.id, A, 2, [people[13].id, people[8].id]);
    await slot("ice", "Récupération", [1], 19 * 60 + 20, 15, malek.id, bath.id, null, 2, [people[15].id, people[11].id]);
    await slot("ice", "Récupération", [4], 20 * 60 + 20, 10, malek.id, bath.id, R, 2, [people[15].id]);
    for (const [k, i] of [0, 2, 8, 21, 24].entries()) await createSessions(tx, { kind: "nutrition", title: "", date: addDays(week, k % 2 ? 3 : 1), startMin: 540 + k * 45, duration: 30, coachId: nutri.id, spaceId: office.id, categoryId: cats[people[i].cat].id, capacity: 1, notes: "" }, null, { memberIds: [people[i].id], force: true, demo: true });

    /* Pointage du passé */
    const past = await tx.select({ b: t.bookings, s: t.sessions }).from(t.bookings).innerJoin(t.sessions, eq(t.sessions.id, t.bookings.sessionId)).where(and(lte(t.sessions.date, addDays(today, -1)), eq(t.bookings.status, "booked"))).orderBy(t.sessions.date);
    const covered = new Map<number, { startDate: string; endDate: string; service: string }[]>();
    for (const s of await loadSubs(tx, today)) covered.set(s.memberId, [...(covered.get(s.memberId) ?? []), s]);
    for (const { b, s } of past) {
      const svc = s.kind === "group" || s.kind === "private" ? "coaching" : s.kind;
      if (!covered.get(b.memberId)?.some((x) => x.service === svc && x.startDate <= s.date && x.endDate >= s.date)) { await tx.delete(t.bookings).where(eq(t.bookings.id, b.id)); continue; }
      const x = r();
      await setAttendance(tx, b.id, x < 0.84 ? "present" : x < 0.94 ? "excused" : "unexcused", { today, userId: s.coachId });
    }

    /* Suivi */
    const kpis = await tx.select().from(t.kpis).orderBy(t.kpis.position);
    const base: Record<string, [number, number]> = { "Vitesse 30 m": [4.6, -0.05], "Squat, charge maximale": [110, 4], VMA: [14.5, 0.25], "Test Yo-Yo": [1240, 60], "Sprint 40 m": [6.1, -0.05], "Souplesse, doigts-sol": [16, -1.6], "Équilibre sur un pied": [18, 4], Gainage: [45, 9], "Hip thrust, charge": [40, 5], Pompes: [8, 2] };
    for (const [i, p] of people.entries()) {
      const w0 = [68, 80, 77, 88][p.cat] + r() * 10, slope = [-0.7, 0.3, -0.3, -0.9][p.cat];
      for (let k = 5; k >= 0; k -= i % 3 === 0 ? 1 : 2) {
        const date = addDays(today, -k * 28 - 2), n = 5 - k;
        await tx.insert(t.measurements).values({ memberId: p.id, date, weight: +(w0 + slope * n + r() * 0.6).toFixed(1), bodyFat: +([29, 14, 17, 31][p.cat] - n * 0.5 + r()).toFixed(1), waist: +([80, 82, 86, 101][p.cat] - n * 0.8).toFixed(1), hips: +([102, 97, 98, 106][p.cat] - n * 0.4).toFixed(1), arm: +([28, 37, 33, 31][p.cat] + n * 0.2).toFixed(1), chest: null, thigh: null, height: k === 5 ? Math.round([165, 180, 178, 171][p.cat] + r() * 8) : null, muscle: null, note: "" });
        for (const q of kpis.filter((q) => q.categoryId === cats[p.cat].id)) await tx.insert(t.kpiResults).values({ kpiId: q.id, memberId: p.id, date, value: +(base[q.name][0] + base[q.name][1] * n + r() * Math.abs(base[q.name][1])).toFixed(2) });
      }
      await tx.insert(t.goals).values([{ memberId: p.id, title: pick(GOALS[p.cat]), targetDate: addDays(today, 40 + i * 2), doneOn: null }, ...(i % 3 === 0 ? [{ memberId: p.id, title: "Trois séances par semaine pendant un mois", targetDate: addDays(today, -20), doneOn: addDays(today, -22) }] : [])]);
      if (i % 2 === 0) await tx.insert(t.memberNotes).values({ memberId: p.id, kind: "progress", date: addDays(today, -14), title: "Bilan mensuel", content: "Bonne régularité, technique en progrès. Charges augmentées de 5 % sur le prochain cycle.", authorId: p.cat === 1 ? sami.id : ines.id });
    }
    for (const id of nutritionIds) await tx.insert(t.memberNotes).values({ memberId: id, kind: "nutrition", date: addDays(today, -9), title: "Consultation de suivi", content: "Petit-déjeuner protéiné tenu 5 jours sur 7, hydratation encore insuffisante.", recommendations: "2 litres d'eau par jour, collation avant la séance du soir.", authorId: nutri.id });
    for (const i of [10, 17, 22, 25]) await tx.insert(t.memberNotes).values({ memberId: people[i].id, kind: "kine", date: addDays(today, -6), title: i === 22 ? "Rééducation lombaire" : "Rééducation cheville", content: "Amplitude récupérée à 85 %, douleur légère en fin de mouvement.", recommendations: "Proprioception 10 minutes par jour, pas d'impact pendant deux semaines.", authorId: kine.id });

    /* Recettes diverses */
    for (const [k, [label, amount]] of ([["Boissons énergétiques", 48], ["Gants et bandes", 65], ["Stage découverte du samedi", 240], ["Shakers Power M Elite", 90]] as const).entries()) {
      const d = addDays(today, -k * 17 - 2);
      const [inv] = await tx.insert(t.invoices).values({ number: await nextNumber(tx, "invoice", d), activity: "other", label, clientName: "Vente comptoir", date: d, dueDate: d, amount: DT(amount), shareToken: shareToken(), demo: true }).returning();
      await addPayment(tx, { invoiceId: inv.id, amount: DT(amount), method: cfg.paymentMethods[0], date: d }, malek.id);
    }

    /* Dépenses */
    const ec = await tx.select().from(t.expenseCategories).orderBy(t.expenseCategories.position);
    const [immo, steg, net, sport, agence] = await tx.insert(t.suppliers).values(["Bailleur de la salle", "Fournisseur d'énergie", "Fournisseur internet", "Équipementier sportif", "Agence de communication"].map((name) => ({ name, demo: true, phone: "+216 70 000 000" }))).returning();
    const m5 = addMonths(startOfMonth(today), -5);
    await tx.insert(t.recurringExpenses).values(([["Loyer de la salle", 0, immo.id, 950, 5], ["Rémunération coachs", 1, null, 1100, 28], ["Vacations praticiens", 1, null, 380, 28], ["Électricité et eau", 2, steg.id, 260, 15], ["Internet et téléphone", 2, net.id, 75, 10]] as const).map(([label, c, supplierId, amount, dayOfMonth]) => ({ label, categoryId: ec[c].id, supplierId, amount: DT(amount), dayOfMonth, startDate: m5, demo: true })));
    await generateRecurring(tx, today);
    for (const e of await tx.select().from(t.expenses).where(and(isNull(t.expenses.paidOn), lte(t.expenses.date, addDays(today, -3))))) await tx.update(t.expenses).set({ paidOn: e.date, method: cfg.paymentMethods[2] }).where(eq(t.expenses.id, e.id));
    for (const [label, c, sup, amount, ago, paid] of [["Révision des rameurs", 3, sport.id, 180, 12, true], ["Filtres et sel du bac", 4, null, 95, 20, true], ["Serviettes et désinfectant", 5, null, 70, 6, true], ["Campagne réseaux sociaux", 6, agence.id, 220, 9, false], ["Acompte d'impôt", 7, null, 210, 45, true], ["Câble de poulie", 3, sport.id, 85, 70, true], ["Impression de flyers", 6, agence.id, 120, 95, true]] as const)
      await tx.insert(t.expenses).values({ label, categoryId: ec[c].id, supplierId: sup, amount: DT(amount), date: addDays(today, -ago), dueDate: paid ? addDays(today, -ago) : addDays(today, 8), paidOn: paid ? addDays(today, -ago) : null, method: paid ? cfg.paymentMethods[0] : "", demo: true });

    /* Financement */
    const open = addDays(m5, -30);
    const fin = await tx.insert(t.financings).values([
      { kind: "capital", label: "Capital initial", source: "Coach Malek", amount: DT(20000), receivedOn: open, demo: true }, { kind: "contribution", label: "Apport associé", source: "Associé", amount: DT(8000), receivedOn: open, demo: true },
      { kind: "grant", label: "Aide à la création", source: "Programme régional", amount: DT(5000), receivedOn: addDays(open, 20), demo: true }, { kind: "loan", label: "Prêt équipement", source: "Banque", amount: DT(18000), receivedOn: open, annualRate: 9, termMonths: 36, demo: true },
    ]).returning();
    await tx.insert(t.loanInstallments).values(amortize(DT(18000), 9, 36, addMonths(open, 1)).map((x) => ({ ...x, financingId: fin[3].id, paidOn: x.dueDate < today ? x.dueDate : null })));
    await tx.insert(t.investments).values(([["Racks, barres et disques", "Musculation", 19500, 0], ["Bac bain de glace et groupe froid", "Bain de glace", 9800, 10], ["Sol sportif et miroirs", "Aménagement", 8200, 4], ["Rameurs et vélos", "Cardio", 7400, 18]] as const).map(([label, kind, amount, d]) => ({ label, kind, amount: DT(amount), date: addDays(open, d), paidOn: addDays(open, d), supplierId: sport.id, demo: true })));
    await tx.insert(t.investments).values({ label: "Deuxième bac de récupération", kind: "Bain de glace", amount: DT(3500), date: addDays(today, 55), paidOn: null, demo: true });

    /* Portail */
    await tx.insert(t.users).values({ name: "Yasmine Trabelsi", email: "adherent@demo.tn", role: "member", memberId: people[1].id, passwordHash: hash, demo: true });
    const next = (d: number) => addDays(today, ((d - weekday(today) + 7) % 7) || 7);
    await tx.insert(t.bookingRequests).values([{ memberId: people[1].id, kind: "ice", date: next(6), startMin: 11 * 60, message: "Après ma séance duo si possible." }, { memberId: people[22].id, kind: "private", date: next(2), startMin: 12 * 60 + 30, message: "" }]);
  });
}
async function priceOf(tx: Tx, planId: number, categoryId: number) {
  const { planPrice } = await import("./subscriptions");
  return (await planPrice(tx, planId, categoryId)).price;
}
