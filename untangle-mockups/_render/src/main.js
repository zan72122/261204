import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { N8AOPass } from 'n8ao';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setStyle, ST, clayify } from './mat.js';
import { GradeShader, KuwaharaShader, WatercolorShader, DofPass, PaperPass } from './post.js';
import { SCENES } from './scenes.js';
const q=new URLSearchParams(location.search); const id=q.get('scene'); const W=+q.get('w')||2388, H=+q.get('h')||1668;
function hideNoDepth(scene,fn){ const hid=[]; scene.traverse(o=>{ if(o.userData.noDepth&&o.visible){ o.visible=false; hid.push(o);} }); fn(); hid.forEach(o=>o.visible=true); }
async function run(){
  const spec={...SCENES[id]}; if(q.get('noao'))spec.ao=null; if(q.get('nodof'))spec.dof=null; if(q.get('nobloom'))spec.bloom={strength:0}; if(q.get('nobeam'))window.__nobeam=1; if(!spec) throw new Error('no scene '+id);
  setStyle(spec.style||'real');
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}); renderer.setPixelRatio(1); renderer.setSize(W,H,false); document.body.appendChild(renderer.domElement);
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.toneMapping=spec.tone??THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=spec.exposure??1.0;
  const scene=new THREE.Scene(); const cam=new THREE.PerspectiveCamera(spec.fov??45,W/H,0.03,400);
  const pm=new THREE.PMREMGenerator(renderer); scene.environment=pm.fromScene(new RoomEnvironment(),0.04).texture; scene.environmentIntensity=spec.env??0.4;
  const ctx={W,H,cam,renderer}; await spec.build(scene,ctx);
  cam.position.copy(spec.cam.pos); cam.lookAt(spec.cam.target); if(spec.cam.roll) cam.rotateZ(spec.cam.roll); cam.updateProjectionMatrix();
  if(ST.style==='clay') clayify(scene,spec.clayAmp??0.005,spec.clayFreq??7);
  const rt=new THREE.WebGLRenderTarget(W,H,{type:THREE.HalfFloatType,samples:4}); const comp=new EffectComposer(renderer,rt); comp.setPixelRatio(1); comp.setSize(W,H);
  if(spec.ao){ const ao=new N8AOPass(scene,cam,W,H); const c=ao.configuration; c.aoRadius=spec.ao.radius??0.6; c.distanceFalloff=spec.ao.falloff??0.5; c.intensity=spec.ao.intensity??2.5; c.gammaCorrection=false; c.halfRes=false; c.aoSamples=16; c.denoiseSamples=8; c.denoiseRadius=12; c.color=new THREE.Color(spec.ao.color??'#2a1e30');
    comp.addPass(ao); } else comp.addPass(new RenderPass(scene,cam));
  if(spec.dof){ comp.addPass(new DofPass(scene,cam,{focus:spec.dof.focus,scale:spec.dof.scale??2,max:(spec.dof.max??24)*W/2388})); }
  const b=spec.bloom??{strength:0.6,radius:0.6,threshold:0.85}; if(b.strength>0) comp.addPass(new UnrealBloomPass(new THREE.Vector2(W,H),b.strength,b.radius,b.threshold));
  comp.addPass(new OutputPass());
  if(spec.post==='paper'){ comp.addPass(new PaperPass(scene,cam,spec.paper||{})); }
  if(spec.post==='watercolor'){ const k=new ShaderPass(KuwaharaShader); k.uniforms.res.value.set(W,H); k.uniforms.radius.value=Math.max(2,(spec.kuwa??7)*W/2388); comp.addPass(k); const w=new ShaderPass(WatercolorShader); w.uniforms.res.value.set(W,H); comp.addPass(w); }
  if(spec.bloom2){ comp.addPass(new UnrealBloomPass(new THREE.Vector2(W,H),spec.bloom2.strength,spec.bloom2.radius,spec.bloom2.threshold)); }
  const g=new ShaderPass(GradeShader); g.uniforms.res.value.set(W,H); const gr=spec.grade||{}; g.uniforms.vig.value=gr.vig??0.25; g.uniforms.grain.value=gr.grain??0.0; g.uniforms.sat.value=gr.sat??1.05; if(gr.lift)g.uniforms.lift.value.set(...gr.lift); if(gr.gain)g.uniforms.gain.value.set(...gr.gain); g.uniforms.gamma.value=gr.gamma??1; comp.addPass(g);
  comp.render();
  window.__png=renderer.domElement.toDataURL('image/png'); window.__done=true;
}
run().catch(e=>{ window.__err=(e&&e.stack)||String(e); });
