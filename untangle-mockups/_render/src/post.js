import * as THREE from 'three';
export const GradeShader={ uniforms:{ tDiffuse:{value:null}, res:{value:new THREE.Vector2(1,1)}, vig:{value:0.25}, grain:{value:0.02}, sat:{value:1.0}, lift:{value:new THREE.Vector3(0,0,0)}, gain:{value:new THREE.Vector3(1,1,1)}, gamma:{value:1.0} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 res; uniform float vig,grain,sat,gamma; uniform vec3 lift,gain; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,sat); c=pow(max(c,0.0),vec3(gamma)); c=c*gain+lift*(1.0-c);
    vec2 d=vUv-0.5; d.x*=res.x/res.y; float v=smoothstep(1.05,0.3,length(d)); c*=mix(1.0-vig,1.0,v); c+=(h(vUv*res)-0.5)*grain; gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);} ` };
// watercolor: pass 1 kuwahara with wobble; pass 2 edges + paper + pigment
export const KuwaharaShader={ uniforms:{ tDiffuse:{value:null}, res:{value:new THREE.Vector2(1,1)}, radius:{value:6.0}, wob:{value:3.0} },
  vertexShader:GradeShader.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 res; uniform float radius,wob; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ vec2 px=1.0/res; vec2 uv=vUv+ (vec2(n(vUv*res/90.0),n(vUv*res/90.0+17.0))-0.5)*wob*px*2.0;
    vec3 m[4]; vec3 s[4]; for(int k=0;k<4;k++){ m[k]=vec3(0); s[k]=vec3(0);} 
    const int R=6; float cnt=float((R+1)*(R+1));
    for(int j=0;j<=R;j++) for(int i=0;i<=R;i++){
      vec3 a=texture2D(tDiffuse,uv+vec2(-i,-j)*px*radius/6.0).rgb; m[0]+=a; s[0]+=a*a;
      vec3 b=texture2D(tDiffuse,uv+vec2(i,-j)*px*radius/6.0).rgb; m[1]+=b; s[1]+=b*b;
      vec3 c=texture2D(tDiffuse,uv+vec2(i,j)*px*radius/6.0).rgb; m[2]+=c; s[2]+=c*c;
      vec3 d=texture2D(tDiffuse,uv+vec2(-i,j)*px*radius/6.0).rgb; m[3]+=d; s[3]+=d*d; }
    float best=1e9; vec3 col=vec3(0);
    for(int k=0;k<4;k++){ vec3 mu=m[k]/cnt; vec3 v=abs(s[k]/cnt-mu*mu); float sv=v.r+v.g+v.b; if(sv<best){best=sv; col=mu;} }
    gl_FragColor=vec4(col,1.0);} ` };
export const WatercolorShader={ uniforms:{ tDiffuse:{value:null}, res:{value:new THREE.Vector2(1,1)}, edge:{value:0.9}, paper:{value:new THREE.Color('#fbf6ea')}, wash:{value:0.12} },
  vertexShader:GradeShader.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse; uniform vec2 res; uniform float edge,wash; uniform vec3 paper; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5;} return s; }
  float L(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
  void main(){ vec2 px=1.0/res; vec3 c=texture2D(tDiffuse,vUv).rgb;
    float tl=L(texture2D(tDiffuse,vUv+px*vec2(-2,-2)).rgb), t=L(texture2D(tDiffuse,vUv+px*vec2(0,-2)).rgb), tr=L(texture2D(tDiffuse,vUv+px*vec2(2,-2)).rgb);
    float l=L(texture2D(tDiffuse,vUv+px*vec2(-2,0)).rgb), r=L(texture2D(tDiffuse,vUv+px*vec2(2,0)).rgb);
    float bl=L(texture2D(tDiffuse,vUv+px*vec2(-2,2)).rgb), b=L(texture2D(tDiffuse,vUv+px*vec2(0,2)).rgb), br=L(texture2D(tDiffuse,vUv+px*vec2(2,2)).rgb);
    float gx=-tl-2.0*l-bl+tr+2.0*r+br, gy=-tl-2.0*t-tr+bl+2.0*b+br; float e=clamp(length(vec2(gx,gy))*2.2,0.0,1.0);
    vec2 q=vUv*res; float pap=fbm(q/6.0); float blot=fbm(q/260.0+3.0); float gran=n(q/2.2);
    vec3 col=mix(c,paper,wash*(0.6+0.8*blot));
    col*=1.0-e*edge*0.38; col=mix(col,col*col*1.08,e*0.25);
    col*= 0.9+0.12*pap; col*=1.0-(1.0-L(col))*0.1*gran;
    col*=0.93+0.12*blot;
    gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);} ` };
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
// single-pass gather DOF (golden-angle spiral, after D. Gustafsson)
export class DofPass extends Pass{
  constructor(scene,camera,{focus=2,scale=2,max=24}={}){ super(); this.scene=scene; this.camera=camera;
    this.depthRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
    this.depthMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,blending:THREE.NoBlending});
    this.mat=new THREE.ShaderMaterial({ uniforms:{ tDiffuse:{value:null}, tDepth:{value:this.depthRT.texture}, px:{value:new THREE.Vector2()}, focus:{value:focus}, scale:{value:scale}, maxB:{value:max}, near:{value:camera.near}, far:{value:camera.far} },
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader:`#include <packing>
      uniform sampler2D tDiffuse,tDepth; uniform vec2 px; uniform float focus,scale,maxB,near,far; varying vec2 vUv;
      float dist(vec2 uv){ float d=unpackRGBAToDepth(texture2D(tDepth,uv)); return -perspectiveDepthToViewZ(d,near,far); }
      float bsize(float d){ return clamp(abs(1.0/focus-1.0/d)*scale,0.0,1.0)*maxB; }
      void main(){ float cd=dist(vUv); float cs=bsize(cd); vec3 col=texture2D(tDiffuse,vUv).rgb; float tot=1.0; float r=1.5; float ang=0.0;
        for(int i=0;i<400;i++){ if(r>=maxB) break; vec2 tc=vUv+vec2(cos(ang),sin(ang))*px*r; vec3 sc=texture2D(tDiffuse,tc).rgb; float sd=dist(tc); float ss=bsize(sd); if(sd>cd) ss=clamp(ss,0.0,cs*2.0); float m=smoothstep(r-0.5,r+0.5,ss); col+=mix(col/tot,sc,m); tot+=1.0; r+=1.5/r; ang+=2.39996323; }
        gl_FragColor=vec4(col/tot,1.0); }` });
    this.quad=new FullScreenQuad(this.mat); }
  setSize(w,h){ this.depthRT.setSize(w,h); this.mat.uniforms.px.value.set(1/w,1/h); }
  render(renderer,writeBuffer,readBuffer){ const hid=[]; this.scene.traverse(o=>{ if((o.userData.noDepth||o.isPoints||o.isSprite)&&o.visible){o.visible=false;hid.push(o);} }); const bg=this.scene.background; this.scene.background=null;
    this.scene.overrideMaterial=this.depthMat; const oc=renderer.getClearColor(new THREE.Color()), oa=renderer.getClearAlpha(); renderer.setClearColor(0xffffff,1); renderer.setRenderTarget(this.depthRT); renderer.clear(); renderer.render(this.scene,this.camera);
    this.scene.overrideMaterial=null; this.scene.background=bg; hid.forEach(o=>o.visible=true); renderer.setClearColor(oc,oa);
    this.mat.uniforms.tDiffuse.value=readBuffer.texture; renderer.setRenderTarget(this.renderToScreen?null:writeBuffer); this.quad.render(renderer); }
}
// cut-paper look: posterize + depth-edge emboss (stacked paper) + paper fibers
export class PaperPass extends Pass{
  constructor(scene,camera,{levels=7,edge=1.0,light=[-1,-1]}={}){ super(); this.scene=scene; this.camera=camera;
    this.depthRT=new THREE.WebGLRenderTarget(1,1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
    this.depthMat=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,blending:THREE.NoBlending});
    this.mat=new THREE.ShaderMaterial({ uniforms:{ tDiffuse:{value:null}, tDepth:{value:this.depthRT.texture}, px:{value:new THREE.Vector2()}, near:{value:camera.near}, far:{value:camera.far}, levels:{value:levels}, edge:{value:edge}, res:{value:new THREE.Vector2()} },
      vertexShader:`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader:`#include <packing>
      uniform sampler2D tDiffuse,tDepth; uniform vec2 px,res; uniform float near,far,levels,edge; varying vec2 vUv;
      float dist(vec2 uv){ float d=unpackRGBAToDepth(texture2D(tDepth,uv)); return -perspectiveDepthToViewZ(d,near,far); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.07; a*=0.5;} return s; }
      void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; float d=dist(vUv);
        // posterize value while keeping hue
        float l=max(max(c.r,c.g),c.b); float lq=(floor(l*levels+0.5))/levels; c*= (l>0.001)? mix(1.0,lq/l,0.5):1.0;
        float s=3.0*res.x/2388.0; float dl=dist(vUv+vec2(-px.x,px.y)*s); float dr=dist(vUv+vec2(px.x,-px.y)*s);
        float e1=clamp((dl-d)/d*25.0,0.0,1.0); float e2=clamp((dr-d)/d*25.0,0.0,1.0);
        c=mix(c,vec3(1.0,0.99,0.96),e1*0.55*edge); c*=1.0-e2*0.45*edge;
        // soft drop shadow: sample farther toward light
        float ds=dist(vUv+vec2(-px.x,px.y)*s*4.0); c*=1.0-clamp((d-ds)/d*6.0,0.0,1.0)*0.22*edge;
        vec2 q=vUv*res; float fib=fbm(q/vec2(3.0,1.2)); float blot=fbm(q/180.0);
        c*=0.9+0.12*fib; c*=0.96+0.06*blot; c+= (h(q)-0.5)*0.025;
        gl_FragColor=vec4(clamp(c,0.0,1.0),1.0);} ` });
    this.quad=new FullScreenQuad(this.mat); }
  setSize(w,h){ this.depthRT.setSize(w,h); this.mat.uniforms.px.value.set(1/w,1/h); this.mat.uniforms.res.value.set(w,h); }
  render(renderer,writeBuffer,readBuffer){ const hid=[]; this.scene.traverse(o=>{ if((o.userData.noDepth||o.isPoints||o.isSprite)&&o.visible){o.visible=false;hid.push(o);} }); const bg=this.scene.background; this.scene.background=null;
    this.scene.overrideMaterial=this.depthMat; const oc=renderer.getClearColor(new THREE.Color()), oa=renderer.getClearAlpha(); renderer.setClearColor(0xffffff,1); renderer.setRenderTarget(this.depthRT); renderer.clear(); renderer.render(this.scene,this.camera);
    this.scene.overrideMaterial=null; this.scene.background=bg; hid.forEach(o=>o.visible=true); renderer.setClearColor(oc,oa);
    this.mat.uniforms.tDiffuse.value=readBuffer.texture; renderer.setRenderTarget(this.renderToScreen?null:writeBuffer); this.quad.render(renderer); }
}
