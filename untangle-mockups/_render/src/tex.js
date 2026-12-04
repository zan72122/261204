import * as THREE from 'three';
import { rng, tileNoise, fbm, clamp } from './util.js';
const cache={};
export function canvasTex(w,h,draw,{srgb=true}={}){ const c=document.createElement('canvas'); c.width=w;c.height=h; const g=c.getContext('2d'); draw(g,w,h,c); const t=new THREE.CanvasTexture(c); if(srgb)t.colorSpace=THREE.SRGBColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; return t; }
function pix(w,h,fn,{srgb=true}={}){ return canvasTex(w,h,(g)=>{ const im=g.createImageData(w,h); const d=im.data; for(let y=0;y<h;y++)for(let x=0;x<w;x++){ const c=fn(x/w,y/h,x,y); const i=(y*w+x)*4; d[i]=clamp(c[0],0,255);d[i+1]=clamp(c[1],0,255);d[i+2]=clamp(c[2],0,255);d[i+3]=c[3]??255; } g.putImageData(im,0,0); },{srgb}); }
function memo(k,f){ return cache[k]||(cache[k]=f()); }
const hex=(h)=>{const c=new THREE.Color(h);return [c.r*255,c.g*255,c.b*255];};

export const TEX={
  wood:()=>memo('wood',()=>{ const n=tileNoise(11), r=rng(5); const rows=10; const cols=[]; for(let i=0;i<rows;i++){ cols.push({off:r(), segs:[r()*0.5+0.35], tone:[0.92+r()*0.16, r()]}); }
    return pix(1024,1024,(u,v)=>{ const row=Math.floor(v*rows); const rv=v*rows-row; const R=cols[row];
      const segL=0.5; const uu=(u+R.off)%1; const seg=Math.floor(uu/segL); const su=(uu%segL)/segL; const tone=R.tone[0]*(seg%2?1.04:0.97);
      const grain=fbm(n,u*1,v*rows*0.25+row*0.37,4,4); const lines=0.5+0.5*Math.sin((rv*7+grain*9+row*3.1)*3.1);
      let base=[201,150,102]; const k=tone*(0.9+0.12*lines)*(0.94+0.12*fbm(n,u*4+row,v*4,3,8));
      let c=base.map(x=>x*k);
      const gap=Math.min(rv,1-rv)*rows*1024/10; if(gap<1.2){ c=c.map(x=>x*0.55);} const eg=Math.min(su,1-su)*segL*1024; if(eg<1.0) c=c.map(x=>x*0.6);
      return c; }); }),
  wall:()=>memo('wall',()=>{ const n=tileNoise(21); return pix(512,512,(u,v)=>{ const s=0.5+0.5*Math.sin(u*Math.PI*2*16); const k=0.97+0.03*s*0.6+0.04*(fbm(n,u,v,4,16)-0.5); return hex('#f3e9da').map(x=>x*k); }); }),
  fabric:()=>memo('fabric',()=>{ const n=tileNoise(31); return pix(256,256,(u,v,x,y)=>{ const w=((x+y)%2?1:0.96)*(0.96+0.08*fbm(n,u,v,3,32)); return [255*w,255*w,255*w]; }); }),
  paper:()=>memo('paper',()=>{ const n=tileNoise(41); const r=rng(9); return canvasTex(1024,1024,(g,w,h)=>{ const im=g.createImageData(w,h); const d=im.data; for(let y=0;y<h;y++)for(let x=0;x<w;x++){ const u=x/w,v=y/h; const k=0.93+0.05*fbm(n,u,v,5,8)+0.03*(n(u*256,v*256,256)-0.5); const i=(y*w+x)*4; d[i]=d[i+1]=d[i+2]=255*k; d[i+3]=255;} g.putImageData(im,0,0);
      g.globalAlpha=0.035; g.strokeStyle='#000'; for(let i=0;i<700;i++){ const x=r()*w,y=r()*h,a=r()*6.28,l=6+r()*22; g.lineWidth=0.6+r(); g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+Math.cos(a+0.6)*l*0.5,y+Math.sin(a+0.6)*l*0.5,x+Math.cos(a)*l,y+Math.sin(a)*l); g.stroke(); }
      g.globalAlpha=0.1; g.strokeStyle='#fff'; for(let i=0;i<900;i++){ const x=r()*w,y=r()*h,a=r()*6.28,l=6+r()*22; g.lineWidth=0.8; g.beginPath(); g.moveTo(x,y); g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l); g.stroke(); } }); }),
  clay:()=>memo('clay',()=>{ const n=tileNoise(51); const r=rng(13); return canvasTex(1024,1024,(g,w,h)=>{ const im=g.createImageData(w,h); const d=im.data; for(let y=0;y<h;y++)for(let x=0;x<w;x++){ const u=x/w,v=y/h; const k=0.5+0.35*(fbm(n,u,v,5,6)-0.5)+0.12*(n(u*128,v*128,128)-0.5); const i=(y*w+x)*4; d[i]=d[i+1]=d[i+2]=255*k; d[i+3]=255;} g.putImageData(im,0,0);
      // fingerprints / tool marks
      for(let f=0;f<26;f++){ const cx=r()*w, cy=r()*h, R=18+r()*30; g.globalAlpha=0.12; for(let k=0;k<9;k++){ g.strokeStyle=k%2?'#000':'#fff'; g.lineWidth=2.2; g.beginPath(); g.ellipse(cx,cy,R*(0.3+k*0.1),R*(0.22+k*0.08),r()*3,0,Math.PI*(1.2+r()*0.8)); g.stroke(); } }
      g.globalAlpha=0.08; for(let i=0;i<120;i++){ g.strokeStyle=i%2?'#000':'#fff'; g.lineWidth=1+r()*3; const x=r()*w,y=r()*h,a=r()*6.28,l=20+r()*80; g.beginPath(); g.moveTo(x,y); g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l); g.stroke(); } },{srgb:false}); }),
  grass:()=>memo('grass',()=>{ const n=tileNoise(61); return pix(1024,1024,(u,v)=>{ const k=0.75+0.35*fbm(n,u,v,5,8)+0.12*(n(u*512,v*512,512)-0.5); const y=0.85+0.3*fbm(n,u+0.3,v,3,4); return [96*k*y,168*k,74*k]; }); }),
  leaves:()=>memo('leaves',()=>{ const n=tileNoise(71); const r=rng(3); return canvasTex(512,512,(g,w,h)=>{ g.fillStyle='#4f9a4a'; g.fillRect(0,0,w,h); for(let i=0;i<2600;i++){ const x=r()*w,y=r()*h,a=r()*6.28; const l=8+r()*10; const t=r(); g.fillStyle=`hsl(${95+t*40},${45+r()*20}%,${28+r()*28}%)`; g.beginPath(); g.ellipse(x,y,l,l*0.45,a,0,6.28); g.fill(); } }); }),
  rug:()=>memo('rug',()=>{ const n=tileNoise(81); const ring=['#efe3cf','#e7b9a3','#efe3cf','#b9cfa9','#efe3cf','#f1cf86','#efe3cf','#9fc3d6','#efe3cf']; return pix(1024,1024,(u,v)=>{ const dx=u-0.5,dy=v-0.5; const rr=Math.sqrt(dx*dx+dy*dy)*2; const idx=Math.min(ring.length-1,Math.floor(rr*ring.length*0.98)); let c=hex(ring[idx]); const fz=0.9+0.18*fbm(n,u,v,4,64); return c.map(x=>x*fz); }); }),
  futon:()=>memo('futon',()=>{ const r=rng(8); return canvasTex(1024,1024,(g,w,h)=>{ const cols=['#f6a6b2','#fbd3c8','#f4c27a','#f6a6b2','#fde7d8','#f08a9a']; const N=6; for(let i=0;i<N;i++)for(let j=0;j<N;j++){ g.fillStyle=cols[(i*7+j*3)%cols.length]; g.fillRect(i*w/N,j*h/N,w/N+1,h/N+1); g.fillStyle='rgba(255,255,255,0.85)'; for(let k=0;k<4;k++){ const cx=i*w/N+r()*w/N, cy=j*h/N+r()*h/N; for(let p=0;p<5;p++){ g.beginPath(); g.arc(cx+Math.cos(p*1.256)*7,cy+Math.sin(p*1.256)*7,5,0,6.28); g.fill(); } g.fillStyle='rgba(255,210,90,0.95)'; g.beginPath(); g.arc(cx,cy,4,0,6.28); g.fill(); g.fillStyle='rgba(255,255,255,0.85)'; } }
      g.strokeStyle='rgba(120,60,60,0.25)'; g.lineWidth=3; g.setLineDash([10,8]); for(let i=0;i<=N;i++){ g.beginPath(); g.moveTo(i*w/N,0); g.lineTo(i*w/N,h); g.stroke(); g.beginPath(); g.moveTo(0,i*h/N); g.lineTo(w,i*h/N); g.stroke(); } }); }),
  catFur:()=>memo('catfur',()=>{ const n=tileNoise(91); return pix(1024,512,(u,v)=>{ // u around (0.75 = back), v along body
      const back=Math.max(0,Math.cos((u-0.75)*Math.PI*2)); const s=Math.sin(v*Math.PI*2*7+ (fbm(n,u,v,3,4)-0.5)*5); const stripe=Math.max(0,s)**3*smooth(0.15,0.55,back);
      const base=hex('#f4a557'), dark=hex('#d9772f'), belly=hex('#fff2e2'); const bellyK=Math.max(0,Math.cos((u-0.25)*Math.PI*2)); const bk=smooth(0.55,0.85,bellyK);
      let c=base.map((x,i)=>x+(dark[i]-x)*stripe*0.85); c=c.map((x,i)=>x+(belly[i]-x)*bk); const fz=0.95+0.1*fbm(n,u,v,3,64); return c.map(x=>x*fz); }); }),
  catTail:()=>memo('cattail',()=>{ return pix(512,64,(u,v)=>{ const s=Math.sin(u*Math.PI*2*6); const stripe=Math.max(0,s)**3; const base=hex('#f4a557'), dark=hex('#d9772f'); return base.map((x,i)=>x+(dark[i]-x)*stripe*0.8); }); }),
  catHead:()=>memo('cathead',()=>{ return pix(512,256,(u,v)=>{ // sphere uv: u=0.25 front, v=0 top
      const base=hex('#f4a557'), dark=hex('#d9772f'); let k=0; const du=Math.abs(u-0.25); if(v<0.34&&du<0.07){ const s=Math.sin((u-0.25)*Math.PI*2*36); k=Math.max(0,s)**2*smooth(0.34,0.12,v); }
      const side=Math.min(Math.abs(u-0.02),Math.abs(u-0.48)); if(v>0.35&&v<0.55&&side<0.08){ k=Math.max(k,0.7*Math.max(0,Math.sin(v*Math.PI*2*10))**2);} 
      return base.map((x,i)=>x+(dark[i]-x)*k*0.85); }); }),
  rainbow:()=>memo('rainbow',()=>canvasTex(1024,64,(g,w,h)=>{ const cols=['#ff5a7a','#ffa03a','#ffd93d','#5fd36a','#3da5ff','#9b6bff']; const N=48; for(let i=0;i<N;i++){ g.fillStyle=cols[i%cols.length]; g.beginPath(); const x=i*w/N; g.moveTo(x,0); g.lineTo(x+w/N,0); g.lineTo(x+w/N+w/N*0.8,h); g.lineTo(x+w/N*0.8,h); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x-w,0); g.lineTo(x-w+w/N,0); g.lineTo(x-w+w/N*1.8,h); g.lineTo(x-w+w/N*0.8,h); g.fill(); } })),
};
function smooth(a,b,x){ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); }

// TV screen faces
export function tvScreen(awake){ return canvasTex(1024,576,(g,w,h)=>{
  if(!awake){ const gr=g.createLinearGradient(0,0,w,h); gr.addColorStop(0,'#1c2028'); gr.addColorStop(1,'#11141a'); g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.strokeStyle='#4a5160'; g.lineWidth=16; g.lineCap='round'; for(const s of [-1,1]){ g.beginPath(); g.arc(w/2+s*170,h*0.42,70,Math.PI*0.15,Math.PI*0.85); g.stroke(); }
    g.beginPath(); g.arc(w/2,h*0.66,26,Math.PI*0.2,Math.PI*0.8); g.stroke(); return; }
  const sky=g.createLinearGradient(0,0,0,h); sky.addColorStop(0,'#5cc6ff'); sky.addColorStop(1,'#bdf0ff'); g.fillStyle=sky; g.fillRect(0,0,w,h);
  g.fillStyle='#ffe066'; g.beginPath(); g.arc(w*0.85,h*0.2,60,0,6.28); g.fill(); g.strokeStyle='#ffe066'; g.lineWidth=10; g.lineCap='round'; for(let i=0;i<10;i++){ const a=i*0.628; g.beginPath(); g.moveTo(w*0.85+Math.cos(a)*80,h*0.2+Math.sin(a)*80); g.lineTo(w*0.85+Math.cos(a)*105,h*0.2+Math.sin(a)*105); g.stroke(); }
  g.fillStyle='#fff'; for(const [x,y,s] of [[150,110,1],[420,70,0.8]]){ g.beginPath(); g.arc(x,y,40*s,0,6.28); g.arc(x+45*s,y-15*s,48*s,0,6.28); g.arc(x+95*s,y,38*s,0,6.28); g.fill(); }
  g.fillStyle='#6fd36f'; g.beginPath(); g.moveTo(0,h); g.quadraticCurveTo(w*0.25,h*0.62,w*0.55,h*0.86); g.quadraticCurveTo(w*0.8,h*0.66,w,h*0.8); g.lineTo(w,h); g.fill();
  g.fillStyle='#4fbf5a'; g.beginPath(); g.moveTo(0,h); g.quadraticCurveTo(w*0.4,h*0.78,w,h*0.95); g.lineTo(w,h); g.fill();
  // face
  g.fillStyle='#2b211e'; for(const s of [-1,1]){ g.beginPath(); g.ellipse(w/2+s*170,h*0.42,46,58,0,0,6.28); g.fill(); }
  g.fillStyle='#fff'; for(const s of [-1,1]){ g.beginPath(); g.arc(w/2+s*170-14,h*0.42-20,16,0,6.28); g.fill(); g.beginPath(); g.arc(w/2+s*170+14,h*0.42+16,7,0,6.28); g.fill(); }
  g.strokeStyle='#2b211e'; g.lineWidth=14; g.lineCap='round'; g.beginPath(); g.arc(w/2,h*0.58,60,Math.PI*0.15,Math.PI*0.85); g.stroke();
  g.fillStyle='rgba(255,120,150,0.55)'; for(const s of [-1,1]){ g.beginPath(); g.ellipse(w/2+s*280,h*0.58,50,26,0,0,6.28); g.fill(); }
}); }
export function radialGlow(inner='rgba(255,255,255,1)',outer='rgba(255,255,255,0)'){ return canvasTex(256,256,(g,w,h)=>{ const gr=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2); gr.addColorStop(0,inner); gr.addColorStop(1,outer); g.fillStyle=gr; g.fillRect(0,0,w,h); }); }
