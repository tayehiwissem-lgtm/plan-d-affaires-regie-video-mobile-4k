import { loadInvoices } from "@/server/finance";
import { invoicePdf } from "@/server/pdf";
import { deny, fileResponse, routeCtx } from "@/server/route";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await routeCtx(["admin", "member"]);
  if (ctx instanceof Response) return ctx;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return deny(404, "Facture introuvable.");
  const [inv] = await loadInvoices(ctx.db, { id });
  if (!inv || (ctx.user.role === "member" && inv.memberId !== ctx.user.memberId)) return deny(404, "Facture introuvable.");
  const pay = Number(new URL(req.url).searchParams.get("versement")) || undefined;
  const p = inv.payments.find((x) => x.id === pay);
  return fileResponse(await invoicePdf(ctx.db, ctx.cfg, inv, p?.id), "application/pdf", `${p?.number ?? inv.number}.pdf`, "inline");
}
