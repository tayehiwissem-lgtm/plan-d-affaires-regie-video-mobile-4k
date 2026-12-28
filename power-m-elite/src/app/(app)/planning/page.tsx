import { addDays, endOfMonth, isDate, nowMinutesIn, startOfMonth, startOfWeek, weekday } from "@/lib/dates";
import { pageCtx } from "@/server/auth";
import { loadPlanning } from "@/server/planning";
import { PlanningScreen, type View } from "@/screens/planning";

export const metadata = { title: "Planning" };
export default async function Page({ searchParams }: { searchParams: Promise<{ vue?: string; date?: string }> }) {
  const { user, db, cfg, today } = await pageCtx(["admin", "coach", "practitioner"]);
  const q = await searchParams, date = isDate(q.date) ? q.date : today, view: View = q.vue === "day" || q.vue === "month" ? q.vue : "week";
  const end = endOfMonth(date);
  const [from, to] = view === "day" ? [date, date] : view === "week" ? [startOfWeek(date), addDays(startOfWeek(date), 6)] : [startOfWeek(startOfMonth(date)), addDays(end, 7 - weekday(end))];
  return <PlanningScreen key={view + from} sessions={await loadPlanning(db, from, to, today, user.role === "admin" ? undefined : user.id)} view={view} date={date} now={nowMinutesIn(cfg.timezone)} explicit={!!q.vue} />;
}
