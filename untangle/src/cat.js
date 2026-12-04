import * as THREE from 'three';
import { mat } from './mat.js';
import { TEX } from './tex.js';
import { mesh, sphere, tube, EYE } from './parts.js';
import { DynTube } from './rope.js';
import { V, clamp, lerp } from './util.js';

// ---------- poses (sit / push / bat / lookup from the mockup, plus stand / loaf / crouch) ----------
const P = {
  sit: { body: { c: [0, 0.155, -0.02], r: [0.125, 0.13, 0.17], pitch: -1.0 }, chest: { c: [0, 0.17, 0.07], r: [0.085, 0.12, 0.07] }, head: { p: [0, 0.335, 0.065], rot: [-0.05, 0, 0] },
    fl: [[0.05, 0.2, 0.07], [0.052, 0.025, 0.115]], fr: [[-0.05, 0.2, 0.07], [-0.052, 0.025, 0.115]], haunch: [[0.085, 0.09, -0.05], [-0.085, 0.09, -0.05]], hl: [[0.08, 0.05, -0.01], [0.085, 0.022, 0.07]], hr: [[-0.08, 0.05, -0.01], [-0.085, 0.022, 0.07]],
    tail: [[0, 0.05, -0.17], [0.1, 0.03, -0.2], [0.19, 0.028, -0.1], [0.18, 0.028, 0.04], [0.12, 0.028, 0.13]] },
  push: { body: { c: [0, 0.13, 0], r: [0.12, 0.115, 0.2], pitch: 0.08 }, chest: { c: [0, 0.11, 0.12], r: [0.08, 0.08, 0.08] }, head: { p: [0, 0.185, 0.22], rot: [0.25, 0, 0] },
    fl: [[0.055, 0.13, 0.14], [0.065, 0.075, 0.31]], fr: [[-0.055, 0.12, 0.13], [-0.06, 0.022, 0.22]], haunch: [[0.085, 0.11, -0.12], [-0.085, 0.11, -0.12]], hl: [[0.08, 0.07, -0.1], [0.085, 0.022, -0.02]], hr: [[-0.08, 0.07, -0.1], [-0.085, 0.022, -0.03]],
    tail: [[0, 0.17, -0.19], [0, 0.3, -0.27], [0.02, 0.42, -0.24], [0.06, 0.46, -0.16], [0.1, 0.43, -0.11]] },
  stand: { body: { c: [0, 0.175, 0], r: [0.12, 0.115, 0.2], pitch: 0 }, chest: { c: [0, 0.17, 0.13], r: [0.08, 0.09, 0.08] }, head: { p: [0, 0.28, 0.21], rot: [0.05, 0, 0] },
    fl: [[0.055, 0.15, 0.13], [0.06, 0.022, 0.14]], fr: [[-0.055, 0.15, 0.13], [-0.06, 0.022, 0.14]], haunch: [[0.085, 0.15, -0.12], [-0.085, 0.15, -0.12]], hl: [[0.08, 0.11, -0.13], [0.085, 0.022, -0.13]], hr: [[-0.08, 0.11, -0.13], [-0.085, 0.022, -0.13]],
    tail: [[0, 0.2, -0.19], [0, 0.32, -0.26], [0.02, 0.43, -0.25], [0.05, 0.49, -0.19], [0.08, 0.48, -0.13]] },
  loaf: { body: { c: [0, 0.1, 0], r: [0.13, 0.1, 0.19], pitch: 0 }, chest: { c: [0, 0.09, 0.11], r: [0.085, 0.07, 0.07] }, head: { p: [0, 0.15, 0.2], rot: [0.2, 0, 0] },
    fl: [[0.05, 0.05, 0.13], [0.05, 0.03, 0.19]], fr: [[-0.05, 0.05, 0.13], [-0.05, 0.03, 0.19]], haunch: [[0.09, 0.075, -0.1], [-0.09, 0.075, -0.1]], hl: [[0.08, 0.04, -0.08], [0.09, 0.025, -0.01]], hr: [[-0.08, 0.04, -0.08], [-0.09, 0.025, -0.01]],
    tail: [[0, 0.05, -0.18], [0.11, 0.03, -0.19], [0.18, 0.03, -0.05], [0.15, 0.03, 0.09], [0.07, 0.03, 0.17]] },
  crouch: { body: { c: [0, 0.11, -0.02], r: [0.125, 0.11, 0.19], pitch: 0.15 }, chest: { c: [0, 0.1, 0.11], r: [0.08, 0.08, 0.07] }, head: { p: [0, 0.17, 0.2], rot: [0.1, 0, 0] },
    fl: [[0.055, 0.1, 0.12], [0.06, 0.022, 0.2]], fr: [[-0.055, 0.1, 0.12], [-0.06, 0.022, 0.2]], haunch: [[0.09, 0.11, -0.12], [-0.09, 0.11, -0.12]], hl: [[0.08, 0.08, -0.1], [0.085, 0.022, -0.04]], hr: [[-0.08, 0.08, -0.1], [-0.085, 0.022, -0.04]],
    tail: [[0, 0.12, -0.19], [0.04, 0.14, -0.3], [0.1, 0.16, -0.38], [0.16, 0.2, -0.42], [0.2, 0.25, -0.42]] },
};
P.bat = JSON.parse(JSON.stringify(P.sit)); P.bat.fr = [[-0.06, 0.22, 0.06], [-0.2, 0.36, 0.1]]; P.bat.head.rot = [-0.2, -0.25, 0.12];
P.lookup = JSON.parse(JSON.stringify(P.sit)); P.lookup.head.rot = [-0.62, 0.1, 0.05];
function blend(a, b, t) { if (Array.isArray(a)) return a.map((x, i) => blend(x, b[i], t)); if (typeof a === 'number') return a + (b - a) * t; const o = {}; for (const k in a) o[k] = blend(a[k], b[k], t); return o; }
const ease = (t) => t * t * (3 - 2 * t);

export class Cat {
  constructor({ scale = 1.5 } = {}) {
    const g = this.group = new THREE.Group(); g.scale.setScalar(scale); this.scale = scale;
    const fur = mat('#ffffff', { map: TEX.catFur(), rough: 0.85 }); const furPlain = mat('#f4a557', { rough: 0.85 }); const white = mat('#fff4e6', { rough: 0.85 }); const pink = mat('#ff9fae', { rough: 0.6 });
    const bg = sphere(1, 28, 20); bg.rotateX(Math.PI / 2); this.body = mesh(bg, fur); g.add(this.body);
    this.chest = mesh(sphere(1, 20, 14), white); g.add(this.chest);
    this.limbs = {}; this.paws = {};
    for (const k of ['fl', 'fr', 'hl', 'hr']) { const r = k[0] === 'f' ? 0.03 : 0.028; const L = 0.16; const m = mesh(new THREE.CapsuleGeometry(r, L, 3, 10), furPlain); m.userData.L = L; g.add(m); this.limbs[k] = m; const paw = mesh(sphere(k[0] === 'f' ? 0.036 : 0.034, 12, 8), white); paw.scale.set(1, 0.72, 1.25); g.add(paw); this.paws[k] = paw; }
    this.haunches = [0, 1].map(() => { const m = mesh(sphere(0.078, 16, 12), furPlain); m.scale.set(0.9, 1, 1.15); g.add(m); return m; });
    this.tailTube = new DynTube(9, { radius: 0.03, radial: 8, sub: 3, material: mat('#ffffff', { map: TEX.catTail(), rough: 0.85 }), taper: (u) => 1 - 0.3 * u, capStart: false }); g.add(this.tailTube.mesh);
    this.tailTip = mesh(sphere(0.024, 10, 8), mat('#d9772f', { rough: 0.85 })); g.add(this.tailTip); this.tailArr = new Float32Array(9 * 3);
    // head
    const H = this.head = new THREE.Group(); g.add(H);
    const sk = mesh(sphere(0.105, 28, 20), mat('#ffffff', { map: TEX.catHead(), rough: 0.85 })); sk.scale.set(1.12, 0.95, 0.97); H.add(sk);
    for (const sx of [-1, 1]) { const m = mesh(sphere(0.04, 14, 10), white, V(sx * 0.03, -0.036, 0.074)); m.scale.set(1, 0.82, 0.85); H.add(m); }
    H.add(mesh(sphere(0.03, 10, 8), white, V(0, -0.06, 0.06)));
    const nose = mesh(sphere(0.013, 10, 8), pink, V(0, -0.014, 0.103)); nose.scale.set(1.35, 0.8, 0.8); H.add(nose);
    const em = mat(EYE, { rough: 0.25 });
    for (const sx of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.05 + 0.9 * i / 8); pts.push(V(sx * 0.011 + Math.cos(a) * 0.011, -0.03 + Math.sin(a) * 0.009, 0.104)); } H.add(mesh(tube(pts, 0.0028, { tseg: 10, rseg: 4 }), em, null, { cast: false })); }
    this.yawnM = mesh(sphere(0.022, 12, 8), mat('#b5475f', { rough: 0.7 }), V(0, -0.052, 0.088), { cast: false }); this.yawnM.scale.set(0.001, 0.001, 0.001); H.add(this.yawnM);
    for (const sx of [-1, 1]) { const e = new THREE.Group(); e.position.set(sx * 0.062, 0.072, -0.01); e.rotation.set(-0.15, 0, -sx * 0.38); H.add(e); e.add(mesh(new THREE.ConeGeometry(0.048, 0.085, 14), furPlain, V(0, 0.03, 0))); const ci = mesh(new THREE.ConeGeometry(0.03, 0.058, 12), pink, V(0, 0.025, 0.014)); ci.scale.z = 0.5; e.add(ci); if (sx < 0) this.earL = e; else this.earR = e; }
    this.eyes = { open: new THREE.Group(), closed: new THREE.Group(), happy: new THREE.Group() }; for (const k in this.eyes) H.add(this.eyes[k]); this.openEyes = [];
    const w = mat('#ffffff', { emissive: '#fff', ei: 0.7 });
    for (const sx of [-1, 1]) {
      const ep = V(sx * 0.045, 0.012, 0.09);
      const eg = new THREE.Group(); eg.position.copy(ep); const e = mesh(sphere(0.025, 16, 12), em, null, { cast: false }); e.scale.set(1, 1.22, 0.5); e.rotation.y = sx * 0.35; eg.add(e); eg.add(mesh(sphere(0.009, 8, 6), w, V(-0.006, 0.012, 0.012), { cast: false })); eg.add(mesh(sphere(0.0045, 6, 4), w, V(0.007, -0.01, 0.012), { cast: false })); this.eyes.open.add(eg); this.openEyes.push(eg);
      for (const [k, up] of [['closed', false], ['happy', true]]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * (up ? (0.15 + 0.7 * i / 10) : (1.15 + 0.7 * i / 10)); pts.push(ep.clone().add(V(Math.cos(a) * 0.02, Math.sin(a) * 0.016 + (up ? -0.006 : 0.008), 0.006))); } this.eyes[k].add(mesh(tube(pts, 0.0042, { tseg: 10, rseg: 4 }), em, null, { cast: false })); }
      const bl = mesh(sphere(0.02, 10, 6), mat('#ff8fa6', { transparent: true, opacity: 0.5, depthWrite: false }), V(sx * 0.07, -0.025, 0.07), { cast: false }); bl.scale.set(1.2, 0.6, 0.4); H.add(bl);
      for (let k = 0; k < 3; k++) { const a = V(sx * 0.055, -0.028 + k * 0.008, 0.08); const b = V(sx * 0.15, -0.02 + k * 0.022 - 0.02, 0.075); H.add(mesh(tube([a, a.clone().lerp(b, 0.5).add(V(0, 0.004, 0)), b], 0.0012, { tseg: 6, rseg: 3 }), mat('#fffaf0', { rough: 0.5 }), null, { cast: false })); }
    }
    // state
    this.pose = 'sit'; this.from = P.sit; this.poseT = 1; this.poseDur = 0.4; this.cur = P.sit;
    this.eyeMode = 'open'; this.blinkT = 2; this.blink = 0; this.look = null; this.lookYaw = 0; this.lookPitch = 0;
    this.walkPh = 0; this.walking = 0; this.batting = 0; this.pushing = 0; this.yawn = 0; this.yawnT = 18 + Math.random() * 10; this.hop = 0; this.hopT = 0; this.hopH = 0; this.breathe = 1; this.sleep = false; this.t = 0; this.purr = 0;
    this.heading = 0; this.target = null; this.speed = 0.75; this.path = []; this.onArrive = null; this.autoYawn = true;
    this.setEyes('open'); this.apply(0);
  }
  setPose(name, dur = 0.4) { if (name === this.pose && this.poseT >= 1) return; this.from = this.cur; this.pose = name; this.poseT = 0; this.poseDur = dur; }
  setEyes(m) { this.eyeMode = m; for (const k in this.eyes) this.eyes[k].visible = k === m; }
  jump(h = 0.12, dur = 0.45) { this.hop = dur; this.hopT = dur; this.hopH = h; }
  get pos() { return this.group.position; }
  // walking along a list of points; resolves when arrived
  walkPath(pts, speed = 0.75) { return new Promise((res) => { this.path = pts.map(p => p.clone().setY(0)); this.speed = speed; this.onArrive = res; this.setPose('stand', 0.25); }); }
  stop() { this.path = []; if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(false); } }
  faceTo(p) { this.heading = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  update(dt) {
    this.t += dt; const t = this.t;
    // movement
    if (this.path.length) {
      const tgt = this.path[0]; const d = V(tgt.x - this.pos.x, 0, tgt.z - this.pos.z); const L = d.length();
      if (L < 0.04) { this.path.shift(); if (!this.path.length) { this.walking = 0; this.setPose('sit', 0.35); const f = this.onArrive; this.onArrive = null; if (f) f(true); } }
      else { const want = Math.atan2(d.x, d.z); let dh = want - this.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.heading += clamp(dh, -dt * 6, dt * 6); const sp = Math.min(L, this.speed * dt * (Math.abs(dh) > 1.2 ? 0.3 : 1)); this.pos.x += Math.sin(this.heading) * sp; this.pos.z += Math.cos(this.heading) * sp; this.walking = Math.min(1, this.walking + dt * 5); this.walkPh += dt * this.speed * 22; }
    } else this.walking = Math.max(0, this.walking - dt * 5);
    let r = this.group.rotation.y; let dh = this.heading - r; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.group.rotation.y = r + dh * Math.min(1, dt * 8);
    // pose blend
    this.poseT = Math.min(1, this.poseT + dt / this.poseDur); this.cur = blend(this.from, P[this.pose], ease(this.poseT));
    // blinking & yawning
    if (this.eyeMode === 'open') { this.blinkT -= dt; if (this.blinkT < 0) { this.blink = 0.15; this.blinkT = 2 + Math.random() * 4; } }
    if (this.blink > 0) { this.blink -= dt; } for (const e of this.openEyes) e.scale.y = this.blink > 0 ? 0.15 : 1;
    if (this.autoYawn && !this.path.length && !this.sleep) { this.yawnT -= dt; if (this.yawnT < 0) { this.yawn = 2.2; this.yawnT = 22 + Math.random() * 14; this.onYawn && this.onYawn(); } }
    if (this.hop > 0) this.hop -= dt;
    this.apply(dt);
  }
  apply(dt) {
    const c = this.cur, t = this.t; const g = this.group;
    const br = Math.sin(t * (this.sleep ? 1.6 : 2.4)) * (this.sleep ? 0.035 : 0.02) * this.breathe;
    const hopY = this.hop > 0 ? Math.sin(Math.PI * (1 - this.hop / this.hopT)) * this.hopH / this.scale : 0;
    const bob = Math.abs(Math.sin(this.walkPh)) * 0.012 * this.walking;
    const by = hopY + bob;
    this.body.position.set(c.body.c[0], c.body.c[1] + by, c.body.c[2]); this.body.scale.set(c.body.r[0] * (1 + br * 0.5), c.body.r[1] * (1 + br), c.body.r[2]); this.body.rotation.x = c.body.pitch;
    this.chest.position.set(c.chest.c[0], c.chest.c[1] + by, c.chest.c[2]); this.chest.scale.set(...c.chest.r);
    // legs (walk cycle offsets on the paws)
    const legs = { fl: 0, hr: 0, fr: Math.PI, hl: Math.PI };
    for (const k of ['fl', 'fr', 'hl', 'hr']) {
      const [a0, b0] = c[k]; const a = V(a0[0], a0[1] + by, a0[2]); const b = V(...b0); b.y += hopY * 0.6;
      if (this.walking > 0) { const ph = this.walkPh + legs[k]; b.z += Math.sin(ph) * 0.055 * this.walking; b.y += Math.max(0, Math.cos(ph)) * 0.035 * this.walking; }
      if (k === 'fr' && this.batting > 0) { const s = 0.5 + 0.5 * Math.sin(t * 9); b.y += s * 0.08 * this.batting; b.z += s * 0.03 * this.batting; }
      if (k[0] === 'f' && this.pushing > 0) { const s = Math.sin(t * 7 + (k === 'fl' ? 0 : Math.PI)); b.z += Math.max(0, s) * 0.05 * this.pushing; b.y += Math.max(0, -s) * 0.03 * this.pushing; }
      const m = this.limbs[k]; const d = b.clone().sub(a); const L = d.length(); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); m.scale.set(1, Math.max(0.2, L / (m.userData.L + 0.06)), 1); this.paws[k].position.copy(b);
    }
    c.haunch.forEach((h, i) => this.haunches[i].position.set(h[0], h[1] + by, h[2]));
    // tail with sway
    const tp = c.tail; const sway = this.sleep ? 0.2 : 1; const n = 9;
    for (let i = 0; i < n; i++) { const f = i / (n - 1) * (tp.length - 1); const i0 = Math.floor(f), i1 = Math.min(tp.length - 1, i0 + 1), u = f - i0; const tt = i / (n - 1); const wag = Math.sin(t * 2.1 - tt * 2.2) * 0.07 * tt * tt * sway + Math.sin(t * 5.3) * 0.015 * tt * this.walking;
      this.tailArr[i * 3] = lerp(tp[i0][0], tp[i1][0], u) + wag; this.tailArr[i * 3 + 1] = lerp(tp[i0][1], tp[i1][1], u) + by * (1 - tt); this.tailArr[i * 3 + 2] = lerp(tp[i0][2], tp[i1][2], u); }
    this.tailTube.update(this.tailArr, n); this.tailTip.position.set(this.tailArr[(n - 1) * 3], this.tailArr[(n - 1) * 3 + 1], this.tailArr[(n - 1) * 3 + 2]);
    // head: pose + look-at target + yawn
    const H = this.head; H.position.set(c.head.p[0], c.head.p[1] + by + br * 0.02, c.head.p[2]);
    let yaw = 0, pitch = 0;
    if (this.look) { const lp = g.worldToLocal(this.look.clone()); const hp = H.position; const dx = lp.x - hp.x, dy = lp.y - hp.y, dz = lp.z - hp.z; yaw = clamp(Math.atan2(dx, dz), -1.1, 1.1); pitch = clamp(-Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)), -0.7, 0.5); }
    const k = Math.min(1, dt * 6); this.lookYaw += (yaw - this.lookYaw) * k; this.lookPitch += (pitch - this.lookPitch) * k;
    let yawnK = 0; if (this.yawn > 0) { this.yawn -= dt; yawnK = Math.sin(Math.PI * clamp(1 - this.yawn / 2.2, 0, 1)); }
    H.rotation.set(c.head.rot[0] + this.lookPitch * (this.look ? 1 : 0) - yawnK * 0.45, c.head.rot[1] + this.lookYaw, c.head.rot[2] + Math.sin(t * 0.7) * 0.03, 'YXZ');
    this.yawnM.scale.set(1.1 * yawnK + 0.001, 1.4 * yawnK + 0.001, 0.6 * yawnK + 0.001);
    if (this.eyeMode === 'open' && yawnK > 0.3) { for (const e of this.openEyes) e.scale.y = 0.15; }
    this.earL.rotation.z = 0.38 + Math.max(0, Math.sin(t * 0.37) - 0.97) * 8 * 0.3; this.earR.rotation.z = -0.38;
  }
}

// ---------- family member (back view friendly), legs & arms can move ----------
export class Person {
  constructor({ h = 1.6, coat = '#5b7bd6', pants = '#3d3f4f', hair = '#3b2a22', hat = null, pigtails = false, scarf = null } = {}) {
    const g = this.group = new THREE.Group(); const k = this.k = h / 1.6; const cm = mat(coat, { rough: 0.85 }); const pm = mat(pants, { rough: 0.8 }); const skin = mat('#f2c9a8', { rough: 0.7 }); const hm = mat(hair, { rough: 0.7 });
    this.legs = [-1, 1].map((sx) => { const L = new THREE.Group(); L.position.set(sx * 0.075 * k, 0.75 * k, 0); const len = 0.67 * k; const m = mesh(new THREE.CapsuleGeometry(0.055 * k, len, 3, 10), pm, V(0, -len / 2, 0)); L.add(m); L.add(mesh(sphere(0.06 * k, 10, 8), mat('#7a4a3a', { rough: 0.6 }), V(0.01 * sx, -0.71 * k, 0.03 * k), { scale: [1, 0.7, 1.5] })); g.add(L); return L; });
    this.torso = new THREE.Group(); g.add(this.torso);
    const prof = [[0.001, 0.62], [0.2, 0.6], [0.19, 0.85], [0.16, 1.15], [0.13, 1.28], [0.001, 1.3]].map(([r, y]) => new THREE.Vector2(r * k, y * k));
    this.torso.add(mesh(new THREE.LatheGeometry(prof, 24), cm));
    const neckY = 1.3 * k; const headR = (pigtails ? 0.135 * 1.25 : 0.115) * k;
    const head = this.head = new THREE.Group(); head.position.set(0, neckY, 0); this.torso.add(head);
    head.add(mesh(sphere(headR, 20, 14), skin, V(0, headR * 0.95, 0))); head.add(mesh(sphere(headR * 1.06, 20, 14), hm, V(0, headR * 1.0, -headR * 0.12)));
    if (pigtails) for (const sx of [-1, 1]) { head.add(mesh(sphere(headR * 0.45, 12, 8), hm, V(sx * headR * 1.05, headR * 0.7, -headR * 0.2))); head.add(mesh(sphere(headR * 0.13, 8, 6), mat('#ff6f91'), V(sx * headR * 0.85, headR * 0.95, -headR * 0.2))); }
    if (hat) { const hg = new THREE.SphereGeometry(headR * 1.12, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5); head.add(mesh(hg, mat(hat, { rough: 0.9 }), V(0, headR * 1.15, -headR * 0.05))); head.add(mesh(sphere(headR * 0.38, 12, 8), mat('#ffffff', { rough: 0.95 }), V(0, headR * 2.3, -headR * 0.05))); }
    if (scarf) this.torso.add(mesh(new THREE.TorusGeometry(0.12 * k, 0.045 * k, 8, 18), mat(scarf, { rough: 0.9 }), V(0, neckY - 0.02 * k, 0), { rot: [Math.PI / 2, 0, 0] }));
    const handM = mat(hat ? '#ff8fb0' : '#f2c9a8', { rough: 0.8 });
    this.arms = [-1, 1].map((sx) => { const A = new THREE.Group(); A.position.set(sx * 0.17 * k, 1.22 * k, 0); const len = 0.48 * k; A.add(mesh(new THREE.CapsuleGeometry(0.05 * k, len, 3, 10), cm, V(sx * 0.03 * k, -len / 2, 0.02 * k))); A.add(mesh(sphere(0.05 * k, 10, 8), handM, V(sx * 0.06 * k, -len - 0.02 * k, 0.04 * k))); A.rotation.z = sx * 0.18; this.torso.add(A); return A; });
    this.walk = 0; this.ph = Math.random() * 6; this.raise = 0; this.raiseT = 0; this.path = []; this.speed = 1.0; this.t = Math.random() * 10; this.lookUp = 0;
  }
  get pos() { return this.group.position; }
  walkTo(p, speed = 1.0) { return new Promise((res) => { this.path = [p.clone()]; this.speed = speed; this.onArrive = res; }); }
  wave(d = 2.5) { this.raiseT = d; }
  update(dt) {
    this.t += dt;
    if (this.path.length) { const tgt = this.path[0]; const d = V(tgt.x - this.pos.x, 0, tgt.z - this.pos.z); const L = d.length(); if (L < 0.05) { this.path.shift(); if (!this.path.length && this.onArrive) { const f = this.onArrive; this.onArrive = null; f(); } } else { const want = Math.atan2(d.x, d.z); let dh = want - this.group.rotation.y; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.group.rotation.y += clamp(dh, -dt * 4, dt * 4); const s = Math.min(L, this.speed * dt); this.pos.x += d.x / L * s; this.pos.z += d.z / L * s; this.walk = Math.min(1, this.walk + dt * 4); this.ph += dt * this.speed * 7; } }
    else this.walk = Math.max(0, this.walk - dt * 4);
    const sw = Math.sin(this.ph) * 0.45 * this.walk; this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw; this.torso.position.y = Math.abs(Math.cos(this.ph)) * 0.025 * this.walk;
    if (this.raiseT > 0) this.raiseT -= dt; this.raise += ((this.raiseT > 0 ? 1 : 0) - this.raise) * Math.min(1, dt * 5);
    this.arms[0].rotation.x = -sw * 0.8; this.arms[1].rotation.x = sw * 0.8 * (1 - this.raise);
    this.arms[1].rotation.z = 0.18 + this.raise * (2.4 + Math.sin(this.t * 9) * 0.25);
    this.head.rotation.x = -this.lookUp * 0.45 + Math.sin(this.t * 0.8) * 0.02;
  }
}
