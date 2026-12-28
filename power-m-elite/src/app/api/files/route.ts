import { files } from "@/db/schema";
import { deny, routeCtx } from "@/server/route";

const MAX = 10 * 1024 * 1024;
const PURPOSES = { photo: ["admin", "coach"], logo: ["admin"], receipt: ["admin"], document: ["admin", "practitioner"] } as const;

/** Le type est déduit du contenu, jamais de l'extension annoncée. */
function sniff(b: Buffer) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

export async function POST(req: Request) {
  const ctx = await routeCtx(["admin", "coach", "practitioner"], req);
  if (ctx instanceof Response) return ctx;
  if (Number(req.headers.get("content-length") ?? 0) > MAX + 10000) return deny(413, "Fichier trop lourd (10 Mo maximum).");
  const form = await req.formData().catch(() => null);
  const f = form?.get("file");
  const purpose = String(form?.get("purpose") ?? "") as keyof typeof PURPOSES;
  if (!(f instanceof File) || !Object.hasOwn(PURPOSES, purpose)) return deny(400, "Fichier manquant.");
  if (!(PURPOSES[purpose] as readonly string[]).includes(ctx.user.role)) return deny(403, "Votre profil ne permet pas cet envoi.");
  if (f.size > MAX) return deny(413, "Fichier trop lourd (10 Mo maximum).");
  const data = Buffer.from(await f.arrayBuffer());
  const mime = sniff(data);
  if (!mime) return deny(415, "Format non accepté : utilisez une photo JPEG, PNG, WebP ou un PDF.");
  if ((purpose === "photo" && mime === "application/pdf") || (purpose === "logo" && !["image/png", "image/jpeg"].includes(mime))) return deny(415, "Utilisez une image JPEG ou PNG.");
  const [row] = await ctx.db.insert(files).values({ name: f.name.slice(0, 160) || "fichier", mime, size: data.length, purpose, data, uploadedBy: ctx.user.id }).returning({ id: files.id });
  return Response.json({ id: row.id, name: f.name, mime });
}
