import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
import { getDb, migrateDb, type DB } from "@/db";
import * as t from "@/db/schema";
import { addDays, addMonths, startOfWeek } from "@/lib/dates";
import { formatMoney, parseMoney } from "@/lib/money";
import { hashPassword, verifyPassword, type SessionUser } from "@/server/auth";
import { buildBackup, restoreBackup } from "@/server/backup";
import { purgeDemo } from "@/server/demo";
import { amortize, financeSummary, forecast, generateRecurring, recurringDates, treasury } from "@/server/finance";
import { balances, loadMembers, visibleMemberIds } from "@/server/members";
import { book, createSessions, duplicateWeek, findConflicts, setAttendance, unbook, updateSessions } from "@/server/planning";
import { seedCatalog, seedDemo } from "@/server/seed";
import { getSettings } from "@/server/settings";
import { toCsv } from "@/server/sheet";
import { addPayment, freezeSub, loadSubs, planEnd, resumeSub, sellPlan } from "@/server/subscriptions";

const today = "2026-03-10"; // mardi
const ctx = { today, userId: null };
let db: DB, cat: number, coach: number, coach2: number;
const plan = async (name: string) => (await db.select().from(t.plans).where(eq(t.plans.name, name)))[0];
let n = 0;
const member = async () => (await db.insert(t.members).values({ firstName: "Test", lastName: `N${++n}`, categoryId: cat, joinedOn: today }).returning())[0].id;
const sell = async (memberId: number, name: string, startDate = today, paid = 0, extra = {}) => sellPlan(db, { memberId, planId: (await plan(name)).id, startDate, paid, method: "Espèces", ...extra }, ctx);
const sub = async (id: number, at = today) => (await loadSubs(db, at)).find((s) => s.id === id)!;
let hour = 0;
const session = async (o: Partial<Parameters<typeof createSessions>[1]> = {}, members: number[] = []) => (await createSessions(db, { kind: "group", title: "", date: today, startMin: (hour += 5), duration: 5, coachId: null, spaceId: null, categoryId: null, capacity: 10, notes: "", ...o }, null, { memberIds: members }))[0];
const booking = async (s: number, m: number) => (await db.select().from(t.bookings).where(and(eq(t.bookings.sessionId, s), eq(t.bookings.memberId, m))))[0];

beforeAll(async () => {
  await migrateDb();
  db = await getDb();
  await seedCatalog(db);
  cat = (await db.select().from(t.categories))[0].id;
  [coach, coach2] = (await db.insert(t.users).values(["a", "b"].map((x) => ({ name: `Coach ${x}`, email: `${x}@t.tn`, role: "coach" as const, passwordHash: "x" }))).returning()).map((u) => u.id);
});

describe("dates et montants", () => {
  it("cale les mois courts", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(planEnd("2026-01-15", { durationMonths: 3, durationDays: 0 })).toBe("2026-04-14");
    expect(startOfWeek("2026-03-15")).toBe("2026-03-09");
  });
  it("lit et affiche les millimes", () => {
    expect(parseMoney("1 250,5")).toBe(1250500);
    expect(Number.isNaN(parseMoney(""))).toBe(true);
    expect(formatMoney(120500, { currencySymbol: "DT", currencyDecimals: 3 })).toBe("120,500 DT");
  });
  it("vérifie les mots de passe", async () => {
    const h = await hashPassword("secret-long");
    expect(await verifyPassword("secret-long", h)).toBe(true);
    expect(await verifyPassword("autre", h)).toBe(false);
  });
});

describe("packs", () => {
  it("crée pack, avantages inclus, facture et versement", async () => {
    const m = await member();
    const r = await sell(m, "Pack 12 mois Premium", today, 500000);
    const subs = await loadSubs(db, today, [m]);
    expect(subs.map((s) => s.service).sort()).toEqual(["coaching", "ice", "kine", "nutrition"]);
    const [inv] = await db.select().from(t.invoices).where(eq(t.invoices.id, r.invoiceId!));
    expect(inv.amount).toBe(1150000);
    await expect(addPayment(db, { invoiceId: inv.id, amount: 650001, method: "Espèces", date: today }, null)).rejects.toThrow("reste à payer");
    await addPayment(db, { invoiceId: inv.id, amount: 650000, method: "Espèces", date: today }, null);
  });
  it("calcule le solde dû et le retard de chaque adhérent", async () => {
    const m = await member(), other = await member();
    await sell(m, "Pack 3 mois", addDays(today, -20), 100000);
    await sell(other, "Pack 3 mois", today, 330000);
    const b = await balances(db, today);
    expect(b.get(m)!.balance).toBeGreaterThan(0);
    expect(b.get(other)).toMatchObject({ balance: 0, overdue: 0 });
    const admin = { role: "admin", id: 0 } as SessionUser;
    expect((await loadMembers(db, admin, await getSettings(), addDays(today, 60), [m]))[0].payStatus).toBe("overdue");
  });
  it("applique le tarif de la catégorie", async () => {
    const [ref] = await db.select().from(t.categories).where(eq(t.categories.name, "Arbitres de foot"));
    const [m] = await db.insert(t.members).values({ firstName: "A", lastName: "Arbitre", categoryId: ref.id, joinedOn: today }).returning();
    expect((await sell(m.id, "Pack 3 mois")).subscription.price).toBe(300000);
  });
  it("gèle puis reprend en ajustant l'échéance, avantages compris", async () => {
    const m = await member();
    const { subscription: s } = await sell(m, "Pack 6 mois");
    await freezeSub(db, s.id, today, addDays(today, 9), "stage");
    expect((await sub(s.id)).state).toBe("frozen");
    expect((await sub(s.id)).endDate).toBe(addDays(s.endDate, 10));
    const ice = (await loadSubs(db, today, [m])).find((x) => x.service === "ice")!;
    expect(ice.endDate).toBe(addDays(s.endDate, 10));
    await expect(freezeSub(db, s.id, addDays(today, 5), addDays(today, 6), "")).rejects.toThrow("couvre déjà");
    await resumeSub(db, s.id, addDays(today, 4));
    expect((await sub(s.id)).endDate).toBe(addDays(s.endDate, 4));
    expect((await sub(s.id, addDays(today, 4))).state).toBe("active");
  });
});

describe("planning et pointage", () => {
  it("débite une seule fois, puis rend la séance", async () => {
    const m = await member();
    const { subscription } = await sell(m, "Mensualité");
    const s = await session({}, [m]);
    const b = await booking(s.id, m);
    await setAttendance(db, b.id, "present", ctx);
    await setAttendance(db, b.id, "present", ctx);
    expect((await sub(subscription.id)).remaining).toBe(11);
    await setAttendance(db, b.id, "excused", ctx);
    expect((await sub(subscription.id)).remaining).toBe(12);
    await setAttendance(db, b.id, "unexcused", ctx);
    expect((await sub(subscription.id)).remaining).toBe(11);
  });
  it("respecte la règle d'absence non décomptée", async () => {
    const m = await member();
    const { subscription } = await sell(m, "Mensualité");
    await db.update(t.subscriptions).set({ countUnexcused: false }).where(eq(t.subscriptions.id, subscription.id));
    const b = await booking((await session({}, [m])).id, m);
    await setAttendance(db, b.id, "unexcused", ctx);
    expect((await sub(subscription.id)).remaining).toBe(12);
  });
  it("signale une séance hors pack et refuse le pointage anticipé", async () => {
    const m = await member();
    await sell(m, "Mensualité");
    const priv = await booking((await session({ kind: "private" }, [m])).id, m);
    expect((await setAttendance(db, priv.id, "present", ctx)).covered).toBe(false);
    const later = await booking((await session({ date: addDays(today, 1) }, [m])).id, m);
    await expect(setAttendance(db, later.id, "present", ctx)).rejects.toThrow("jour de la séance");
  });
  it("gère la liste d'attente et la promotion automatique", async () => {
    const [a, b, c] = [await member(), await member(), await member()];
    const s = await session({ capacity: 1 }, [a]);
    expect(await book(db, s.id, b)).toBe("waitlist");
    expect(await book(db, s.id, c)).toBe("waitlist");
    await unbook(db, (await booking(s.id, a)).id);
    expect((await booking(s.id, b)).status).toBe("booked");
    await updateSessions(db, s.id, { capacity: 2 }, "one");
    expect((await booking(s.id, c)).status).toBe("booked");
  });
  it("détecte les conflits de coach, d'espace et d'adhérent", async () => {
    const [bath] = await db.select().from(t.spaces).where(eq(t.spaces.kind, "ice"));
    const [floor] = await db.select().from(t.spaces).where(eq(t.spaces.name, "Plateau principal"));
    const m = await member(), d = addDays(today, 40);
    const base = { date: d, startMin: 600, duration: 60 };
    await session({ ...base, coachId: coach, spaceId: bath.id }, [m]);
    const at = (o: object) => findConflicts(db, { ...base, coachId: null, spaceId: null, ...o }, { memberIds: [m] });
    expect((await at({ coachId: coach, spaceId: bath.id })).map((c) => c.type)).toEqual(["coach", "space", "member"]);
    expect(await at({ coachId: coach, spaceId: bath.id, startMin: 660 })).toEqual([]);
    await session({ ...base, spaceId: floor.id, coachId: coach2 });
    expect((await at({ spaceId: floor.id })).some((c) => c.type === "space")).toBe(false); // plateau partagé
    await expect(session({ ...base, coachId: coach })).rejects.toThrow("Conflit");
  });
  it("répète, déplace la série et duplique une semaine", async () => {
    const d = addDays(startOfWeek(today), 70);
    const rows = await createSessions(db, { kind: "group", title: "Série", date: d, startMin: 480, duration: 60, coachId: coach, spaceId: null, categoryId: null, capacity: 5, notes: "" }, { weekdays: [1, 3], until: addDays(d, 13) });
    expect(rows).toHaveLength(4);
    expect(await updateSessions(db, rows[1].id, { date: addDays(rows[1].date, 1), startMin: 500 }, "following")).toBe(3);
    const r = await duplicateWeek(db, d, 2, true);
    expect(r).toEqual({ created: 3, skipped: 1 }); // semaine 2 : lundi déplacé au mardi, mercredi au jeudi → un seul conflit
  });
});

describe("finances", () => {
  it("amortit exactement le capital", () => {
    const l = amortize(18000000, 9, 36, "2026-01-31");
    expect(l.reduce((s, x) => s + x.principal, 0)).toBe(18000000);
    expect(l[1].dueDate).toBe("2026-02-28");
    expect(amortize(100, 0, 3, today).map((x) => x.principal)).toEqual([33, 33, 34]);
  });
  it("génère les dépenses récurrentes une seule fois, même supprimées", async () => {
    const [c] = await db.select().from(t.expenseCategories);
    const [r] = await db.insert(t.recurringExpenses).values({ label: "Loyer", categoryId: c.id, amount: 1000, dayOfMonth: 31, startDate: "2026-01-01" }).returning();
    await generateRecurring(db, today);
    const rows = await db.select().from(t.expenses).where(eq(t.expenses.recurringId, r.id));
    expect(rows.map((e) => e.date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    await db.delete(t.expenses).where(eq(t.expenses.id, rows[0].id));
    await generateRecurring(db, today);
    expect(await db.select().from(t.expenses).where(eq(t.expenses.recurringId, r.id))).toHaveLength(2);
    expect(recurringDates({ startDate: "2026-01-01", endDate: "2026-05-15", dayOfMonth: 10 }, "2026-03-31", "2026-08-01")).toEqual(["2026-04-10", "2026-05-10"]);
  });
  it("neutralise les formules dans les exports", () => {
    expect(toCsv([{ header: "A", value: (x: string) => x }], ["=1+1", "+216 20 000 000", 'a;"b'])).toBe('\ufeffA\r\n\'=1+1\r\n+216 20 000 000\r\n"a;""b"');
  });
});

describe("démonstration, sauvegarde et droits", () => {
  it("charge, sauvegarde, restaure et purge la démonstration", async () => {
    const real = (await db.select().from(t.members)).length;
    await seedDemo(db, today);
    const user = (o: Partial<SessionUser>): SessionUser => ({ id: 0, name: "", email: "", role: "admin", specialty: null, memberId: null, mustChangePassword: false, ...o });
    const cfg = await getSettings();
    const all = await loadMembers(db, user({}), cfg, today);
    expect(new Set(all.map((m) => m.status))).toEqual(new Set(["active", "expiring", "expired", "suspended", "unpaid"]));
    const asCoach = await loadMembers(db, user({ role: "coach" }), cfg, today);
    expect(asCoach.every((m) => m.balance === null && m.payStatus === null && m.status !== "unpaid" && !m.alerts.some((a) => a.text === "Impayé"))).toBe(true);
    const kine = (await db.select().from(t.users).where(eq(t.users.email, "kine@demo.tn")))[0];
    const seen = await visibleMemberIds(db, user({ id: kine.id, role: "practitioner", specialty: "kine" }));
    expect(seen!.length).toBeGreaterThan(3);
    expect(seen!.length).toBeLessThan(all.length);

    const s = await financeSummary(db, "2025-10-01", today, today);
    expect(s.byActivity.reduce((a, x) => a + x.value, 0)).toBe(s.collected);
    expect(s.series.reduce((a, x) => a + x.income, 0)).toBe(s.collected);
    const f = await forecast(db, today, 70);
    expect(f.now).toBe(await treasury(db, today));
    for (const h of f.horizons) expect(h.balance).toBe(f.now + h.in - h.out);

    const before = JSON.stringify(await buildBackup(db)).replace(/"createdAt":"[^"]+"/, "");
    const tr = await db.transaction((tx) => restoreBackup(tx, `${JSON.stringify({ app: "power-m-elite", version: 1, data: JSON.parse("{" + before.slice(before.indexOf('"data"'))).data })}`)).catch((e) => e);
    // Aucun compte de direction hors démo : la sauvegarde contient celui de la démo
    expect(tr.count).toBeGreaterThan(500);
    expect(JSON.stringify(await buildBackup(db)).replace(/"createdAt":"[^"]+"/, "")).toBe(before);
    await member(); // la séquence d'identifiants repart au bon endroit
    await purgeDemo(db);
    expect((await db.select().from(t.members)).length).toBe(real + 1);
    expect((await db.select().from(t.members).where(eq(t.members.demo, true))).length).toBe(0);
    expect((await db.select().from(t.plans)).length).toBeGreaterThan(5);
  });
});
