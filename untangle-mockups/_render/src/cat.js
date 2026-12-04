import * as THREE from 'three';
import { mat, seg } from './mat.js';
import { TEX } from './tex.js';
import { mesh, sphere, limb, tube, EYE } from './parts.js';
import { V } from './util.js';
const POSES={
  sit:{ body:{c:[0,0.155,-0.02],r:[0.125,0.13,0.17],pitch:-1.0}, chest:{c:[0,0.17,0.07],r:[0.085,0.12,0.07]}, head:{p:[0,0.335,0.065],rot:[-0.05,0,0]},
    fl:[[0.05,0.2,0.07],[0.052,0.025,0.115]], fr:[[-0.05,0.2,0.07],[-0.052,0.025,0.115]], haunch:[[0.085,0.09,-0.05],[-0.085,0.09,-0.05]], hl:[[0.08,0.05,-0.01],[0.085,0.022,0.07]], hr:[[-0.08,0.05,-0.01],[-0.085,0.022,0.07]],
    tail:[[0,0.05,-0.17],[0.1,0.03,-0.2],[0.19,0.028,-0.1],[0.18,0.028,0.04],[0.12,0.028,0.13]] },
  push:{ body:{c:[0,0.13,0],r:[0.12,0.115,0.2],pitch:0.08}, chest:{c:[0,0.11,0.12],r:[0.08,0.08,0.08]}, head:{p:[0,0.185,0.22],rot:[0.25,0,0]},
    fl:[[0.055,0.13,0.14],[0.065,0.075,0.31]], fr:[[-0.055,0.12,0.13],[-0.06,0.022,0.22]], haunch:[[0.085,0.11,-0.12],[-0.085,0.11,-0.12]], hl:[[0.08,0.07,-0.1],[0.085,0.022,-0.02]], hr:[[-0.08,0.07,-0.1],[-0.085,0.022,-0.03]],
    tail:[[0,0.17,-0.19],[0,0.3,-0.27],[0.02,0.42,-0.24],[0.06,0.46,-0.16],[0.1,0.43,-0.11]] },
};
POSES.bat=JSON.parse(JSON.stringify(POSES.sit)); POSES.bat.fr=[[-0.06,0.22,0.06],[-0.2,0.36,0.1]]; POSES.bat.head.rot=[-0.2,-0.25,0.12];
POSES.lookup=JSON.parse(JSON.stringify(POSES.sit)); POSES.lookup.head.rot=[-0.62,0.1,0.05];
POSES.lookside=JSON.parse(JSON.stringify(POSES.sit)); POSES.lookside.head.rot=[-0.1,0.6,0.05];
export function makeCat({pose='sit',eyes='open',scale=1.15}={}){
  const P=POSES[pose]; const g=new THREE.Group();
  const fur=mat('#ffffff',{map:TEX.catFur(),keepMap:true,rough:0.85,sheen:0.6});
  const furPlain=mat('#f4a557',{rough:0.85,sheen:0.6}); const white=mat('#fff4e6',{rough:0.85,sheen:0.6}); const pink=mat('#ff9fae',{rough:0.6});
  // body
  const bg=sphere(1,48,32); bg.rotateX(Math.PI/2); const body=mesh(bg,fur,V(...P.body.c)); body.scale.set(...P.body.r); body.rotation.x=P.body.pitch; g.add(body);
  const ch=mesh(sphere(1,32,24),white,V(...P.chest.c)); ch.scale.set(...P.chest.r); g.add(ch);
  // legs
  for(const k of ['fl','fr']){ const [a,b]=P[k]; g.add(limb(V(...a),V(...b),0.03,furPlain)); const paw=mesh(sphere(0.036,20,14),white,V(...b)); paw.scale.set(1,0.72,1.25); g.add(paw); }
  for(const h of P.haunch){ const m=mesh(sphere(0.078,28,20),furPlain,V(...h)); m.scale.set(0.9,1,1.15); g.add(m); }
  for(const k of ['hl','hr']){ const [a,b]=P[k]; g.add(limb(V(...a),V(...b),0.028,furPlain)); const paw=mesh(sphere(0.034,20,14),white,V(...b)); paw.scale.set(1,0.7,1.3); g.add(paw); }
  // tail
  const tg=tube(P.tail.map(p=>V(...p)),0.03,{rseg:14,taper:t=>1-0.25*t}); const tm=mat('#ffffff',{map:TEX.catTail(),keepMap:true,rough:0.85,sheen:0.6}); g.add(mesh(tg,tm));
  g.add(mesh(sphere(0.026,14,10),mat('#d9772f',{rough:0.85}),V(...P.tail[P.tail.length-1])));
  // head
  const H=new THREE.Group(); H.position.set(...P.head.p); H.rotation.set(...P.head.rot,'YXZ'); g.add(H);
  const sk=mesh(sphere(0.105,40,28),mat('#ffffff',{map:TEX.catHead(),keepMap:true,rough:0.85,sheen:0.6})); sk.scale.set(1.12,0.95,0.97); H.add(sk);
  for(const sx of [-1,1]){ const m=mesh(sphere(0.04,24,16),white,V(sx*0.03,-0.036,0.074)); m.scale.set(1,0.82,0.85); H.add(m); }
  const chin=mesh(sphere(0.03,16,12),white,V(0,-0.06,0.06)); H.add(chin);
  const nose=mesh(sphere(0.013,14,10),pink,V(0,-0.014,0.103)); nose.scale.set(1.35,0.8,0.8); H.add(nose);
  const em=mat(EYE,{rough:0.25,clear:1});
  // mouth w
  for(const sx of [-1,1]){ const pts=[]; for(let i=0;i<=10;i++){ const a=Math.PI*(1.05+0.9*i/10); pts.push(V(sx*0.011+Math.cos(a)*0.011,-0.03+Math.sin(a)*0.009,0.104)); } H.add(mesh(tube(pts,0.0028,{tseg:14,rseg:6}),em,null,{cast:false})); }
  // ears
  for(const sx of [-1,1]){ const e=new THREE.Group(); e.position.set(sx*0.062,0.072,-0.01); e.rotation.set(-0.15,0,-sx*0.38); H.add(e); const c=mesh(new THREE.ConeGeometry(0.048,0.085,seg(20,4)),furPlain,V(0,0.03,0)); e.add(c); const ci=mesh(new THREE.ConeGeometry(0.03,0.058,seg(16,4)),pink,V(0,0.025,0.014)); ci.scale.z=0.5; e.add(ci); }
  // eyes
  for(const sx of [-1,1]){ const ep=V(sx*0.045,0.012,0.09);
    if(eyes==='open'){ const e=mesh(sphere(0.025,24,18),em,ep,{cast:false}); e.scale.set(1,1.22,0.5); e.rotation.y=sx*0.35; H.add(e); const w=mat('#ffffff',{emissive:'#fff',ei:0.7}); H.add(mesh(sphere(0.009,10,8),w,ep.clone().add(V(-0.006,0.012,0.012)),{cast:false})); H.add(mesh(sphere(0.0045,8,6),w,ep.clone().add(V(0.007,-0.01,0.012)),{cast:false})); }
    else { const pts=[]; const up=eyes==='happy'; for(let i=0;i<=12;i++){ const a=Math.PI*(up?(0.15+0.7*i/12):(1.15+0.7*i/12)); pts.push(ep.clone().add(V(Math.cos(a)*0.02,Math.sin(a)*0.016+(up?-0.006:0.008),0.006))); } H.add(mesh(tube(pts,0.0042,{tseg:14,rseg:6}),em,null,{cast:false})); }
    const bl=mesh(sphere(0.02,12,8),mat('#ff8fa6',{transparent:true,opacity:0.5,depthWrite:false}),V(sx*0.07,-0.025,0.07),{cast:false}); bl.scale.set(1.2,0.6,0.4); H.add(bl);
    // whiskers
    for(let k=0;k<3;k++){ const a=V(sx*0.055,-0.028+k*0.008,0.08); const b=V(sx*0.15,-0.02+k*0.022-0.02,0.075); H.add(mesh(tube([a,a.clone().lerp(b,0.5).add(V(0,0.004,0)),b],0.0012,{tseg:8,rseg:4}),mat('#fffaf0',{rough:0.5}),null,{cast:false})); }
  }
  g.scale.setScalar(scale); g.userData.head=H; g.userData.pose=P; return g;
}
// family member (back view friendly)
export function person({h=1.6,coat='#5b7bd6',pants='#3d3f4f',hair='#3b2a22',hat=null,pigtails=false,armUp=0,scarf=null}={}){
  const g=new THREE.Group(); const k=h/1.6; const cm=mat(coat,{rough:0.85,sheen:0.4}); const pm=mat(pants,{rough:0.8}); const skin=mat('#f2c9a8',{rough:0.7}); const hm=mat(hair,{rough:0.7});
  for(const sx of [-1,1]){ g.add(limb(V(sx*0.075*k,0.75*k,0),V(sx*0.085*k,0.08*k,0.01),0.055*k,pm)); g.add(mesh(sphere(0.06*k),mat('#7a4a3a',{rough:0.6}),V(sx*0.085*k,0.04*k,0.03*k),{scale:[1,0.7,1.5]})); }
  const prof=[[0.001,0.62],[0.2,0.6],[0.19,0.85],[0.16,1.15],[0.13,1.28],[0.001,1.3]].map(([r,y])=>new THREE.Vector2(r*k,y*k));
  g.add(mesh(new THREE.LatheGeometry(prof,seg(32,6)),cm));
  const neckY=1.3*k; const headR=(pigtails?0.135:0.115)*k*(pigtails?1.25:1);
  g.add(mesh(sphere(headR),skin,V(0,neckY+headR*0.95,0)));
  g.add(mesh(sphere(headR*1.06),hm,V(0,neckY+headR*1.0,-headR*0.12)));
  if(pigtails) for(const sx of [-1,1]){ g.add(mesh(sphere(headR*0.45),hm,V(sx*headR*1.05,neckY+headR*0.7,-headR*0.2))); g.add(mesh(sphere(headR*0.13),mat('#ff6f91'),V(sx*headR*0.85,neckY+headR*0.95,-headR*0.2))); }
  if(hat){ const hg=new THREE.SphereGeometry(headR*1.12,seg(32,6),seg(16,4),0,Math.PI*2,0,Math.PI*0.5); g.add(mesh(hg,mat(hat,{rough:0.9,sheen:0.6}),V(0,neckY+headR*1.15,-headR*0.05))); g.add(mesh(sphere(headR*0.38),mat('#ffffff',{rough:0.95,sheen:1}),V(0,neckY+headR*2.3,-headR*0.05))); }
  if(scarf) g.add(mesh(new THREE.TorusGeometry(0.12*k,0.045*k,10,seg(24,6)),mat(scarf,{rough:0.9,sheen:0.6}),V(0,neckY-0.02*k,0),{rot:[Math.PI/2,0,0]}));
  // arms
  for(const sx of [-1,1]){ const sh=V(sx*0.17*k,1.22*k,0); let hand; if((armUp===1&&sx===1)||(armUp===-1&&sx===-1)||armUp===2) hand=V(sx*0.32*k,1.75*k,0.12*k); else hand=V(sx*0.26*k,0.72*k,0.04*k); g.add(limb(sh,hand,0.05*k,cm)); g.add(mesh(sphere(0.05*k),mat(hat?'#ff8fb0':'#f2c9a8',{rough:0.8}),hand)); }
  return g; }
