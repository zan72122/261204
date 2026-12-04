import * as THREE from 'three';
import { V, clamp } from './util.js';

// ---------- DynTube: a tube mesh rebuilt in place from a list of points (Catmull-Rom between points) ----------
export class DynTube {
  constructor(maxPts, { radius = 0.05, radial = 10, sub = 2, material, taper = null, capStart = true }) {
    this.maxPts = maxPts; this.radial = radial; this.sub = sub; this.radius = radius; this.taper = taper;
    const rings = (maxPts - 1) * sub + 1; this.maxRings = rings;
    const nv = rings * (radial + 1); const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3); this.uv = new Float32Array(nv * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < rings - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setIndex(idx); this.geo = g; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1000); // vertices move every frame: always ray-test
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.c = new Float32Array(rings * 3); this.len = 0;
    if (capStart) { this.cap = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), material); this.cap.castShadow = true; this.mesh.add(this.cap); }
  }
  // pts: Float32Array xyz (count points). drawFrac: portion of the tube to show (for growing cables)
  update(pts, count, drawFrac = 1) {
    const sub = this.sub, R = this.radial, c = this.c; let n = 0;
    const P = (i, k) => pts[clamp(i, 0, count - 1) * 3 + k];
    for (let i = 0; i < count - 1; i++) {
      for (let s = 0; s < sub; s++) {
        const t = s / sub, t2 = t * t, t3 = t2 * t;
        for (let k = 0; k < 3; k++) { const p0 = P(i - 1, k), p1 = P(i, k), p2 = P(i + 1, k), p3 = P(i + 2, k); c[n * 3 + k] = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
        n++;
      }
    }
    for (let k = 0; k < 3; k++) c[n * 3 + k] = P(count - 1, k); n++;
    // arc length
    let L = 0; const arc = this._arc || (this._arc = new Float32Array(this.maxRings)); arc[0] = 0;
    for (let i = 1; i < n; i++) { const dx = c[i * 3] - c[i * 3 - 3], dy = c[i * 3 + 1] - c[i * 3 - 2], dz = c[i * 3 + 2] - c[i * 3 - 1]; L += Math.sqrt(dx * dx + dy * dy + dz * dz); arc[i] = L; }
    this.len = L;
    // frames (projection method), normal starts roughly "up"
    let tx = 0, ty = 0, tz = 1, nx = 0, ny = 1, nz = 0; const pos = this.pos, nor = this.nor, uv = this.uv;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let dx = c[b * 3] - c[a * 3], dy = c[b * 3 + 1] - c[a * 3 + 1], dz = c[b * 3 + 2] - c[a * 3 + 2]; let dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; tx = dx / dl; ty = dy / dl; tz = dz / dl;
      if (i === 0) { if (Math.abs(ty) > 0.9) { nx = 1; ny = 0; nz = 0; } else { nx = 0; ny = 1; nz = 0; } }
      const d = nx * tx + ny * ty + nz * tz; nx -= tx * d; ny -= ty * d; nz -= tz * d; dl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= dl; ny /= dl; nz /= dl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const u = L > 0 ? arc[i] / L : 0; const r = this.radius * (this.taper ? this.taper(u) : 1);
      for (let j = 0; j <= R; j++) {
        const ang = j / R * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang); const vi = i * (R + 1) + j;
        const ox = cs * nx + sn * bx, oy = cs * ny + sn * by, oz = cs * nz + sn * bz;
        nor[vi * 3] = ox; nor[vi * 3 + 1] = oy; nor[vi * 3 + 2] = oz;
        pos[vi * 3] = c[i * 3] + ox * r; pos[vi * 3 + 1] = c[i * 3 + 1] + oy * r; pos[vi * 3 + 2] = c[i * 3 + 2] + oz * r;
        uv[vi * 2] = u; uv[vi * 2 + 1] = j / R;
      }
    }
    const used = Math.max(1, Math.round((n - 1) * clamp(drawFrac, 0, 1)));
    this.geo.setDrawRange(0, used * R * 6);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
    if (this.cap) this.cap.position.set(c[0], c[1], c[2]);
  }
  // point & tangent at fraction f along the drawn tube
  at(f, out = V(0, 0, 0)) {
    const n = (this.maxRings); const L = this.len * clamp(f, 0, 1); const arc = this._arc; let i = 1; while (i < n - 1 && arc[i] < L) i++;
    const a = arc[i - 1], b = arc[i]; const t = b > a ? (L - a) / (b - a) : 0; const c = this.c;
    out.set(c[(i - 1) * 3] + (c[i * 3] - c[(i - 1) * 3]) * t, c[(i - 1) * 3 + 1] + (c[i * 3 + 1] - c[(i - 1) * 3 + 1]) * t, c[(i - 1) * 3 + 2] + (c[i * 3 + 2] - c[(i - 1) * 3 + 2]) * t); return out;
  }
}

// resample a polyline / curve to points spaced ~seg apart
export function resample(curve, seg) { const L = curve.getLength(); const n = Math.max(2, Math.round(L / seg) + 1); const out = []; for (let i = 0; i < n; i++) out.push(curve.getPointAt(i / (n - 1))); return out; }
export function resampleN(curve, n) { const out = []; for (let i = 0; i < n; i++) out.push(curve.getPointAt(i / (n - 1))); return out; }

// ---------- Rope: verlet chain. Start pinned (machine), end = plug (pinned while held / plugged in).
// Particles of the tangle "stick" where they lie (they are held by the rest of the pile) until the pull
// reaches them, so pulling the plug unwinds the tangle from the plug end, loop by loop.
export class Rope {
  constructor(points, { radius = 0.05, material, seg = 0.075, world }) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    const pts = resample(curve, seg); const n = this.n = pts.length; this.seg = curve.getLength() / (n - 1); this.world = world;
    this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.home = new Float32Array(n * 3); this.stuck = new Uint8Array(n);
    pts.forEach((v, i) => { this.p.set([v.x, v.y, v.z], i * 3); this.q.set([v.x, v.y, v.z], i * 3); this.home.set([v.x, v.y, v.z], i * 3); this.stuck[i] = 1; });
    this.radius = radius; this.tube = new DynTube(n, { radius, material }); this.mesh = this.tube.mesh;
    this.endPin = null; this.endLift = 0; this.awake = false; this.still = 0; this.mode = 'sim'; this.morph = null; this.drawFrac = 1;
    this.length = this.seg * (n - 1); this.tube.update(this.p, n);
  }
  get end() { const i = (this.n - 1) * 3; return V(this.p[i], this.p[i + 1], this.p[i + 2]); }
  get prevEnd() { const i = (this.n - 2) * 3; return V(this.p[i], this.p[i + 1], this.p[i + 2]); }
  point(i, out = V(0, 0, 0)) { return out.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); }
  wake() { this.awake = true; this.still = 0; }
  // release every stuck particle (e.g. the cat drags it, or it is being connected)
  unstickAll() { this.stuck.fill(0); }
  step(dt) {
    if (this.mode !== 'sim' || !this.awake) return false;
    const n = this.n, p = this.p, q = this.q, st = this.stuck, seg = this.seg, W = this.world; const g = -9.8 * dt * dt; let maxv = 0;
    const lastFree = !this.endPin;
    for (let i = 1; i < n; i++) {
      if (st[i]) continue; if (i === n - 1 && !lastFree) continue;
      const o = i * 3; const vx = (p[o] - q[o]) * 0.985, vy = (p[o + 1] - q[o + 1]) * 0.985, vz = (p[o + 2] - q[o + 2]) * 0.985;
      q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; p[o] += vx; p[o + 1] += vy + g; p[o + 2] += vz;
      maxv = Math.max(maxv, Math.abs(vx) + Math.abs(vy) + Math.abs(vz));
    }
    if (this.endPin) { const o = (n - 1) * 3; p[o] = this.endPin.x; p[o + 1] = this.endPin.y; p[o + 2] = this.endPin.z; }
    const iters = 18;
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n - 1; i++) {
        const a = i * 3, b = a + 3; const wa = (i === 0 || st[i]) ? 0 : 1; const wb = ((i + 1 === n - 1 && !lastFree) || st[i + 1]) ? 0 : 1;
        const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = (d - seg) / d;
        if (wa + wb === 0) {
          // stuck neighbour pulled hard enough -> it lets go (the tangle unwinds from the pulled end)
          if (d > seg * 1.6) { if (st[i] && i > 0) st[i] = 0; if (st[i + 1]) st[i + 1] = 0; }
          continue;
        }
        if (d < seg) continue; // ropes don't push (slack stays slack)
        const k = diff / (wa + wb); p[a] += dx * k * wa; p[a + 1] += dy * k * wa; p[a + 2] += dz * k * wa; p[b] -= dx * k * wb; p[b + 1] -= dy * k * wb; p[b + 2] -= dz * k * wb;
        // tension check on stuck neighbours
        if (d > seg * 1.25) { if (wa === 0 && st[i] && i > 0) st[i] = 0; if (wb === 0 && st[i + 1]) st[i + 1] = 0; }
      }
      // collisions
      for (let i = 1; i < n; i++) {
        if (st[i]) continue; const o = i * 3; const fl = (i === n - 1) ? this.endLift : 0;
        W.collide(p, o, this.radius + fl, q);
      }
    }
    this.still = maxv < 0.0006 && !this.endPin ? this.still + dt : 0;
    if (this.still > 0.6) this.awake = false;
    return true;
  }
  render() { this.tube.update(this.p, this.n, this.drawFrac); }
  // straight copy of points into the rope (used for morphs: connect animation)
  setPoints(arr) { this.p.set(arr); this.q.set(arr); }
}
