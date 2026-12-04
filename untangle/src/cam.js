import * as THREE from 'three';
import { V, clamp } from './util.js';
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
// Camera director: named shots, eased moves (with an optional arc), gentle breathing drift, limited orbit for free play.
export class Director {
  constructor(cam) { this.cam = cam; this.pos = V(0, 5, 8); this.tgt = V(0, 0, 0); this.fov = 40; this.tr = null; this.t = 0; this.drift = 1; this.orbit = { yaw: 0, pitch: 0, vy: 0, vp: 0 }; }
  set(s) { this.tr = null; this.pos.copy(s.pos); this.tgt.copy(s.target); this.fov = s.fov; this.apply(); }
  to(s, dur = 2, { arc = 0 } = {}) { return new Promise((res) => { this.tr = { fp: this.pos.clone(), ft: this.tgt.clone(), ff: this.fov, s, dur, k: 0, arc, res }; }); }
  get moving() { return !!this.tr; }
  update(dt) {
    this.t += dt;
    if (this.tr) {
      const T = this.tr; T.k = Math.min(1, T.k + dt / T.dur); const e = ease(T.k);
      this.pos.lerpVectors(T.fp, T.s.pos, e); this.pos.y += Math.sin(Math.PI * e) * T.arc; this.tgt.lerpVectors(T.ft, T.s.target, e); this.fov = T.ff + (T.s.fov - T.ff) * e;
      if (T.k >= 1) { this.tr = null; T.res(); }
    }
    const o = this.orbit; o.yaw += o.vy * dt; o.pitch += o.vp * dt; o.vy *= Math.pow(0.02, dt); o.vp *= Math.pow(0.02, dt); o.yaw = clamp(o.yaw, -0.7, 0.7); o.pitch = clamp(o.pitch, -0.12, 0.18);
    this.apply();
  }
  apply() {
    const c = this.cam; const d = this.pos.clone().sub(this.tgt);
    if (this.orbit.yaw || this.orbit.pitch) { d.applyAxisAngle(V(0, 1, 0), this.orbit.yaw); const side = V(d.z, 0, -d.x).normalize(); d.applyAxisAngle(side, -this.orbit.pitch); }
    const w = this.drift * 0.025; const p = this.tgt.clone().add(d).add(V(Math.sin(this.t * 0.31) * w, Math.sin(this.t * 0.23) * w * 0.6, Math.cos(this.t * 0.27) * w));
    c.position.copy(p); c.lookAt(this.tgt); if (Math.abs(c.fov - this.fov) > 1e-3) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
// move the camera back along its view direction until every point fits on screen (keeps the room whole on any aspect)
export function fitShot(base, pts, aspect, margin = 0.04) {
  const cam = new THREE.PerspectiveCamera(base.fov, aspect, 0.05, 400); const dir = base.pos.clone().sub(base.target).normalize(); let lo = 1, hi = 60;
  const ok = (dist) => { cam.position.copy(base.target).add(dir.clone().multiplyScalar(dist)); cam.lookAt(base.target); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); for (const p of pts) { const v = p.clone().project(cam); if (Math.abs(v.x) > 1 - margin || Math.abs(v.y) > 1 - margin || v.z > 1) return false; } return true; };
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
  return { pos: base.target.clone().add(dir.multiplyScalar(hi)), target: base.target.clone(), fov: base.fov };
}
