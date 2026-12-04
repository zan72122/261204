import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GradeShader } from './post.js';
import { Game } from './game.js';

const Q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: Q.has('shot') });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 400);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.18;

// quality: device pixel ratio is lowered automatically if frames get slow
const quality = { dpr: Math.min(window.devicePixelRatio || 1, Q.has('dpr') ? +Q.get('dpr') : 1.5), min: 0.75 };
const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = new ShaderPass(GradeShader); grade.uniforms.vig.value = 0.3; grade.uniforms.grain.value = 0; grade.uniforms.sat.value = 1.05; grade.uniforms.lift.value.set(0.03, 0.03, 0.06); grade.uniforms.gain.value.set(0.93, 0.95, 1.04); composer.addPass(grade);

const stage = { renderer, scene, cam, composer, bloom, grade, quality };
const game = new Game(stage, Q);
window.__u = game; // test hook (no visible UI)

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(quality.dpr); renderer.setSize(w, h, false);
  composer.setPixelRatio(quality.dpr); composer.setSize(w, h); grade.uniforms.res.value.set(w, h);
  cam.aspect = w / h; cam.updateProjectionMatrix(); game.onResize(w, h);
}
// resizing clears the canvas, so it is only done at the start of a frame, right before drawing
let wantResize = false; const requestResize = () => { wantResize = true; };
addEventListener('resize', requestResize); addEventListener('orientationchange', () => setTimeout(requestResize, 200));
resize();

// input: one finger drives everything (extra fingers are ignored)
const cv = renderer.domElement; let active = null;
const pt = (e) => ({ x: e.clientX, y: e.clientY });
cv.addEventListener('pointerdown', (e) => { e.preventDefault(); game.unlockAudio(); if (active !== null) return; active = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (_) { } game.down(pt(e)); });
cv.addEventListener('pointermove', (e) => { if (e.pointerId !== active) return; e.preventDefault(); game.move(pt(e)); });
const up = (e) => { if (e.pointerId !== active) return; active = null; game.up(pt(e)); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointerup', () => game.unlockAudio()); document.addEventListener('touchend', () => game.unlockAudio(), { passive: true }); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
for (const ev of ['gesturestart', 'gesturechange', 'touchmove', 'dblclick', 'contextmenu']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('visibilitychange', () => game.visibility(!document.hidden));

let last = performance.now(), acc = 0, frames = 0, slow = 0;
async function start() {
  await game.build();
  try { await renderer.compileAsync(scene, cam); } catch (_) { renderer.compile(scene, cam); }
  game.afterCompile();
  composer.render();
  document.getElementById('veil').classList.add('gone');
  last = performance.now(); requestAnimationFrame(loop);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (wantResize) { wantResize = false; resize(); }
  let dt = (now - last) / 1000; last = now; if (dt > 0.1) dt = 0.1;
  game.update(dt);
  composer.render();
  // adaptive resolution: if frames stay slow, lower the pixel ratio a step
  if (!Q.has('dpr')) { acc += dt; frames++; if (acc > 2.5) { const avg = acc / frames; if (avg > 1 / 45 && quality.dpr > quality.min) { slow++; if (slow >= 1) { quality.dpr = Math.max(quality.min, quality.dpr - 0.25); requestResize(); slow = 0; } } acc = 0; frames = 0; } }
}
start().catch((e) => { console.error(e); window.__err = String(e && e.stack || e); });
