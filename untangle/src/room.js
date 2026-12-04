import * as THREE from 'three';
import { mat } from './mat.js';
import { TEX, canvasTex } from './tex.js';
import { mesh, rbox, sphere, cyl, tube, Lamp, TV, Fan, Aquarium, Kotatsu, outlet, KINDS, PLUG_S, PLUG_REACH, PLUG_BODY, CONN_S } from './parts.js';
import { V, rng, lookRotY, clamp } from './util.js';
import { mergeStatic } from './merge.js';

// The door moved 0.2 m to the left compared to the mockup so that the gold-star outlet fits on the back wall beside it.
export const ROOM = { X: 3, Z: 2.5, H: 2.6, T: 0.12, door: [0.35, 2.35], doorH: 2.1 };
export const R = 0.05;        // cable radius (thick, easy to see)
export const LIFT = 0.42;     // height of a held plug
export const CAM0 = V(0.6, 5.3, 7.0); // reference play camera (outlets lean towards it so their shapes read from above)
export const PILE = V(-0.35, 0, 0.5);
export const CATSPOT = V(-0.2, 0, 0.88);
export const ORDER = ['lamp', 'tv', 'aqua', 'fan', 'kotatsu'];
export const LAYOUT = {
  lamp: { pos: V(-2.6, 0, -1.8), face: V(0, 0, 0.6), outlet: { p: V(-2.28, 0.34, -2.5), n: V(0, 0, 1) }, along: [] },
  tv: { pos: V(-1.3, 0, -2.2), rot: 0, outlet: { p: V(-0.1, 0.34, -2.5), n: V(0, 0, 1) }, along: [V(-0.7, R, -2.4), V(-0.45, R, -2.4)] },
  aqua: { pos: V(-2.72, 0, 0.05), rot: Math.PI / 2, outlet: { p: V(-3, 0.34, 1.5), n: V(1, 0, 0) }, along: [V(-2.9, R, 0.6), V(-2.9, R, 1.0)] },
  fan: { pos: V(2.45, 0, -1.05), face: V(0, 0, 0.9), outlet: { p: V(3, 0.34, -0.15), n: V(-1, 0, 0) }, along: [] },
  kotatsu: { pos: V(1.3, 0, 1.05), rot: 0.12, outlet: { p: V(3, 0.34, 0.98), n: V(-1, 0, 0) }, along: [V(1.3, R, 0.3), V(2.08, R, 0.36), V(2.3, R, 0.7)] },
  tree: { outlet: { p: V(2.68, 0.34, -2.5), n: V(0, 0, 1) } },
};
// plug resting spots at the start: every plug already lies a little OUTSIDE the pile, on its front side,
// pointing outwards (easy to see and to grab; a short pull frees the cable)
const spot = (deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { pre: V(PILE.x + c * 0.58, R, PILE.z + s * 0.58), end: V(PILE.x + c * 0.98, R, PILE.z + s * 0.98), dir: V(c, 0, s) }; };
export const SPOTS = { lamp: spot(168), aqua: spot(132), tv: spot(100), kotatsu: spot(38), fan: spot(-18) };

// outlet geometry helpers: face direction leans towards the play camera
export function outletInfo(k) {
  const o = LAYOUT[k].outlet; const toCam = CAM0.clone().sub(o.p).normalize();
  const face = o.n.clone().add(toCam.multiplyScalar(0.75)).normalize();
  const center = o.p.clone().add(o.n.clone().multiplyScalar(0.07));
  const front = 0.047 * 1.45;
  const back = center.clone().add(face.clone().multiplyScalar(front + PLUG_BODY * CONN_S - 0.012));
  const faceFlat = face.clone().setY(0).normalize();
  const approach = center.clone().add(faceFlat.clone().multiplyScalar(0.55)); approach.y = LIFT;
  return { center, face, faceFlat, back, approach, n: o.n.clone() };
}
export function makeOutlet(k) {
  const I = outletInfo(k); const g = outlet(k); g.position.copy(I.center); g.lookAt(I.center.clone().add(I.face));
  // a small white housing that ties the leaning plate to the wall
  const h = mesh(rbox(0.3, 0.3, 0.16, 0.05), mat('#f4efe6', { rough: 0.4 }), V(0, 0, -0.075)); h.scale.setScalar(1.45 * 0.98); g.add(h);
  g.userData.dimMats.push({ m: h.material, base: h.material.color.clone() });
  return { group: g, info: I };
}

// smooth a polyline into a path with rounded corners
export function filletPath(pts, r = 0.12) {
  const path = new THREE.CurvePath(); let prev = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) { const P = pts[i]; const a = P.clone().sub(pts[i - 1]); const b = pts[i + 1].clone().sub(P); const la = a.length(), lb = b.length(); const rr = Math.min(r, la * 0.45, lb * 0.45); const p1 = P.clone().sub(a.normalize().multiplyScalar(rr)); const p2 = P.clone().add(b.normalize().multiplyScalar(rr)); if (p1.distanceTo(prev) > 1e-4) path.add(new THREE.LineCurve3(prev.clone(), p1)); path.add(new THREE.QuadraticBezierCurve3(p1, P.clone(), p2)); prev = p2; }
  path.add(new THREE.LineCurve3(prev, pts[pts.length - 1].clone())); return path;
}
// tidy route of a connected cable: machine -> along the wall -> up into the outlet
export function connectedPath(k, exit) {
  const L = LAYOUT[k]; const I = outletInfo(k);
  const floorPt = I.back.clone().add(I.faceFlat.clone().multiplyScalar(0.22)); floorPt.y = R;
  const pts = [exit.clone(), ...L.along.map(p => p.clone()), floorPt, I.back.clone().add(I.face.clone().multiplyScalar(0.16)), I.back.clone()];
  return filletPath(pts, 0.2);
}
// tangle loop points around the pile centre
export function tanglePts(rand, C, { n = 7, R0 = 0.18, R1 = 0.62, h = 0.26, a0 = 0, avoid = null, avoidR = 0.3, step = [1.7, 1.4] } = {}) {
  const pts = []; let a = a0;
  for (let i = 0; i < n; i++) {
    a += step[0] + rand() * step[1]; const rho = R0 + (R1 - R0) * Math.sqrt(rand()); const t = rho / R1; const y = R + (h * (1 - t * t) + 0.02) * Math.pow(rand(), 1.4); const p = V(C.x + Math.cos(a) * rho, y, C.z + Math.sin(a) * rho);
    if (avoid) { const d = V(p.x - avoid.x, 0, p.z - avoid.z); const l = d.length(); if (l < avoidR) { if (l < 1e-3) d.set(0, 0, -1); d.setLength(avoidR); p.x = avoid.x + d.x; p.z = avoid.z + d.z; p.y = Math.min(p.y, R + 0.08); } }
    pts.push(p);
  }
  return pts;
}
export function tangleRoute(k, i, exit, seed = 7) {
  const rand = rng(seed + i * 13); const C = PILE; const toC = C.clone().sub(exit); const side = V(-toC.z, 0, toC.x).normalize();
  const m1 = exit.clone().lerp(C, 0.4).add(side.clone().multiplyScalar((rand() - 0.5) * 0.5)); m1.y = R; const m2 = exit.clone().lerp(C, 0.72).add(side.clone().multiplyScalar((rand() - 0.5) * 0.3)); m2.y = R;
  const sp = SPOTS[k];
  return [exit.clone(), m1, m2, ...tanglePts(rand, C, { n: 3, R0: 0.16, R1: 0.48, h: 0.12, a0: i * 1.3, avoid: CATSPOT, avoidR: 0.34 }), sp.pre.clone(), sp.end.clone()];
}

// ---------- laying a cable down: dense points; where the cable crosses itself the later part lies on top
export function densify(pts, seg = 0.05) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5); const L = curve.getLength(); const n = Math.max(2, Math.round(L / seg) + 1);
  const out = []; for (let i = 0; i < n; i++) out.push(curve.getPointAt(i / (n - 1))); return out;
}
// self-crossings of a dense polyline seen from above: [{ i, j, t, u, ang }] (segment i is crossed later by segment j)
export function crossings2D(P) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1]; const r1x = b.x - a.x, r1z = b.z - a.z;
    for (let j = i + 2; j < P.length - 1; j++) {
      const c = P[j], d = P[j + 1]; const r2x = d.x - c.x, r2z = d.z - c.z; const den = r1x * r2z - r1z * r2x; if (Math.abs(den) < 1e-12) continue;
      const qx = c.x - a.x, qz = c.z - a.z; const t = (qx * r2z - qz * r2x) / den, u = (qx * r1z - qz * r1x) / den;
      if (t >= 0 && t < 1 && u >= 0 && u < 1) { const ang = Math.asin(Math.min(1, Math.abs(den) / (Math.hypot(r1x, r1z) * Math.hypot(r2x, r2z) || 1))); out.push({ i, j, t, u, ang }); }
    }
  }
  return out;
}
// lift the upper strand at every crossing so it plainly passes over (heights stack: the cable was dropped in order)
export function liftCrossings(P, X, seg = 0.05) {
  const base = P.map(p => p.y); const y = base.slice(); const w = 0.24;
  for (const x of [...X].sort((p, q) => p.j - q.j)) {
    const under = y[x.i] + (y[x.i + 1] - y[x.i]) * x.t; const top = under + 2.15 * R; const jc = x.j + x.u;
    for (let k = 0; k < P.length; k++) { const d = Math.abs(k - jc) * seg / w; if (d >= 1) continue; const sh = d < 0.35 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (d - 0.35) / 0.65); y[k] = Math.max(y[k], base[k] + (top - base[jc | 0]) * sh); }
  }
  return P.map((p, k) => V(p.x, y[k], p.z));
}
// a clean lay is one whose crossings read clearly: steep enough, not in the plug's tail, inside the pile, and no near-misses that look like extra crossings
export function layQuality(P, X, { tail = 0.5, seg = 0.05, centre = null, radius = 9, why = null } = {}) {
  const n = P.length; const tailI = n - 1 - Math.round(tail / seg);
  const no = (r) => { if (why) why[r] = (why[r] || 0) + 1; return false; };
  for (const x of X) { if (x.ang < 0.35) return no('angle'); if (x.j + 1 >= tailI || x.i + 1 >= tailI) return no('tailX'); if (centre) { const p = P[x.j]; if (Math.hypot(p.x - centre.x, p.z - centre.z) > radius) return no('outside'); } }
  const nearX = (a, b) => X.some(x => Math.abs(x.i - a) < 5 && Math.abs(x.j - b) < 5);
  for (let a = 0; a < n; a += 2) for (let b = a + 9; b < n; b += 1) { const d = Math.hypot(P[a].x - P[b].x, P[a].z - P[b].z); if (d < 2.25 * R && !nearX(a, b)) return no('nearmiss'); }
  // the plug's tail keeps clear of the rest of the cable
  for (let b = tailI; b < n; b++) for (let a = 0; a < tailI - 12; a++) if (Math.hypot(P[a].x - P[b].x, P[a].z - P[b].z) < 0.16) return no('tailClear');
  return true;
}
// stage 1: two cables lying on their own, no tangle, plugs pointing towards the player (fully visible)
export const FLAT = {
  lamp: [V(-2.2, R, -1.45), V(-1.85, R, -0.85), V(-1.25, R, -0.25), V(-0.78, R, 0.28), V(-0.78, R, 0.72), V(-0.98, R, 1.08), V(-1.08, R, 1.42)],
  tv: [V(-0.45, R, -2.0), V(0.15, R, -1.55), V(0.62, R, -0.95), V(0.88, R, -0.35), V(0.95, R, 0.05), V(1.02, R, 0.42)],
};
export function flatRoute(k, exit) { const P = densify([exit.clone(), ...FLAT[k].map(p => p.clone())]); P.forEach(p => p.y = R); return P; }
// later stages: one new cable lies in a pile in the middle of the rug, crossing itself a set number of times
export const PILES = {
  aqua: { cross: [1, 2], n: 3, R1: 0.4 },
  fan: { cross: [3, 4], n: 5, R1: 0.48 },
  kotatsu: { cross: [6, 8], n: 7, R1: 0.58 },
};
export function pileRoute(k, exit, seed = 11, over = null) {
  const cfg = over || PILES[k]; const C = PILE; const sp = SPOTS[k]; let best = null;
  for (let s = 0; s < 1500; s++) {
    const rand = rng(seed + s * 7919 + k.length * 31); const toC = C.clone().sub(exit); const side = V(-toC.z, 0, toC.x).normalize();
    const m1 = exit.clone().lerp(C, 0.45).add(side.clone().multiplyScalar((rand() - 0.5) * 0.4)); const m2 = exit.clone().lerp(C, 0.75).add(side.clone().multiplyScalar((rand() - 0.5) * 0.3));
    const loops = tanglePts(rand, C, { n: cfg.n, R0: 0.1, R1: cfg.R1, h: 0, a0: rand() * 6.28, avoid: CATSPOT, avoidR: 0.3 });
    const pts = [exit.clone(), m1, m2, ...loops, sp.pre.clone(), sp.end.clone()]; pts.forEach(p => p.y = R);
    const P = densify(pts); const X = crossings2D(P);
    if (X.length < cfg.cross[0] || X.length > cfg.cross[1]) continue;
    if (!layQuality(P, X, { centre: C, radius: cfg.R1 + 0.3 })) continue;
    best = { P, X, s }; break;
  }
  if (!best) { const pts = [exit.clone(), ...tanglePts(rng(seed), C, { n: cfg.n, R0: 0.1, R1: cfg.R1, h: 0 }), sp.pre.clone(), sp.end.clone()]; pts.forEach(p => p.y = R); const P = densify(pts); best = { P, X: crossings2D(P), s: -1 }; }
  return { pts: liftCrossings(best.P, best.X), crossings: best.X.length, seedTry: best.s };
}
export function routeFor(k, exit) {
  if (FLAT[k]) return { pts: flatRoute(k, exit), crossings: 0 };
  return pileRoute(k, exit);
}
export function layRoute(pts, opt = {}) { const P = densify(pts); const X = crossings2D(P); return { pts: liftCrossings(P, X), crossings: X.length, ok: layQuality(P, X, opt) }; }

// ---------- collision world for ropes and the held plug ----------
export class World {
  constructor() { this.walls = []; this.solids = []; this.drapes = []; this.noCollideNear = []; this.off = new Set(); }
  wall(x0, z0, x1, z1, h = 3) { this.walls.push({ x0, z0, x1, z1, h }); }
  collide(p, o, r, q) {
    let x = p[o], y = p[o + 1], z = p[o + 2];
    let ground = r;
    for (const d of this.drapes) if (!(d.tag && this.off.has(d.tag)) && x > d.x0 - r && x < d.x1 + r && z > d.z0 - r && z < d.z1 + r) ground = Math.max(ground, d.top + r);
    let skip = false; for (const s of this.noCollideNear) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < s.r * s.r) skip = true; }
    if (!skip) for (const s of this.solids) {
      if (y > s.h + r || (s.tag && this.off.has(s.tag))) continue;
      if (s.r) { const dx = x - s.x, dz = z - s.z; const d = Math.sqrt(dx * dx + dz * dz); if (d < s.r + r) { const k = (s.r + r) / (d || 1e-4); x = s.x + dx * k; z = s.z + dz * k; } continue; }
      if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) {
        const dl = x - (s.x0 - r), dr = (s.x1 + r) - x, db = z - (s.z0 - r), df = (s.z1 + r) - z; const m = Math.min(dl, dr, db, df);
        if (m === dl) x = s.x0 - r; else if (m === dr) x = s.x1 + r; else if (m === db) z = s.z0 - r; else z = s.z1 + r;
      }
    }
    for (const w of this.walls) {
      if (y > w.h) continue; const ex = w.x1 - w.x0, ez = w.z1 - w.z0; const L2 = ex * ex + ez * ez; let t = ((x - w.x0) * ex + (z - w.z0) * ez) / L2; t = clamp(t, 0, 1);
      const cx = w.x0 + ex * t, cz = w.z0 + ez * t; let dx = x - cx, dz = z - cz; const d = Math.sqrt(dx * dx + dz * dz);
      if (d < r) { // push back to the side the particle came from
        let sx = q ? q[o] - cx : dx, sz = q ? q[o + 2] - cz : dz; const nx = -ez, nz = ex; const side = Math.sign(sx * nx + sz * nz) || 1; const nl = Math.sqrt(nx * nx + nz * nz);
        x = cx + nx / nl * side * r; z = cz + nz / nl * side * r;
      }
    }
    if (y < ground) { y = ground; if (q) { q[o] += (x - q[o]) * 0.55; q[o + 2] += (z - q[o + 2]) * 0.55; q[o + 1] = y; } }
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
  }
  clampPoint(v, r = 0.12) { const a = new Float32Array([v.x, v.y, v.z]); this.collide(a, 0, r, null); v.set(a[0], Math.max(v.y, a[1]), a[2]); return v; }
}
export function roomWorld(doorOpen = false) {
  const W = new World(); const { X, Z } = ROOM; const [d0, d1] = ROOM.door;
  W.wall(-X, -Z, -X, Z); W.wall(X, -Z, X, Z); W.wall(-X, Z - 0.02, X, Z - 0.02, 0.6); // invisible front edge
  if (doorOpen) { W.wall(-X, -Z, d0, -Z); W.wall(d1, -Z, X, -Z); } else W.wall(-X, -Z, X, -Z);
  W.solids.push({ x0: -2.94, x1: -2.5, z0: -0.44, z1: 0.54, h: 1.2, tag: 'aqua' }); // aquarium
  W.solids.push({ x0: -2.05, x1: -0.55, z0: -2.42, z1: -1.98, h: 0.45 }); // tv stand
  W.solids.push({ x0: -2.95, x1: -1.95, z0: 1.95, z1: 2.45, h: 0.65 }); // shelf
  W.solids.push({ x: 2.68, z: 2.32, r: 0.25, h: 0.45 }); // plant pot
  W.drapes.push({ x0: 0.68, x1: 1.92, z0: 0.43, z1: 1.67, top: 0.42, tag: 'kotatsu' }); // kotatsu (cables drape over it)
  return W;
}

// ---------- building the room ----------
function wallBox(w, h, d, pos, m) { return mesh(new THREE.BoxGeometry(w, h, d), m, pos); }
export function buildRoom(scene) {
  const { X, Z, H, T } = ROOM; const [d0, d1] = ROOM.door; const dH = ROOM.doorH; const room = new THREE.Group(); scene.add(room);
  const stat = new THREE.Group(); room.add(stat);
  const floorTex = TEX.wood().clone(); floorTex.needsUpdate = true; floorTex.repeat.set(3.2, 2.7);
  const fl = wallBox(2 * X + 2 * T, 0.12, 2 * Z + T + 0.02, V(0, -0.06, -T / 2 + 0.01), mat('#ffffff', { map: floorTex, rough: 0.42 })); fl.castShadow = false; stat.add(fl);
  const wt = TEX.wall().clone(); wt.needsUpdate = true; wt.repeat.set(4, 2); const wallM = mat('#ffffff', { map: wt, rough: 0.92 });
  const bz = -Z - T / 2;
  stat.add(wallBox(d0 + X + T, H, T, V((-X - T + d0) / 2, H / 2, bz), wallM));
  stat.add(wallBox(X + T - d1, H, T, V((d1 + X + T) / 2, H / 2, bz), wallM));
  stat.add(wallBox(d1 - d0, H - dH, T, V((d0 + d1) / 2, (H + dH) / 2, bz), wallM));
  stat.add(wallBox(T, H, 2 * Z + T, V(-X - T / 2, H / 2, -T / 2), wallM));
  stat.add(wallBox(T, H, 2 * Z + T, V(X + T / 2, H / 2, -T / 2), wallM));
  const cm = mat('#a99a8a', { rough: 0.95 }); stat.add(wallBox(2 * X + 2 * T + 0.004, 0.01, T + 0.004, V(0, H + 0.005, bz), cm)); stat.add(wallBox(T + 0.004, 0.01, 2 * Z + T, V(-X - T / 2, H + 0.005, -T / 2), cm)); stat.add(wallBox(T + 0.004, 0.01, 2 * Z + T, V(X + T / 2, H + 0.005, -T / 2), cm));
  // invisible "ceiling" that still casts the shadow, so the morning sun only comes through the curtain gap
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(2 * X + 2 * T, 0.05, 2 * Z + 2 * T), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); ceil.position.set(0, H + 0.03, 0); ceil.castShadow = true; ceil.userData.dynamic = true; room.add(ceil);
  const sk = mat('#c9a27a', { rough: 0.5 }); const sh = 0.09, st = 0.018;
  stat.add(wallBox(d0 + X, sh, st, V((-X + d0) / 2, sh / 2, -Z + st / 2), sk)); stat.add(wallBox(X - d1, sh, st, V((d1 + X) / 2, sh / 2, -Z + st / 2), sk));
  stat.add(wallBox(st, sh, 2 * Z, V(-X + st / 2, sh / 2, 0), sk)); stat.add(wallBox(st, sh, 2 * Z, V(X - st / 2, sh / 2, 0), sk));
  const fr = mat('#fbfaf6', { rough: 0.4, clear: 0.3 });
  stat.add(wallBox(0.08, dH + 0.06, T + 0.04, V(d0 - 0.04, dH / 2, bz), fr)); stat.add(wallBox(0.08, dH + 0.06, T + 0.04, V(d1 + 0.04, dH / 2, bz), fr)); stat.add(wallBox(d1 - d0 + 0.16, 0.08, T + 0.04, V((d0 + d1) / 2, dH + 0.04, bz), fr)); stat.add(wallBox(d1 - d0 + 0.16, 0.03, T + 0.1, V((d0 + d1) / 2, 0.015, bz), fr));
  // sliding glass door (two panels)
  const pw = (d1 - d0) / 2 + 0.04; const glassM = mat('#dff4ff', { transparent: true, opacity: 0.1, rough: 0.02, env: 1.5, depthWrite: false });
  const panel = (x, z) => { const g = new THREE.Group(); g.position.set(x, dH / 2, z); const t = 0.045; for (const [w, h, px, py] of [[pw, t, 0, dH / 2 - t / 2], [pw, t, 0, -dH / 2 + t / 2], [t, dH, -pw / 2 + t / 2, 0], [t, dH, pw / 2 - t / 2, 0]]) g.add(mesh(new THREE.BoxGeometry(w, h, 0.04), fr, V(px, py, 0))); g.add(mesh(new THREE.PlaneGeometry(pw - 2 * t, dH - 2 * t), glassM, V(0, 0, 0), { cast: false })); room.add(g); return g; };
  const doorL = panel(d0 + pw / 2, bz + 0.025); const doorR = panel(d1 - pw / 2, bz - 0.025);
  const door = { L: doorL, R: doorR, x0: d0 + pw / 2, x1: d1 - pw / 2 - 0.02, k: 0, set(k) { this.k = k; doorL.position.x = this.x0 + (this.x1 - this.x0) * k; } };
  // curtains (closed with a gap -> open, gathered to the sides)
  const curtM = mat('#f2d9a6', { side: THREE.DoubleSide, rough: 0.95, map: TEX.fabric(), emissive: '#ffcf8f', ei: 0.55 });
  const mkCurtain = (w, folds) => { const ch = 2.22; const pg = new THREE.PlaneGeometry(w, ch, Math.max(24, Math.round(w * 60)), 8); const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const t = (y + ch / 2) / ch; const amp = 0.035 + 0.02 * (1 - t); p.setZ(i, Math.sin((x / w + 0.5) * Math.PI * 2 * folds) * amp); } pg.computeVertexNormals(); pg.translate(0, 0.06 + ch / 2, 0); const c = mesh(pg, curtM, V(0, 0, -Z + 0.16)); c.userData.base = p.array.slice(); room.add(c); return c; };
  const gap = 0.16, mid = (d0 + d1) / 2 - 0.33; const lw = mid - gap / 2 - (d0 - 0.25), rw = d1 + 0.25 - (mid + gap / 2);
  const cL = mkCurtain(lw, 9), cR = mkCurtain(rw, 9);
  const curtains = {
    k: 0, mat: curtM, set(k) {
      this.k = k; // closed: [d0-.25, mid-gap/2] , open: [d0-.32, d0+.08]
      const lx0 = d0 - 0.25 + (d0 - 0.32 - (d0 - 0.25)) * k, lx1 = (mid - gap / 2) + ((d0 + 0.08) - (mid - gap / 2)) * k; cL.position.x = (lx0 + lx1) / 2; cL.scale.x = (lx1 - lx0) / lw;
      const rx0 = (mid + gap / 2) + ((d1 - 0.08) - (mid + gap / 2)) * k, rx1 = d1 + 0.25 + (d1 + 0.32 - (d1 + 0.25)) * k; cR.position.x = (rx0 + rx1) / 2; cR.scale.x = (rx1 - rx0) / rw;
    },
    sway(t, amt) { for (const c of [cL, cR]) { c.rotation.x = Math.sin(t * 0.9 + c.position.x) * 0.012 * amt; } },
  };
  curtains.set(0);
  stat.add(mesh(cyl(0.015, 0.015, d1 - d0 + 0.8, 8), mat('#c9a46a', { rough: 0.4, metal: 0.5 }), V((d0 + d1) / 2, 2.34, -Z + 0.16), { rot: [0, 0, Math.PI / 2] }));
  // rug
  const rugM = mat('#ffffff', { map: TEX.rug(), rough: 1 });
  const rug = mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.012, 64), [mat('#e8d9c2', { rough: 1 }), rugM, rugM], V(-0.25, 0.006, 0.5), { cast: false }); rug.scale.z = 0.82; room.add(rug);
  decor(stat);
  mergeStatic(stat);
  return { room, door, curtains, curtainMat: curtM, mid };
}
function doodle(kind) {
  return canvasTex(256, 320, (g, w, h) => {
    g.scale(0.5, 0.5); g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 512, 640); g.lineCap = 'round'; g.lineJoin = 'round';
    if (kind === 0) {
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(380, 130, 60, 0, 6.28); g.fill(); g.strokeStyle = '#ffb23f'; g.lineWidth = 10; for (let i = 0; i < 8; i++) { const a = i * 0.785; g.beginPath(); g.moveTo(380 + Math.cos(a) * 75, 130 + Math.sin(a) * 75); g.lineTo(380 + Math.cos(a) * 105, 130 + Math.sin(a) * 105); g.stroke(); }
      g.fillStyle = '#f4a557'; g.beginPath(); g.ellipse(220, 430, 110, 85, 0, 0, 6.28); g.fill(); g.beginPath(); g.arc(200, 300, 70, 0, 6.28); g.fill(); g.beginPath(); g.moveTo(140, 270); g.lineTo(150, 200); g.lineTo(190, 245); g.fill(); g.beginPath(); g.moveTo(255, 265); g.lineTo(265, 195); g.lineTo(225, 240); g.fill();
      g.fillStyle = '#2b211e'; g.beginPath(); g.arc(178, 300, 9, 0, 6.28); g.arc(225, 300, 9, 0, 6.28); g.fill(); g.strokeStyle = '#f4a557'; g.lineWidth = 18; g.beginPath(); g.moveTo(320, 450); g.quadraticCurveTo(400, 420, 380, 340); g.stroke(); g.fillStyle = '#7ccf6a'; g.fillRect(0, 560, 512, 80);
    } else {
      g.fillStyle = '#8fd0ff'; g.fillRect(0, 0, 512, 330); g.fillStyle = '#ff7aa0'; g.beginPath(); g.moveTo(256, 120); g.lineTo(420, 280); g.lineTo(92, 280); g.fill(); g.fillStyle = '#ffe2a8'; g.fillRect(130, 280, 252, 220); g.fillStyle = '#8fd0ff'; g.fillRect(170, 330, 70, 70); g.fillStyle = '#b07a48'; g.fillRect(280, 380, 60, 120); g.fillStyle = '#7ccf6a'; g.fillRect(0, 500, 512, 140);
      for (let i = 0; i < 5; i++) { g.fillStyle = ['#ff7aa0', '#ffd23f', '#9b6bff', '#ff8a3d', '#3da5ff'][i]; g.beginPath(); g.arc(60 + i * 95, 560, 22, 0, 6.28); g.fill(); }
    }
  });
}
function decor(stat) {
  const r = rng(77);
  for (const [x, y, k] of [[-1.75, 1.75, 0], [-0.85, 1.82, 1]]) { const f = new THREE.Group(); f.position.set(x, y, -ROOM.Z + 0.02); f.add(mesh(rbox(0.46, 0.56, 0.035, 0.012), mat('#d8a676', { rough: 0.5 }))); f.add(mesh(new THREE.PlaneGeometry(0.38, 0.48), mat('#ffffff', { map: doodle(k), rough: 0.9 }), V(0, 0, 0.019), { cast: false })); f.rotation.z = (r() - 0.5) * 0.05; stat.add(f); }
  const sh = new THREE.Group(); sh.position.set(-2.45, 0, 2.2); sh.rotation.y = 0.25; stat.add(sh);
  const wood = mat('#d9b48a', { rough: 0.55 }); const back = mat('#b88d64', { rough: 0.6 });
  sh.add(mesh(rbox(0.9, 0.04, 0.34, 0.01), wood, V(0, 0.02, 0))); sh.add(mesh(rbox(0.9, 0.04, 0.34, 0.01), wood, V(0, 0.6, 0))); sh.add(mesh(rbox(0.9, 0.03, 0.32, 0.01), wood, V(0, 0.31, 0)));
  for (const sx of [-1, 1]) sh.add(mesh(rbox(0.04, 0.62, 0.34, 0.01), wood, V(sx * 0.43, 0.31, 0))); sh.add(mesh(new THREE.BoxGeometry(0.86, 0.6, 0.02), back, V(0, 0.31, -0.16)));
  const bcM = ['#ff8a8a', '#8ac6ff', '#ffd36b', '#9be29b', '#c9a2ff', '#ffb27a'].map(c => mat(c, { rough: 0.7 }));
  for (const [y0, n0] of [[0.04, 7], [0.325, 6]]) { let bx = -0.38; for (let i = 0; i < n0; i++) { const w = 0.05 + r() * 0.04, h = 0.17 + r() * 0.08; sh.add(mesh(rbox(w, h, 0.22, 0.008, 2), bcM[(i + n0) % 6], V(bx + w / 2, y0 + h / 2, 0.0), { rot: [0, 0, i === n0 - 1 ? -0.3 : 0] })); bx += w + 0.008; } }
  sh.add(mesh(sphere(0.1), mat('#ff6f91', { rough: 0.5 }), V(0.25, 0.72, 0.02))); sh.add(mesh(rbox(0.12, 0.12, 0.12, 0.02), mat('#ffd36b', { rough: 0.5 }), V(-0.22, 0.68, 0.0), { rot: [0, 0.4, 0] }));
  const pl = new THREE.Group(); pl.position.set(2.68, 0, 2.32); pl.scale.setScalar(0.9); stat.add(pl); pl.add(mesh(cyl(0.21, 0.16, 0.38, 24), mat('#e98f6a', { rough: 0.7 }), V(0, 0.19, 0))); pl.add(mesh(cyl(0.19, 0.19, 0.02, 24), mat('#6b4a33', { rough: 1 }), V(0, 0.37, 0)));
  const lm = mat('#3f9a4c', { rough: 0.55, side: THREE.DoubleSide }); const sm = mat('#4c8a3f', { rough: 0.6 });
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39996, el = 0.35 + r() * 0.55, out = 0.18 + r() * 0.3; const tip = V(Math.cos(a) * out, 0.38 + el, Math.sin(a) * out); pl.add(mesh(tube([V(0, 0.36, 0), V(tip.x * 0.3, 0.38 + el * 0.7, tip.z * 0.3), tip], 0.009, { rseg: 5 }), sm));
    const ls = new THREE.Shape(); ls.moveTo(0, 0); ls.bezierCurveTo(0.2, 0.02, 0.24, 0.3, 0.0, 0.42); ls.bezierCurveTo(-0.24, 0.3, -0.2, 0.02, 0, 0); const lg = new THREE.ShapeGeometry(ls, 10); const pp = lg.attributes.position; for (let k = 0; k < pp.count; k++) { const x = pp.getX(k), y = pp.getY(k); pp.setZ(k, -Math.abs(x) * 0.35 + y * y * 0.25); } lg.computeVertexNormals();
    const lf = mesh(lg, lm, tip); lf.scale.setScalar(0.7 + r() * 0.5); lf.lookAt(tip.clone().add(V(Math.cos(a), 0.2, Math.sin(a)))); lf.rotateX(-1.1 + r() * 0.4); pl.add(lf);
  }
}
// machines placed per LAYOUT
const MK = { lamp: Lamp, tv: TV, aqua: Aquarium, fan: Fan, kotatsu: Kotatsu };
export function addMachines(scene) {
  const M = {};
  for (const k of ORDER) { const L = LAYOUT[k]; const m = new MK[k](); m.group.position.copy(L.pos); m.group.rotation.y = L.rot !== undefined ? L.rot : lookRotY(L.pos, L.face); scene.add(m.group); m.group.updateMatrixWorld(true); m.exit = m.group.localToWorld(m.cord.clone()); m.exit.y = R; M[k] = m; }
  return M;
}
// soft contact shadows under furniture (stand-in for ambient occlusion)
export function contactShadows(scene) {
  const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ map: TEX.blob(), transparent: true, depthWrite: false, opacity: 0.85 });
  const by = {};
  for (const [x, z, sx, sz, ry, k] of [[-2.72, 0.05, 0.8, 1.3, 0, 'aqua'], [-1.3, -2.2, 1.9, 0.75, 0, 'tv'], [1.3, 1.05, 1.8, 1.8, 0.12, 'kotatsu'], [-2.45, 2.2, 1.2, 0.6, 0.25, 'shelf'], [2.68, 2.32, 0.6, 0.6, 0, 'plant'], [-2.6, -1.8, 0.6, 0.6, 0, 'lamp'], [2.45, -1.05, 0.55, 0.55, 0, 'fan']]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); p.rotation.set(-Math.PI / 2, 0, ry); p.scale.set(sx, sz, 1); p.position.set(x, 0.013, z); p.renderOrder = 1; g.add(p); by[k] = p;
  }
  scene.add(g); return { group: g, by };
}
