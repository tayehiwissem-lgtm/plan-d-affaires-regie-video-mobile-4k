import { eq } from "drizzle-orm";
import { files, members } from "@/db/schema";
import { visibleMemberIds } from "@/server/members";
import { deny, fileResponse, routeCtx } from "@/server/route";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await routeCtx(["admin", "coach", "practitioner", "member"]);
  if (ctx instanceof Response) return ctx;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return deny(404, "Fichier introuvable.");
  const { user, db } = ctx;
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (!f) return deny(404, "Fichier introuvable.");
  let ok = user.role === "admin" || f.purpose === "logo" || f.uploadedBy === user.id;
  if (!ok && f.purpose === "document" && f.memberId && user.role !== "coach") ok = (await visibleMemberIds(db, user))?.includes(f.memberId) ?? false;
  if (!ok && f.purpose === "photo") {
    const [m] = await db.select({ id: members.id }).from(members).where(eq(members.photoFileId, id));
    const v = await visibleMemberIds(db, user);
    ok = !!m && (!v || v.includes(m.id));
  }
  if (!ok) return deny(403, "Accès refusé.");
  const r = fileResponse(f.data, f.mime, f.name, new URL(req.url).searchParams.has("dl") ? "attachment" : "inline");
  // Un fichier n'est jamais modifié : le navigateur peut le garder
  r.headers.set("Cache-Control", "private, max-age=86400");
  return r;
}
