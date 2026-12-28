import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { files } from "@/db/schema";
import { GET as backup } from "@/app/api/backup/route";
import { GET as exportFile } from "@/app/api/export/[type]/route";
import { GET as invoice } from "@/app/api/invoice/[id]/route";
import { GET as report } from "@/app/api/report/route";
import { restoreBackup } from "@/server/backup";
import { UserError } from "@/server/errors";
import { deny, fileResponse } from "@/server/route";
import { errorText, write } from "./action";
import { fileBytes, pointer, refreshFiles, upload } from "./files";

const MAX = 10 * 1024 * 1024;
const TYPES: [string, string][] = [["ffd8ff", "image/jpeg"], ["89504e470d0a1a0a", "image/png"], ["255044462d", "application/pdf"]];
async function sniff(f: Blob) {
  const h = Buffer.from(await f.slice(0, 12).arrayBuffer()).toString("hex");
  return TYPES.find(([m]) => h.startsWith(m))?.[1] ?? (h.startsWith("52494646") && h.slice(16) === "57454250" ? "image/webp" : null);
}
async function post(path: string, body: unknown): Promise<Response> {
  if (path === "/api/files") {
    const form = body as FormData, f = form.get("file") as File, purpose = String(form.get("purpose"));
    if (f.size > MAX) return deny(413, "Fichier trop lourd (10 Mo maximum).");
    const mime = await sniff(f);
    if (!mime) return deny(415, "Format non accepté : utilisez une photo JPEG, PNG, WebP ou un PDF.");
    if ((purpose === "photo" && mime === "application/pdf") || (purpose === "logo" && !["image/png", "image/jpeg"].includes(mime))) return deny(415, "Utilisez une image JPEG ou PNG.");
    const data = pointer(await upload(f, mime));
    const me = await (await import("./auth")).getUser();
    const [row] = await write((tx) => tx.insert(files).values({ name: f.name.slice(0, 160) || "fichier", mime, size: f.size, purpose, data, uploadedBy: me!.id }).returning({ id: files.id }));
    await refreshFiles();
    return Response.json({ id: row.id, name: f.name, mime });
  }
  if (path === "/api/backup") {
    let b;
    try { b = JSON.parse(await (body as Blob).text()); } catch { return deny(400, "Ce fichier n'est pas une sauvegarde lisible."); }
    // Le contenu des fichiers est renvoyé dans le stockage de Claude avant le remplacement
    for (const f of Array.isArray(b?.data?.files) ? b.data.files : []) f.data = pointer(await upload(new Blob([Buffer.from(String(f.data), "base64") as BlobPart], { type: f.mime }), f.mime)).toString("base64");
    return Response.json(await write((tx) => restoreBackup(tx, JSON.stringify(b)), 120000));
  }
  return deny(404, "Adresse inconnue.");
}
async function get(url: string): Promise<Response> {
  const [path] = url.split("?"), [, , kind, id] = path.split("/"), req = new Request(`https://app.local${url}`);
  if (kind === "invoice") return invoice(req, { params: Promise.resolve({ id }) });
  if (kind === "export") return exportFile(req, { params: Promise.resolve({ type: id }) });
  if (kind === "report") return report(req);
  if (kind === "files") {
    const [f] = await (await getDb()).select().from(files).where(eq(files.id, Number(id)));
    return f ? fileResponse(await fileBytes(f.data), f.mime, f.name) : deny(404, "Fichier introuvable.");
  }
  if (kind === "backup") {
    const r = await backup();
    const b = await r.json();
    for (const f of b.data.files) f.data = Buffer.from(await fileBytes(Buffer.from(f.data, "base64"))).toString("base64");
    return new Response(JSON.stringify(b), { headers: r.headers });
  }
  return deny(404, "Adresse inconnue.");
}
/** Remplace les routes HTTP du serveur. */
export async function api(url: string, init?: RequestInit): Promise<Response> {
  try { return init?.method === "POST" ? await post(url, init.body) : await get(url); } catch (e) {
    if (e instanceof UserError) return deny(400, e.message);
    console.warn(e);
    const msg = (e as { message?: string }).message;
    return deny(500, (e as { code?: string }).code === "too_large" ? "Fichier trop lourd." : msg?.startsWith("L'envoi") ? msg : errorText(e));
  }
}
