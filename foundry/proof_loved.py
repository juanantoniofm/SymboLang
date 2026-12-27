#!/usr/bin/env python3
"""
Proof sheet for the 14 loved pieces (U+E100..U+E10D) -> archive/proof/loved.html

The compiled TTF is embedded (base64), so the browser's own rasteriser draws the
font. Two sections:
  1. corners: every piece at Phase/Form 100/500/900 (3x3).
  2. font vs geo: every piece at Phase/Form in {0, .25, .5, .75, 1}^2, three
     panels: the font, the contract geometry (public/js/symbolang-geo.mjs, drawn
     as SVG nonzero), and both overlaid (red = geo, blue = font, dark = both,
     pure red or blue = they disagree).

Usage: python foundry/proof_loved.py [font.ttf] [-o out.html]
"""
import argparse
import base64
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
NAMES = ["tether", "elbow", "seal", "notch", "budA", "budB", "fold", "chain",
         "chainR", "petals", "kaleido", "rings", "flake", "drift"]

PAGE = r"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SymboLang: loved pieces proof</title>
<style>
@font-face{font-family:"SL";src:url(data:font/ttf;base64,__FONT__) format("truetype");font-weight:100 900}
:root{color-scheme:light}
body{margin:0;padding:20px;font:14px/1.45 ui-monospace,Menlo,monospace;color:#222;background:#fff}
h1{font-size:18px;margin:0 0 4px} h2{font-size:15px;margin:28px 0 10px;border-top:1px solid #ddd;padding-top:14px}
p.n{margin:0 0 6px;color:#666;max-width:70ch}
.blocks{display:flex;flex-wrap:wrap;gap:22px 26px}
.blk h3{font-size:12px;margin:0 0 4px;font-weight:600}
.blk .cap{font-size:10px;color:#888;margin-top:3px}
.grid{display:grid;gap:0;border:1px solid #ddd;width:max-content}
.cell{position:relative;overflow:hidden;box-sizing:border-box;border:1px solid #f0f0f0}
.cell .g{position:absolute;left:0;top:0;white-space:nowrap;line-height:1;letter-spacing:0;font-kerning:none;font-family:"SL";color:#111}
.cell svg{position:absolute;left:0;top:0}
.cell .lab{position:absolute;left:2px;bottom:1px;font-size:8px;color:#aaa;line-height:1;z-index:2}
.ov .g{color:#2a5bd7;mix-blend-mode:multiply} .ov svg{mix-blend-mode:multiply}
.row{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:26px;align-items:flex-start}
.row>div{min-width:0}
@media (max-width:520px){body{padding:10px}}
</style></head><body>
<h1>SymboLang: loved pieces (U+E100..U+E10D)</h1>
<p class="n">Font: the compiled TTF, embedded. Phase = wght, Form = MORF, both 100..900.</p>
<h2>1. Corners: Phase (rows) x Form (columns) at 100 / 500 / 900</h2>
<div class="blocks" id="corners"></div>
<h2>2. Font vs contract geometry at 0, .25, .5, .75, 1 (rows = Phase, columns = Form)</h2>
<p class="n">Left: the font. Middle: symbolang-geo.mjs. Right: overlay, red = geo, blue = font, dark = both.</p>
<div id="cmp"></div>
<script>
__GEO__
const NAMES=__NAMES__, PU=0xE100;
function fontCell(ch,w,m,S,lab){const d=document.createElement('div');d.className='cell';d.style.width=d.style.height=S+'px';
 const g=document.createElement('span');g.className='g';g.textContent=ch;g.style.fontSize=S+'px';g.style.fontVariationSettings=`"wght" ${w},"MORF" ${m}`;d.appendChild(g);
 if(lab){const l=document.createElement('span');l.className='lab';l.textContent=lab;d.appendChild(l);}return d;}
function geoSvg(name,p,f,S,fill){const polys=pieces[name](p,f),W=1000/3.3,x0=-W/2,y0=-0.45*W;
 const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('width',S);s.setAttribute('height',S);s.setAttribute('viewBox',`${x0} ${y0} ${W} ${W}`);
 const pa=document.createElementNS('http://www.w3.org/2000/svg','path');pa.setAttribute('d',toD(polys));pa.setAttribute('fill',fill);pa.setAttribute('fill-rule','nonzero');s.appendChild(pa);return s;}
function geoCell(name,p,f,S){const d=document.createElement('div');d.className='cell';d.style.width=d.style.height=S+'px';d.appendChild(geoSvg(name,p,f,S,'#111'));return d;}
function ovCell(name,ch,p,f,S){const d=document.createElement('div');d.className='cell ov';d.style.width=d.style.height=S+'px';
 d.appendChild(geoSvg(name,p,f,S,'#e0452f'));const g=fontCell(ch,100+800*p,100+800*f,S).firstChild;d.appendChild(g);return d;}
function grid(cols,cells){const g=document.createElement('div');g.className='grid';g.style.gridTemplateColumns=`repeat(${cols},auto)`;cells.forEach(c=>g.appendChild(c));return g;}
const cs=document.getElementById('corners'), cm=document.getElementById('cmp');
NAMES.forEach((n,i)=>{const ch=String.fromCodePoint(PU+i);
 const b=document.createElement('div');b.className='blk';b.innerHTML=`<h3>sym_${n} <span style="color:#999;font-weight:400">U+${(PU+i).toString(16).toUpperCase()}</span></h3>`;
 const cells=[];for(const w of [100,500,900])for(const m of [100,500,900])cells.push(fontCell(ch,w,m,84,`${w}/${m}`));
 b.appendChild(grid(3,cells));cs.appendChild(b);
 const r=document.createElement('div');r.innerHTML=`<h3 style="font-size:12px;margin:10px 0 4px">${n}</h3>`;
 const row=document.createElement('div');row.className='row';
 const P=[0,.25,.5,.75,1],S=64;
 const a=[],g=[],o=[];for(const p of P)for(const f of P){a.push(fontCell(ch,100+800*p,100+800*f,S));g.push(geoCell(n,p,f,S));o.push(ovCell(n,ch,p,f,S));}
 for(const arr of [a,g,o]){const w=document.createElement('div');w.appendChild(grid(5,arr));row.appendChild(w);}
 r.appendChild(row);cm.appendChild(r);});
</script></body></html>
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("font", nargs="?", default=os.path.join(ROOT, "public/fonts/SymbolLang.ttf"))
    ap.add_argument("-o", "--out", default=os.path.join(ROOT, "archive/proof/loved.html"))
    a = ap.parse_args()
    geo = open(os.path.join(ROOT, "public/js/symbolang-geo.mjs")).read()
    geo = re.sub(r"^export \{[^}]*\};?\s*$", "", geo, flags=re.M)
    geo = re.sub(r"^export const ", "const ", geo, flags=re.M)
    b64 = base64.b64encode(open(a.font, "rb").read()).decode()
    html = (PAGE.replace("__FONT__", b64).replace("__GEO__", geo)
            .replace("__NAMES__", str(NAMES).replace("'", '"')))
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    open(a.out, "w").write(html)
    print(f"wrote {a.out} ({len(html)//1024} KB)")


if __name__ == "__main__":
    main()
