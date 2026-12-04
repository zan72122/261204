import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, seg, ST } from './mat.js';
import { TEX, tvScreen } from './tex.js';
import { shape2D, extrude, ringShape } from './shapes.js';
import { V, rng } from './util.js';

export function mesh(geo,m,pos,o={}){ const x=new THREE.Mesh(geo,m); if(pos)x.position.copy(pos); x.castShadow=o.cast??true; x.receiveShadow=o.recv??true; if(o.rot)x.rotation.set(...o.rot); if(o.scale)x.scale.set(...o.scale); return x; }
export const rbox=(w,h,d,r,s=4)=>new RoundedBoxGeometry(w,h,d,Math.max(1,ST.style==='paper'?1:s),Math.min(r,Math.min(w,h,d)/2-1e-4));
export const sphere=(r,ws=32,hs=24)=>new THREE.SphereGeometry(r,seg(ws,5),seg(hs,4));
export const cyl=(rt,rb,h,s=32)=>new THREE.CylinderGeometry(rt,rb,h,seg(s,5));
export function tube(points,r,{tseg,rseg=14,closed=false,curve,taper}={}){ const c=curve||new THREE.CatmullRomCurve3(points,closed,'catmullrom',0.5); const L=c.getLength(); const ts=tseg||Math.max(8,Math.ceil(L*(ST.style==='paper'?18:90))); const g=new THREE.TubeGeometry(c,ts,r,seg(rseg,4),closed);
  if(taper){ const p=g.attributes.position; const rs=seg(rseg,4); const v=new THREE.Vector3(); for(let i=0;i<=ts;i++){ const ctr=c.getPointAt(i/ts); const k=taper(i/ts); for(let j=0;j<=rs;j++){ const idx=i*(rs+1)+j; v.fromBufferAttribute(p,idx).sub(ctr).multiplyScalar(k).add(ctr); p.setXYZ(idx,v.x,v.y,v.z);} } g.computeVertexNormals(); }
  g.userData.curve=c; return g; }
// capsule between two points
export function limb(a,b,r,m){ const d=b.clone().sub(a); const L=d.length(); const g=new THREE.CapsuleGeometry(r,Math.max(0.0001,L),seg(8,2),seg(16,5)); const x=mesh(g,m,a.clone().add(b).multiplyScalar(0.5)); x.quaternion.setFromUnitVectors(V(0,1,0),d.normalize()); return x; }

// ---------- faces ----------
export const EYE='#2b211e';
export function face({awake=false,s=0.08,gap=1,mouth=true,blush=true,happy=false,eyeCol=EYE,sleepCol}={}){
  const g=new THREE.Group(); const mE=mat(eyeCol,{rough:0.25,clear:1}); const ex=s*0.95*gap;
  if(!awake){ const mS=mat(sleepCol||eyeCol,{rough:0.5}); for(const sx of [-1,1]){ const pts=[]; for(let i=0;i<=16;i++){ const a=Math.PI*(1.12+0.76*i/16); pts.push(V(ex*sx+Math.cos(a)*s*0.42, Math.sin(a)*s*0.42+s*0.22, 0)); } g.add(mesh(tube(pts,s*0.075,{tseg:24,rseg:10}),mS,null,{cast:false})); } }
  else if(happy){ for(const sx of [-1,1]){ const pts=[]; for(let i=0;i<=16;i++){ const a=Math.PI*(0.12+0.76*i/16); pts.push(V(ex*sx+Math.cos(a)*s*0.4, Math.sin(a)*s*0.4-s*0.2, 0)); } g.add(mesh(tube(pts,s*0.085,{tseg:24,rseg:10}),mE,null,{cast:false})); } }
  else { const mW=mat('#ffffff',{emissive:'#ffffff',ei:0.6,rough:0.2}); for(const sx of [-1,1]){ const e=mesh(sphere(s*0.4,24,18),mE,V(ex*sx,0,0),{cast:false}); e.scale.set(1,1.25,0.45); g.add(e); const h=mesh(sphere(s*0.13,12,10),mW,V(ex*sx-s*0.13,s*0.2,s*0.17),{cast:false}); g.add(h); const h2=mesh(sphere(s*0.06,10,8),mW,V(ex*sx+s*0.12,-s*0.17,s*0.15),{cast:false}); g.add(h2);} }
  if(mouth){ const pts=[]; const w=awake?0.32:0.2; for(let i=0;i<=12;i++){ const a=Math.PI*(1.2+0.6*i/12); pts.push(V(Math.cos(a)*s*w*1.6, Math.sin(a)*s*w*1.6-s*0.55+s*w*1.3, 0)); } g.add(mesh(tube(pts,s*0.06,{tseg:16,rseg:8}),mE,null,{cast:false})); }
  if(blush){ const mB=mat('#ff8fa6',{transparent:true,opacity:awake?0.75:0.45,rough:0.8,depthWrite:false}); for(const sx of [-1,1]){ const b=mesh(sphere(s*0.3,16,10),mB,V(sx*ex*1.75,-s*0.5,0),{cast:false}); b.scale.set(1.2,0.6,0.25); g.add(b);} }
  return g;
}
export function place(obj,pos,normal){ obj.position.copy(pos); obj.lookAt(pos.clone().add(normal)); return obj; }

// ---------- plug & outlet ----------
export const KINDS={ lamp:{shape:'star',col:'#ffc83d'}, tv:{shape:'square',col:'#9b6bff'}, fan:{shape:'triangle',col:'#4fd06a'}, aqua:{shape:'circle',col:'#3da5ff'}, kotatsu:{shape:'heart',col:'#ff5c8a'}, tree:{shape:'star',col:'#ffd54a'} };
export function cableMat(col,glow=0,o={}){ return mat(col,{rough:0.38,clear:0.5,clearRough:0.25,emissive:glow?col:'#000',ei:glow,sheen:0.2,map:o.map||null,keepMap:!!o.map}); }
// plug group: +z is the peg direction, back (cable) at z=-0.19
export function plug(kind,{glow=0,scale=1,map}={}){ const K=KINDS[kind]; const g=new THREE.Group(); const m=cableMat(K.col,glow*0.6,{map}); const light=new THREE.Color(K.col).lerp(new THREE.Color('#fff'),0.35);
  const body=mesh(rbox(0.15,0.13,0.17,0.045),m,V(0,0,-0.02)); g.add(body);
  g.add(mesh(cyl(0.035,0.055,0.08,24),m,V(0,0,-0.14),{rot:[Math.PI/2,0,0]}));
  const collar=mesh(rbox(0.17,0.15,0.03,0.02),mat('#fffaf0',{rough:0.35,clear:0.6}),V(0,0,0.075)); g.add(collar);
  const peg=mesh(extrude(K.shape,0.05,0.035,0.25),mat(light,{rough:0.3,clear:0.8,emissive:glow?K.col:'#000',ei:glow}),V(0,0,0.085)); g.add(peg);
  const em=mat('#ffffff',{rough:0.3,clear:0.6,emissive:glow?'#ffffff':'#000',ei:glow*0.4});
  const top=mesh(extrude(K.shape,0.04,0.008,0.3),em,V(0,0.065,-0.02),{rot:[-Math.PI/2,0,0]}); g.add(top);
  for(const sx of [-1,1]){ const sd=mesh(extrude(K.shape,0.036,0.008,0.3),em,V(sx*0.075,0,-0.02),{rot:[0,sx*Math.PI/2,0]}); g.add(sd); }
  g.scale.setScalar(scale); g.userData.back=V(0,0,-0.18*scale); return g; }
// place plug with peg pointing along dir, back at given point
export function placePlug(p,backPos,dir,roll=0){ const d=dir.clone().normalize(); p.quaternion.setFromUnitVectors(V(0,0,1),d); if(roll)p.rotateZ(roll); p.position.copy(backPos).add(d.clone().multiplyScalar(0.18*p.scale.x)); return p; }
export function outlet(kind,{glow=0,lit=false}={}){ const K=KINDS[kind]; const g=new THREE.Group();
  g.add(mesh(rbox(0.3,0.3,0.035,0.06),mat('#fbf6ec',{rough:0.35,clear:0.4}),V(0,0,0.0175)));
  const rim=new THREE.ExtrudeGeometry(ringShape(K.shape,0.075,0.03),{depth:0.012,bevelEnabled:true,bevelThickness:0.004,bevelSize:0.004,bevelSegments:3,curveSegments:24});
  g.add(mesh(rim,mat(K.col,{rough:0.3,clear:0.8,emissive:K.col,ei:glow}),V(0,0,0.035),{cast:false}));
  const hole=new THREE.ShapeGeometry(shape2D(K.shape,0.076),24); g.add(mesh(hole,mat(lit?K.col:'#2a2f45',{rough:0.9,emissive:lit?K.col:'#000',ei:lit?glow*0.5:0}),V(0,0,0.0355),{cast:false}));
  const hole2=new THREE.ShapeGeometry(shape2D(K.shape,0.05),24); g.add(mesh(hole2,mat(lit?'#ffffff':'#151829',{rough:0.9,emissive:lit?'#ffffff':'#000',ei:lit?glow*0.4:0}),V(0,0,0.0357),{cast:false}));
  return g; }

// ---------- machines ----------
// each returns group with userData.cord (local point where cord leaves, on floor), userData.lights
export function floorLamp({awake=false}={}){ const g=new THREE.Group(); const brass=mat('#c9a46a',{rough:0.35,metal:0.6});
  g.add(mesh(cyl(0.19,0.21,0.045,40),mat('#efe7da',{rough:0.4}),V(0,0.0225,0)));
  g.add(mesh(cyl(0.017,0.017,1.3,16),brass,V(0,0.68,0)));
  const prof=[V(0.29,0,0),V(0.285,0.02,0),V(0.25,0.18,0),V(0.205,0.34,0),V(0.2,0.36,0)].map(p=>new THREE.Vector2(p.x,p.y));
  const shadeM=mat('#f4ead6',{rough:0.95,side:THREE.DoubleSide,emissive:awake?'#ffbe6a':'#000',ei:awake?0.5:0,map:TEX.fabric(),sheen:0.3});
  const shade=mesh(new THREE.LatheGeometry(prof,seg(48,6)),shadeM,V(0,1.22,0)); g.add(shade);
  const trimM=mat('#e9a33f',{rough:0.6}); g.add(mesh(new THREE.TorusGeometry(0.288,0.012,8,seg(48,6)),trimM,V(0,1.222,0),{rot:[Math.PI/2,0,0]}));
  g.add(mesh(new THREE.TorusGeometry(0.2,0.01,8,seg(48,6)),trimM,V(0,1.58,0),{rot:[Math.PI/2,0,0]}));
  const bulb=mesh(sphere(0.06),mat('#fff3d6',{emissive:awake?'#ffd79a':'#000',ei:awake?1.4:0,rough:0.2}),V(0,1.33,0),{cast:false}); g.add(bulb);
  const f=face({awake,s:0.085,gap:1}); place(f,V(0,1.405,0.245),V(0,0.25,1)); g.add(f);
  g.userData.cord=V(0.12,0.04,0.12); g.userData.lights=[]; g.userData.size=1.6;
  if(awake){ const L=new THREE.PointLight('#ffc27a',2.4,0,2); L.position.set(0,1.36,0); L.castShadow=true; L.shadow.mapSize.set(1024,1024); L.shadow.bias=-0.002; L.shadow.radius=6; g.add(L); g.userData.lights.push(L); bulb.castShadow=false; shade.castShadow=false; }
  return g; }

export function tvSet({awake=false}={}){ const g=new THREE.Group(); const wood=mat('#c58f5c',{rough:0.55,map:TEX.wood()});
  g.add(mesh(rbox(1.5,0.42,0.44,0.03),wood,V(0,0.24,0)));
  for(const sx of [-1,1]){ g.add(mesh(rbox(0.66,0.28,0.02,0.01),mat('#d8a676',{rough:0.5}),V(sx*0.36,0.24,0.225))); g.add(mesh(sphere(0.022),mat('#8a6440',{rough:0.4}),V(sx*0.36,0.24,0.245))); }
  for(const sx of [-1,1])for(const sz of [-1,1]) g.add(mesh(cyl(0.025,0.02,0.04,12),mat('#7b5636'),V(sx*0.68,0.02,sz*0.18)));
  g.add(mesh(rbox(0.36,0.03,0.22,0.012),mat('#3a3b42',{rough:0.4,metal:0.3}),V(0,0.465,0)));
  g.add(mesh(rbox(0.08,0.12,0.05,0.012),mat('#3a3b42',{rough:0.4,metal:0.3}),V(0,0.53,-0.02)));
  const body=mesh(rbox(1.16,0.7,0.08,0.05),mat('#34353d',{rough:0.35,clear:0.3}),V(0,0.93,0)); g.add(body);
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(1.06,0.6),awake?new THREE.MeshBasicMaterial({map:tvScreen(true),toneMapped:true,color:new THREE.Color(1.1,1.1,1.1)}):mat('#ffffff',{map:tvScreen(false),keepMap:true,rough:0.12,clear:1,env:1.5}));
  scr.position.set(0,0.93,0.0405); g.add(scr);
  g.userData.cord=V(0.5,0.03,-0.15); g.userData.lights=[]; g.userData.size=1.2;
  if(awake){ const L=new THREE.PointLight('#9fdcff',2.2,0,2); L.position.set(0,0.95,0.5); g.add(L); g.userData.lights.push(L); }
  return g; }

export function fan({awake=false,seed=1}={}){ const g=new THREE.Group(); const white=mat('#f3f6f4',{rough:0.35,clear:0.5}); const mint=mat('#8fdcc7',{rough:0.35,clear:0.5});
  g.add(mesh(cyl(0.17,0.2,0.05,40),white,V(0,0.025,0)));
  g.add(mesh(cyl(0.028,0.028,0.78,16),white,V(0,0.43,0)));
  g.add(mesh(sphere(0.05),mint,V(0,0.83,0)));
  const head=new THREE.Group(); head.position.set(0,0.98,0); g.add(head);
  const motor=mesh(new THREE.CapsuleGeometry(0.085,0.08,seg(8,2),seg(24,6)),white,V(0,0,-0.12),{rot:[Math.PI/2,0,0]}); head.add(motor);
  head.add(mesh(rbox(0.06,0.16,0.06,0.02),white,V(0,-0.08,-0.1)));
  const R=0.27; const wire=mat('#e9eeec',{rough:0.3,metal:0.2});
  for(const [z,r] of [[0.05,R],[-0.05,R*0.95]]) head.add(mesh(new THREE.TorusGeometry(r,0.011,8,seg(64,8)),mint,V(0,0,z),{cast:false}));
  for(const r of [0.09,0.16,0.22]) head.add(mesh(new THREE.TorusGeometry(r,0.004,6,seg(48,8)),wire,V(0,0,0.055),{cast:false}));
  for(let i=0;i<16;i++){ const a=i/16*Math.PI*2; const pts=[V(Math.cos(a)*0.08,Math.sin(a)*0.08,0.06),V(Math.cos(a)*R*0.98,Math.sin(a)*R*0.98,0.05),V(Math.cos(a)*R*0.95,Math.sin(a)*R*0.95,-0.05)]; head.add(mesh(tube(pts,0.0035,{tseg:12,rseg:5}),wire,null,{cast:false})); }
  if(!awake){ const bm=mat('#a8e6d6',{rough:0.3,transparent:true,opacity:0.85,clear:0.6}); for(let i=0;i<5;i++){ const sh=new THREE.Shape(); sh.moveTo(0,0.03); sh.bezierCurveTo(0.08,0.06,0.2,0.1,0.22,0.02); sh.bezierCurveTo(0.23,-0.06,0.1,-0.06,0,-0.03); const bl=mesh(new THREE.ShapeGeometry(sh,12),bm,V(0,0,-0.005)); bl.material.side=THREE.DoubleSide; bl.rotation.z=i/5*Math.PI*2; bl.rotation.y=0.25; head.add(bl);} }
  else { const disc=new THREE.Mesh(new THREE.RingGeometry(0.06,0.235,48,1),new THREE.MeshBasicMaterial({color:'#bff3e6',transparent:true,opacity:0.35,side:THREE.DoubleSide,depthWrite:false})); head.add(disc);
    const cols=['#ff7aa0','#ffd54a','#7ad7ff']; const r=rng(seed); cols.forEach((c,i)=>{ const L=0.55, W=0.035; const pg=new THREE.PlaneGeometry(L,W,40,1); const p=pg.attributes.position; for(let k=0;k<p.count;k++){ const x=p.getX(k)+L/2; p.setX(k,0); p.setZ(k,x); p.setY(k,p.getY(k)+Math.sin(x*14+i*2)*0.04*x/L+0.0); p.setX(k,Math.cos(x*10+i)*0.03*x/L); } pg.computeVertexNormals(); const rb=mesh(pg,mat(c,{side:THREE.DoubleSide,rough:0.6,emissive:c,ei:0.15}),V(-0.12+i*0.12,0.24,0.06),{cast:false}); rb.rotation.x=-0.25; head.add(rb); }); }
  const hub=mesh(cyl(0.11,0.115,0.04,40),mint,V(0,0,0.06),{rot:[Math.PI/2,0,0]}); head.add(hub);
  const f=face({awake,s:0.052,gap:0.95,blush:true}); f.position.set(0,0,0.083); head.add(f);
  g.userData.cord=V(0.0,0.04,-0.15); g.userData.lights=[]; g.userData.size=1.3; g.userData.head=head; return g; }

export function aquarium({awake=false,seed=3}={}){ const g=new THREE.Group(); const r=rng(seed);
  g.add(mesh(rbox(0.98,0.6,0.44,0.03),mat('#f2ede4',{rough:0.5}),V(0,0.3,0)));
  const f=face({awake,s:0.1,gap:1.1}); f.position.set(0,0.32,0.225); g.add(f);
  const W=0.9,H=0.52,D=0.38, y0=0.6;
  const water=mesh(new THREE.BoxGeometry(W-0.02,H*0.86,D-0.02),mat(awake?'#7fe0ff':'#4e7f8c',{transparent:true,opacity:awake?0.5:0.62,rough:0.1,emissive:awake?'#2fb8ec':'#16323a',ei:awake?0.55:0.25,depthWrite:false}),V(0,y0+H*0.43+0.005,0),{cast:false}); g.add(water);
  g.add(mesh(new THREE.BoxGeometry(W-0.02,0.06,D-0.02),mat('#ead6a6',{rough:0.95}),V(0,y0+0.03,0)));
  for(let i=0;i<3;i++){ const rk=mesh(sphere(0.06+r()*0.04),mat('#9aa3a8',{rough:0.8}),V(-0.3+i*0.28+r()*0.05,y0+0.06,-0.08+r()*0.1)); rk.scale.set(1.3,0.7,1); g.add(rk); }
  const pm=mat('#4cb35a',{rough:0.6}); for(let i=0;i<6;i++){ const x=-0.38+r()*0.76, z=-0.12+r()*0.1; const pts=[]; for(let k=0;k<6;k++) pts.push(V(x+Math.sin(k*1.3+i)*0.03,y0+0.05+k*0.07,z)); g.add(mesh(tube(pts,0.012,{rseg:6}),pm)); }
  const fishCols=['#ff8a3d','#ffd03d','#ff6f91'];
  for(let i=0;i<3;i++){ const fg=new THREE.Group(); const fm=mat(fishCols[i],{rough:0.4,clear:0.6}); const b=mesh(sphere(0.05),fm); b.scale.set(1.25,0.85,0.5); fg.add(b); const tail=new THREE.Shape(); tail.moveTo(0,0); tail.lineTo(-0.06,0.04); tail.quadraticCurveTo(-0.045,0,-0.06,-0.04); tail.lineTo(0,0); const t=mesh(new THREE.ShapeGeometry(tail),fm,V(-0.05,0,0)); t.material.side=THREE.DoubleSide; fg.add(t);
    const ff=face({awake,s:0.018,gap:0.0001,mouth:false,blush:false}); ff.children.forEach((c,k)=>{ if(k>0&&awake) return; }); ff.position.set(0.035,0.012,0.02); ff.rotation.y=0.6; fg.add(ff);
    if(awake){ fg.position.set(-0.25+i*0.25,y0+0.2+r()*0.22,-0.02+r()*0.1); fg.rotation.y=(i%2?Math.PI:0)+0.3; } else { fg.position.set(-0.25+i*0.25,y0+0.1,0.05); fg.rotation.z=-0.1; }
    g.add(fg); }
  if(awake){ const bm=mat('#ffffff',{transparent:true,opacity:0.5,rough:0.05,emissive:'#bff',ei:0.3}); for(let i=0;i<22;i++){ g.add(mesh(sphere(0.008+r()*0.01,10,8),bm,V(0.32+r()*0.06,y0+0.08+i*0.018+r()*0.01,0.05+r()*0.05),{cast:false})); } }
  const glass=mesh(new THREE.BoxGeometry(W,H,D),mat('#e8fbff',{transparent:true,opacity:0.12,rough:0.03,clear:1,env:2,depthWrite:false}),V(0,y0+H/2,0),{cast:false}); g.add(glass);
  const fm=mat('#3a4b52',{rough:0.4}); for(const sx of [-1,1])for(const sz of [-1,1]) g.add(mesh(new THREE.BoxGeometry(0.02,H,0.02),fm,V(sx*W/2,y0+H/2,sz*D/2),{cast:false}));
  g.add(mesh(rbox(W+0.04,0.08,D+0.04,0.025),mat('#3a4b52',{rough:0.4,emissive:awake?'#e6fbff':'#000',ei:0}),V(0,y0+H+0.04,0)));
  if(awake){ const lp=mesh(new THREE.PlaneGeometry(W-0.06,D-0.06),mat('#fff',{emissive:'#d8f8ff',ei:3}),V(0,y0+H-0.001,0),{cast:false,rot:[Math.PI/2,0,0]}); g.add(lp); }
  g.userData.cord=V(0.3,0.04,-0.15); g.userData.lights=[]; g.userData.size=1.3;
  if(awake){ const L=new THREE.PointLight('#5fd0ff',2.6,0,2); L.position.set(0,y0+0.3,0.45); g.add(L); g.userData.lights.push(L); }
  return g; }

export function kotatsu({awake=false}={}){ const g=new THREE.Group(); const S=1.25, H=0.37;
  const fg=rbox(S,H,S,0.12,5); const p=fg.attributes.position; for(let i=0;i<p.count;i++){ const y=p.getY(i); const k=1+0.06*Math.max(0,(-y/H)+0.2)+0.02*Math.sin(p.getX(i)*9)*Math.sin(p.getZ(i)*9); p.setX(i,p.getX(i)*k); p.setZ(i,p.getZ(i)*k); if(y>H*0.45) p.setY(i,y-0.015*Math.cos(p.getX(i)*3)*Math.cos(p.getZ(i)*3)); } fg.computeVertexNormals();
  const tex=TEX.futon(); const futon=mesh(fg,mat('#ffffff',{map:tex,keepMap:true,rough:0.95,sheen:0.6}),V(0,H/2,0)); g.add(futon);
  g.add(mesh(rbox(0.95,0.04,0.95,0.015),mat('#c08955',{rough:0.45,clear:0.4,map:TEX.wood()}),V(0,H+0.02,0)));
  const bowl=mesh(new THREE.LatheGeometry([0.0,0.1,0.13,0.135].map((r,i)=>new THREE.Vector2(r,[0,0.01,0.05,0.06][i])),seg(32,6)),mat('#b07a48',{rough:0.6,side:THREE.DoubleSide}),V(0.1,H+0.04,-0.05)); g.add(bowl);
  const mk=mat('#ff9a2e',{rough:0.55}); const lf=mat('#4c9a3c'); [[0.06,0,0],[-0.06,0,0.02],[0,0,-0.07],[0.01,0.07,0]].forEach(([x,y,z])=>{ const m=mesh(sphere(0.055),mk,V(0.1+x,H+0.1+y,-0.05+z)); m.scale.set(1,0.85,1); g.add(m); g.add(mesh(sphere(0.012),lf,V(0.1+x,H+0.148+y,-0.05+z))); });
  const f=face({awake,s:0.085,gap:1.1}); f.position.set(0,0.2,S/2+0.05); g.add(f);
  g.userData.cord=V(-0.4,0.04,-0.55); g.userData.lights=[]; g.userData.size=1;
  if(awake){ const L=new THREE.PointLight('#ff8a3a',2.2,0,2); L.position.set(0,0.06,0); g.add(L); g.userData.lights.push(L); futon.castShadow=true;
    const glow=mesh(new THREE.RingGeometry(0.66,0.95,64,1),new THREE.MeshBasicMaterial({map:null,color:'#ff8a3a',transparent:true,opacity:0.35,depthWrite:false,blending:THREE.AdditiveBlending}),V(0,0.004,0),{cast:false,rot:[-Math.PI/2,0,0]}); g.add(glow); }
  return g; }
