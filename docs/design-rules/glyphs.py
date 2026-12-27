# Run: docker run --rm -v DIR:/w python:3.12-slim sh -c "pip install fonttools; python /w/glyphs.py" (DIR holds SymbolLang.ttf)
# Measure font glyphs: 24x24 bitmaps + shape features at a 3x3 grid of (wght, MORF). Output: JS module.
import json, math, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
EMB = "òóôöǒœõøōŏőơ"; LET = "HDCAGRBMQNSEWPL"
font = TTFont("/w/SymbolLang.ttf"); upm = font["head"].unitsPerEm
axes = {a.axisTag:(a.minValue,a.maxValue) for a in font["fvar"].axes}
cmap = font.getBestCmap()
def loc(p,f): return {"wght": axes["wght"][0]+(axes["wght"][1]-axes["wght"][0])*p, "MORF": axes["MORF"][0]+(axes["MORF"][1]-axes["MORF"][0])*f}
def flat(rec, n=8):
    polys=[]; cur=[]; last=None
    for op,args in rec.value:
        if op=="moveTo": cur=[args[0]]; last=args[0]
        elif op=="lineTo": cur.append(args[0]); last=args[0]
        elif op=="qCurveTo":
            pts=list(args)
            if pts[-1] is None: pts=pts[:-1]
            # implied on-curve points
            offs=pts[:-1]; end=pts[-1]; segs=[]
            for i,o in enumerate(offs):
                nxt = offs[i+1] if i+1<len(offs) else None
                on = ((o[0]+nxt[0])/2,(o[1]+nxt[1])/2) if nxt else end
                segs.append((o,on))
            s=last
            for o,on in segs:
                for k in range(1,n+1):
                    t=k/n; cur.append(((1-t)**2*s[0]+2*(1-t)*t*o[0]+t*t*on[0],(1-t)**2*s[1]+2*(1-t)*t*o[1]+t*t*on[1]))
                s=on
            last=end
        elif op=="curveTo":
            c1,c2,e=args; s=last
            for k in range(1,n+1):
                t=k/n; a=(1-t)**3;b=3*(1-t)**2*t;c=3*(1-t)*t*t;d=t**3
                cur.append((a*s[0]+b*c1[0]+c*c2[0]+d*e[0],a*s[1]+b*c1[1]+c*c2[1]+d*e[1]))
            last=e
        elif op in("closePath","endPath"):
            if len(cur)>2: polys.append(cur)
            cur=[]
    return polys
def winding(polys,x,y):
    w=0
    for P in polys:
        n=len(P)
        for i in range(n):
            x1,y1=P[i];x2,y2=P[(i+1)%n]
            if y1<=y:
                if y2>y and (x2-x1)*(y-y1)-(x-x1)*(y2-y1)>0: w+=1
            else:
                if y2<=y and (x2-x1)*(y-y1)-(x-x1)*(y2-y1)<0: w-=1
    return w
def feats(polys):
    # turning-based angularity: share of total turning in corners (>25 deg)
    tot=0;sharp=0;area=0;perim=0
    for P in polys:
        n=len(P)
        for i in range(n):
            a=P[i-1];b=P[i];c=P[(i+1)%n]
            v1=(b[0]-a[0],b[1]-a[1]);v2=(c[0]-b[0],c[1]-b[1])
            l1=math.hypot(*v1);l2=math.hypot(*v2)
            perim+=l2
            if l1<1e-6 or l2<1e-6: continue
            th=abs(math.atan2(v1[0]*v2[1]-v1[1]*v2[0],v1[0]*v2[0]+v1[1]*v2[1]))
            tot+=th
            if th>math.radians(25): sharp+=th
            area+=(b[0]*c[1]-c[0]*b[1])/2
    return (sharp/tot if tot>0 else 0), abs(area), perim
N=24; HALF=0.6   # bitmap spans [-0.6,0.6] em around (advance centre, baseline-0.35em above... local coords)
out={}
for ch in EMB+LET:
    gn=cmap[ord(ch)]; rec_=[]
    for pi,p in enumerate((0,.5,1)):
        for fi,f in enumerate((0,.5,1)):
            gs=font.getGlyphSet(location=loc(p,f)); pen=DecomposingRecordingPen(gs); gs[gn].draw(pen)
            adv=gs[gn].width
            polys=flat(pen)
            # local coords in em: x=(gx-adv/2)/upm, y=0.35-gy/upm  (matches renderer: baseline at y=0.35*size)
            L=[[((x-adv/2)/upm,0.35-y/upm) for x,y in P] for P in polys]
            bits=[]
            for j in range(N):
                for i in range(N):
                    x=-HALF+(i+.5)*2*HALF/N; y=-HALF+(j+.5)*2*HALF/N
                    bits.append(1 if winding(L,x,y)!=0 else 0)
            ang,area,perim=feats(L)
            xs=[q[0] for P in L for q in P]; ys=[q[1] for P in L for q in P]
            # rotational symmetry order via bitmap
            def rot_ok(n):
                m=0;c=0
                for j in range(N):
                    for i in range(N):
                        if not bits[j*N+i]: continue
                        x=-HALF+(i+.5)*2*HALF/N;y=-HALF+(j+.5)*2*HALF/N
                        a=2*math.pi/n;xr=x*math.cos(a)-y*math.sin(a);yr=x*math.sin(a)+y*math.cos(a)
                        ii=int((xr+HALF)/(2*HALF)*N);jj=int((yr+HALF)/(2*HALF)*N)
                        c+=1
                        if 0<=ii<N and 0<=jj<N and bits[jj*N+ii]: m+=1
                return c>0 and m/c>0.9
            # centre of bitmap: the renderer's origin is not the ink centre; symmetry about ink centroid
            cx=sum(((k%N)+.5) for k in range(N*N) if bits[k]); cnt=sum(bits)
            sym=1
            for n in (12,8,6,4,3,2):
                if cnt and rot_ok(n): sym=n;break
            bb=[min(xs),min(ys),max(xs),max(ys)] if xs else [0,0,0,0]
            rec_.append({"p":p,"f":f,"bits":"".join("%x"%int("".join(map(str,bits[k:k+4])),2) for k in range(0,N*N,4)),
              "ang":round(ang,3),"area":round(area,4),"perim":round(perim,3),"sym":sym,"bb":[round(v,3) for v in bb],"n":len(L)})
    out[ch]=rec_
js="// Generated by glyphs.py from SymbolLang.ttf (snapshot). 3x3 variants (wght p, MORF f) per glyph; bitmaps are %dx%d over [-%s,%s] em.\nexport const GLYPH_N=%d,GLYPH_HALF=%s;\nexport const GLYPHS=%s;\n"%(N,N,HALF,HALF,N,HALF,json.dumps(out,separators=(",",":"),ensure_ascii=False))
open("/w/glyph-data.js","w").write(js); print(len(js))
