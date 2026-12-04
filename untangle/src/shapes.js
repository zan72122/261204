import * as THREE from 'three';
// 2D shapes centered at origin, approx radius s
export function shape2D(kind,s=1){
  const sh=new THREE.Shape();
  if(kind==='star'){ const N=5, ri=0.5; const pts=[]; for(let i=0;i<N*2;i++){ const a=Math.PI/2+i*Math.PI/N; const r=(i%2?ri:1)*s; pts.push([Math.cos(a)*r,Math.sin(a)*r-0.05*s]); }
    const L=pts.length; const P=pts.map(p=>new THREE.Vector2(p[0],p[1]));
    for(let i=0;i<L;i++){ const p=P[i], prev=P[(i+L-1)%L], next=P[(i+1)%L]; const rr=(i%2?0.1:0.2)*s; const a=p.clone().add(prev.clone().sub(p).setLength(rr)); const b=p.clone().add(next.clone().sub(p).setLength(rr)); if(i===0)sh.moveTo(a.x,a.y); else sh.lineTo(a.x,a.y); sh.quadraticCurveTo(p.x,p.y,b.x,b.y); } sh.closePath();
    return sh; }
  if(kind==='heart'){ const k=s/1.0; sh.moveTo(0,-0.95*k); sh.bezierCurveTo(-0.15*k,-0.75*k,-1.0*k,-0.25*k,-1.0*k,0.25*k); sh.bezierCurveTo(-1.0*k,0.8*k,-0.35*k,1.0*k,0,0.55*k); sh.bezierCurveTo(0.35*k,1.0*k,1.0*k,0.8*k,1.0*k,0.25*k); sh.bezierCurveTo(1.0*k,-0.25*k,0.15*k,-0.75*k,0,-0.95*k); return sh; }
  if(kind==='triangle'){ const r=0.22*s; const P=[0,1,2].map(i=>{ const a=Math.PI/2+i*2*Math.PI/3; return new THREE.Vector2(Math.cos(a)*s*1.1,Math.sin(a)*s*1.1-0.15*s); });
    for(let i=0;i<3;i++){ const p=P[i], prev=P[(i+2)%3], next=P[(i+1)%3]; const a=p.clone().add(prev.clone().sub(p).setLength(r*1.6)); const b=p.clone().add(next.clone().sub(p).setLength(r*1.6)); if(i===0)sh.moveTo(a.x,a.y); else sh.lineTo(a.x,a.y); sh.quadraticCurveTo(p.x,p.y,b.x,b.y); } sh.closePath(); return sh; }
  if(kind==='square'){ const h=0.85*s, r=0.25*s; sh.moveTo(-h+r,-h); sh.lineTo(h-r,-h); sh.quadraticCurveTo(h,-h,h,-h+r); sh.lineTo(h,h-r); sh.quadraticCurveTo(h,h,h-r,h); sh.lineTo(-h+r,h); sh.quadraticCurveTo(-h,h,-h,h-r); sh.lineTo(-h,-h+r); sh.quadraticCurveTo(-h,-h,-h+r,-h); return sh; }
  if(kind==='moon'){ sh.absarc(0,0,s,Math.PI*0.35,Math.PI*1.65,false); sh.absarc(0.45*s,0,s*0.78,Math.PI*1.25,Math.PI*0.75,true); return sh; }
  sh.absarc(0,0,0.95*s,0,Math.PI*2,false); return sh;
}
export function shapePath(kind,s){ const sh=shape2D(kind,s); const p=new THREE.Path(); p.curves=sh.curves; p.currentPoint=sh.currentPoint; return p; }
export function extrude(kind,s,depth,bevel=0.2){ const g=new THREE.ExtrudeGeometry(shape2D(kind,s),{depth,bevelEnabled:bevel>0,bevelThickness:s*bevel*0.5,bevelSize:s*bevel*0.5,bevelSegments:4,curveSegments:24}); g.computeVertexNormals(); return g; }
export function ringShape(kind,s,w){ const outer=shape2D(kind,s+w); const inner=shape2D(kind,s); const hole=new THREE.Path(inner.getPoints(48).reverse()); outer.holes.push(hole); return outer; }
