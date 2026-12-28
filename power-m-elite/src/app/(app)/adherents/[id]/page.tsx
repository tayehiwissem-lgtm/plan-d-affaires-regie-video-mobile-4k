import { notFound } from "next/navigation";
import { pageCtx } from "@/server/auth";
import { loadMemberDetail } from "@/server/member-detail";
import { MemberScreen } from "@/screens/member";

export const metadata = { title: "Fiche adhérent" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ onglet?: string }> }) {
  const { user, db, cfg, today } = await pageCtx(["admin", "coach", "practitioner"]);
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await loadMemberDetail(db, user, cfg, today, id) : null;
  if (!d) notFound();
  return <MemberScreen d={d} tab={(await searchParams).onglet} />;
}
