import * as THREE from 'three';
import { TEX } from './tex.js';
import { noise3 } from './util.js';
export const ST={ style:'real', segMul:1 };
export function setStyle(s){ ST.style=s; ST.segMul = s==='paper'?0.28:1; }
export const seg=(n,min=3)=>Math.max(min,Math.round(n*ST.segMul));
// material factory. o: rough, metal, map, emissive, ei (emissive intensity), clear, transparent, opacity, side, sheen
export function mat(color,o={}){
  const c=new THREE.Color(color);
  const em=o.emissive!==undefined?new THREE.Color(o.emissive):new THREE.Color(0x000000);
  const common={ color:c, emissive:em, emissiveIntensity:o.ei??1, transparent:!!o.transparent, opacity:o.opacity??1, side:o.side??THREE.FrontSide, depthWrite:o.depthWrite??true };
  if(o.basic) return new THREE.MeshBasicMaterial({color:c, transparent:!!o.transparent, opacity:o.opacity??1, side:o.side??THREE.FrontSide, toneMapped:o.toneMapped??true, map:o.map||null, depthWrite:o.depthWrite??true, blending:o.blending??THREE.NormalBlending});
  if(ST.style==='paper'){
    const m=new THREE.MeshLambertMaterial({...common, map:o.keepMap&&o.map?o.map:TEX.paper(), flatShading:true});
    if(o.keepMap&&o.map){ m.map=o.map; }
    return m;
  }
  if(ST.style==='clay'){
    const m=new THREE.MeshPhysicalMaterial({...common, map:o.keepMap?o.map||null:(o.clayMap||null), roughness:o.glass?0.1:0.62, metalness:0, bumpMap:o.glass?null:TEX.clay(), bumpScale:o.bump??2.2, sheen:0.5, sheenRoughness:0.6, sheenColor:c.clone().lerp(new THREE.Color(1,1,1),0.6), clearcoat:o.glass?1:0.12, clearcoatRoughness:0.6 });
    m.color.offsetHSL(0,0.06,0.02); return m;
  }
  // real & watercolor base
  const m=new THREE.MeshPhysicalMaterial({...common, map:o.map||null, roughness:o.rough??0.6, metalness:o.metal??0, clearcoat:o.clear??0, clearcoatRoughness:o.clearRough??0.3, sheen:o.sheen??0, sheenRoughness:0.7, sheenColor:o.sheen?c.clone().lerp(new THREE.Color(1,1,1),0.4):new THREE.Color(0), bumpMap:o.bumpMap||null, bumpScale:o.bumpScale??1, roughnessMap:o.roughMap||null, envMapIntensity:o.env??1 });
  if(o.transmission){ m.transmission=o.transmission; m.thickness=o.thickness??0.05; m.ior=1.4; }
  return m;
}
// clay: give geometry handmade lumpiness (position-based so seams stay closed)
export function clayify(root,amp=0.006,freq=9){
  const n1=noise3(5),n2=noise3(6),n3=noise3(7);
  root.updateMatrixWorld(true);
  root.traverse(o=>{ if(!o.isMesh||o.userData.noClay||o.isInstancedMesh) return; const g=o.geometry; if(!g||g.userData.clayed) return; const p=g.attributes.position; if(!p) return;
    const v=new THREE.Vector3(); const w=new THREE.Vector3(); const s=o.userData.clayAmp??amp;
    for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i); w.copy(v).applyMatrix4(o.matrixWorld); const f=freq; v.x+=n1(w.x*f,w.y*f,w.z*f)*s/(o.scale.x||1); v.y+=n2(w.x*f,w.y*f,w.z*f)*s/(o.scale.y||1); v.z+=n3(w.x*f,w.y*f,w.z*f)*s/(o.scale.z||1); p.setXYZ(i,v.x,v.y,v.z); }
    p.needsUpdate=true; g.computeVertexNormals(); g.userData.clayed=true; });
}
