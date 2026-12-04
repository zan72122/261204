import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { canvasTex, radialGlow } from './tex.js';
import { V, rng } from './util.js';
import { ROOM } from './room.js';
export function bgGradient(scene,top,bottom,mid){ scene.background=canvasTex(16,512,(g,w,h)=>{ const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,top); if(mid)gr.addColorStop(0.55,mid); gr.addColorStop(1,bottom); g.fillStyle=gr; g.fillRect(0,0,w,h); }); }
export function sun(scene,{dir=V(-0.62,-0.5,1),color='#ffe2ae',intensity=3,size=6,target=V(0,0,0)}={}){ const L=new THREE.DirectionalLight(color,intensity); const d=dir.clone().normalize(); L.position.copy(target.clone().sub(d.clone().multiplyScalar(12))); L.target.position.copy(target); scene.add(L); scene.add(L.target);
  L.castShadow=true; L.shadow.mapSize.set(4096,4096); const c=L.shadow.camera; c.left=-size;c.right=size;c.top=size;c.bottom=-size;c.near=0.5;c.far=30; L.shadow.bias=-0.0004; L.shadow.normalBias=0.02; L.shadow.radius=3; return L; }
export function hemi(scene,sky,ground,i){ const h=new THREE.HemisphereLight(sky,ground,i); scene.add(h); return h; }
export function windowArea(scene,{color='#fff0d8',intensity=4}={}){ RectAreaLightUniformsLib.init(); const [d0,d1]=ROOM.door; const L=new THREE.RectAreaLight(color,intensity,d1-d0,ROOM.doorH); L.position.set((d0+d1)/2,ROOM.doorH/2,-ROOM.Z+0.2); L.lookAt((d0+d1)/2,ROOM.doorH/2,2); scene.add(L); return L; }
// fake volumetric light sheet from window gap along dir
export function beam(scene,{x=1.55,w=0.1,y0=0.15,y1=2.0,z=-2.32,dir=V(-0.62,-0.5,1),opacity=0.22,color='#ffe9c2',motes=260,seed=4}={}){
  const g=new THREE.Group(); const d=dir.clone(); const tex=canvasTex(64,256,(c,W,H)=>{ const gr=c.createLinearGradient(0,0,0,H); gr.addColorStop(0,'rgba(255,255,255,0.9)'); gr.addColorStop(0.6,'rgba(255,255,255,0.45)'); gr.addColorStop(1,'rgba(255,255,255,0.0)'); c.fillStyle=gr; c.fillRect(0,0,W,H); const g2=c.createLinearGradient(0,0,W,0); g2.addColorStop(0,'rgba(0,0,0,1)'); g2.addColorStop(0.15,'rgba(0,0,0,0)'); g2.addColorStop(0.85,'rgba(0,0,0,0)'); g2.addColorStop(1,'rgba(0,0,0,1)'); c.globalCompositeOperation='destination-out'; c.fillStyle=g2; c.fillRect(0,0,W,H); },{srgb:false});
  const m=new THREE.MeshBasicMaterial({color,map:tex,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:true});
  for(let s=0;s<5;s++){ const xo=x+(s/4-0.5)*w; const A=V(xo,y1,z), B=V(xo,y0,z); const tA=A.y/-d.y, tB=B.y/-d.y; const A2=A.clone().add(d.clone().multiplyScalar(tA)), B2=B.clone().add(d.clone().multiplyScalar(tB));
    const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute([A.x,A.y,A.z,B.x,B.y,B.z,B2.x,B2.y,B2.z,A2.x,A2.y,A2.z],3)); geo.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2)); geo.setIndex([0,1,2,0,2,3]);
    const me=new THREE.Mesh(geo,m); me.userData.noDepth=true; me.renderOrder=10; g.add(me); }
  const r=rng(seed); const pos=[]; for(let i=0;i<motes;i++){ const yy=y0+r()*(y1-y0); const t=r()*yy/-d.y; const p=V(x+(r()-0.5)*w*1.5,yy,z).add(d.clone().multiplyScalar(t)); pos.push(p.x,p.y,p.z); }
  const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); const pts=new THREE.Points(pg,new THREE.PointsMaterial({map:radialGlow(),color:'#fff3d6',size:0.022,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false})); pts.userData.noDepth=true; g.add(pts);
  scene.add(g); return g; }
export function glowSprite(scene,pos,color,size,opacity=0.6){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:radialGlow(),color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false})); s.position.copy(pos); s.scale.set(size,size,1); s.userData.noDepth=true; scene.add(s); return s; }
