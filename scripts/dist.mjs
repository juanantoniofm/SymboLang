// Production build: public/ -> dist/. Minified JS+CSS with content-hashed names, HTML rewritten to match,
// everything else (fonts, imgs, icons) copied unchanged. Run through `make dist` (Docker, pinned esbuild).
import { createRequire } from "node:module";
import { cpSync, readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
const { build } = createRequire(import.meta.url)("esbuild"); // require honours NODE_PATH, ESM import does not

const SRC = "public", OUT = "dist";
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// copy all but js/css (those are rebuilt); html is rewritten below
cpSync(SRC, OUT, { recursive: true, filter: (p) => !/^public\/(js|css)(\/|$)/.test(p) });

// fetched at runtime, so not bundled
cpSync(join(SRC, "js/play/rules.json"), join(OUT, "js/play/rules.json"));

const top = (d, ext) => readdirSync(join(SRC, d)).filter((f) => f.endsWith(ext)).map((f) => `${d}/${f}`);
const htmls = readdirSync(SRC).filter((f) => f.endsWith(".html"));
const pages = htmls.map((f) => [f, readFileSync(join(SRC, f), "utf8")]);

// classic (non-module) scripts must stay classic: bundle as iife, no splitting
const classic = new Set();
for (const [, h] of pages) for (const m of h.matchAll(/<script\s+src="(js\/[^"]+)"/g)) classic.add(m[1]);
const modules = top("js", ".js").filter((f) => !classic.has(f));

const common = { outdir: OUT, outbase: SRC, minify: true, metafile: true, entryNames: "[dir]/[name].[hash]", chunkNames: "js/chunk.[hash]", logLevel: "warning" };
const map = {};
const collect = (meta) => {
  for (const [out, o] of Object.entries(meta.outputs)) if (o.entryPoint) map[relative(SRC, o.entryPoint)] = relative(OUT, out);
};
collect((await build({ ...common, entryPoints: modules.map((f) => join(SRC, f)), bundle: true, splitting: true, format: "esm", target: "es2022" })).metafile);
collect((await build({ ...common, entryPoints: [...classic].map((f) => join(SRC, f)), bundle: true, format: "iife" })).metafile);
collect((await build({ ...common, entryPoints: top("css", ".css").map((f) => join(SRC, f)) })).metafile);

// point every html reference (src, href, inline import) at the hashed file
for (const [f, h] of pages) {
  let n = h;
  for (const [from, to] of Object.entries(map)) n = n.split(from).join(to);
  writeFileSync(join(OUT, f), n);
}
console.log(Object.entries(map).map(([a, b]) => `${a} -> ${b}`).join("\n"));
