import { eq, inArray, sql } from "drizzle-orm";
import { bookingRequests, members } from "@/db/schema";
import { pageCtx } from "@/server/auth";
import { requestKinds } from "@/server/requests";
import { RequestsScreen } from "@/screens/requests";
import { fullName } from "@/lib/domain";

export const metadata = { title: "Demandes" };
export default async function Page() {
  const { user, db } = await pageCtx(["admin", "coach", "practitioner"]);
  const kinds = requestKinds(user);
  const rows = kinds.length ? await db.select({ r: bookingRequests, m: members }).from(bookingRequests).innerJoin(members, eq(members.id, bookingRequests.memberId)).where(inArray(bookingRequests.kind, kinds)).orderBy(sql`${bookingRequests.createdAt} desc`).limit(100) : [];
  return <RequestsScreen rows={rows.map(({ r, m }) => ({ id: r.id, memberId: m.id, name: fullName(m), categoryId: m.categoryId, kind: r.kind, date: r.date, startMin: r.startMin, message: r.message, status: r.status, reply: r.reply }))} />;
}
