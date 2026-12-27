// SymboLang geometry. Source of truth for the new pieces (round 5). Pure JS, no deps.
// Every piece is fn(p,f) with p (Phase) and f (Form) in 0..1, returning an array of polygons ([[x,y],...]).
// Fill with fill-rule=nonzero. Local box about -100..100 (patterns about -200..200 x -130..130).
// Phase 0..1 maps to font axis 100..900, Form likewise.
const T=Math.PI*2,D=Math.PI/180,L=(a,b,t)=>a+(b-a)*t,C=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const hexP=(cx,cy,r,rot=0)=>[0,1,2,3,4,5].map(i=>{const a=rot+i*Math.PI/3;return [cx+r*Math.cos(a),cy+r*Math.sin(a)];});
const rev=p=>p.slice().reverse();
const hexR=th=>{const ph=((((th/D)%60)+60)%60-30)*D;return Math.cos(30*D)/Math.cos(ph);};
const rnd=(cx,cy,R,f,rot=0,n=24)=>Array.from({length:n},(_,i)=>{const a=i*T/n;const r=R*L(hexR(a),1,f);return [cx+r*Math.cos(a+rot),cy+r*Math.sin(a+rot)];});
const rring=(cx,cy,ro,ri,f,rot=0)=>[rnd(cx,cy,ro,f,rot),rev(rnd(cx,cy,ri,f,rot))];
const ell=(cx,cy,rx,ry,n=12)=>Array.from({length:n},(_,i)=>{const a=i*T/n;return [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];});
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const rh=(w,h)=>[[0,-h],[w,0],[0,h],[-w,0]];
const tri=(w,h)=>[[0,-h],[w,h],[-w,h]];
const xf=(polys,o)=>{const{x=0,y=0,r=0,s=1,fx=1,fy=1}=o;const c=Math.cos(r),n=Math.sin(r),flip=fx*fy<0;return polys.map(p=>{const q=p.map(([px,py])=>{const ax=fx*s*px,ay=fy*s*py;return [x+ax*c-ay*n,y+ax*n+ay*c];});return flip?rev(q):q;});};
const toD=ps=>ps.map(p=>'M'+p.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L')+'Z').join('');
const band=(pts,w)=>{const n=pts.length,Lf=[],Rt=[];for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)];let dx=b[0]-a[0],dy=b[1]-a[1];const m=Math.hypot(dx,dy)||1;dx/=m;dy/=m;const h=(typeof w==='function'?w(i,n):w)/2;Lf.push([pts[i][0]-dy*h,pts[i][1]+dx*h]);Rt.push([pts[i][0]+dy*h,pts[i][1]-dx*h]);}return Lf.concat(Rt.reverse());};
const hash=(i,j)=>{const s=Math.sin(i*127.1+j*311.7)*43758.5453;return s-Math.floor(s);};
const sag=(x,i)=>0;
const elbow=(p,f)=>{const t=18,S=70,R=L(0,52,p),Ri=Math.max(0,R-t),cut=f*t*1.6,pts=[[S-cut,-70]];for(let k=0;k<=8;k++){const a=-Math.PI/2-k*(Math.PI/2)/8;pts.push([-70+R+R*Math.cos(a),-70+R+R*Math.sin(a)]);}pts.push([-70,S-cut],[-70+t,S]);for(let k=0;k<=8;k++){const a=-Math.PI+k*(Math.PI/2)/8;pts.push([-70+t+Ri+Ri*Math.cos(a),-70+t+Ri+Ri*Math.sin(a)]);}pts.push([S,-70+t]);return [pts];};
const notch=(p,f,inner)=>{const r=48,V=hexP(0,0,r,0),d=L(0,24,p),w=L(0.15,0.48,f),pts=[];V.forEach((v,i)=>{const a=V[(i+5)%6],b=V[(i+1)%6];pts.push([L(v[0],a[0],w),L(v[1],a[1],w)],[v[0]*(1-d/r),v[1]*(1-d/r)],[L(v[0],b[0],w),L(v[1],b[1],w)]);});return [pts,rev(hexP(0,0,30,0))];};
const bud=(p,f)=>{const h=L(14,80,p),top=62-h,sp=L(18,72,f)*D,out=[];out.push([[-3,62],[3,62],[2,top],[-2,top]]);out.push(...xf([tri(7,12)],{x:-7,y:68,r:-0.5}),...xf([tri(7,12)],{x:7,y:68,r:0.5}));const g1=C(p*1.5-0.2),g2=C(p*1.5-0.5),g3=C(p*1.5);out.push(...xf([rh(10,18)],{x:0,y:top-8*g3,s:g3}));out.push(...xf([rh(8,22)],{x:0,y:top+h*0.45,r:-sp,s:g1}).map(q=>q),...xf([rh(8,22)],{x:0,y:top+h*0.45,r:sp,s:g1}));out.push(...xf([tri(9,18)],{x:0,y:top+h*0.8,r:-(sp+0.5),s:g2}),...xf([tri(9,18)],{x:0,y:top+h*0.8,r:sp+0.5,s:g2}));return xf(out,{s:1.5,y:-22});};
const petals=(p,f)=>{const n=8,Lp=L(30,72,p),w=Lp*0.2,out=[];const pet=[];for(let k=0;k<=8;k++){const x=k/8,tent=1-Math.abs(2*x-1),sn=Math.sin(Math.PI*x);pet.push([10+Lp*x,-w*L(tent,sn,f)]);}for(let k=7;k>=1;k--){const x=k/8,tent=1-Math.abs(2*x-1),sn=Math.sin(Math.PI*x);pet.push([10+Lp*x,w*L(tent,sn,f)]);}for(let i=0;i<n;i++)out.push(...xf([pet],{r:i*T/n}));return out;};
const rings=(p,f)=>{const out=[];for(let i=0;i<3;i++){const r=18+i*L(12,28,p);out.push(...rring(0,0,r+5,r,f));}return out;};
const wavePts=(A,f,x0,x1,n,ph)=>Array.from({length:n},(_,i)=>{const x=L(x0,x1,i/(n-1)),u=(x*0.045)+ph,sn=Math.sin(u),tr=(2/Math.PI)*Math.asin(sn);return [x,A*L(tr,sn,f)];});
const wave=(p,f)=>{const A=L(4,32,p);return [band(wavePts(A,f,-80,80,33,0),8),band(wavePts(A,f,-80,80,33,Math.PI),8)];};
const flake=(p,f)=>{const out=[],R=80,r1=R/2.732,r2=r1/2.732,cs=(cx,cy,r)=>[[cx,cy]].concat([0,1,2,3,4,5].map(k=>{const a=(k*60+30)*D;return [cx+Math.sqrt(3)*r*Math.cos(a),cy+Math.sqrt(3)*r*Math.sin(a)];}));cs(0,0,r1).forEach(([x,y])=>{out.push(...rring(x,y,r1,r1-3,f));cs(x,y,r2).forEach(([u,v])=>out.push(rnd(u,v,r2*p*0.98,f)));});return out;};
// patterns
const tessera=(p,f)=>{const r0=20,dx=Math.sqrt(3)*r0,dy=1.5*r0,out=[];for(let j=0;j<7;j++)for(let i=0;i<10;i++){const x=(i+(j%2)*0.5-4.5)*dx+dx*0.25,y=(j-3)*dy,r=r0*L(0.55,0.95,f),w=(Math.sin(i*1.3+j*0.9)+1)/2;if(w<p)out.push(hexP(x,y,r,Math.PI/6));else out.push(...[hexP(x,y,r,Math.PI/6),rev(hexP(x,y,r-3,Math.PI/6))]);}return out;};
const triangles=(p,f)=>{const a=40,h=a*Math.sqrt(3)/2,out=[];for(let j=0;j<6;j++)for(let i=0;i<11;i++){const up=(i+j)%2===0,cx=(i-5)*a/2,cy=(j-2.5)*h+(up?h*0.1:-h*0.1)*0,g=L(0.55,0.95,f);const base=up?[[0,-h*2/3],[a/2,h/3],[-a/2,h/3]]:[[0,h*2/3],[-a/2,-h/3],[a/2,-h/3]];const t=base.map(([x,y])=>[cx+x*g,cy+y*g+(up?0:0)]);const w=(Math.sin(i*1.7+j*2.3)+1)/2;if(w<p)out.push(t);else out.push(t,rev(base.map(([x,y])=>[cx+x*g*0.6,cy+y*g*0.6])));}return out;};
const cubes=(p,f)=>{const r=24,dx=Math.sqrt(3)*r,dy=1.5*r,out=[],g=L(0.72,0.98,f);for(let j=-1;j<8;j++)for(let i=-1;i<11;i++){const cx=(i+(j%2)*0.5-4.5)*dx+dx*0.25,cy=(j-3)*dy,v=k=>{const a=(-90+60*k)*D;return [cx+r*Math.cos(a),cy+r*Math.sin(a)];};const faces=[[[cx,cy],v(5),v(0),v(1)],[[cx,cy],v(5),v(4),v(3)],[[cx,cy],v(1),v(2),v(3)]];faces.forEach((F,k)=>{const th=[0.25,0.5,0.75][k];if(p<th*0.9&&hash(i,j+k)>p*2)return;const ct=[F.reduce((s,q)=>s+q[0],0)/4,F.reduce((s,q)=>s+q[1],0)/4];out.push(F.map(q=>[ct[0]+(q[0]-ct[0])*g,ct[1]+(q[1]-ct[1])*g]));});}return out;};
const scales=(p,f)=>{const R=34,out=[];for(let j=0;j<8;j++)for(let i=0;i<9;i++){const cx=(i-4+(j%2)*0.5)*R*1.6,cy=(j-4)*R*0.55+R*0.4;for(let k=0;k<3;k++){const rr=R*(1-k*0.28),wd=4*C(p*3.2-k+0.2);const o=[],n=[];for(let q=0;q<=12;q++){const a=(180+15*q)*D,s=L(hexR(a),1,f);o.push([cx+rr*s*Math.cos(a),cy+rr*s*Math.sin(a)]);n.push([cx+(rr-wd)*s*Math.cos(a),cy+(rr-wd)*s*Math.sin(a)]);}out.push(o.concat(n.reverse()));}}return out;};
const waves=(p,f)=>{const A=L(3,14,p),out=[];for(let k=-3;k<=3;k++){const pts=wavePts(A,f,-200,200,41,k*0.8).map(([x,y])=>[x,y+k*34]);out.push(band(pts,6));}return out;};

const polyR=(n,th)=>{const q=T/n,ph=((((th%q)+q)%q)-Math.PI/n);return Math.cos(Math.PI/n)/Math.cos(ph);};
const rn=(cx,cy,R,n,f,rot=0,N=36)=>Array.from({length:N},(_,i)=>{const a=i*T/N,r=R*L(polyR(n,a),1,f);return [cx+r*Math.cos(a+rot),cy+r*Math.sin(a+rot)];});
const env=u=>Math.pow(Math.sin(Math.PI*u),0.8);
const seal=(p,f)=>{const lit=Math.round(p*12),out=[];for(let i=0;i<12;i++){const a=i*T/12-Math.PI/2,step=i<lit?1:0.4,d=(((lit-1-i)%12)+12)%12,grad=lit>0?L(1,0.3,C(d/11)):0.3,s=L(step,grad,f);out.push(ell(58*Math.cos(a),58*Math.sin(a),12*s+1,12*s+1,20));}return out;};
const chain=(p,f)=>{const pitch=L(72,22,p),out=[];for(let i=0;i<4;i++){const cx=(i-1.5)*pitch;out.push(rn(cx,0,26,6,f,0),rev(rn(cx,0,26-7/Math.cos(Math.PI/6),6,f,0)));}return out;};
const stitch=(p,f)=>{const out=[],t=7;for(let k=0;k<5;k++){const g=(k===0||k===4)?1:C(p*3-(k-1));out.push(rect(-85,(k-2)*16-t*g/2,170,t*g));}const pts=Array.from({length:17},(_,i)=>{const u=i/16;return [14*f*Math.sin(T*u),-32+64*u];});out.push(band(pts,t));return out;};
const pocket=(p,f)=>{const t=8,d=L(22,50,p),Ro=f*30,Ri=Math.max(0,Ro-t),pts=[[0,-d]];const arc=(cx,cy,R,a0,a1)=>{for(let k=0;k<=6;k++){const a=(a0+(a1-a0)*k/6)*D;pts.push([cx+R*Math.cos(a),cy+R*Math.sin(a)]);}};arc(Ro,d-Ro,Ro,180,90);arc(100-Ro,d-Ro,Ro,90,0);pts.push([100,-d],[100-t,-d]);arc(100-t-Ri,d-t-Ri,Ri,0,90);arc(t+Ri,d-t-Ri,Ri,90,180);pts.push([t,-d]);return xf([pts],{x:-75,s:1.5});};
const drift=(p,f)=>{const home=[[-60,-36],[-30,-18],[0,0],[30,18],[60,36]],off=[[8,-30],[-14,26],[22,-18],[-26,-10],[10,30]],N=[3,4,5,6,8],R=[6,8,10,12,14];return home.map(([x,y],i)=>rn(x+off[i][0]*(1-p)*1.3,y+off[i][1]*(1-p)*1.3,R[i],N[i],f,(1-p)*(i+1)*0.6,24));};

const tether=(p,f)=>{const n=40,out=[],wf=L(1.6,0.4,f);for(let s=0;s<3;s++){const pts=[];for(let i=0;i<=n;i++){const u=i/n,x=-85+170*u,sg=(1-p)*16*Math.sin(Math.PI*u),amp=11*(0.8+0.4*Math.sin(u*7+s*2)),y=sg+amp*Math.sin(T*1.5*u+s*T/3);pts.push([x,y]);}out.push(band(pts,(i,nn)=>(1.2+7.5*env(i/(nn-1))*(0.85+0.15*Math.sin(i*0.7+s)))*wf));}return out;};
const budA=(p,f)=>{const out=[],spread=L(30,230,f)*D;for(let i=0;i<5;i++){const k=i-2,ang=k*spread/4,g=C(p*2.6-Math.abs(k)*0.6),len=L(30,78,p)-Math.abs(k)*8,w=len*0.2;out.push(...xf([[[0,0],[w,-len*0.4],[0,-len],[-w,-len*0.4]]],{r:ang,s:g,y:40}));}return out;};
const budB=(p,f)=>{const out=[],curl=L(0.1,1,f);for(let i=0;i<5;i++){const k=i-2,side=Math.sign(k),ang=k*18*D,g=C(p*2.6-Math.abs(k)*0.6),len=(L(30,80,p)-Math.abs(k)*8)*g,pts=[];for(let t=0;t<=10;t++){const u=t/10,lx=side*curl*len*0.55*u*u,ly=-len*u;pts.push([lx*Math.cos(ang)-ly*Math.sin(ang),lx*Math.sin(ang)+ly*Math.cos(ang)+40]);}out.push(band(pts,(ii,n)=>Math.max(0.5,10*Math.pow(Math.sin(Math.PI*(ii/(n-1)*0.9+0.05)),0.7)*g)));}return out;};
const kaleido=(p,f)=>{const n=8,Lp=62,w=Lp*0.2,out=[];for(let i=0;i<n;i++){const ph=p*Math.PI+i*Math.PI/n,wf=Math.max(0.08,Math.abs(Math.cos(ph))),pet=[];for(let k=0;k<=8;k++){const x=k/8;pet.push([10+Lp*x,-w*wf*L(1-Math.abs(2*x-1),Math.sin(Math.PI*x),f)]);}for(let k=7;k>=1;k--){const x=k/8;pet.push([10+Lp*x,w*wf*L(1-Math.abs(2*x-1),Math.sin(Math.PI*x),f)]);}out.push(...xf([pet],{r:i*T/n}));}return out;};

const fold=(p,f)=>{const out=[];[[6,70,0],[6,48,60*D*p],[6,34,120*D*p]].forEach(([n,R,rot])=>{const Ri=R-7/Math.cos(Math.PI/n);out.push(rn(0,0,R,n,f,rot),rev(rn(0,0,Ri,n,f,rot)));});return out;};
const chainR=(p,f)=>{const pitch=L(72,22,p),out=[];for(let i=0;i<4;i++){const cx=(i-1.5)*pitch,rot=i*f*60*D;out.push(rn(cx,0,26,6,0,rot),rev(rn(cx,0,26-7/Math.cos(Math.PI/6),6,0,rot)));}return out;};
const keyway=(p,f)=>{const h=L(10,70,p),Z=L(0,28,f),W=L(20,10,f);const a=[[0,-h],[50+Z-W/2,-h],[50+Z-W/2,0],[50-Z-W/2,0],[50-Z-W/2,h],[0,h]],b=[[100,h],[50-Z+W/2,h],[50-Z+W/2,0],[50+Z+W/2,0],[50+Z+W/2,-h],[100,-h]];return xf([a,b],{x:-75,s:1.5});};
const truchet=(p,f)=>{const s=40,r=s/2,cols=11,rows=7,w=7,out=[],PR=[[[0,3],[2,1]],[[0,1],[2,3]]],typ=(i,j)=>hash(i+3,j+7)>0.5?1:0,dir=[[0,-1],[1,0],[0,1],[-1,0]],mid=[[r,0],[s,r],[r,s],[0,r]],corner={'03':[0,0],'30':[0,0],'01':[1,0],'10':[1,0],'21':[1,1],'12':[1,1],'23':[0,1],'32':[0,1]};
const arcDraw=(i,j,e,ex)=>{const x0=(i-cols/2)*s,y0=(j-rows/2)*s,c=corner[''+e+ex],cx=x0+c[0]*s,cy=y0+c[1]*s,m1=[x0+mid[e][0],y0+mid[e][1]],m2=[x0+mid[ex][0],y0+mid[ex][1]],a0=Math.atan2(m1[1]-cy,m1[0]-cx);let dl=Math.atan2(m2[1]-cy,m2[0]-cx)-a0;dl=Math.atan2(Math.sin(dl),Math.cos(dl));const pts=[];for(let q=0;q<=6;q++){const u=q/6,a=a0+dl*u,ar=[cx+r*Math.cos(a),cy+r*Math.sin(a)],ch=[L(m1[0],m2[0],u),L(m1[1],m2[1],u)];pts.push([L(ch[0],ar[0],f),L(ch[1],ar[1],f)]);}out.push(band(pts,w));};
const seen=new Set();let cid=0;
for(let j0=0;j0<rows;j0++)for(let i0=0;i0<cols;i0++)for(let a0=0;a0<2;a0++){if(seen.has(i0+','+j0+','+a0))continue;let i=i0,j=j0,aa=a0,e=PR[typ(i,j)][aa][0],ex=PR[typ(i,j)][aa][1];const seq=[];
for(;;){seen.add(i+','+j+','+aa);seq.push([i,j,e,ex]);const ni=i+dir[ex][0],nj=j+dir[ex][1];if(ni<0||nj<0||ni>=cols||nj>=rows)break;const en=(ex+2)%4,t=typ(ni,nj),a2=PR[t][0].includes(en)?0:1;if(seen.has(ni+','+nj+','+a2))break;i=ni;j=nj;aa=a2;e=en;ex=PR[t][a2][0]===en?PR[t][a2][1]:PR[t][a2][0];}
let q=0;while(q<seq.length){const len=3+Math.floor(hash(cid,9)*4),id=cid++;if(hash(id,5)<p*1.02)seq.slice(q,q+len).forEach(([ci,cj,ce,cx2])=>arcDraw(ci,cj,ce,cx2));q+=len;}}
return out;};
const currents=(p,f)=>{const out=[],sp=L(14,36,f);for(let k=-3;k<=3;k++){const pts=Array.from({length:41},(_,i)=>{const x=L(-200,200,i/40);return [x,k*sp+12*Math.sin(x*0.045+k*p*Math.PI*0.9)];});out.push(band(pts,5));}return out;};

export { toD, xf, band, rn, hexP, rev, ell };
export const pieces = { tether, elbow, seal, notch, budA, budB, fold, chain, chainR, petals, kaleido, rings, flake, drift, tessera, cubes, scales, truchet, waves, currents };
