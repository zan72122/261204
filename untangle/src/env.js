import * as THREE from 'three';
import { canvasTex, TEX } from './tex.js';
import { V, rng } from './util.js';
// lights & atmosphere (ported from the mockup renderer)
export function sun(scene, { dir = V(-0.44, -0.5, 1), color = '#ffd9a0', intensity = 3, size = 4.5, target = V(0, 0, 0), map = 2048 } = {}) {
  const L = new THREE.DirectionalLight(color, intensity); L.userData.dir = dir.clone().normalize(); L.userData.size = size;
  L.castShadow = true; L.shadow.mapSize.set(map, map); L.shadow.bias = -0.0005; L.shadow.normalBias = 0.025; L.shadow.radius = 3;
  scene.add(L); scene.add(L.target); aimSun(L, dir, target, size); return L;
}
export function aimSun(L, dir, target, size) {
  const d = dir.clone().normalize(); L.position.copy(target.clone().sub(d.multiplyScalar(14))); L.target.position.copy(target);
  const c = L.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 0.5; c.far = 40; c.updateProjectionMatrix(); L.target.updateMatrixWorld();
}
// fake volumetric light sheet from the curtain gap + drifting dust motes
export function beam(scene, { x = 1.02, w = 0.16, y0 = 0.15, y1 = 2.0, z = -2.36, dir = V(-0.44, -0.5, 1), opacity = 0.16, color = '#ffe9c2', motes = 160, seed = 4 } = {}) {
  const g = new THREE.Group(); const d = dir.clone();
  const tex = canvasTex(64, 256, (c, W, H) => { const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0.0)'); c.fillStyle = gr; c.fillRect(0, 0, W, H); const g2 = c.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.15, 'rgba(0,0,0,0)'); g2.addColorStop(0.85, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g2; c.fillRect(0, 0, W, H); }, { srgb: false });
  const m = new THREE.MeshBasicMaterial({ color, map: tex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let s = 0; s < 5; s++) {
    const xo = x + (s / 4 - 0.5) * w; const A = V(xo, y1, z), B = V(xo, y0, z); const tA = A.y / -d.y, tB = B.y / -d.y; const A2 = A.clone().add(d.clone().multiplyScalar(tA)), B2 = B.clone().add(d.clone().multiplyScalar(tB));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([A.x, A.y, A.z, B.x, B.y, B.z, B2.x, B2.y, B2.z, A2.x, A2.y, A2.z], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const me = new THREE.Mesh(geo, m); me.renderOrder = 10; g.add(me);
  }
  const r = rng(seed); const base = []; const pos = new Float32Array(motes * 3);
  for (let i = 0; i < motes; i++) { const yy = y0 + r() * (y1 - y0); const t = r() * yy / -d.y; const p = V(x + (r() - 0.5) * w * 1.5, yy, z).add(d.clone().multiplyScalar(t)); base.push(p.x, p.y, p.z, r() * 6.28); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pm = new THREE.PointsMaterial({ map: TEX.glow(), color: '#fff3d6', size: 0.03, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; g.add(pts); scene.add(g);
  g.userData = { m, pm, base, pos, pg, op: opacity };
  g.userData.update = (t, k) => { m.opacity = opacity * k; pm.opacity = 0.85 * k; for (let i = 0; i < motes; i++) { const b = i * 4; pos[i * 3] = base[b] + Math.sin(t * 0.21 + base[b + 3]) * 0.05; pos[i * 3 + 1] = base[b + 1] + Math.sin(t * 0.17 + base[b + 3] * 2) * 0.04; pos[i * 3 + 2] = base[b + 2] + Math.cos(t * 0.19 + base[b + 3]) * 0.05; } pg.attributes.position.needsUpdate = true; };
  return g;
}
export function glowSprite(parent, pos, color, size, opacity = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.softGlow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.copy(pos); s.scale.set(size, size, 1); s.renderOrder = 5; parent.add(s); return s;
}
// soft light pooled on a wall around an outlet (a flat decal: never cut in half by the wall like a sprite would be)
export function glowDecal(parent, pos, normal, color, size, opacity = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.softGlow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.copy(pos).addScaledVector(normal, 0.012); m.lookAt(m.position.clone().add(normal)); m.scale.set(size, size, 1); m.renderOrder = 5; parent.add(m); return m;
}
// sky dome whose gradient can blend between moods (void navy / morning / golden / twilight / night)
export const SKIES = {
  void: ['#3a4566', '#2e3754', '#252b40'],
  day: ['#5fb2ff', '#bfe6ff', '#eaf7ff'],
  golden: ['#7f9be0', '#ffbf8a', '#ffd9a8'],
  twilight: ['#24307a', '#8a6fc0', '#ffb0a0'],
  night: ['#0d1a52', '#2c3488', '#5d4ea0'],
};
export function skyDome(scene) {
  const u = { top: { value: new THREE.Color(SKIES.void[0]) }, mid: { value: new THREE.Color(SKIES.void[1]) }, bot: { value: new THREE.Color(SKIES.void[2]) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top,mid,bot; varying vec3 vP; void main(){ float h=vP.y; vec3 c = h>0.0 ? mix(mid,top,smoothstep(0.0,0.6,h)) : mix(mid,bot,smoothstep(0.0,-0.25,h)); gl_FragColor=vec4(c,1.0);\n#include <colorspace_fragment>\n}',
  });
  const d = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), m); d.renderOrder = -10; d.frustumCulled = false; scene.add(d);
  // stars
  const r = rng(17); const pos = [], col = []; for (let i = 0; i < 700; i++) { const a = r() * Math.PI * 2, e = 0.12 + Math.pow(r(), 0.8) * 1.3; const p = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(140); pos.push(p.x, p.y, p.z); const c = new THREE.Color().setHSL(0.12 + r() * 0.5, 0.6, 0.85); col.push(c.r, c.g, c.b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const sm = new THREE.PointsMaterial({ size: 1.3, map: TEX.glow(), vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const stars = new THREE.Points(g, sm); stars.renderOrder = -9; stars.frustumCulled = false; scene.add(stars);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.02, 0.85), fog: false, transparent: true, opacity: 0 })); moon.position.set(-60, 62, -95); scene.add(moon);
  const cur = { a: 'void', b: 'void', t: 1 };
  const api = {
    dome: d, stars, moon, mix(a, b, t) { const A = SKIES[a], B = SKIES[b]; u.top.value.set(A[0]).lerp(new THREE.Color(B[0]), t); u.mid.value.set(A[1]).lerp(new THREE.Color(B[1]), t); u.bot.value.set(A[2]).lerp(new THREE.Color(B[2]), t); },
    horizon() { return u.mid.value.clone().lerp(u.bot.value, 0.3); },
    setStars(k) { sm.opacity = k; moon.material.opacity = k; },
  };
  return api;
}
