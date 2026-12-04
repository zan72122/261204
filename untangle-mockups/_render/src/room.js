import * as THREE from 'three';
import { mat, seg, ST } from './mat.js';
import { TEX, canvasTex } from './tex.js';
import { mesh, rbox, sphere, cyl, tube, outlet, plug, placePlug, cableMat, KINDS, floorLamp, tvSet, fan, aquarium, kotatsu } from './parts.js';
import { V, rng, lookRotY } from './util.js';
export const ROOM={ X:3, Z:2.5, H:2.6, T:0.12, door:[0.55,2.55], doorH:2.1 };
export const R=0.036; // cable radius
// layout of machines & outlets
export const LAYOUT={
  lamp:{pos:V(-2.5,0,-2.0), face:V(0,0,0.6), outlet:{p:V(-3,0.32,-0.95),n:V(1,0,0)}, along:[V(-2.93,R,-1.75),V(-2.93,R,-1.35)]},
  tv:{pos:V(-1.3,0,-2.2), rot:0, outlet:{p:V(0.2,0.32,-2.5),n:V(0,0,1)}, along:[V(-0.7,R,-2.43),V(-0.2,R,-2.43)]},
  aqua:{pos:V(-2.72,0,0.05), rot:Math.PI/2, outlet:{p:V(-3,0.32,1.5),n:V(1,0,0)}, along:[V(-2.93,R,0.42),V(-2.93,R,0.95)]},
  fan:{pos:V(2.45,0,-1.05), face:V(0,0,0.9), outlet:{p:V(3,0.32,0.3),n:V(-1,0,0)}, along:[V(2.93,R,-0.95),V(2.93,R,-0.15)]},
  kotatsu:{pos:V(1.3,0,1.05), rot:0.12, outlet:{p:V(3,0.32,1.75),n:V(-1,0,0)}, along:[V(2.93,R,0.6),V(2.93,R,1.3)]},
};
const mk={lamp:floorLamp,tv:tvSet,fan,aqua:aquarium,kotatsu};
export function addMachines(scene,awakeSet){ const M={};
  for(const k of Object.keys(LAYOUT)){ const L=LAYOUT[k]; const m=mk[k]({awake:awakeSet.has(k)}); m.position.copy(L.pos); m.rotation.y=L.rot!==undefined?L.rot:lookRotY(L.pos,L.face); scene.add(m); m.updateMatrixWorld(true); M[k]={obj:m,exit:m.localToWorld(m.userData.cord.clone()),awake:awakeSet.has(k)}; M[k].exit.y=R; }
  return M; }
export function addOutlets(scene,hint={}){ const O={}; for(const k of Object.keys(LAYOUT)){ const L=LAYOUT[k].outlet; const h=hint[k]||0; const o=outlet(k,{glow:h,lit:h>0.5}); o.position.copy(L.p); o.lookAt(L.p.clone().add(L.n)); scene.add(o); O[k]=o; } return O; }
// fillet polyline into smooth path
export function filletPath(pts,r=0.12){ const path=new THREE.CurvePath(); let prev=pts[0].clone();
  for(let i=1;i<pts.length-1;i++){ const P=pts[i]; const a=P.clone().sub(pts[i-1]); const b=pts[i+1].clone().sub(P); const la=a.length(), lb=b.length(); const rr=Math.min(r,la*0.45,lb*0.45); const p1=P.clone().sub(a.normalize().multiplyScalar(rr)); const p2=P.clone().add(b.normalize().multiplyScalar(rr)); if(p1.distanceTo(prev)>1e-4) path.add(new THREE.LineCurve3(prev.clone(),p1)); path.add(new THREE.QuadraticBezierCurve3(p1,P.clone(),p2)); prev=p2; }
  path.add(new THREE.LineCurve3(prev,pts[pts.length-1].clone())); return path; }
export function connectedCable(scene,k,M,{glow=1.0,col}={}){ const L=LAYOUT[k]; const o=L.outlet; const n=o.n; const tip=o.p.clone().add(n.clone().multiplyScalar(0.03)); const back=tip.clone().add(n.clone().multiplyScalar(0.3));
  const lat=new THREE.Vector3().crossVectors(V(0,1,0),n); const last=L.along[L.along.length-1];
  const under=V(back.x,R,back.z).add(n.clone().multiplyScalar(0.22));
  const pts=[M[k].exit.clone(),...L.along.map(p=>p.clone()),under,back.clone().add(n.clone().multiplyScalar(0.16)).setY(o.p.y),back];
  const path=filletPath(pts,0.16); const g=tube(null,R,{curve:path,rseg:14}); const m=mesh(g,cableMat(col||KINDS[k].col,glow)); scene.add(m);
  const p=plug(k,{glow}); placePlug(p,back,n.clone().negate()); scene.add(p); return {mesh:m,plug:p}; }
export function looseCable(scene,k,pts,{glow=0,plugDir,roll=0,col}={}){ const c=new THREE.CatmullRomCurve3(pts,false,'catmullrom',0.5); const m=mesh(tube(null,R,{curve:c,rseg:14}),cableMat(col||KINDS[k].col,glow)); scene.add(m);
  const end=pts[pts.length-1]; const dir=plugDir||c.getTangentAt(1); const p=plug(k,{glow}); placePlug(p,end,dir,roll); scene.add(p); return {mesh:m,plug:p,curve:c}; }
// tangle loop points around center (avoid inner radius)
export function tanglePts(rand,C,{n=7,R0=0.18,R1=0.62,h=0.26,a0=0,avoid=null,avoidR=0.3,step=[1.7,1.4]}={}){ const pts=[]; let a=a0; for(let i=0;i<n;i++){ a+=step[0]+rand()*step[1]; const rho=R0+(R1-R0)*Math.sqrt(rand()); const t=rho/R1; const y=R+ (h*(1-t*t)+0.02)*Math.pow(rand(),1.4); const p=V(C.x+Math.cos(a)*rho,y,C.z+Math.sin(a)*rho);
  if(avoid){ const d=V(p.x-avoid.x,0,p.z-avoid.z); const L=d.length(); if(L<avoidR){ if(L<1e-3)d.set(0,0,-1); d.setLength(avoidR); p.x=avoid.x+d.x; p.z=avoid.z+d.z; p.y=Math.min(p.y,R+0.08);} }
  pts.push(p); } return pts; }

function wallBox(w,h,d,pos,m){ const b=mesh(new THREE.BoxGeometry(w,h,d),m,pos); return b; }
export function buildRoom(scene,o={}){
  const {X,Z,H,T}=ROOM; const [d0,d1]=ROOM.door; const dH=ROOM.doorH;
  const floorTex=TEX.wood().clone(); floorTex.needsUpdate=true; floorTex.repeat.set(3.2,2.7);
  const floorM=ST.style==='paper'?mat('#e8c296'):ST.style==='clay'?mat('#d9a06a',{bump:3}):mat('#ffffff',{map:floorTex,rough:0.42,clear:0.25,clearRough:0.5});
  const fl=wallBox(2*X+2*T,0.12,2*Z+T+(o.frontWall?T:0.02),V(0,-0.06,-T/2+ (o.frontWall?T/2:0.01)),floorM); fl.castShadow=false; scene.add(fl);
  const wt=TEX.wall().clone(); wt.needsUpdate=true; wt.repeat.set(4,2);
  const wallM=ST.style==='real'?mat('#ffffff',{map:wt,rough:0.92}):mat(ST.style==='clay'?'#f4e3cc':'#f3e8d6');
  const capM=mat('#e9dcc8',{rough:0.9});
  // back wall pieces
  const bz=-Z-T/2;
  scene.add(wallBox(d0+X+T,H,T,V((-X-T+d0)/2,H/2,bz),wallM));
  scene.add(wallBox(X+T-d1,H,T,V((d1+X+T)/2,H/2,bz),wallM));
  scene.add(wallBox(d1-d0,H-dH,T,V((d0+d1)/2,(H+dH)/2,bz),wallM));
  const LH=o.cutLeft??H, RH=o.cutRight??H; scene.add(wallBox(T,LH,2*Z+T,V(-X-T/2,LH/2,-T/2),wallM));
  scene.add(wallBox(T,RH,2*Z+T,V(X+T/2,RH/2,-T/2),wallM));
  if(o.frontWall) scene.add(wallBox(2*X+2*T,H,T,V(0,H/2,Z+T/2),wallM));
  if(!o.ceiling){ const cm=mat('#a99a8a',{rough:0.95}); scene.add(wallBox(2*X+2*T+0.004,0.01,T+0.004,V(0,H+0.005,bz),cm)); scene.add(wallBox(T+0.004,0.01,2*Z+T,V(-X-T/2,LH+0.005,-T/2),cm)); scene.add(wallBox(T+0.004,0.01,2*Z+T,V(X+T/2,RH+0.005,-T/2),cm)); }
  if(!o.ceiling){ const sc=new THREE.Mesh(new THREE.BoxGeometry(2*X+2*T,0.05,2*Z+2*T),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false})); sc.position.set(0,H+0.03,0); sc.castShadow=true; sc.receiveShadow=false; sc.userData.noDepth=true; scene.add(sc); }
  if(o.ceiling){ const c=wallBox(2*X+2*T,0.1,2*Z+2*T,V(0,H+0.05,0),mat('#fbf7f0',{rough:0.95})); scene.add(c); }
  // skirting
  const sk=mat('#c9a27a',{rough:0.5}); const sh=0.09, st=0.018;
  scene.add(wallBox(d0+X,sh,st,V((-X+d0)/2,sh/2,-Z+st/2),sk)); scene.add(wallBox(X-d1,sh,st,V((d1+X)/2,sh/2,-Z+st/2),sk));
  scene.add(wallBox(st,sh,2*Z,V(-X+st/2,sh/2,0),sk)); scene.add(wallBox(st,sh,2*Z,V(X-st/2,sh/2,0),sk));
  // door / window frame
  const fr=mat('#fbfaf6',{rough:0.4,clear:0.3});
  scene.add(wallBox(0.08,dH+0.06,T+0.04,V(d0-0.04,dH/2,bz),fr)); scene.add(wallBox(0.08,dH+0.06,T+0.04,V(d1+0.04,dH/2,bz),fr)); scene.add(wallBox(d1-d0+0.16,0.08,T+0.04,V((d0+d1)/2,dH+0.04,bz),fr)); scene.add(wallBox(d1-d0+0.16,0.03,T+0.1,V((d0+d1)/2,0.015,bz),fr));
  const pw=(d1-d0)/2+0.04; if(o.noDoorPanels) return decor(scene,o); const glassM=mat('#dff4ff',{transparent:true,opacity:0.1,rough:0.02,clear:1,env:1.5,depthWrite:false});
  const panel=(x,z)=>{ const g=new THREE.Group(); g.position.set(x,dH/2,z); const t=0.045; for(const [w,h,px,py] of [[pw,t,0,dH/2-t/2],[pw,t,0,-dH/2+t/2],[t,dH,-pw/2+t/2,0],[t,dH,pw/2-t/2,0]]) g.add(mesh(new THREE.BoxGeometry(w,h,0.04),fr,V(px,py,0))); const gl=mesh(new THREE.PlaneGeometry(pw-2*t,dH-2*t),glassM,V(0,0,0),{cast:false}); g.add(gl); scene.add(g); return g; };
  if(o.doorWide){} else if(o.doorOpen){ panel(d1-pw/2,bz+0.025); panel(d1-pw/2-0.02,bz-0.025); } else { panel(d0+pw/2,bz+0.025); panel(d1-pw/2,bz-0.025); }
  // curtains
  const curtCol=o.curtainCol||'#f2d9a6';
  const curtain=(x0,x1,folds,sway=0)=>{ const w=x1-x0, ch=2.22; const pg=new THREE.PlaneGeometry(w,ch,seg(Math.max(24,Math.round(w*70)),6),seg(10,3)); const p=pg.attributes.position; for(let i=0;i<p.count;i++){ const x=p.getX(i), y=p.getY(i); const t=(y+ch/2)/ch; const amp=0.035+0.02*(1-t); p.setZ(i,Math.sin((x/w+0.5)*Math.PI*2*folds)*amp + sway*(1-t)*(1-t)); } pg.computeVertexNormals();
    const cm=mat(curtCol,{side:THREE.DoubleSide,rough:0.95,map:ST.style==='real'?TEX.fabric():null,emissive:o.curtainGlow?o.curtainGlow:'#000',ei:o.curtainGlowI??0.6,sheen:0.4}); const c=mesh(pg,cm,V((x0+x1)/2,0.06+ch/2,-Z+0.16)); scene.add(c); return c; };
  if(o.curtains==='open'){ curtain(d0-0.3,d0+0.1,4); curtain(d1-0.1,d1+0.3,4); } else if(o.curtains!=='none'){ const g=o.gap??0.07, mid=o.gapX??1.22; curtain(d0-0.25,mid-g/2,9); curtain(mid+g/2,d1+0.25,9); }
  scene.add(mesh(cyl(0.015,0.015,d1-d0+0.8,12),mat('#c9a46a',{rough:0.4,metal:0.5}),V((d0+d1)/2,2.34,-Z+0.16),{rot:[0,0,Math.PI/2]}));
  // rug
  const rugM=ST.style==='real'?mat('#ffffff',{map:TEX.rug(),rough:1,sheen:1}):mat('#f0d9bf',{map:ST.style==='clay'?null:undefined});
  const rug=mesh(new THREE.CylinderGeometry(1.35,1.35,0.012,seg(96,10)),ST.style==='real'?[mat('#e8d9c2',{rough:1}),rugM,rugM]:rugM,V(-0.25,0.006,0.5),{cast:false}); rug.scale.z=0.82; scene.add(rug);
  if(ST.style!=='real'){ for(const [r,c] of [[1.1,'#e7b9a3'],[0.8,'#b9cfa9'],[0.5,'#f1cf86']]){ const ring=mesh(new THREE.RingGeometry(r-0.08,r,seg(96,10)),mat(c),V(-0.25,0.0125,0.5),{cast:false,rot:[-Math.PI/2,0,0]}); ring.scale.y=0.82; scene.add(ring);} }
  decor(scene,o);
}
function doodle(kind){ return canvasTex(512,640,(g,w,h)=>{ g.fillStyle='#fffdf6'; g.fillRect(0,0,w,h); g.lineCap='round'; g.lineJoin='round';
  if(kind===0){ g.fillStyle='#ffd23f'; g.beginPath(); g.arc(380,130,60,0,6.28); g.fill(); g.strokeStyle='#ffb23f'; g.lineWidth=10; for(let i=0;i<8;i++){ const a=i*0.785; g.beginPath(); g.moveTo(380+Math.cos(a)*75,130+Math.sin(a)*75); g.lineTo(380+Math.cos(a)*105,130+Math.sin(a)*105); g.stroke(); }
    g.fillStyle='#f4a557'; g.beginPath(); g.ellipse(220,430,110,85,0,0,6.28); g.fill(); g.beginPath(); g.arc(200,300,70,0,6.28); g.fill(); g.beginPath(); g.moveTo(140,270); g.lineTo(150,200); g.lineTo(190,245); g.fill(); g.beginPath(); g.moveTo(255,265); g.lineTo(265,195); g.lineTo(225,240); g.fill();
    g.fillStyle='#2b211e'; g.beginPath(); g.arc(178,300,9,0,6.28); g.arc(225,300,9,0,6.28); g.fill(); g.strokeStyle='#f4a557'; g.lineWidth=18; g.beginPath(); g.moveTo(320,450); g.quadraticCurveTo(400,420,380,340); g.stroke(); g.fillStyle='#7ccf6a'; g.fillRect(0,560,w,80); }
  else { g.fillStyle='#8fd0ff'; g.fillRect(0,0,w,330); g.fillStyle='#ff7aa0'; g.beginPath(); g.moveTo(256,120); g.lineTo(420,280); g.lineTo(92,280); g.fill(); g.fillStyle='#ffe2a8'; g.fillRect(130,280,252,220); g.fillStyle='#8fd0ff'; g.fillRect(170,330,70,70); g.fillStyle='#b07a48'; g.fillRect(280,380,60,120); g.fillStyle='#7ccf6a'; g.fillRect(0,500,w,140); for(let i=0;i<5;i++){ g.fillStyle=['#ff7aa0','#ffd23f','#9b6bff','#ff8a3d','#3da5ff'][i]; g.beginPath(); g.arc(60+i*95,560,22,0,6.28); g.fill(); } }
}); }
function decor(scene,o){ const r=rng(77);
  // picture frames on back wall
  for(const [x,y,k] of [[-1.75,1.75,0],[-0.85,1.82,1]]){ const f=new THREE.Group(); f.position.set(x,y,-ROOM.Z+0.02); f.add(mesh(rbox(0.46,0.56,0.035,0.012),mat('#d8a676',{rough:0.5}))); f.add(mesh(new THREE.PlaneGeometry(0.38,0.48),mat('#ffffff',{map:doodle(k),keepMap:true,rough:0.9}),V(0,0,0.019),{cast:false})); f.rotation.z=(r()-0.5)*0.05; scene.add(f); }
  // low shelf on left wall front with colored books and a toy ball
  const sh=new THREE.Group(); sh.position.set(-2.45,0,2.2); sh.rotation.y=0.25; if(!o.noShelf) scene.add(sh);
  const wood=mat('#d9b48a',{rough:0.55}); const back=mat('#b88d64',{rough:0.6});
  sh.add(mesh(rbox(0.9,0.04,0.34,0.01),wood,V(0,0.02,0))); sh.add(mesh(rbox(0.9,0.04,0.34,0.01),wood,V(0,0.6,0))); sh.add(mesh(rbox(0.9,0.03,0.32,0.01),wood,V(0,0.31,0)));
  for(const sx of [-1,1]) sh.add(mesh(rbox(0.04,0.62,0.34,0.01),wood,V(sx*0.43,0.31,0))); sh.add(mesh(new THREE.BoxGeometry(0.86,0.6,0.02),back,V(0,0.31,-0.16)));
  const bc=['#ff8a8a','#8ac6ff','#ffd36b','#9be29b','#c9a2ff','#ffb27a']; for(const [y0,n0] of [[0.04,7],[0.325,6]]){ let bx=-0.38; for(let i=0;i<n0;i++){ const w=0.05+r()*0.04, h=0.17+r()*0.08; sh.add(mesh(rbox(w,h,0.22,0.008),mat(bc[(i+n0)%6],{rough:0.7}),V(bx+w/2,y0+h/2,0.0),{rot:[0,0,i===n0-1?-0.3:0]})); bx+=w+0.008; } }
  sh.add(mesh(sphere(0.1),mat('#ff6f91',{rough:0.5}),V(0.25,0.72,0.02))); sh.add(mesh(rbox(0.12,0.12,0.12,0.02),mat('#ffd36b',{rough:0.5}),V(-0.22,0.68,0.0),{rot:[0,0.4,0]}));
  // potted plant front-right corner (monstera-like)
  const pl=new THREE.Group(); pl.position.set(2.6,0,2.15); scene.add(pl); pl.add(mesh(cyl(0.21,0.16,0.38,32),mat('#e98f6a',{rough:0.7}),V(0,0.19,0))); pl.add(mesh(cyl(0.19,0.19,0.02,32),mat('#6b4a33',{rough:1}),V(0,0.37,0)));
  const lm=mat('#3f9a4c',{rough:0.55,side:THREE.DoubleSide,clear:0.3}); const sm=mat('#4c8a3f',{rough:0.6});
  for(let i=0;i<10;i++){ const a=i*2.39996, el=0.35+r()*0.55, out=0.18+r()*0.3; const tip=V(Math.cos(a)*out,0.38+el,Math.sin(a)*out); pl.add(mesh(tube([V(0,0.36,0),V(tip.x*0.3,0.38+el*0.7,tip.z*0.3),tip],0.009,{rseg:6}),sm));
    const ls=new THREE.Shape(); ls.moveTo(0,0); ls.bezierCurveTo(0.2,0.02,0.24,0.3,0.0,0.42); ls.bezierCurveTo(-0.24,0.3,-0.2,0.02,0,0); const lg=new THREE.ShapeGeometry(ls,12); const pp=lg.attributes.position; for(let k=0;k<pp.count;k++){ const x=pp.getX(k), y=pp.getY(k); pp.setZ(k,-Math.abs(x)*0.35+y*y*0.25); } lg.computeVertexNormals(); const sc=0.7+r()*0.5; const lf=mesh(lg,lm,tip); lf.scale.setScalar(sc); lf.rotation.set(0,0,0); lf.lookAt(tip.clone().add(V(Math.cos(a),0.2,Math.sin(a)))); lf.rotateX(-1.1+r()*0.4); pl.add(lf); }
}
