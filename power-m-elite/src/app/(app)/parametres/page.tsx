import { asc, eq, inArray, sql } from "drizzle-orm";
import { categories, expenseCategories, kpis, members, planCategoryPrices, plans, spaces, users } from "@/db/schema";
import { pageCtx } from "@/server/auth";
import { SettingsScreen } from "@/screens/settings";

export const metadata = { title: "Paramètres" };
export default async function Page({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const { user, db, cfg } = await pageCtx(["admin"]);
  const prices = await db.select().from(planCategoryPrices);
  const counts = await db.select({ id: members.categoryId, n: sql<number>`count(*)::int` }).from(members).where(eq(members.archived, false)).groupBy(members.categoryId);
  const cols = { id: users.id, name: users.name, email: users.email, phone: users.phone, role: users.role, specialty: users.specialty, active: users.active };
  return <SettingsScreen
    tab={(await searchParams).onglet} me={{ id: user.id }} s={cfg}
    categories={(await db.select().from(categories).orderBy(asc(categories.position), asc(categories.id))).map((c) => ({ ...c, count: counts.find((x) => x.id === c.id)?.n ?? 0 }))}
    plans={(await db.select().from(plans).orderBy(asc(plans.position), asc(plans.id))).map((p) => ({ ...p, prices: prices.filter((x) => x.planId === p.id).map(({ categoryId, price }) => ({ categoryId, price })) }))}
    spaces={await db.select().from(spaces).orderBy(asc(spaces.id))}
    expenseCategories={await db.select().from(expenseCategories).orderBy(asc(expenseCategories.position))}
    kpis={await db.select().from(kpis).orderBy(asc(kpis.position))}
    staff={await db.select(cols).from(users).where(inArray(users.role, ["admin", "coach", "practitioner"])).orderBy(asc(users.name))}
    portal={(await db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "member")))[0].n}
  />;
}
