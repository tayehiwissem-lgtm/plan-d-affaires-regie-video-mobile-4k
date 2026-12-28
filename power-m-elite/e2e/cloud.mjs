// Imite le stockage de Claude pour les tests : base de documents, fichiers et téléchargements partagés entre plusieurs appareils.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".txt": "text/plain" };
export async function cloud(dir) {
  const docs = new Map(), blobs = new Map(), locks = new Map(), saved = [], pages = new Set();
  const state = { fail: false, writes: 0 };
  let n = 0;
  const server = createServer(async (q, r) => {
    const p = new URL(q.url, "http://x").pathname;
    if (p.startsWith("/_blob/")) { const b = blobs.get(p.slice(7)); r.writeHead(b ? 200 : 404, { "content-type": b?.type ?? "text/plain" }); return r.end(b?.data); }
    try {
      const f = path.join(dir, p === "/" ? "index.html" : p), data = await readFile(f);
      r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "content-security-policy": "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:" });
      r.end(data);
    } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const changed = (p) => { for (const x of pages) x.evaluate((d) => window.__changed?.(d), p).catch(() => {}); };
  const ops = {
    get: (p) => (docs.has(p) ? JSON.parse(docs.get(p)) : null),
    list: (c) => [...docs].filter(([k]) => k.startsWith(`${c}/`) && !k.slice(c.length + 1).includes("/")).map(([k, v]) => ({ id: k.slice(c.length + 1), data: JSON.parse(v) })).slice(0, 1000),
    set(p, d) {
      if (state.fail) return { error: "unavailable" };
      const s = JSON.stringify(d);
      if (Buffer.byteLength(s) > 262144 || p.split("/").length % 2) return { error: "invalid_argument" };
      docs.set(p, s); state.writes++; changed(p); return {};
    },
    del(p) { if (state.fail) return { error: "unavailable" }; docs.delete(p); changed(p); return {}; },
    lock(p, { holder, ttlMs }) { const l = locks.get(p); if (l && l.holder !== holder && l.end > Date.now()) return { acquired: false }; locks.set(p, { holder, end: Date.now() + ttlMs }); return { acquired: true }; },
    upload(b64, type) { const id = `blob${++n}`; blobs.set(id, { data: Buffer.from(b64, "base64"), type }); return { id }; },
    delBlob: (id) => void blobs.delete(id),
    save(filename, b64) { saved.push({ filename, data: Buffer.from(b64, "base64") }); return {}; },
  };
  async function device(context) {
    const page = await context.newPage();
    pages.add(page);
    page.on("close", () => pages.delete(page));
    await page.exposeFunction("__cloud", (op, ...a) => ops[op](...a));
    await page.addInitScript(() => {
      const subs = new Set();
      window.__changed = (p) => { for (const s of subs) s(p); };
      const go = async (...a) => { const r = await window.__cloud(...a); if (r?.error) throw Object.assign(new Error(r.error), { code: r.error }); return r; };
      const snap = (id, d) => ({ id, exists: !!d, data: () => d ?? undefined, metadata: { fromCache: false } });
      const b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
      const col = (c) => { const get = async () => ({ docs: (await go("list", c)).map((d) => snap(d.id, d.data)), metadata: { fromCache: false } }); return { get, limit: () => ({ get }), onSnapshot(f) { const s = (p) => { if (p.startsWith(`${c}/`)) get().then(f); }; subs.add(s); get().then(f); return () => subs.delete(s); } }; };
      const ns = {
        db: { collection: col, doc: (p) => { const get = async () => snap(p.split("/").pop(), await go("get", p)); return { get, set: (d) => go("set", p, d), delete: () => go("del", p), acquire: (o) => go("lock", p, o), onSnapshot(f) { const s = (x) => { if (x === p) get().then(f); }; subs.add(s); get().then(f); return () => subs.delete(s); } }; } },
        user: { canEdit: async () => true },
        assets: { upload: async (b, o) => go("upload", await b64(b), o.type), delete: (id) => go("delBlob", id) },
        downloads: { save: async ({ filename, data }) => go("save", filename, await b64(data)) },
        sample: { limits: async () => ({ images: {} }), json: async () => ({ date: "2026-01-15", supplier: "Fournisseur lu", total: 12.5, label: "Achat lu" }) },
      };
      window.claude = { use: async (n) => ns[n] ?? null };
    });
    return page;
  }
  return { url: `http://127.0.0.1:${server.address().port}/`, docs, blobs, saved, state, device, close: () => server.close() };
}
