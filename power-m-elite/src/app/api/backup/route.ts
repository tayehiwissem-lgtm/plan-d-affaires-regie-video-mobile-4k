import { UserError } from "@/server/errors";
import { buildBackup, restoreBackup } from "@/server/backup";
import { deny, fileResponse, routeCtx } from "@/server/route";

export async function GET() {
  const ctx = await routeCtx(["admin"]);
  if (ctx instanceof Response) return ctx;
  return fileResponse(JSON.stringify(await buildBackup(ctx.db)), "application/json", `power-m-elite-${ctx.today}.json`);
}
export async function POST(req: Request) {
  const ctx = await routeCtx(["admin"], req);
  if (ctx instanceof Response) return ctx;
  try {
    const text = await req.text();
    return Response.json(await ctx.db.transaction((tx) => restoreBackup(tx, text)));
  } catch (e) {
    if (e instanceof UserError) return deny(400, e.message);
    console.error(e);
    return deny(400, "La restauration a échoué : le fichier est incomplet. Vos données actuelles sont inchangées.");
  }
}
