import { pageCtx } from "@/server/auth";
import { loadMembers } from "@/server/members";
import { MembersScreen } from "@/screens/members";

export const metadata = { title: "Adhérents" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, db, cfg, today } = await pageCtx(["admin", "coach", "practitioner"]);
  const q = await searchParams, cat = Number(q.categorie);
  return <MembersScreen key={JSON.stringify(q)} rows={await loadMembers(db, user, cfg, today)} initial={{ ...(cat && { cats: [cat], status: ["active", "expiring", "unpaid"] }), ...(q.paiement && { pay: [q.paiement] }) }} />;
}
