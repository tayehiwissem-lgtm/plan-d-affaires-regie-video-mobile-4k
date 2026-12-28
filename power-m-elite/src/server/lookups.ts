import { and, eq, inArray, sql } from "drizzle-orm";
import type { Lookups } from "@/components/app-context";
import type { DB } from "@/db";
import * as t from "@/db/schema";
import { todayIn } from "@/lib/dates";
import type { Locale } from "@/i18n";
import type { SessionUser } from "./auth";
import { hasDemo } from "./demo";
import { loadInvoices } from "./finance";
import { visibleMemberIds } from "./members";
import { ocrEnabled } from "./ocr";
import { requestKinds } from "./requests";
import type { Settings } from "./settings";
import { fullName } from "@/lib/domain";

/** Données de référence des formulaires, réduites à ce que le profil a le droit de voir. */
export async function loadLookups(db: DB, user: SessionUser, cfg: Settings, locale: Locale): Promise<Lookups> {
  const admin = user.role === "admin";
  const visible = await visibleMemberIds(db, user);
  const members = visible && !visible.length ? [] : await db.select().from(t.members).where(and(eq(t.members.archived, false), visible ? inArray(t.members.id, visible) : undefined)).orderBy(t.members.firstName);
  const prices = admin ? await db.select().from(t.planCategoryPrices) : [];
  const kinds = requestKinds(user);
  const [{ n }] = kinds.length ? await db.select({ n: sql<number>`count(*)::int` }).from(t.bookingRequests).where(and(eq(t.bookingRequests.status, "pending"), inArray(t.bookingRequests.kind, kinds))) : [{ n: 0 }];
  return {
    user: { id: user.id, name: user.name, email: user.email, role: user.role, specialty: user.specialty },
    cfg: { gymName: cfg.gymName, logoFileId: cfg.logoFileId, currencySymbol: cfg.currencySymbol, currencyDecimals: cfg.currencyDecimals, phonePrefix: cfg.phonePrefix, timeRanges: cfg.timeRanges, paymentMethods: cfg.paymentMethods, iceDurations: cfg.iceDurations, dayStart: cfg.dayStart, dayEnd: cfg.dayEnd, lowSessions: cfg.lowSessions },
    today: todayIn(cfg.timezone), locale, demo: await hasDemo(db), ocr: admin && ocrEnabled(), requests: n,
    categories: (await db.select().from(t.categories).orderBy(t.categories.position, t.categories.id)).map(({ id, name, color, archived }) => ({ id, name, color, archived })),
    members: members.map((m) => ({ id: m.id, name: fullName(m), categoryId: m.categoryId, phone: m.phone })),
    staff: user.role === "member" ? [] : (await db.select().from(t.users).where(and(eq(t.users.active, true), inArray(t.users.role, ["admin", "coach", "practitioner"]))).orderBy(t.users.name)).map(({ id, name, role, specialty }) => ({ id, name, role, specialty })),
    spaces: (await db.select().from(t.spaces).where(eq(t.spaces.archived, false)).orderBy(t.spaces.id)).map(({ id, name, kind, capacity }) => ({ id, name, kind, capacity })),
    plans: admin ? (await db.select().from(t.plans).where(eq(t.plans.active, true)).orderBy(t.plans.position)).map((p) => ({ id: p.id, name: p.name, service: p.service, coachingType: p.coachingType, price: p.price, sessions: p.sessions, durationMonths: p.durationMonths, durationDays: p.durationDays, categoryPrices: Object.fromEntries(prices.filter((x) => x.planId === p.id).map((x) => [x.categoryId, x.price])) })) : [],
    expenseCategories: admin ? (await db.select().from(t.expenseCategories).where(eq(t.expenseCategories.archived, false)).orderBy(t.expenseCategories.position)).map(({ id, name }) => ({ id, name })) : [],
    suppliers: admin ? (await db.select().from(t.suppliers).orderBy(t.suppliers.name)).map(({ id, name }) => ({ id, name })) : [],
    openInvoices: admin ? (await loadInvoices(db)).filter((i) => i.rest > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((i) => ({ id: i.id, number: i.number, client: i.clientName || "Client comptoir", label: i.label, rest: i.rest, dueDate: i.dueDate, memberId: i.memberId })) : [],
  };
}
