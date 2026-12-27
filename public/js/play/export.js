// Exports: SVG (font embedded), PNG 2x, HTML+CSS snippet, clipboard.
import { docSvg, resolveColors, FONT_FACE } from "./render.js";
import { SAMPLES } from "./model.js";

let fontB64 = null;
async function fontUrl() {
  if (!fontB64) {
    const buf = new Uint8Array(await (await fetch("fonts/SymbolLang.ttf")).arrayBuffer());
    let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    fontB64 = btoa(s);
  }
  return "data:font/ttf;base64," + fontB64;
}
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
async function toData(src) {
  if (src.startsWith("data:")) return src;
  const i = await loadImg(src), k = Math.min(1, 1600 / i.naturalWidth), c = document.createElement("canvas");
  c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.88);
}

// photos: the in-memory map of user photos (ref -> data URL)
export async function exportSvg(doc, photos) {
  const href = {};
  for (const it of doc.items) if (it.kind === "photo" && !href[it.ref]) {
    const src = SAMPLES[it.ref]?.src || photos[it.ref]; if (src) href[it.ref] = await toData(src);
  }
  const needFont = doc.items.some((i) => i.kind === "emb" || i.kind === "letter" || (i.kind === "text" && i.sym));
  return docSvg(doc, { res: resolveColors(), fontUrl: needFont ? await fontUrl() : "", photoHref: (ref) => href[ref] || "" });
}

export async function exportPng(doc, photos, scale = 2) {
  const svg = await exportSvg(doc, photos);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = await loadImg(url), c = document.createElement("canvas");
    c.width = doc.w * scale; c.height = doc.h * scale;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png failed"))), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

// HTML + CSS to paste into a page: the SVG inline, the font linked rather than embedded.
export async function exportHtml(doc, photos) {
  const href = {};
  for (const it of doc.items) if (it.kind === "photo" && !href[it.ref]) { const src = SAMPLES[it.ref]?.src || photos[it.ref]; if (src) href[it.ref] = await toData(src); }
  const svg = docSvg(doc, { res: resolveColors(), fontUrl: "", photoHref: (ref) => href[ref] || "" });
  return `<!-- SymboLang composition -->\n<div class="symbolang-comp">\n${svg}\n</div>\n\n/* CSS: point url() at your copy of SymbolLang.ttf */\n${FONT_FACE("SymbolLang.ttf")}\n.symbolang-comp{max-width:${doc.w}px}\n.symbolang-comp svg{display:block;width:100%;height:auto}\n`;
}

export function download(name, blob) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0"; document.body.append(t); t.select(); const ok = document.execCommand("copy"); t.remove(); return ok; }
}
