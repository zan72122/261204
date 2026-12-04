import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './mat.js';
import { TEX, drawTV } from './tex.js';
import { shape2D, extrude, ringShape } from './shapes.js';
import { V, rng, clamp, lerp } from './util.js';

// ---------- small geometry helpers (from the mockup renderer) ----------
export function mesh(geo, m, pos, o = {}) { const x = new THREE.Mesh(geo, m); if (pos) x.position.copy(pos); x.castShadow = o.cast ?? true; x.receiveShadow = o.recv ?? true; if (o.rot) x.rotation.set(...o.rot); if (o.scale) x.scale.set(...o.scale); return x; }
export const rbox = (w, h, d, r, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, Math.min(w, h, d) / 2 - 1e-4));
export const sphere = (r, ws = 24, hs = 16) => new THREE.SphereGeometry(r, ws, hs);
export const cyl = (rt, rb, h, s = 24) => new THREE.CylinderGeometry(rt, rb, h, s);
export function tube(points, r, { tseg, rseg = 10, closed = false, curve, taper } = {}) {
  const c = curve || new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.5); const L = c.getLength(); const ts = tseg || Math.max(8, Math.ceil(L * 60));
  const g = new THREE.TubeGeometry(c, ts, r, rseg, closed);
  if (taper) { const p = g.attributes.position; const v = new THREE.Vector3(); for (let i = 0; i <= ts; i++) { const ctr = c.getPointAt(i / ts); const k = taper(i / ts); for (let j = 0; j <= rseg; j++) { const idx = i * (rseg + 1) + j; v.fromBufferAttribute(p, idx).sub(ctr).multiplyScalar(k).add(ctr); p.setXYZ(idx, v.x, v.y, v.z); } } g.computeVertexNormals(); }
  g.userData.curve = c; return g;
}
export function limb(a, b, r, m) { const d = b.clone().sub(a); const L = d.length(); const g = new THREE.CapsuleGeometry(r, Math.max(0.0001, L), 4, 12); const x = mesh(g, m, a.clone().add(b).multiplyScalar(0.5)); x.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return x; }
export function place(obj, pos, normal) { obj.position.copy(pos); obj.lookAt(pos.clone().add(normal)); return obj; }

// ---------- faces: sleeping (closed eyes) <-> awake (open eyes + smile), with blinking ----------
export const EYE = '#2b211e';
const eyeMat = () => mat(EYE, { rough: 0.25, clear: 1 });
export class Face {
  constructor({ s = 0.08, gap = 1, mouth = true, blush = true } = {}) {
    const g = this.group = new THREE.Group(); const ex = s * 0.95 * gap; const mE = eyeMat();
    this.sleep = new THREE.Group(); this.awake = new THREE.Group(); g.add(this.sleep, this.awake);
    for (const sx of [-1, 1]) { const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * (1.12 + 0.76 * i / 12); pts.push(V(ex * sx + Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42 + s * 0.22, 0)); } this.sleep.add(mesh(tube(pts, s * 0.075, { tseg: 16, rseg: 6 }), mE, null, { cast: false })); }
    const mW = mat('#ffffff', { emissive: '#ffffff', ei: 0.6, rough: 0.2 }); this.eyes = [];
    for (const sx of [-1, 1]) { const eg = new THREE.Group(); eg.position.set(ex * sx, 0, 0); const e = mesh(sphere(s * 0.4, 16, 12), mE, null, { cast: false }); e.scale.set(1, 1.25, 0.45); eg.add(e); eg.add(mesh(sphere(s * 0.13, 8, 6), mW, V(-s * 0.13, s * 0.2, s * 0.17), { cast: false })); eg.add(mesh(sphere(s * 0.06, 8, 6), mW, V(s * 0.12, -s * 0.17, s * 0.15), { cast: false })); this.awake.add(eg); this.eyes.push(eg); }
    if (mouth) {
      for (const [grp, w] of [[this.sleep, 0.2], [this.awake, 0.32]]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.2 + 0.6 * i / 10); pts.push(V(Math.cos(a) * s * w * 1.6, Math.sin(a) * s * w * 1.6 - s * 0.55 + s * w * 1.3, 0)); } grp.add(mesh(tube(pts, s * 0.06, { tseg: 12, rseg: 6 }), mE, null, { cast: false })); }
    }
    if (blush) { this.blushMat = mat('#ff8fa6', { transparent: true, opacity: 0.45, rough: 0.8, depthWrite: false }); for (const sx of [-1, 1]) { const b = mesh(sphere(s * 0.3, 12, 8), this.blushMat, V(sx * ex * 1.75, -s * 0.5, 0), { cast: false }); b.scale.set(1.2, 0.6, 0.25); g.add(b); } }
    this.k = 0; this.blinkT = 2 + Math.random() * 3; this.blink = 0; this.set(0);
  }
  set(k) { this.k = k; const a = k > 0.5; this.sleep.visible = !a; this.awake.visible = a; const pop = a ? 0.6 + 0.4 * Math.min(1, (k - 0.5) * 2) : 1 - Math.min(1, k * 2) * 0.4; (a ? this.awake : this.sleep).scale.setScalar(pop); if (this.blushMat) this.blushMat.opacity = 0.45 + 0.3 * k; }
  update(dt) {
    if (this.k < 0.5) return; this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 0.16; this.blinkT = 2.5 + Math.random() * 4; }
    if (this.blink > 0) this.blink -= dt; const b = this.blink > 0 ? Math.max(0.1, Math.abs(this.blink - 0.08) / 0.08) : 1; for (const e of this.eyes) e.scale.y = b;
  }
}

// ---------- plugs, outlets ----------
export const KINDS = {
  lamp: { shape: 'moon', col: '#ffc83d' },     // changed: yellow crescent moon (not a star)
  tv: { shape: 'square', col: '#9b6bff' },
  aqua: { shape: 'circle', col: '#3da5ff' },
  fan: { shape: 'triangle', col: '#4fd06a' },
  kotatsu: { shape: 'heart', col: '#ff5c8a' },
  tree: { shape: 'star', col: '#ffd54a' },
};
export const PLUG_S = 1.7;        // plugs are drawn big (palm-sized on screen)
export const PLUG_REACH = 0.30;   // back of plug -> peg tip, at scale 1
export const PLUG_BODY = 0.27;    // back of plug -> face plate, at scale 1
export const CONN_S = 1.12;       // a plug sitting in its outlet is drawn a bit smaller

// cable material with a flowing light band and a travelling pulse (u along the cable: 0 = machine end, 1 = plug end)
export function cableMat(col, { map, rainbow = false } = {}) {
  const m = mat(rainbow ? '#ffffff' : col, { rough: 0.38, clear: 0.5, clearRough: 0.25, phys: true, emissive: rainbow ? '#ffffff' : col, ei: 0, map: map || null, emissiveMap: map || null });
  if (m.isMeshPhysicalMaterial) { m.sheen = 0.25; m.sheenRoughness = 0.5; m.sheenColor.set('#ffffff'); }
  const u = m.userData.u = { uTime: { value: 0 }, uFlow: { value: 0 }, uLen: { value: 4 }, uPulse: { value: -1 }, uPulseAmp: { value: 0 }, uCol: { value: new THREE.Color(rainbow ? '#fff4c0' : col).lerp(new THREE.Color('#ffffff'), 0.3) }, uDir: { value: 1 } };
  m.defines = { ...(m.defines || {}), USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime,uFlow,uLen,uPulse,uPulseAmp,uDir; uniform vec3 uCol;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float uu = vUv.x; float ph = uu*uLen*1.6 + uDir*uTime*1.4; float band = pow(0.5+0.5*sin(ph*6.2831), 8.0);
        totalEmissiveRadiance *= (1.0 + band*uFlow*1.6);
        float pd = (uu-uPulse)/0.06; totalEmissiveRadiance += uCol*uPulseAmp*exp(-pd*pd); }`);
  };
  m.customProgramCacheKey = () => 'cable' + (map ? 'm' : '');
  return m;
}
// plug group: +z is the peg direction, back (cable) at z=-0.18*scale
export function plug(kind, { scale = PLUG_S, map } = {}) {
  const K = KINDS[kind]; const g = new THREE.Group(); const inner = new THREE.Group(); g.add(inner);
  const m = mat(map ? '#ffffff' : K.col, { rough: 0.38, clear: 0.5, phys: true, map: map || null, emissive: map ? '#ffffff' : K.col, ei: 0, emissiveMap: map || null });
  const light = new THREE.Color(K.col).lerp(new THREE.Color('#fff'), 0.35);
  inner.add(mesh(rbox(0.15, 0.13, 0.17, 0.045), m, V(0, 0, -0.02)));
  inner.add(mesh(cyl(0.035, 0.055, 0.08, 16), m, V(0, 0, -0.14), { rot: [Math.PI / 2, 0, 0] }));
  inner.add(mesh(rbox(0.17, 0.15, 0.03, 0.02), mat('#fffaf0', { rough: 0.35, clear: 0.6 }), V(0, 0, 0.075)));
  const pegM = mat(light, { rough: 0.3, clear: 0.8, emissive: K.col, ei: 0 });
  inner.add(mesh(extrude(K.shape, 0.05, 0.035, 0.25), pegM, V(0, 0, 0.085)));
  const em = mat('#ffffff', { rough: 0.3, clear: 0.6, emissive: '#ffffff', ei: 0 });
  inner.add(mesh(extrude(K.shape, 0.05, 0.008, 0.3), em, V(0, 0.065, -0.02), { rot: [-Math.PI / 2, 0, 0] }));
  for (const sx of [-1, 1]) inner.add(mesh(extrude(K.shape, 0.038, 0.008, 0.3), em, V(sx * 0.075, 0, -0.02), { rot: [0, sx * Math.PI / 2, 0] }));
  g.scale.setScalar(scale);
  g.userData = { kind, mats: [m, pegM, em], inner, scale };
  g.userData.setGlow = (k) => { m.emissiveIntensity = k * 0.45; pegM.emissiveIntensity = k; em.emissiveIntensity = k * 0.5; };
  return g;
}
// put the plug so that its back sits at backPos and the peg points along dir
const _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4();
export function orientPlug(p, backPos, dir, roll = 0) {
  const d = dir.clone().normalize(); const up = Math.abs(d.y) > 0.95 ? V(0, 0, -1) : V(0, 1, 0);
  const x = up.clone().cross(d).normalize(); const y = d.clone().cross(x); _m4.makeBasis(x, y, d); p.quaternion.setFromRotationMatrix(_m4);
  if (roll) p.rotateZ(roll); p.position.copy(backPos).add(d.multiplyScalar(0.18 * p.scale.x)); return p;
}
export function outlet(kind) {
  const K = KINDS[kind]; const g = new THREE.Group(); const S = 1.45; const inner = new THREE.Group(); inner.scale.setScalar(S); g.add(inner);
  const plateM = mat('#fbf6ec', { rough: 0.35, clear: 0.4 }); inner.add(mesh(rbox(0.3, 0.3, 0.06, 0.06), plateM, V(0, 0, 0.005)));
  const rim = new THREE.ExtrudeGeometry(ringShape(K.shape, 0.075, 0.03), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 20 });
  const rimM = mat(K.col, { rough: 0.3, clear: 0.8, emissive: K.col, ei: 0 }); inner.add(mesh(rim, rimM, V(0, 0, 0.035), { cast: false }));
  const holeM = mat('#2a2f45', { rough: 0.9, emissive: K.col, ei: 0 }); inner.add(mesh(new THREE.ShapeGeometry(shape2D(K.shape, 0.076), 20), holeM, V(0, 0, 0.0355), { cast: false }));
  const hole2M = mat('#151829', { rough: 0.9, emissive: '#ffffff', ei: 0 }); inner.add(mesh(new THREE.ShapeGeometry(shape2D(K.shape, 0.05), 20), hole2M, V(0, 0, 0.0357), { cast: false }));
  g.userData = { kind, inner, S, front: 0.047 * S, dimMats: [plateM, rimM].map(m => ({ m, base: m.color.clone() })) };
  // other outlets get a little darker while a plug is being carried (only the right one stays bright)
  g.userData.setDim = (k) => { for (const d of g.userData.dimMats) d.m.color.copy(d.base).multiplyScalar(1 - 0.45 * k); };
  g.userData.set = (glow, lit) => { rimM.emissiveIntensity = 0.15 + glow * 1.6; holeM.emissiveIntensity = lit * 0.6 + glow * 0.25; hole2M.emissiveIntensity = lit * 0.5 + glow * 0.3; holeM.color.set(lit > 0.5 ? K.col : '#2a2f45'); };
  g.userData.set(0, 0);
  return g;
}

// ---------- machines ----------
// Each machine: { group, cord (local floor point where the cord leaves), set(k awake 0..1), update(dt,t) }
class Machine {
  constructor(kind) { this.kind = kind; this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.k = 0; this.light = null; this.lightMax = 0; this.jig = 0; this.phase = Math.random() * 6; }
  setLight(L, max) { this.light = L; this.lightMax = max; }
  set(k) { this.k = k; if (this.face) this.face.set(k); if (this.light) this.light.intensity = this.lightMax * k; }
  jiggle(a = 1) { this.jig = Math.max(this.jig, a); }
  update(dt, t) {
    if (this.face) this.face.update(dt);
    // sleeping machines breathe slowly; awake ones bounce a little when happy
    const breathe = (1 - this.k) * 0.014 * Math.sin(t * 1.7 + this.phase);
    this.jig = Math.max(0, this.jig - dt * 1.4); const j = this.jig * Math.sin(t * 22) * 0.06 * this.jig;
    this.body.scale.set(1 - j * 0.5, 1 + breathe + j, 1 - j * 0.5);
  }
}

export class Lamp extends Machine {
  constructor() {
    super('lamp'); const b = this.body; const brass = mat('#c9a46a', { rough: 0.35, metal: 0.6 });
    b.add(mesh(cyl(0.19, 0.21, 0.045, 32), mat('#efe7da', { rough: 0.4 }), V(0, 0.0225, 0)));
    b.add(mesh(cyl(0.017, 0.017, 1.3, 12), brass, V(0, 0.68, 0)));
    const prof = [V(0.29, 0, 0), V(0.285, 0.02, 0), V(0.25, 0.18, 0), V(0.205, 0.34, 0), V(0.2, 0.36, 0)].map(p => new THREE.Vector2(p.x, p.y));
    this.shadeM = mat('#f4ead6', { rough: 0.95, side: THREE.DoubleSide, emissive: '#ffbe6a', ei: 0, map: TEX.fabric() });
    this.shade = mesh(new THREE.LatheGeometry(prof, 40), this.shadeM, V(0, 1.22, 0)); b.add(this.shade);
    const trimM = mat('#e9a33f', { rough: 0.6 }); b.add(mesh(new THREE.TorusGeometry(0.288, 0.012, 6, 40), trimM, V(0, 1.222, 0), { rot: [Math.PI / 2, 0, 0] }));
    b.add(mesh(new THREE.TorusGeometry(0.2, 0.01, 6, 40), trimM, V(0, 1.58, 0), { rot: [Math.PI / 2, 0, 0] }));
    this.bulbM = mat('#fff3d6', { emissive: '#ffd79a', ei: 0, rough: 0.2 }); b.add(mesh(sphere(0.06), this.bulbM, V(0, 1.33, 0), { cast: false }));
    this.face = new Face({ s: 0.085, gap: 1 }); place(this.face.group, V(0, 1.405, 0.245), V(0, 0.25, 1)); b.add(this.face.group);
    this.cord = V(0.12, 0.04, 0.12); this.lightPos = V(0, 1.36, 0);
  }
  set(k) { super.set(k); this.shadeM.emissiveIntensity = 0.55 * k; this.bulbM.emissiveIntensity = 1.6 * k; this.shade.castShadow = k < 0.5; }
  update(dt, t) { super.update(dt, t); if (this.k > 0) { const f = 1 + 0.04 * Math.sin(t * 3.1) * Math.sin(t * 1.7); if (this.light) this.light.intensity = this.lightMax * this.k * f; this.body.rotation.z = Math.sin(t * 1.2 + this.phase) * 0.015 * this.k; } }
}

export class TV extends Machine {
  constructor() {
    super('tv'); const b = this.body; const wood = mat('#c58f5c', { rough: 0.55, map: TEX.wood() });
    b.add(mesh(rbox(1.5, 0.42, 0.44, 0.03), wood, V(0, 0.24, 0)));
    for (const sx of [-1, 1]) { b.add(mesh(rbox(0.66, 0.28, 0.02, 0.01), mat('#d8a676', { rough: 0.5 }), V(sx * 0.36, 0.24, 0.225))); b.add(mesh(sphere(0.022, 10, 8), mat('#8a6440', { rough: 0.4 }), V(sx * 0.36, 0.24, 0.245))); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(mesh(cyl(0.025, 0.02, 0.04, 8), mat('#7b5636'), V(sx * 0.68, 0.02, sz * 0.18)));
    const dark = mat('#3a3b42', { rough: 0.4, metal: 0.3 });
    b.add(mesh(rbox(0.36, 0.03, 0.22, 0.012), dark, V(0, 0.465, 0))); b.add(mesh(rbox(0.08, 0.12, 0.05, 0.012), dark, V(0, 0.53, -0.02)));
    this.screenTop = new THREE.Group(); this.screenTop.position.set(0, 0.93, 0); b.add(this.screenTop);
    this.screenTop.add(mesh(rbox(1.16, 0.7, 0.08, 0.05), mat('#34353d', { rough: 0.35, clear: 0.3 })));
    this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 288; this.cg = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    drawTV(this.cg, 512, 288, false, 0, 0, 0.5); this.tex.needsUpdate = true;
    this.scrM = mat('#ffffff', { map: this.tex, emissiveMap: this.tex, emissive: '#ffffff', ei: 0, rough: 0.12, clear: 1, env: 1.5 });
    this.screenTop.add(mesh(new THREE.PlaneGeometry(1.06, 0.6), this.scrM, V(0, 0, 0.0405), { cast: false }));
    this.cord = V(0.5, 0.03, -0.15); this.lightPos = V(0, 0.95, 0.5); this.drawT = 0; this.blinkT = 3; this.blink = 0; this.wasAwake = false;
  }
  set(k) { super.set(k); this.scrM.emissiveIntensity = 1.05 * k; this.scrM.color.setScalar(1 - 0.75 * k); this.scrM.roughness = 0.12 + 0.6 * k; }
  update(dt, t) {
    super.update(dt, t); const aw = this.k > 0.3;
    if (aw !== this.wasAwake || (aw && (this.drawT -= dt) < 0)) {
      this.wasAwake = aw; this.drawT = 1 / 12; this.blinkT -= 1 / 12; if (this.blinkT < 0) { this.blink = 1; this.blinkT = 3 + Math.random() * 3; } else this.blink = Math.max(0, this.blink - 0.35);
      drawTV(this.cg, 512, 288, aw, t, this.blink, 0.5); this.tex.needsUpdate = true;
    }
    if (this.k > 0) this.screenTop.position.y = 0.93 + Math.abs(Math.sin(t * 2.4)) * 0.012 * this.k;
  }
}

export class Fan extends Machine {
  constructor() {
    super('fan'); const b = this.body; const white = mat('#f3f6f4', { rough: 0.35, clear: 0.5 }); this.mintM = mat('#8fdcc7', { rough: 0.35, clear: 0.5, emissive: '#7fffe0', ei: 0 });
    b.add(mesh(cyl(0.17, 0.2, 0.05, 32), white, V(0, 0.025, 0))); b.add(mesh(cyl(0.028, 0.028, 0.78, 12), white, V(0, 0.43, 0))); b.add(mesh(sphere(0.05, 12, 10), this.mintM, V(0, 0.83, 0)));
    const yaw = this.yaw = new THREE.Group(); yaw.position.set(0, 0.98, 0); b.add(yaw); const head = this.head = new THREE.Group(); yaw.add(head);
    head.add(mesh(new THREE.CapsuleGeometry(0.085, 0.08, 4, 16), white, V(0, 0, -0.12), { rot: [Math.PI / 2, 0, 0] })); head.add(mesh(rbox(0.06, 0.16, 0.06, 0.02), white, V(0, -0.08, -0.1)));
    const R = 0.27; const wire = mat('#e9eeec', { rough: 0.3, metal: 0.2 });
    for (const [z, r] of [[0.05, R], [-0.05, R * 0.95]]) head.add(mesh(new THREE.TorusGeometry(r, 0.011, 6, 48), this.mintM, V(0, 0, z), { cast: false }));
    for (const r of [0.09, 0.16, 0.22]) head.add(mesh(new THREE.TorusGeometry(r, 0.004, 4, 36), wire, V(0, 0, 0.055), { cast: false }));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const pts = [V(Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.06), V(Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, 0.05), V(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, -0.05)]; head.add(mesh(tube(pts, 0.0035, { tseg: 8, rseg: 4 }), wire, null, { cast: false })); }
    this.blades = new THREE.Group(); head.add(this.blades); const bm = mat('#a8e6d6', { rough: 0.3, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) { const sh = new THREE.Shape(); sh.moveTo(0, 0.03); sh.bezierCurveTo(0.08, 0.06, 0.2, 0.1, 0.22, 0.02); sh.bezierCurveTo(0.23, -0.06, 0.1, -0.06, 0, -0.03); const bl = mesh(new THREE.ShapeGeometry(sh, 8), bm, V(0, 0, -0.005)); bl.rotation.z = i / 5 * Math.PI * 2; bl.rotation.y = 0.25; this.blades.add(bl); }
    this.discM = new THREE.MeshBasicMaterial({ color: '#bff3e6', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }); head.add(new THREE.Mesh(new THREE.RingGeometry(0.06, 0.235, 40, 1), this.discM));
    // ribbons tied to the guard (flutter when the fan runs)
    this.ribbons = []; ['#ff7aa0', '#ffd54a', '#7ad7ff'].forEach((c, i) => { const L = 0.5, W = 0.035; const pg = new THREE.PlaneGeometry(L, W, 24, 1); pg.translate(L / 2, 0, 0); pg.rotateY(-Math.PI / 2); const rb = mesh(pg, mat(c, { side: THREE.DoubleSide, rough: 0.6, emissive: c, ei: 0.15 }), V(-0.12 + i * 0.12, 0.24, 0.06), { cast: false }); rb.userData.base = pg.attributes.position.array.slice(); rb.userData.i = i; rb.visible = false; head.add(rb); this.ribbons.push(rb); });
    head.add(mesh(cyl(0.11, 0.115, 0.04, 32), this.mintM, V(0, 0, 0.06), { rot: [Math.PI / 2, 0, 0] }));
    this.face = new Face({ s: 0.052, gap: 0.95 }); this.face.group.position.set(0, 0, 0.083); head.add(this.face.group);
    this.cord = V(0.0, 0.04, -0.15); this.spin = 0; this.lightPos = null;
  }
  set(k) { super.set(k); this.mintM.emissiveIntensity = 0.25 * k; for (const r of this.ribbons) r.visible = k > 0.05; }
  update(dt, t) {
    super.update(dt, t); const sp = this.k * 26; this.spin += sp * dt; this.blades.rotation.z = -this.spin; this.discM.opacity = 0.3 * clamp(this.k * 1.5 - 0.3, 0, 1);
    if (this.k > 0) {
      this.yaw.rotation.y = Math.sin(t * 0.55) * 0.55 * this.k;
      for (const r of this.ribbons) { const p = r.geometry.attributes.position; const B = r.userData.base; for (let i = 0; i < p.count; i++) { const z = B[i * 3 + 2]; const x = -z; p.setX(i, Math.sin(x * 9 - t * 14 + r.userData.i) * 0.03 * x / 0.5 * this.k); p.setY(i, B[i * 3 + 1] + Math.sin(x * 12 - t * 17 + r.userData.i * 2) * 0.03 * x / 0.5 * this.k - (1 - this.k) * x * 0.6); } p.needsUpdate = true; }
    }
  }
  // world-space blow origin & direction for flying paper
  blow() { const o = this.head.localToWorld(V(0, 0, 0.12)); const d = this.head.localToWorld(V(0, 0, 1)).sub(this.head.localToWorld(V(0, 0, 0))).normalize(); return { o, d }; }
}

export class Aquarium extends Machine {
  constructor() {
    super('aqua'); const b = this.body; const r = rng(3);
    b.add(mesh(rbox(0.98, 0.6, 0.44, 0.03), mat('#f2ede4', { rough: 0.5 }), V(0, 0.3, 0)));
    this.face = new Face({ s: 0.1, gap: 1.1 }); this.face.group.position.set(0, 0.32, 0.225); b.add(this.face.group);
    const W = 0.9, H = 0.52, D = 0.38, y0 = this.y0 = 0.6; this.W = W; this.H = H; this.D = D;
    this.waterM = mat('#4e7f8c', { transparent: true, opacity: 0.62, rough: 0.1, emissive: '#16323a', ei: 0.25, depthWrite: false });
    b.add(mesh(new THREE.BoxGeometry(W - 0.02, H * 0.86, D - 0.02), this.waterM, V(0, y0 + H * 0.43 + 0.005, 0), { cast: false }));
    b.add(mesh(new THREE.BoxGeometry(W - 0.02, 0.06, D - 0.02), mat('#ead6a6', { rough: 0.95 }), V(0, y0 + 0.03, 0)));
    for (let i = 0; i < 3; i++) { const rk = mesh(sphere(0.06 + r() * 0.04, 12, 8), mat('#9aa3a8', { rough: 0.8 }), V(-0.3 + i * 0.28 + r() * 0.05, y0 + 0.06, -0.08 + r() * 0.1)); rk.scale.set(1.3, 0.7, 1); b.add(rk); }
    const pm = mat('#4cb35a', { rough: 0.6 }); this.weeds = [];
    for (let i = 0; i < 6; i++) { const x = -0.38 + r() * 0.76, z = -0.12 + r() * 0.1; const pts = []; for (let k = 0; k < 6; k++) pts.push(V(Math.sin(k * 1.3 + i) * 0.03, k * 0.07, 0)); const w = mesh(tube(pts, 0.012, { rseg: 5 }), pm, V(x, y0 + 0.05, z)); b.add(w); this.weeds.push(w); }
    const fishCols = ['#ff8a3d', '#ffd03d', '#ff6f91']; this.fish = [];
    for (let i = 0; i < 3; i++) {
      const fg = new THREE.Group(); const fm = mat(fishCols[i], { rough: 0.4, clear: 0.6 }); const bd = mesh(sphere(0.05, 14, 10), fm); bd.scale.set(1.25, 0.85, 0.5); fg.add(bd);
      const tail = new THREE.Shape(); tail.moveTo(0, 0); tail.lineTo(-0.06, 0.04); tail.quadraticCurveTo(-0.045, 0, -0.06, -0.04); tail.lineTo(0, 0); const tm = mat(fishCols[i], { rough: 0.4, side: THREE.DoubleSide }); const tl = mesh(new THREE.ShapeGeometry(tail), tm, V(-0.05, 0, 0)); fg.add(tl);
      const ff = new Face({ s: 0.018, gap: 0.0001, mouth: false, blush: false }); ff.group.position.set(0.035, 0.012, 0.02); ff.group.rotation.y = 0.6; fg.add(ff.group);
      fg.userData = { face: ff, tail: tl, a: i * 2.1, sp: 0.5 + i * 0.17, yy: 0.18 + i * 0.1, rest: V(-0.25 + i * 0.25, y0 + 0.1, 0.05) }; fg.position.copy(fg.userData.rest); fg.rotation.z = -0.1;
      b.add(fg); this.fish.push(fg);
    }
    // bubbles (instanced)
    this.bub = new THREE.InstancedMesh(sphere(1, 8, 6), mat('#ffffff', { transparent: true, opacity: 0.5, rough: 0.05, emissive: '#bff', ei: 0.3 }), 18); this.bub.castShadow = false;
    this.bubS = []; for (let i = 0; i < 18; i++) this.bubS.push({ x: 0.3 + r() * 0.07, y: r(), z: r() * 0.08, s: 0.008 + r() * 0.01, v: 0.15 + r() * 0.12 });
    b.add(this.bub); this.bub.visible = false;
    b.add(mesh(new THREE.BoxGeometry(W, H, D), mat('#e8fbff', { transparent: true, opacity: 0.12, rough: 0.03, env: 2, depthWrite: false }), V(0, y0 + H / 2, 0), { cast: false }));
    const fm = mat('#3a4b52', { rough: 0.4 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(mesh(new THREE.BoxGeometry(0.02, H, 0.02), fm, V(sx * W / 2, y0 + H / 2, sz * D / 2), { cast: false }));
    b.add(mesh(rbox(W + 0.04, 0.08, D + 0.04, 0.025), mat('#3a4b52', { rough: 0.4 }), V(0, y0 + H + 0.04, 0)));
    this.topM = mat('#fff', { emissive: '#d8f8ff', ei: 0 }); b.add(mesh(new THREE.PlaneGeometry(W - 0.06, D - 0.06), this.topM, V(0, y0 + H - 0.001, 0), { cast: false, rot: [Math.PI / 2, 0, 0] }));
    this.cord = V(0.3, 0.04, -0.15); this.lightPos = V(0, y0 + 0.3, 0.45); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
  }
  set(k) {
    super.set(k); this.waterM.color.set('#4e7f8c').lerp(new THREE.Color('#7fe0ff'), k); this.waterM.emissive.set('#16323a').lerp(new THREE.Color('#2fb8ec'), k); this.waterM.emissiveIntensity = 0.22 + 0.16 * k; this.waterM.opacity = 0.62 - 0.12 * k;
    this.topM.emissiveIntensity = 2.2 * k; this.bub.visible = k > 0.1; for (const f of this.fish) f.userData.face.set(k);
  }
  update(dt, t) {
    super.update(dt, t); const k = this.k;
    for (const f of this.fish) {
      const u = f.userData; u.face.update(dt);
      const a = (u.a += dt * u.sp * (0.15 + 0.85 * k)); const sx = Math.cos(a) * 0.3, sz = Math.sin(a) * 0.09, sy = this.y0 + u.yy + Math.sin(a * 2.3) * 0.04;
      const swim = V(sx, sy, sz); const rest = u.rest.clone(); rest.y += Math.sin(t * 0.8 + u.a) * 0.006;
      f.position.lerpVectors(rest, swim, k);
      const heading = Math.atan2(-Math.cos(a) * 0.09, -Math.sin(a) * 0.3); f.rotation.set(0, lerp(0.3, heading, k), lerp(-0.12, 0, k));
      u.tail.rotation.y = Math.sin(t * (2 + 8 * k) + u.a) * (0.15 + 0.35 * k);
    }
    for (const w of this.weeds) w.rotation.z = Math.sin(t * 1.3 + w.position.x * 9) * (0.05 + 0.1 * k);
    if (this.bub.visible) { this.bubS.forEach((s, i) => { s.y += s.v * dt / this.H * 2; if (s.y > 1) s.y -= 1; const y = this.y0 + 0.06 + s.y * this.H * 0.8; const sc = s.s * k; this._m.compose(V(s.x + Math.sin(t * 3 + i) * 0.008, y, s.z), this._q, V(sc, sc, sc)); this.bub.setMatrixAt(i, this._m); }); this.bub.instanceMatrix.needsUpdate = true; }
  }
}

export class Kotatsu extends Machine {
  constructor() {
    super('kotatsu'); const b = this.body; const S = 1.25, H = 0.37; this.S = S; this.H = H;
    const fg = rbox(S, H, S, 0.12, 4); const p = fg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + 0.06 * Math.max(0, (-y / H) + 0.2) + 0.02 * Math.sin(p.getX(i) * 9) * Math.sin(p.getZ(i) * 9); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (y > H * 0.45) p.setY(i, y - 0.015 * Math.cos(p.getX(i) * 3) * Math.cos(p.getZ(i) * 3)); } fg.computeVertexNormals();
    this.futonM = mat('#ffffff', { map: TEX.futon(), rough: 0.95, emissive: '#ff9a50', ei: 0 }); b.add(mesh(fg, this.futonM, V(0, H / 2, 0)));
    b.add(mesh(rbox(0.95, 0.04, 0.95, 0.015), mat('#c08955', { rough: 0.45, clear: 0.4, map: TEX.wood() }), V(0, H + 0.02, 0)));
    b.add(mesh(new THREE.LatheGeometry([0.0, 0.1, 0.13, 0.135].map((r, i) => new THREE.Vector2(r, [0, 0.01, 0.05, 0.06][i])), 24), mat('#b07a48', { rough: 0.6, side: THREE.DoubleSide }), V(0.1, H + 0.04, -0.05)));
    const mk = mat('#ff9a2e', { rough: 0.55 }); const lf = mat('#4c9a3c'); [[0.06, 0, 0], [-0.06, 0, 0.02], [0, 0, -0.07], [0.01, 0.07, 0]].forEach(([x, y, z]) => { const m = mesh(sphere(0.055, 14, 10), mk, V(0.1 + x, H + 0.1 + y, -0.05 + z)); m.scale.set(1, 0.85, 1); b.add(m); b.add(mesh(sphere(0.012, 6, 4), lf, V(0.1 + x, H + 0.148 + y, -0.05 + z))); });
    this.face = new Face({ s: 0.085, gap: 1.1 }); this.face.group.position.set(0, 0.2, S / 2 + 0.05); b.add(this.face.group);
    this.glowM = new THREE.MeshBasicMaterial({ color: '#ff8a3a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.group.add(mesh(new THREE.RingGeometry(0.62, 1.0, 48, 1), this.glowM, V(0, 0.004, 0), { cast: false, recv: false, rot: [-Math.PI / 2, 0, 0] }));
    this.cord = V(-0.4, 0.04, -0.55); this.lightPos = V(0, 0.36, 1.0);
  }
  set(k) { super.set(k); this.futonM.emissiveIntensity = 0.06 * k; this.glowM.opacity = 0.38 * k; }
  update(dt, t) { super.update(dt, t); if (this.k > 0) this.glowM.opacity = this.k * (0.32 + 0.06 * Math.sin(t * 1.3)); }
}
