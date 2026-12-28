import { isDate } from "@/lib/dates";
import { financeSummary } from "@/server/finance";
import { reportPdf } from "@/server/pdf";
import { deny, fileResponse, routeCtx } from "@/server/route";

export async function GET(req: Request) {
  const ctx = await routeCtx(["admin"]);
  if (ctx instanceof Response) return ctx;
  const q = new URL(req.url).searchParams, from = q.get("from"), to = q.get("to");
  if (!isDate(from) || !isDate(to) || to < from) return deny(400, "Période invalide.");
  const s = await financeSummary(ctx.db, from, to, ctx.today);
  return fileResponse(await reportPdf(ctx.db, ctx.cfg, s, from, to), "application/pdf", `rapport-${from}-${to}.pdf`, "inline");
}
