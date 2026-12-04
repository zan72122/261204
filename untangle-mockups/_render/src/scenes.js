import * as THREE from 'three';
import { V, rng } from './util.js';
import { ST } from './mat.js';
import { buildRoom, addMachines, addOutlets, looseCable, connectedCable, tanglePts, LAYOUT, R, ROOM } from './room.js';
import { makeCat, person } from './cat.js';
import { sun, hemi, windowArea, beam, bgGradient, glowSprite } from './env.js';
import { skyDome, lawn, bigTree, houseExterior, TREE, fairyLights, lanterns } from './garden.js';
import { TEX } from './tex.js';
import { KINDS, outlet, cableMat, plug, placePlug, mesh, tube } from './parts.js';
import { filletPath } from './room.js';
export const PILE=V(-0.35,0,0.5);
export const CATPOS=V(-0.2,0,0.88);
const ALL=['lamp','tv','aqua','fan','kotatsu'];
const SUNDIR=V(-0.44,-0.5,1);
// ---------- S1 ----------
function catInPile(scene,{pose='bat',eyes='open',rotY=0.35,pos=CATPOS.clone(),scale=1.45}={}){ const cat=makeCat({pose,eyes,scale}); cat.position.copy(pos); cat.rotation.y=rotY; scene.add(cat); cat.updateMatrixWorld(true); return cat; }
function tangle(scene,M,keys,cat,{seed=7,plugSpots={},drape=true}={}){ const rand=rng(seed); const C=PILE; const L=(p)=>cat.localToWorld(V(...p));
  const res={}; keys.forEach((k,i)=>{ const ex=M[k].exit; const toC=C.clone().sub(ex); const side=V(-toC.z,0,toC.x).normalize();
    const m1=ex.clone().lerp(C,0.4).add(side.clone().multiplyScalar((rand()-0.5)*0.5)); m1.y=R; const m2=ex.clone().lerp(C,0.72).add(side.clone().multiplyScalar((rand()-0.5)*0.3)); m2.y=R;
    let pts=[ex,m1,m2,...tanglePts(rand,C,{n:6,a0:i*1.3,avoid:cat?cat.position:null,avoidR:0.36})];
    if(drape&&k==='tv'&&cat) pts.push(L([0.24,0.05,-0.02]),L([0.12,0.34,-0.12]),L([-0.06,0.35,-0.13]),L([-0.24,0.05,-0.05]));
    if(drape&&k==='aqua'&&cat){ const pw=cat.userData.pose.fr[1]; const P=(dx,dy,dz)=>L([pw[0]+dx,pw[1]+dy,pw[2]+dz]); pts.push(L([-0.42,0.02,-0.05]),L([-0.36,0.03,0.04]),P(-0.07,-0.2,-0.02),P(-0.055,0.0,-0.01),P(-0.02,0.04,0.0),P(0.025,0.035,0.01),P(0.04,-0.05,0.04),P(0.03,-0.2,0.12),L([-0.16,0.03,0.4]),L([-0.05,0.02,0.52])); }
    if(drape&&k==='kotatsu'&&cat) pts.push(L([0.25,0.04,-0.25]),L([0.05,0.06,-0.36]),L([-0.2,0.04,-0.28]));
    pts.push(...tanglePts(rand,C,{n:2,a0:i*2.1,avoid:cat?cat.position:null,avoidR:0.36}));
    const sp=plugSpots[k]; let dir; if(sp){ pts.push(sp.pre,sp.end); dir=sp.dir; }
    res[k]=looseCable(scene,k,pts,{plugDir:dir,roll:sp?.roll||0}); }); return res; }
const S1SPOTS={
  lamp:{pre:V(-1.0,R,0.2),end:V(-1.25,R+0.03,0.08),dir:V(-1,0,-0.3)},
  tv:{pre:V(-0.55,R,-0.25),end:V(-0.65,R+0.03,-0.55),dir:V(-0.3,0,-1)},
  aqua:{pre:V(-0.75,R,1.12),end:V(-0.95,R+0.03,1.42),dir:V(-0.5,0,1),roll:0.4},
  fan:{pre:V(0.3,R,0.15),end:V(0.55,R+0.03,-0.05),dir:V(0.8,0,-0.5)},
  kotatsu:{pre:V(0.25,R,1.05),end:V(0.45,R+0.03,1.35),dir:V(0.5,0,1),roll:-0.3},
};
function s1World(scene,o={}){
  buildRoom(scene,{curtains:'closed',ceiling:o.ceiling,curtainGlow:'#ffcf8f',curtainGlowI:o.curtainI??0.55,gap:0.16});
  const M=addMachines(scene,new Set()); addOutlets(scene,{});
  const cat=catInPile(scene,{pose:o.catPose||'bat',rotY:o.catRot??0.35});
  tangle(scene,M,ALL,cat,{seed:o.seed??7,plugSpots:S1SPOTS});
  hemi(scene,'#aebdff','#6f6070',o.hemi??0.35);
  sun(scene,{intensity:o.sunI??9,color:'#ffd9a0',dir:SUNDIR});
  windowArea(scene,{intensity:o.areaI??1.4,color:'#ffe2bd'});
  if(o.beam!==false&&!window.__nobeam) beam(scene,{x:1.22,w:0.16,z:-2.36,dir:SUNDIR,opacity:o.beamOp??0.16});
  return {M,cat};
}
export const SCENES={
  's1-a':{ style:'real', fov:40, exposure:0.82, env:0.16, cam:{pos:V(0.5,0.62,2.55),target:V(-0.5,0.3,0.4)}, ao:{radius:0.4,intensity:2.5}, dof:{focus:1.95,scale:2.2,max:22}, bloom:{strength:0.55,radius:0.55,threshold:0.75}, grade:{vig:0.38,lift:[0.02,0.025,0.06],gain:[0.93,0.95,1.05],sat:1.0},
    build:(scene)=>{ s1World(scene,{ceiling:true,catRot:0.55,hemi:0.3}); bgGradient(scene,'#2a3550','#1b2233'); } },
  's1-b':{ style:'real', fov:40, exposure:0.95, env:0.18, cam:{pos:V(0.6,5.3,7.0),target:V(-0.1,0.5,-0.1)}, ao:{radius:0.5,intensity:2.5}, bloom:{strength:0.5,radius:0.5,threshold:0.8}, grade:{vig:0.3,lift:[0.03,0.03,0.06],gain:[0.92,0.95,1.04]},
    build:(scene)=>{ s1World(scene,{ceiling:false,hemi:0.45}); bgGradient(scene,'#3a4566','#252b40'); } },
  's1-c':{ style:'clay', clayAmp:0.008, clayFreq:6, fov:34, exposure:0.78, env:0.25, cam:{pos:V(-1.55,1.25,3.1),target:V(-0.15,0.32,0.45)}, dof:{focus:2.75,scale:2.0,max:18}, bloom:{strength:0.4,radius:0.5,threshold:0.85}, grade:{vig:0.32,sat:1.12,gain:[0.94,0.96,1.04],lift:[0.02,0.02,0.05]},
    build:(scene)=>{ s1World(scene,{ceiling:false,hemi:0.45,beamOp:0.12,catRot:-0.2}); bgGradient(scene,'#3e4762','#2b3247'); } },
};
// ---------- S2 ----------
export function sparkleTrail(scene,a,b,col,n=9,size=0.09){ for(let i=1;i<n;i++){ const t=i/n; const p=a.clone().lerp(b,t); p.y+=Math.sin(t*Math.PI)*0.12; glowSprite(scene,p,col,size*(0.6+0.4*Math.sin(t*Math.PI)),0.75); } }
export function catWithPlug(scene,k,C,f,{rest=[],seed=3,scale=1.45,eyes='open',headYaw=0}={}){ // cat at C pushing plug of kind k along unit dir f
  const cat=makeCat({pose:'push',eyes,scale}); cat.position.copy(C); cat.rotation.y=Math.atan2(f.x,f.z); cat.userData.head.rotation.y+=headYaw; scene.add(cat); cat.updateMatrixWorld(true);
  const side=V(-f.z,0,f.x); const back=C.clone().add(f.clone().multiplyScalar(0.42)); back.y=0.075;
  const pts=[...rest, C.clone().add(f.clone().multiplyScalar(-0.45)).add(side.clone().multiplyScalar(0.32)).setY(R), C.clone().add(f.clone().multiplyScalar(-0.05)).add(side.clone().multiplyScalar(0.3)).setY(R), C.clone().add(f.clone().multiplyScalar(0.3)).add(side.clone().multiplyScalar(0.2)).setY(R), back.clone().add(f.clone().multiplyScalar(-0.06)).add(side.clone().multiplyScalar(0.06)), back];
  const c=looseCable(scene,k,pts,{plugDir:f.clone()}); return {cat,cable:c}; }
const AQ=LAYOUT.aqua.outlet;
function s2World(scene,o={}){
  buildRoom(scene,{curtains:'closed',ceiling:o.ceiling,curtainGlow:'#ffcf8f',curtainGlowI:0.55,gap:0.16,cutLeft:o.cutLeft,cutRight:o.cutRight,noShelf:o.noShelf,frontWall:o.frontWall});
  const awake=new Set(['lamp','tv']); const M=addMachines(scene,awake);
  addOutlets(scene,{lamp:1.4,tv:1.4,aqua:1.8,fan:2.2,kotatsu:0.5});
  connectedCable(scene,'lamp',M,{glow:1.4}); connectedCable(scene,'tv',M,{glow:1.4});
  const rand=rng(o.seed??21); const C=PILE;
  // aqua: cat pushes the plug toward its outlet on the left wall
  { const catC=o.catC||V(-1.55,0,0.72); const f=AQ.p.clone().setY(0).sub(catC).normalize(); const ex=M.aqua.exit;
    const rest=[ex,V(-2.2,R,0.55),V(-1.3,R,0.55),...tanglePts(rand,C,{n:9,R0:0.08,R1:0.5,h:0.3,a0:0.3,step:[1.1,1.8]}),V(-0.75,R,0.75),V(-1.0,R,0.55)];
    const r=catWithPlug(scene,'aqua',catC,f,{rest,eyes:o.catEyes||'open',headYaw:o.headYaw||0}); o.cat=r.cat; if(o.aquaTrail){ const pf=catC.clone().add(f.clone().multiplyScalar(0.85)).setY(0.1); sparkleTrail(scene,pf,AQ.p.clone().add(AQ.n.clone().multiplyScalar(0.06)),'#9fdcff',5,o.trailSize??0.07); glowSprite(scene,AQ.p.clone().add(AQ.n.clone().multiplyScalar(0.05)),'#7fd0ff',0.42,0.35);} }
  // fan: plug lifted & flying to its outlet (touch glow)
  const FO=LAYOUT.fan.outlet; const fBack=FO.p.clone().add(FO.n.clone().multiplyScalar(0.03+0.3+0.25));
  { const ex=M.fan.exit; const pts=[ex,V(1.9,R,-1.35),V(0.9,R,-1.1),V(0.0,R,-0.45),...tanglePts(rand,C,{n:9,R0:0.08,R1:0.5,h:0.3,a0:2.0,step:[1.1,1.8]}),V(0.25,R,0.1),V(1.4,R,0.18),V(2.1,0.15,0.28),fBack.clone().add(V(-0.15,-0.02,0)),fBack];
    looseCable(scene,'fan',pts,{plugDir:FO.n.clone().negate()}); glowSprite(scene,fBack.clone().add(V(0.15,0,0)),'#d9ffe0',0.55,0.5); sparkleTrail(scene,fBack.clone().add(V(0.3,0,0)),FO.p.clone().add(V(-0.05,0,0)),'#9bffaa',5,0.12); }
  // kotatsu: still in the pile, plug poking up
  { const ex=M.kotatsu.exit; const pts=[ex,V(0.4,R,0.6),V(0.05,R,0.55),...tanglePts(rand,C,{n:10,R0:0.08,R1:0.5,h:0.3,a0:4.1,step:[1.1,1.8]}),V(-0.3,0.2,0.45),V(-0.28,0.3,0.42)]; looseCable(scene,'kotatsu',pts,{plugDir:V(0.25,1,0.35)}); }
  hemi(scene,'#bcc8ff','#7a6870',o.hemi??0.42);
  sun(scene,{intensity:o.sunI??7,color:'#ffd9a0',dir:SUNDIR});
  windowArea(scene,{intensity:1.4,color:'#ffe2bd'});
  return {M};
}
Object.assign(SCENES,{
  's2-a':{ style:'real', fov:54, exposure:0.92, env:0.2, cam:{pos:V(0.35,0.9,3.05),target:V(-0.95,0.42,-0.8)}, ao:{radius:0.4,intensity:2.5}, dof:{focus:2.4,scale:1.6,max:16}, bloom:{strength:0.6,radius:0.55,threshold:0.85}, grade:{vig:0.32,lift:[0.02,0.02,0.05],sat:1.05},
    build:(scene)=>{ s2World(scene,{ceiling:true}); bgGradient(scene,'#2a3550','#1b2233'); } },
  's2-b':{ style:'real', fov:40, exposure:0.98, env:0.2, cam:{pos:V(-3.2,6.3,5.4),target:V(0.15,0.2,-0.3)}, ao:{radius:0.5,intensity:2.5}, bloom:{strength:0.6,radius:0.55,threshold:0.85}, grade:{vig:0.3,lift:[0.03,0.03,0.06],gain:[0.95,0.96,1.03]},
    build:(scene)=>{ s2World(scene,{ceiling:false,hemi:0.5,cutLeft:0.5}); bgGradient(scene,'#3a4566','#252b40'); } },
  's2-c':{ style:'paper', post:'paper', paper:{levels:6,edge:1.0}, fov:44, exposure:1.25, env:0.45, cam:{pos:V(-1.3,3.2,4.6),target:V(0.0,0.25,-0.4)}, bloom:{strength:0.45,radius:0.5,threshold:0.85}, grade:{vig:0.28,sat:1.05,lift:[0.03,0.02,0.04]},
    build:(scene)=>{ s2World(scene,{ceiling:false,hemi:0.9,cutLeft:0.5}); bgGradient(scene,'#5a6488','#3a4262'); } },
});

// ---------- S3 ----------
const S3CAT=V(-2.1,0,1.05);
Object.assign(SCENES,{
  's3-a':{ style:'real', fov:60, exposure:0.95, env:0.22, cam:{pos:V(-2.22,0.2,2.3),target:V(-2.62,0.24,1.0)}, ao:{radius:0.3,intensity:2.5}, dof:{focus:1.15,scale:0.75,max:24}, bloom:{strength:0.7,radius:0.6,threshold:0.8}, grade:{vig:0.35,lift:[0.02,0.02,0.05],sat:1.05},
    build:(scene)=>{ s2World(scene,{ceiling:true,catC:S3CAT,aquaTrail:true,trailSize:0.05,noShelf:true,hemi:0.5,headYaw:0.45}); bgGradient(scene,'#2a3550','#1b2233'); } },
  's3-b':{ style:'real', fov:44, exposure:1.0, env:0.25, cam:{pos:V(-1.75,2.75,2.05),target:V(-1.95,0.0,0.75)}, ao:{radius:0.35,intensity:2.5}, bloom:{strength:0.6,radius:0.55,threshold:0.8}, grade:{vig:0.3,lift:[0.02,0.02,0.05]},
    build:(scene)=>{ s2World(scene,{ceiling:false,catC:S3CAT,aquaTrail:true,trailSize:0.08,hemi:0.5,noShelf:true,headYaw:0.5}); bgGradient(scene,'#3a4566','#252b40'); } },
  's3-c':{ style:'real', post:'watercolor', kuwa:7, fov:37, exposure:1.05, env:0.3, cam:{pos:V(-1.75,1.3,2.45),target:V(-2.45,0.12,1.15)}, dof:{focus:1.75,scale:0.6,max:12}, bloom:{strength:0.5,radius:0.6,threshold:0.8}, grade:{vig:0.15,sat:1.08,lift:[0.03,0.025,0.02]},
    build:(scene)=>{ s2World(scene,{ceiling:true,catC:S3CAT,aquaTrail:true,trailSize:0.06,hemi:0.6,noShelf:true,headYaw:1.0}); bgGradient(scene,'#2a3550','#1b2233'); } },
});

// ---------- S4 ----------
export const GOLD={p:V(2.8,0.32,-2.5),n:V(0,0,1)};
export function rainbowCable(scene,pts,{glow=0.7,plugEnd=true,endDir,connectedBack}={}){ const t=TEX.rainbow().clone(); t.needsUpdate=true; const path=filletPath(pts,0.35); const L=path.getLength(); t.repeat.set(L*2.2,1);
  const m=mesh(tube(null,0.05,{curve:path,rseg:16}),mat_rainbow(t,glow)); scene.add(m);
  const p0=plug('tree',{glow:glow*2}); placePlug(p0,pts[0],GOLD.n.clone().negate()); scene.add(p0);
  if(plugEnd){ const p1=plug('tree',{glow:glow*2,scale:1.1}); placePlug(p1,pts[pts.length-1],endDir||path.getTangentAt(1)); scene.add(p1); }
  return {mesh:m,path}; }
function mat_rainbow(t,glow){ const m=cableMat('#ffffff',0,{map:t}); m.emissive.set('#ffffff'); m.emissiveMap=t; m.emissiveIntensity=glow; return m; }
function s4World(scene,o={}){
  buildRoom(scene,{curtains:'open',doorOpen:true,ceiling:o.ceiling,cutLeft:o.cutLeft,cutRight:o.cutRight,noShelf:o.noShelf});
  const all=new Set(ALL); const M=addMachines(scene,all); addOutlets(scene,{lamp:1.3,tv:1.3,aqua:1.3,fan:1.3,kotatsu:1.3});
  for(const k of ALL) connectedCable(scene,k,M,{glow:1.3});
  const go=outlet('tree',{glow:1.6,lit:true}); go.position.copy(GOLD.p); go.lookAt(GOLD.p.clone().add(GOLD.n)); scene.add(go);
  houseExterior(scene,{lit:false,facade:!!o.facade});
  lawn(scene,{z0:14,size:80}); const tree=bigTree(scene,{lit:false});
  const sp=tree.userData.socketPos, sn=tree.userData.socketN;
  const back=GOLD.p.clone().add(V(0,0,0.33));
  const end=sp.clone().add(sn.clone().multiplyScalar(o.endGap??1.6)).setY(0.08);
  const pts=[back,back.clone().add(V(0,0,0.2)).setY(0.2),V(2.75,R,-1.95),V(1.9,R,-2.02),V(1.38,R,-2.3),V(1.32,R,-2.9),V(1.5,R,-4.0),V(1.25,R,-5.4),end.clone().add(sn.clone().multiplyScalar(0.6)).setY(R),end];
  rainbowCable(scene,pts,{endDir:sn.clone().negate().setY(0).normalize()});
  if(o.trail!==false){ const a=end.clone().add(sn.clone().multiplyScalar(-0.35)).setY(0.15); for(let i=1;i<6;i++){ const p=a.clone().lerp(sp,i/6); p.y+=Math.sin(i/6*Math.PI)*0.25; glowSprite(scene,p,'#ffe27a',0.22,0.8);} glowSprite(scene,sp.clone().add(sn.clone().multiplyScalar(0.05)),'#ffe27a',0.7,0.5); }
  const cat=makeCat({pose:o.catPose||'lookup',eyes:'open',scale:1.45}); cat.position.copy(o.catPos||V(0.8,0,-2.22)); cat.rotation.y=o.catRot??Math.PI-0.15; scene.add(cat);
  return {M,tree};
}
function goldenLight(scene){ hemi(scene,'#ffe0bd','#7a6a58',0.75); sun(scene,{dir:V(0.3,-0.36,1),color:'#ffc488',intensity:3.2,size:14,target:V(0.5,0,-3)}); }
function dayLight(scene){ hemi(scene,'#dff0ff','#8a7a62',0.75); sun(scene,{dir:V(-0.45,-0.85,0.55),color:'#fff4e0',intensity:3.0,size:16,target:V(0.5,0,-3)}); }
Object.assign(SCENES,{
  's4-a':{ style:'real', fov:64, exposure:0.95, env:0.3, cam:{pos:V(0.3,0.4,-0.45),target:V(1.3,2.0,-9.0)}, ao:{radius:0.4,intensity:2.2}, dof:{focus:2.1,scale:0.7,max:10}, bloom:{strength:0.6,radius:0.6,threshold:0.85}, grade:{vig:0.3,sat:1.08},
    build:(scene)=>{ s4World(scene,{ceiling:true,facade:false}); skyDome(scene,'golden'); goldenLight(scene); } },
  's4-b':{ style:'real', fov:44, exposure:0.92, env:0.3, cam:{pos:V(5.6,7.8,7.4),target:V(0.6,1.5,-4.0)}, ao:{radius:0.5,intensity:2.2}, bloom:{strength:0.5,radius:0.55,threshold:0.88}, grade:{vig:0.25,sat:1.06},
    build:(scene)=>{ s4World(scene,{ceiling:false,facade:false,cutRight:0.5}); skyDome(scene,'day'); dayLight(scene); } },
  's4-c':{ style:'clay', clayAmp:0.008, clayFreq:6, fov:48, exposure:0.72, env:0.3, cam:{pos:V(2.35,1.15,1.35),target:V(0.7,0.9,-4.0)}, dof:{focus:3.9,scale:1.2,max:14}, bloom:{strength:0.35,radius:0.5,threshold:0.92}, grade:{vig:0.3,sat:1.15},
    build:(scene)=>{ s4World(scene,{ceiling:true,facade:false}); skyDome(scene,'golden'); goldenLight(scene); } },
});

// ---------- S5 ----------
const face=(o,t)=>{ o.rotation.y=Math.atan2(t.x-o.position.x,t.z-o.position.z); };
function s5World(scene,o={}){
  buildRoom(scene,{curtains:'open',doorOpen:true,ceiling:o.ceiling,cutLeft:o.cutLeft,cutRight:o.cutRight,noShelf:o.noShelf,doorWide:o.doorWide});
  const M=addMachines(scene,new Set(ALL)); addOutlets(scene,{lamp:1.3,tv:1.3,aqua:1.3,fan:1.3,kotatsu:1.3});
  for(const k of ALL) connectedCable(scene,k,M,{glow:1.3});
  const go=outlet('tree',{glow:2.2,lit:true}); go.position.copy(GOLD.p); go.lookAt(GOLD.p.clone().add(GOLD.n)); scene.add(go);
  houseExterior(scene,{lit:true,facade:!!o.facade});
  lawn(scene,{z0:14,size:80}); const tree=bigTree(scene,{lit:true,li:o.li??0.6,bs:o.bs??1,bm:o.bm??1});
  const sp=tree.userData.socketPos, sn=tree.userData.socketN;
  const back=GOLD.p.clone().add(V(0,0,0.33)); const end=sp.clone().add(sn.clone().multiplyScalar(0.36));
  const pts=[back,back.clone().add(V(0,0,0.2)).setY(0.2),V(2.75,R,-1.95),V(1.9,R,-2.02),V(1.38,R,-2.3),V(1.32,R,-2.9),V(1.5,R,-4.0),V(1.3,R,-5.4),sp.clone().add(sn.clone().multiplyScalar(1.4)).setY(R),sp.clone().add(sn.clone().multiplyScalar(0.75)).setY(sp.y-0.1),end];
  const {path}=rainbowCable(scene,pts,{glow:o.cableGlow??0.75,endDir:sn.clone().negate()});
  // light flowing along the cable outside
  const cols=['#ff7aa0','#ffd04a','#9bff8a','#7ad7ff','#c79bff'];
  if(!o.noFlow) for(let i=0;i<=60;i++){ const t=0.18+0.8*i/60; const p=path.getPointAt(t); if(p.z>-2.6) continue; p.y+=0.06; glowSprite(scene,p,cols[i%5],0.22,0.35); }
  glowSprite(scene,sp.clone().add(sn.clone().multiplyScalar(0.08)),'#ffe27a',1.1,0.6);
  fairyLights(scene); lanterns(scene,[[-4.6,-8.6],[5.2,-8.2],[-3.6,-13.6],[4.6,-13.8],[-2.2,-4.6]]);
  // floating sparkles around the tree
  const r=rng(21); for(let i=0;i<70;i++){ const a=r()*Math.PI*2, d=2.5+r()*3.5; const p=TREE.clone().add(V(Math.cos(a)*d,0.6+r()*6.5,Math.sin(a)*d*0.8)); if(p.z>-5) p.z=-5-r(); glowSprite(scene,p,['#fff2b0','#ffd0e8','#d0f0ff'][i%3],0.07+r()*0.12,0.75); }
  // family & cat looking up (backs to camera)
  const look=TREE.clone().setY(0);
  const dad=person({h:1.74,coat:'#4f74c9',pants:'#3a3d4c',hair:'#2e2420',scarf:'#ffcf5a'}); dad.position.copy(o.dad||V(-0.6,0,-6.45));
  const mom=person({h:1.62,coat:'#e58a6a',pants:'#4a3f55',hair:'#5a3626',scarf:'#fff2d6'}); mom.position.copy(o.mom||V(0.42,0,-6.3));
  const girl=person({h:1.06,coat:'#ff9fc0',pants:'#8a6fc0',hair:'#3b2a22',hat:'#ff6f91',pigtails:true,armUp:1}); girl.position.copy(o.girl||V(-0.08,0,-6.55));
  for(const p of [dad,mom,girl]){ face(p,look); scene.add(p); }
  const cat=makeCat({pose:'lookup',eyes:'open',scale:1.45}); cat.position.copy(o.catPos||V(0.85,0,-6.5)); face(cat,look); scene.add(cat);
  return {M,tree,path};
}
function nightLight(scene,{h=0.4,moon=0.4}={}){ hemi(scene,'#93a9ff','#3a3452',h); sun(scene,{dir:V(0.5,-0.55,0.75),color:'#a9b8ff',intensity:moon,size:18,target:V(0.5,0,-6)}); }
Object.assign(SCENES,{
  's5-a':{ style:'real', fov:70, exposure:1.1, env:0.05, cam:{pos:V(0.35,0.55,-2.85),target:V(1.2,3.5,-10.2)}, ao:{radius:0.4,intensity:2.0}, dof:{focus:5.5,scale:0.3,max:8}, bloom:{strength:0.55,radius:0.45,threshold:0.88}, grade:{vig:0.28,sat:1.1},
    build:(scene)=>{ s5World(scene,{ceiling:true}); skyDome(scene,'night'); nightLight(scene); } },
  's5-b':{ style:'real', fov:46, exposure:1.15, env:0.05, cam:{pos:V(7.2,7.8,9.8),target:V(0.7,3.2,-5.2)}, ao:{radius:0.5,intensity:2.0}, bloom:{strength:0.6,radius:0.6,threshold:0.85}, grade:{vig:0.25,sat:1.08},
    build:(scene)=>{ s5World(scene,{ceiling:false,cutRight:0.5}); skyDome(scene,'night'); nightLight(scene); } },
  's5-c':{ style:'real', post:'watercolor', kuwa:5, fov:62, exposure:0.95, env:0.06, cam:{pos:V(1.5,0.6,-1.05),target:V(1.35,3.5,-10.2)}, bloom:{strength:0.7,radius:0.45,threshold:0.85}, bloom2:{strength:0.45,radius:0.35,threshold:0.95}, grade:{vig:0.18,sat:1.1,lift:[0.03,0.025,0.04]},
    build:(scene)=>{ s5World(scene,{ceiling:true,cableGlow:0.65,doorWide:true,noFlow:true,bs:1.7,li:0.4,bm:0.35}); skyDome(scene,'night'); nightLight(scene); } },
});
