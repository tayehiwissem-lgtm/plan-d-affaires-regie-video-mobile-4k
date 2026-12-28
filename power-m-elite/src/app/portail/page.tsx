import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { bookingRequests } from "@/db/schema";
import { nowMinutesIn } from "@/lib/dates";
import { pageCtx } from "@/server/auth";
import { loadMemberDetail } from "@/server/member-detail";
import { PortalScreen } from "@/screens/portal";

export default async function Page() {
  const { user, db, cfg, today } = await pageCtx(["member"]);
  const d = user.memberId ? await loadMemberDetail(db, user, cfg, today, user.memberId) : null;
  if (!d) redirect("/portail/compte");
  const requests = await db.select().from(bookingRequests).where(eq(bookingRequests.memberId, user.memberId!)).orderBy(sql`${bookingRequests.createdAt} desc`).limit(20);
  return <PortalScreen d={d} now={nowMinutesIn(cfg.timezone)} contact={{ phone: cfg.phone, name: cfg.managerName }} requests={requests.map(({ id, kind, date, startMin, message, status, reply }) => ({ id, kind, date, startMin, message, status, reply }))} />;
}
