// Construit la version artefact dans dist-claude/ : npm run build:claude
import { build } from "esbuild";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const here = import.meta.dirname, root = path.dirname(here), out = path.join(root, "dist-claude"), at = (f) => path.join(here, f), src = (f) => path.join(root, "src", f);
rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "engine"), { recursive: true });
/** Modules du serveur remplacés par leur équivalent dans la page */
const swap = { [src("db/index.ts")]: at("db.ts"), [src("server/auth.ts")]: at("auth.ts"), [src("server/action.ts")]: at("action.ts"), [src("server/ocr.ts")]: at("ocr.ts"), [src("server/blob.ts")]: at("files.ts"), [src("lib/file-url.ts")]: at("files.ts") };
const names = { "next/navigation": "navigation.ts", "next/link": "link.tsx", "next/headers": "headers.ts", "next/cache": "cache.ts", "node:crypto": "crypto.ts" };
const plugin = {
  name: "artefact",
  setup(b) {
    b.onResolve({ filter: /^(next\/|node:crypto$)/ }, (a) => ({ path: at(`shims/${names[a.path]}`) }));
    b.onResolve({ filter: /^(node:)?(fs|path|url|module|util|os|child_process|stream|worker_threads|ws)(\/promises)?$/ }, () => ({ path: at("shims/empty.ts") }));
    b.onResolve({ filter: /^(@\/|\.)/ }, async (a) => {
      if (a.pluginData === 1 || a.importer.includes("node_modules")) return;
      const r = await b.resolve(a.path, { importer: a.importer, resolveDir: a.resolveDir, kind: a.kind, pluginData: 1 });
      return swap[r.path] ? { path: swap[r.path] } : r;
    });
  },
};
const js = await build({
  entryPoints: { app: at("main.tsx") }, bundle: true, splitting: true, format: "esm", target: "es2022", platform: "browser", outdir: out, chunkNames: "js/[name]-[hash]", minify: true, legalComments: "none", tsconfig: path.join(root, "tsconfig.json"), jsx: "automatic",
  loader: { ".sql": "text", ".woff2": "dataurl", ".woff": "empty" }, define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_EMBED": '"1"', "process.env.DATABASE_URL": '""', global: "globalThis" }, inject: [at("shims/buffer.ts")], plugins: [plugin], logLevel: "warning", metafile: true,
});
const css = await postcss([tailwind({ base: root, optimize: true })]).process(readFileSync(src("app/globals.css"), "utf8"), { from: src("app/globals.css") });
writeFileSync(path.join(out, "app.css"), readFileSync(path.join(out, "app.css"), "utf8") + css.css);
cpSync(at("index.html"), path.join(out, "index.html"));
const pg = path.join(root, "node_modules/@electric-sql/pglite/dist"), sizes = [];
for (const [n, f] of [["pglite", "pglite.wasm"], ["data", "pglite.data"], ["initdb", "initdb.wasm"]]) {
  const t = gzipSync(readFileSync(path.join(pg, f)), { level: 9 }).toString("base64");
  sizes.push(t.length);
  writeFileSync(path.join(out, "engine", `${n}.txt`), t);
}
writeFileSync(path.join(out, "engine/sizes.json"), JSON.stringify(sizes));
for (const [f, o] of Object.entries(js.metafile.outputs)) console.log(path.basename(f), Math.round(o.bytes / 1024), "Ko");
