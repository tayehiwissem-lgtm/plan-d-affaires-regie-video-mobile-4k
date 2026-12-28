import type { Files } from "./types";
import { pg } from "./db";

/** Les fichiers vont dans le stockage de fichiers de Claude ; la base ne garde que leur identifiant. */
let assets: Files | null = null;
export const bindFiles = (a: Files | null) => { assets = a; };
const PRE = "asset:";
export const pointer = (id: string) => Buffer.from(PRE + id);
export const assetId = (d: Uint8Array) => { const s = new TextDecoder().decode(d); return s.startsWith(PRE) ? s.slice(PRE.length) : null; };

const urls = new Map<number, string>();
export const fileUrl = (id: number) => urls.get(id) ?? "";
export async function refreshFiles() {
  urls.clear();
  for (const r of (await pg.query<{ id: number; data: Uint8Array }>("select id, data from files")).rows) { const a = assetId(r.data); if (a) urls.set(r.id, `/_blob/${a}`); }
}
export async function upload(b: Blob, type: string) {
  if (!assets) throw new Error("L'envoi de fichiers n'est pas disponible ici.");
  return (await assets.upload(b, { type })).id;
}
export const removeAssets = (ids: string[]) => { for (const id of ids) void assets?.delete(id).catch(() => {}); };
export async function fileBytes(data: Uint8Array) {
  const id = assetId(data);
  if (!id) return data;
  const r = await fetch(`/_blob/${id}`);
  if (!r.ok) throw new Error("Fichier introuvable");
  return new Uint8Array(await r.arrayBuffer());
}
