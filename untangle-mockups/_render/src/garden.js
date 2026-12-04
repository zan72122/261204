import * as THREE from 'three';
import { mat, seg, ST } from './mat.js';
import { TEX, canvasTex, radialGlow } from './tex.js';
import { mesh, rbox, sphere, cyl, tube, outlet, KINDS } from './parts.js';
import { V, rng, noise3 } from './util.js';
import { ROOM } from './room.js';
export const TREE=V(1.5,0,-10.2);
export function sky(scene,mode){ const stops={ day:['#7cc4ff','#cfeeff','#fff6e0'], golden:['#6d8fd6','#ffc78f','#ffe7b5'], night:['#0c1640','#2b2f7a','#5a4a9a'] }[mode];
  scene.background=canvasTex(16,512,(g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,stops[0]); gr.addColorStop(0.62,stops[1]); gr.addColorStop(1,stops[2]); g.fillStyle=gr; g.fillRect(0,0,w,h); }); }
export function skyDome(scene,mode,{stars=true}={}){ const stops={ day:['#5fb2ff','#bfe6ff','#eaf7ff'], golden:['#7f9be0','#ffbf8a','#ffd9a8'], night:['#081236','#1d2a6e','#4a3f8f'] }[mode];
  const tex=canvasTex(8,512,(g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,stops[0]); gr.addColorStop(0.45,stops[1]); gr.addColorStop(0.5,stops[2]); gr.addColorStop(1,stops[2]); g.fillStyle=gr; g.fillRect(0,0,w,h); });
  const d=new THREE.Mesh(new THREE.SphereGeometry(150,48,32),new THREE.MeshBasicMaterial({map:tex,side:THREE.BackSide,fog:false,depthWrite:false})); d.userData.noDepth=true; d.renderOrder=-1; scene.add(d);
  if(mode==='night'&&stars){ const r=rng(17); const pos=[], col=[]; for(let i=0;i<900;i++){ const a=r()*Math.PI*2, e=0.08+Math.pow(r(),0.8)*1.3; const p=V(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)).multiplyScalar(140); pos.push(p.x,p.y,p.z); const c=new THREE.Color().setHSL(0.12+r()*0.5,0.6,0.85); col.push(c.r,c.g,c.b); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); const pts=new THREE.Points(g,new THREE.PointsMaterial({size:1.1,map:radialGlow(),vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})); pts.userData.noDepth=true; scene.add(pts);
    const moon=new THREE.Mesh(new THREE.SphereGeometry(4.5,32,24),new THREE.MeshBasicMaterial({color:new THREE.Color(1.05,1.02,0.85),fog:false})); moon.scale.setScalar(0.7); moon.position.set(-60,62,-95); scene.add(moon); }
  return d; }
export function lawn(scene,{z0=-ROOM.Z-ROOM.T,size=60,y=-0.012}={}){ const t=TEX.grass().clone(); t.needsUpdate=true; t.repeat.set(size/3,size/3);
  const m=ST.style==='real'?mat('#ffffff',{map:t,rough:0.95}):mat('#7fc46a'); const g=mesh(new THREE.PlaneGeometry(size,size),m,V(0,y,z0-size/2),{cast:false,rot:[-Math.PI/2,0,0]}); scene.add(g);
  // stepping stones toward tree
  const r=rng(3); const sm=mat('#d9d2c4',{rough:0.9}); for(let i=0;i<7;i++){ const t=(i+0.5)/7; const p=V(0.6,0,-3.7).lerp(TREE.clone().add(V(-1.6,0,2.4)),t); const s=mesh(cyl(0.26+r()*0.06,0.28,0.05,24),sm,p.add(V((r()-0.5)*0.2,0.01,0))); s.scale.z=0.8; scene.add(s); }
  // fence
  const fm=mat('#f4efe4',{rough:0.7}); const fz=-17; for(let x=-14;x<=14;x+=0.32){ scene.add(mesh(rbox(0.12,1.0,0.04,0.03),fm,V(x,0.5,fz))); } scene.add(mesh(new THREE.BoxGeometry(28.5,0.06,0.03),fm,V(0,0.7,fz+0.03))); scene.add(mesh(new THREE.BoxGeometry(28.5,0.06,0.03),fm,V(0,0.3,fz+0.03)));
  for(const sx of [-1,1]) for(let z=-3;z>fz;z-=0.32) scene.add(mesh(rbox(0.04,1.0,0.12,0.03),fm,V(sx*9.5,0.5,z)));
  // hedges & flowers
  const hm=ST.style==='real'?mat('#ffffff',{map:TEX.leaves(),rough:0.9}):mat('#5aa85a'); for(const [x,z,s] of [[-6,-15.8,1.3],[-3.8,-16,1.0],[5.5,-15.8,1.2],[7.6,-15.5,1.4],[-8.5,-8,1.1],[8.6,-6,1.0],[-8.4,-12,1.3]]){ const b=mesh(sphere(s,24,18),hm,V(x,s*0.65,z)); b.scale.y=0.8; scene.add(b); }
  const fc=['#ff7aa0','#ffd54a','#ffffff','#b48cff']; for(let k=0;k<6;k++){ const bx=-7+k*0.9, bz=-6-r()*6; scene.add(mesh(sphere(0.35,16,12),mat('#5aa85a',{rough:0.9}),V(bx,0.2,bz),{scale:[1,0.6,1]})); for(let i=0;i<9;i++) scene.add(mesh(sphere(0.07,10,8),mat(fc[(i+k)%4],{rough:0.6}),V(bx+(r()-0.5)*0.55,0.36+r()*0.08,bz+(r()-0.5)*0.55))); }
}
// big tree with canopy; lit: illumination on
export function bigTree(scene,{lit=false,pos=TREE,seed=5,bulbs=2200,li=1,bs=1,bm=1}={}){ const g=new THREE.Group(); g.position.copy(pos); scene.add(g); const r=rng(seed); const n3=noise3(seed);
  const bark=mat('#7a5638',{rough:0.9}); const branches=[]; 
  const trunk=[V(0,0,0),V(0.1,0.9,0.05),V(-0.05,1.8,0),V(0.05,2.5,0.05)]; g.add(mesh(tube(trunk,0.5,{rseg:20,taper:t=>1.15-0.55*t}),bark));
  for(let i=0;i<5;i++){ const a=i*1.3+r(); g.add(mesh(tube([V(0,0.4,0),V(Math.cos(a)*0.5,0.12,Math.sin(a)*0.5),V(Math.cos(a)*0.9,0.03,Math.sin(a)*0.9)],0.16,{rseg:10,taper:t=>1-0.7*t}),bark)); }
  const main=[]; for(let i=0;i<7;i++){ const a=i/7*Math.PI*2+r()*0.4; const el=0.35+r()*0.4; const L=2.4+r()*1.2; const p0=V(0,1.9+r()*0.5,0); const p1=p0.clone().add(V(Math.cos(a)*L*0.45,L*0.45*el+0.4,Math.sin(a)*L*0.45)); const p2=p0.clone().add(V(Math.cos(a)*L,L*el+0.9,Math.sin(a)*L)); main.push([p0,p1,p2]); g.add(mesh(tube([p0,p1,p2],0.2,{rseg:12,taper:t=>1-0.7*t}),bark)); }
  // canopy clumps
  const leafM=ST.style==='real'?mat('#ffffff',{map:TEX.leaves(),rough:0.85,sheen:0.3}):mat(lit?'#3f7f52':'#5cae58',{rough:0.85});
  const clumps=[]; const cc=V(0,4.5,0); for(let i=0;i<46;i++){ const u=r()*Math.PI*2, v=Math.acos(1-2*Math.pow(r(),0.8)*0.9); const R=2.9*(0.55+0.45*r()); const p=V(Math.sin(v)*Math.cos(u)*R*1.15,Math.cos(v)*R*0.75,Math.sin(v)*Math.sin(u)*R*1.15).add(cc); if(p.y<2.9) p.y=2.9+r()*0.5; const s=0.9+r()*0.7; clumps.push([p,s]); }
  for(const [p,s] of clumps){ const sg=sphere(s,ST.style==='paper'?20:32,ST.style==='paper'?14:24); const pp=sg.attributes.position; const v=new THREE.Vector3(); for(let k=0;k<pp.count;k++){ v.fromBufferAttribute(pp,k); const w=v.clone().add(p); const d=1+0.18*n3(w.x*1.6,w.y*1.6,w.z*1.6)+0.06*n3(w.x*5,w.y*5,w.z*5); v.multiplyScalar(d); pp.setXYZ(k,v.x,v.y,v.z);} sg.computeVertexNormals(); const m=mesh(sg,leafM,p); g.add(m); }
  // bulbs on clump surfaces
  const cols=lit?['#fff2c8','#fff2c8','#ffe7a0','#ffd04a','#ff7aa0','#7ad7ff','#9bff8a','#c79bff','#ff9a5a','#fff2c8']:['#f2f2f2'];
  const ig=sphere(1,10,8); const im=lit?new THREE.MeshBasicMaterial({color:new THREE.Color(1,1,1),toneMapped:false}):mat('#ffffff',{rough:0.15,clear:1,transparent:true,opacity:0.85});
  const inst=new THREE.InstancedMesh(ig,im,bulbs); const M4=new THREE.Matrix4(); const q=new THREE.Quaternion(); const c=new THREE.Color(); let n=0;
  const worldBulbs=[];
  while(n<bulbs){ const [p,s]=clumps[Math.floor(r()*clumps.length)]; const d=V(r()*2-1,r()*2-1,r()*2-1).normalize(); if(d.y<-0.6) continue; const bp=p.clone().add(d.multiplyScalar(s*(1.02+0.1*r()))); if(bp.distanceTo(cc)<1.8) continue; const sz=(lit?0.045+r()*0.03:0.04)*bs; M4.compose(bp,q,V(sz,sz,sz)); inst.setMatrixAt(n,M4); c.set(cols[Math.floor(r()*cols.length)]); if(lit) c.multiplyScalar((4.5+r()*3)*bm); inst.setColorAt(n,c); worldBulbs.push(bp); n++; }
  inst.instanceMatrix.needsUpdate=true; if(inst.instanceColor) inst.instanceColor.needsUpdate=true; inst.castShadow=false; g.add(inst);
  // garland strings spiraling around canopy
  const wm=mat('#3b3b2e',{rough:0.6}); const gpts=[]; for(let t=0;t<=1;t+=0.002){ const a=t*Math.PI*2*5.5; const yy=2.9+t*4.4; const rr=3.4*Math.sin(Math.PI*(0.15+0.8*(1-t)))+0.4; gpts.push(V(Math.cos(a)*rr,yy+Math.sin(a*3)*0.12,Math.sin(a)*rr)); }
  g.add(mesh(tube(gpts,0.012,{rseg:5,tseg:900}),wm,null,{cast:false}));
  const gi=new THREE.InstancedMesh(ig,im,500); for(let i=0;i<500;i++){ const P=gpts[Math.floor(i/500*(gpts.length-1))]; M4.compose(P.clone().add(V(0,-0.05,0)),q,V(0.05*bs,0.05*bs,0.05*bs)); gi.setMatrixAt(i,M4); c.set(lit?['#ffe7a0','#ff7aa0','#7ad7ff','#9bff8a','#ffd04a'][i%5]:'#ffffff'); if(lit)c.multiplyScalar(6*bm); gi.setColorAt(i,c); } gi.instanceMatrix.needsUpdate=true; if(gi.instanceColor)gi.instanceColor.needsUpdate=true; g.add(gi);
  // star on top
  const st=new THREE.ExtrudeGeometry((()=>{ const sh=new THREE.Shape(); for(let i=0;i<10;i++){ const a=Math.PI/2+i*Math.PI/5; const rr=i%2?0.22:0.5; i?sh.lineTo(Math.cos(a)*rr,Math.sin(a)*rr):sh.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);} sh.closePath(); return sh; })(),{depth:0.12,bevelEnabled:true,bevelThickness:0.04,bevelSize:0.04,bevelSegments:3});
  const star=mesh(st,lit?new THREE.MeshBasicMaterial({color:new THREE.Color(6,5,2),toneMapped:false}):mat('#ffd54a',{rough:0.3,metal:0.3}),V(0,8.1,0)); star.rotation.y=0.4; g.add(star);
  if(lit){ const lc=[['#ffd9a0',6,V(0,5.5,3.6)],['#ff9ad0',4,V(-3.4,5.5,1.2)],['#9ad8ff',4,V(3.4,5.5,1.2)],['#ffc070',5,V(0,2.4,2.6)]]; for(const [col,i,p] of lc){ const L=new THREE.PointLight(col,i*li*0.45,0,2); L.position.copy(p); g.add(L);} const L=new THREE.PointLight('#ffd9a0',34*li,0,2); L.position.set(0,3.6,5.5); g.add(L); const L2=new THREE.PointLight('#ffc98a',10*li,0,2); L2.position.set(0.3,1.6,2.2); g.add(L2); }
  // socket post at tree base (gold star)
  const post=new THREE.Group(); post.position.set(-0.4,0,1.6); g.add(post); post.add(mesh(rbox(0.36,0.75,0.2,0.05),mat('#b9895a',{rough:0.7}),V(0,0.375,0))); const o=outlet('tree',{glow:lit?2:0.8,lit:true}); o.position.set(0,0.48,0.1); post.add(o); post.rotation.y=0.25;
  g.userData.socket=post.localToWorld?null:null; g.updateMatrixWorld(true); g.userData.socketPos=o.getWorldPosition(new THREE.Vector3()); g.userData.socketN=V(0,0,1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
  return g; }
// house exterior around the back wall (seen from garden)
export function houseExterior(scene,{lit=true,facade=true}={}){ const {X,Z,H,T}=ROOM; const z=-Z-T-0.002; const sm=mat('#f3e3c8',{rough:0.85}); const [d0,d1]=ROOM.door;
  const g=new THREE.Group(); scene.add(g); const W=14; 
  const wall=(x0,x1,y0,y1)=>g.add(mesh(new THREE.BoxGeometry(x1-x0,y1-y0,0.04),sm,V((x0+x1)/2,(y0+y1)/2,z-0.02)));
  if(facade){ wall(-W/2,d0,0,5.4); wall(d1,W/2,0,5.4); wall(d0,d1,ROOM.doorH,5.4);
  g.add(mesh(new THREE.BoxGeometry(W+1,0.22,1.4),mat('#7d5a4a',{rough:0.7}),V(0,5.5,z-0.6)));
  // upstairs windows lit
  for(const x of (facade?[-4.5,-1.5,4.5]:[])){ g.add(mesh(rbox(1.1,0.9,0.08,0.03),mat('#fbfaf6'),V(x,3.9,z-0.04))); g.add(mesh(new THREE.PlaneGeometry(0.95,0.75),lit?new THREE.MeshBasicMaterial({color:new THREE.Color(2.2,1.6,0.9)}):mat('#9fc6e8',{rough:0.1}),V(x,3.9,z-0.09),{cast:false,rot:[0,Math.PI,0]})); }
  // left window of living room (another lit window)
  if(facade) g.add(mesh(rbox(1.4,1.1,0.08,0.03),mat('#fbfaf6'),V(-1.6,1.3,z-0.04))); if(facade) g.add(mesh(new THREE.PlaneGeometry(1.25,0.95),lit?new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,1.7,0.9)}):mat('#9fc6e8',{rough:0.1}),V(-1.6,1.3,z-0.09),{cast:false,rot:[0,Math.PI,0]})); }
  // wooden deck (engawa)
  const dm=mat('#c9935e',{rough:0.6,map:ST.style==='real'?TEX.wood():null}); g.add(mesh(rbox(5.2,0.1,1.3,0.02),dm,V(1.4,-0.045,z-0.66)));
  if(lit){ const L=new THREE.PointLight('#ffc27a',8,0,2); L.position.set(1.5,1.4,z-1.2); g.add(L); }
  return g; }
// string lights along the fences (night)
export function fairyLights(scene,{z=-17,side=9.5}={}){ const pts=[]; const span=(a,b,sag,n)=>{ for(let i=0;i<n;i++){ const t=i/n; const p=a.clone().lerp(b,t); p.y-=Math.sin(Math.PI*t)*sag; pts.push(p);} };
  const fz=z+0.07; for(let x=-side;x<side-0.01;x+=1.9) span(V(x,1.06,fz),V(x+1.9,1.06,fz),0.24,9);
  for(const sx of [-1,1]) for(let zz=-6.5;zz>z+0.01;zz-=1.75) span(V(sx*(side-0.07),1.06,zz),V(sx*(side-0.07),1.06,zz-1.75),0.2,6);
  const cols=['#ffe7a0','#ff7aa0','#7ad7ff','#9bff8a','#ffd04a','#c79bff'];
  const inst=new THREE.InstancedMesh(sphere(1,10,8),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}),pts.length); const M4=new THREE.Matrix4(), q=new THREE.Quaternion(), c=new THREE.Color();
  pts.forEach((p,i)=>{ M4.compose(p,q,V(0.05,0.05,0.05)); inst.setMatrixAt(i,M4); c.set(cols[i%cols.length]).multiplyScalar(3.5); inst.setColorAt(i,c); });
  inst.instanceMatrix.needsUpdate=true; if(inst.instanceColor) inst.instanceColor.needsUpdate=true; inst.castShadow=false; scene.add(inst); return inst; }
// round garden lanterns that light the lawn
export function lanterns(scene,list){ const pm=mat('#4a4038',{rough:0.6}); for(const [x,z] of list){ scene.add(mesh(cyl(0.035,0.045,0.5,12),pm,V(x,0.25,z))); scene.add(mesh(sphere(0.13,20,14),new THREE.MeshBasicMaterial({color:new THREE.Color(3.2,2.3,1.1)}),V(x,0.6,z),{cast:false}));
  const L=new THREE.PointLight('#ffc77a',4,0,2); L.position.set(x,0.7,z); scene.add(L); } }
