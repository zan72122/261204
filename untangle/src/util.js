import * as THREE from 'three';
export function rng(seed){ let s=seed>>>0; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
export const V=(x,y,z)=>new THREE.Vector3(x,y,z);
export const lerp=(a,b,t)=>a+(b-a)*t;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// tileable value noise
export function tileNoise(seed){
  const r=rng(seed); const N=256; const vals=new Float32Array(N*N); for(let i=0;i<N*N;i++)vals[i]=r();
  return (x,y,p,o=0)=>{ const xi=Math.floor(x), yi=Math.floor(y); let xf=x-xi, yf=y-yi;
    const a=((xi%p)+p)%p, b=((yi%p)+p)%p, a1=(a+1)%p, b1=(b+1)%p;
    const ox=(o*57)%N, oy=(o*31)%N;
    const g=(i,j)=>vals[((j+oy)%N)*N+((i+ox)%N)];
    xf=xf*xf*(3-2*xf); yf=yf*yf*(3-2*yf);
    const v0=g(a,b)+(g(a1,b)-g(a,b))*xf, v1=g(a,b1)+(g(a1,b1)-g(a,b1))*xf; return v0+(v1-v0)*yf; };
}
export function fbm(n,u,v,oct=4,base=4){ let s=0,amp=0.5,f=base,norm=0; for(let o=0;o<oct;o++){ s+=amp*n(u*f,v*f,f,o); norm+=amp; amp*=0.5; f*=2;} return s/norm; }
// 3D value noise (non tiled) for vertex displacement
export function noise3(seed){ const r=rng(seed); const N=64; const vals=new Float32Array(N*N*N); for(let i=0;i<vals.length;i++)vals[i]=r()*2-1;
  const g=(i,j,k)=>vals[(((k%N)+N)%N)*N*N+(((j%N)+N)%N)*N+(((i%N)+N)%N)];
  return (x,y,z)=>{ const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z); let xf=x-xi,yf=y-yi,zf=z-zi; xf=xf*xf*(3-2*xf);yf=yf*yf*(3-2*yf);zf=zf*zf*(3-2*zf);
    const L=(a,b,t)=>a+(b-a)*t;
    return L(L(L(g(xi,yi,zi),g(xi+1,yi,zi),xf),L(g(xi,yi+1,zi),g(xi+1,yi+1,zi),xf),yf),L(L(g(xi,yi,zi+1),g(xi+1,yi,zi+1),xf),L(g(xi,yi+1,zi+1),g(xi+1,yi+1,zi+1),xf),yf),zf); };
}
export function lookRotY(from,to){ return Math.atan2(to.x-from.x,to.z-from.z); }
