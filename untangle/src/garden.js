import * as THREE from 'three';
import { mat } from './mat.js';
import { TEX } from './tex.js';
import { mesh, rbox, sphere, cyl, tube, outlet } from './parts.js';
import { V, rng, noise3 } from './util.js';
import { ROOM } from './room.js';
import { mergeStatic } from './merge.js';
export const TREE = V(1.5, 0, -10.2);

export function buildGarden(scene) {
  const G = new THREE.Group(); scene.add(G); const stat = new THREE.Group(); G.add(stat);
  // lawn
  const t = TEX.grass().clone(); t.needsUpdate = true; const size = 80; t.repeat.set(size / 3, size / 3);
  const lawn = mesh(new THREE.PlaneGeometry(size, size), mat('#ffffff', { map: t, rough: 0.95 }), V(0, -0.012, 14 - size / 2), { cast: false, rot: [-Math.PI / 2, 0, 0] }); G.add(lawn);
  // stepping stones from the deck to the tree
  const r = rng(3); const sm = mat('#d9d2c4', { rough: 0.9 }); const stones = [];
  for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7; const p = V(1.2, 0, -3.7).lerp(TREE.clone().add(V(-0.6, 0, 2.6)), u); const s = mesh(cyl(0.26 + r() * 0.06, 0.28, 0.05, 20), sm, p.add(V((r() - 0.5) * 0.2, 0.01, 0))); s.scale.z = 0.8; stat.add(s); stones.push(s.position.clone()); }
  // fence
  const fm = mat('#f4efe4', { rough: 0.7 }); const fz = -17;
  for (let x = -14; x <= 14; x += 0.32) stat.add(mesh(rbox(0.12, 1.0, 0.04, 0.03, 1), fm, V(x, 0.5, fz), { cast: false }));
  stat.add(mesh(new THREE.BoxGeometry(28.5, 0.06, 0.03), fm, V(0, 0.7, fz + 0.03), { cast: false })); stat.add(mesh(new THREE.BoxGeometry(28.5, 0.06, 0.03), fm, V(0, 0.3, fz + 0.03), { cast: false }));
  for (const sx of [-1, 1]) for (let z = -3; z > fz; z -= 0.32) stat.add(mesh(rbox(0.04, 1.0, 0.12, 0.03, 1), fm, V(sx * 9.5, 0.5, z), { cast: false }));
  // hedges & flower clumps
  const hm = mat('#ffffff', { map: TEX.leaves(), rough: 0.9 });
  for (const [x, z, s] of [[-6, -15.8, 1.3], [-3.8, -16, 1.0], [5.5, -15.8, 1.2], [7.6, -15.5, 1.4], [-8.5, -8, 1.1], [8.6, -6, 1.0], [-8.4, -12, 1.3]]) { const b = mesh(sphere(s, 20, 14), hm, V(x, s * 0.65, z)); b.scale.y = 0.8; stat.add(b); }
  const fcM = ['#ff7aa0', '#ffd54a', '#ffffff', '#b48cff'].map(c => mat(c, { rough: 0.6 })); const bushM = mat('#5aa85a', { rough: 0.9 });
  for (let k = 0; k < 6; k++) { const bx = -7 + k * 0.9, bz = -6 - r() * 6; stat.add(mesh(sphere(0.35, 14, 10), bushM, V(bx, 0.2, bz), { scale: [1, 0.6, 1] })); for (let i = 0; i < 9; i++) stat.add(mesh(sphere(0.07, 8, 6), fcM[(i + k) % 4], V(bx + (r() - 0.5) * 0.55, 0.36 + r() * 0.08, bz + (r() - 0.5) * 0.55), { cast: false })); }
  // wooden deck outside the door
  const z0 = -ROOM.Z - ROOM.T - 0.002; stat.add(mesh(rbox(4.6, 0.1, 1.3, 0.02), mat('#c9935e', { rough: 0.6, map: TEX.wood() }), V(1.35, -0.045, z0 - 0.66)));
  // lanterns (emissive heads + soft light pools on the lawn, no real lights)
  const lan = []; const pmL = mat('#4a4038', { rough: 0.6 }); const headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.45, 0.35) }); const poolM = new THREE.MeshBasicMaterial({ map: TEX.softGlow(), color: '#ffc77a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [x, z] of [[-4.6, -8.6], [5.2, -8.2], [-3.6, -13.6], [4.6, -13.8], [-1.8, -4.8], [3.6, -4.6]]) { stat.add(mesh(cyl(0.035, 0.045, 0.5, 8), pmL, V(x, 0.25, z))); G.add(mesh(sphere(0.13, 14, 10), headM, V(x, 0.6, z), { cast: false })); const pool = mesh(new THREE.PlaneGeometry(3.2, 3.2), poolM, V(x, 0.02, z), { cast: false, recv: false, rot: [-Math.PI / 2, 0, 0] }); pool.renderOrder = 2; G.add(pool); lan.push(V(x, 0.6, z)); }
  const lanterns = { set(k) { headM.color.setRGB(0.5 + 2.7 * k, 0.45 + 1.85 * k, 0.35 + 0.75 * k); poolM.opacity = 0.55 * k; } }; lanterns.set(0);
  // fence fairy lights
  const fpts = []; const span = (a, b, sag, n) => { for (let i = 0; i < n; i++) { const u = i / n; const p = a.clone().lerp(b, u); p.y -= Math.sin(Math.PI * u) * sag; fpts.push(p); } };
  for (let x = -9.5; x < 9.49; x += 1.9) span(V(x, 1.06, fz + 0.07), V(x + 1.9, 1.06, fz + 0.07), 0.24, 9);
  for (const sx of [-1, 1]) for (let zz = -6.5; zz > fz + 0.01; zz -= 1.75) span(V(sx * 9.43, 1.06, zz), V(sx * 9.43, 1.06, zz - 1.75), 0.2, 6);
  const fcols = ['#ffe7a0', '#ff7aa0', '#7ad7ff', '#9bff8a', '#ffd04a', '#c79bff'].map(c => new THREE.Color(c));
  const fl = new THREE.InstancedMesh(sphere(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), fpts.length); const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  fpts.forEach((p, i) => { M4.compose(p, q, V(0.05, 0.05, 0.05)); fl.setMatrixAt(i, M4); fl.setColorAt(i, c.setRGB(0.6, 0.6, 0.6)); }); fl.instanceMatrix.needsUpdate = true; G.add(fl);
  const fairy = { n: fpts.length, pts: fpts, set(k, wave = 1, t = 0) { for (let i = 0; i < fpts.length; i++) { const on = Math.min(1, Math.max(0, k * 1.2 - (i / fpts.length) * (1 - wave) * 1.2)); const tw = 0.85 + 0.15 * Math.sin(t * 3 + i * 1.7); c.copy(fcols[i % 6]).multiplyScalar(0.6 + 3.2 * on * tw); if (on <= 0) c.setRGB(0.55, 0.55, 0.55); fl.setColorAt(i, c); } fl.instanceColor.needsUpdate = true; } };
  fairy.set(0);
  // the big tree
  const tree = bigTree(G);
  mergeStatic(stat);
  return { group: G, tree, lanterns, fairy, stones, lawn };
}

// big tree with canopy; bulbs switch from unlit glass to all colours at once
export function bigTree(parent, { pos = TREE, seed = 5, bulbs = 1800 } = {}) {
  const g = new THREE.Group(); g.position.copy(pos); parent.add(g); const r = rng(seed); const n3 = noise3(seed);
  const stat = new THREE.Group(); g.add(stat);
  const bark = mat('#7a5638', { rough: 0.9 });
  stat.add(mesh(tube([V(0, 0, 0), V(0.1, 0.9, 0.05), V(-0.05, 1.8, 0), V(0.05, 2.5, 0.05)], 0.5, { rseg: 14, taper: u => 1.15 - 0.55 * u }), bark));
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(); stat.add(mesh(tube([V(0, 0.4, 0), V(Math.cos(a) * 0.5, 0.12, Math.sin(a) * 0.5), V(Math.cos(a) * 0.9, 0.03, Math.sin(a) * 0.9)], 0.16, { rseg: 8, taper: u => 1 - 0.7 * u }), bark)); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + r() * 0.4; const el = 0.35 + r() * 0.4; const L = 2.4 + r() * 1.2; const p0 = V(0, 1.9 + r() * 0.5, 0); const p1 = p0.clone().add(V(Math.cos(a) * L * 0.45, L * 0.45 * el + 0.4, Math.sin(a) * L * 0.45)); const p2 = p0.clone().add(V(Math.cos(a) * L, L * el + 0.9, Math.sin(a) * L)); stat.add(mesh(tube([p0, p1, p2], 0.2, { rseg: 8, taper: u => 1 - 0.7 * u }), bark)); }
  const leafM = mat('#ffffff', { map: TEX.leaves(), rough: 0.85, emissive: '#ffe9b0', ei: 0 });
  const clumps = []; const cc = V(0, 4.5, 0);
  for (let i = 0; i < 40; i++) { const u = r() * Math.PI * 2, v = Math.acos(1 - 2 * Math.pow(r(), 0.8) * 0.9); const R = 2.9 * (0.55 + 0.45 * r()); const p = V(Math.sin(v) * Math.cos(u) * R * 1.15, Math.cos(v) * R * 0.75, Math.sin(v) * Math.sin(u) * R * 1.15).add(cc); if (p.y < 2.9) p.y = 2.9 + r() * 0.5; const s = 0.9 + r() * 0.7; clumps.push([p, s]); }
  for (const [p, s] of clumps) { const sg = sphere(s, 22, 16); const pp = sg.attributes.position; const v = new THREE.Vector3(); for (let k = 0; k < pp.count; k++) { v.fromBufferAttribute(pp, k); const w = v.clone().add(p); const d = 1 + 0.18 * n3(w.x * 1.6, w.y * 1.6, w.z * 1.6) + 0.06 * n3(w.x * 5, w.y * 5, w.z * 5); v.multiplyScalar(d); pp.setXYZ(k, v.x, v.y, v.z); } sg.computeVertexNormals(); stat.add(mesh(sg, leafM, p)); }
  // bulbs
  const cols = ['#fff2c8', '#fff2c8', '#ffe7a0', '#ffd04a', '#ff7aa0', '#7ad7ff', '#9bff8a', '#c79bff', '#ff9a5a', '#fff2c8'].map(c => new THREE.Color(c));
  const ig = sphere(1, 6, 4); const im = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const inst = new THREE.InstancedMesh(ig, im, bulbs); const M4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const c = new THREE.Color(); let n = 0; const info = [];
  while (n < bulbs) { const [p, s] = clumps[Math.floor(r() * clumps.length)]; const d = V(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); if (d.y < -0.6) continue; const bp = p.clone().add(d.multiplyScalar(s * (1.02 + 0.1 * r()))); if (bp.distanceTo(cc) < 1.8) continue; const sz = 0.045 + r() * 0.03; M4.compose(bp, q, V(sz, sz, sz)); inst.setMatrixAt(n, M4); info.push({ col: cols[Math.floor(r() * cols.length)], b: 4.5 + r() * 3, ph: r() * 6.28, h: bp.y }); n++; }
  inst.instanceMatrix.needsUpdate = true; inst.castShadow = false; g.add(inst);
  // garland strings spiralling around the canopy
  const gpts = []; for (let u = 0; u <= 1; u += 0.004) { const a = u * Math.PI * 2 * 5.5; const yy = 2.9 + u * 4.4; const rr = 3.4 * Math.sin(Math.PI * (0.15 + 0.8 * (1 - u))) + 0.4; gpts.push(V(Math.cos(a) * rr, yy + Math.sin(a * 3) * 0.12, Math.sin(a) * rr)); }
  stat.add(mesh(tube(gpts, 0.012, { rseg: 4, tseg: 500 }), mat('#3b3b2e', { rough: 0.6 }), null, { cast: false }));
  const GN = 400; const gi = new THREE.InstancedMesh(ig, im, GN); const gcol = ['#ffe7a0', '#ff7aa0', '#7ad7ff', '#9bff8a', '#ffd04a'].map(x => new THREE.Color(x));
  for (let i = 0; i < GN; i++) { const P = gpts[Math.floor(i / GN * (gpts.length - 1))]; M4.compose(P.clone().add(V(0, -0.05, 0)), q, V(0.05, 0.05, 0.05)); gi.setMatrixAt(i, M4); } gi.instanceMatrix.needsUpdate = true; g.add(gi);
  // star on top
  const st = new THREE.ExtrudeGeometry((() => { const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? 0.22 : 0.5; i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } sh.closePath(); return sh; })(), { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  const starM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd54a'), toneMapped: false }); const star = mesh(st, starM, V(0, 8.1, 0)); star.rotation.y = 0.4; g.add(star);
  // socket post at the tree base (gold star), facing the house
  const post = new THREE.Group(); post.position.set(-0.4, 0, 1.6); post.rotation.y = 0.25; g.add(post);
  post.add(mesh(rbox(0.5, 0.8, 0.26, 0.06), mat('#b9895a', { rough: 0.7 }), V(0, 0.4, 0)));
  const o = outlet('tree'); o.position.set(0, 0.52, 0.14); o.rotateX(-0.35); post.add(o);
  mergeStatic(stat);
  g.updateMatrixWorld(true);
  const socket = { group: o, pos: o.getWorldPosition(new THREE.Vector3()), n: V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())) };
  const api = {
    group: g, socket, star, leafM, k: 0, inst, gi,
    // k: 0 = asleep (clear glass bulbs), 1 = all lit
    set(k, t = 0, sparkle = 0) {
      this.k = k;
      for (let i = 0; i < info.length; i++) { const f = info[i]; const tw = 0.8 + 0.2 * Math.sin(t * 2.2 + f.ph) + sparkle * Math.max(0, Math.sin(t * 9 + f.h * 1.5 - sparkle * 6)); if (k <= 0.001) c.setRGB(0.78, 0.78, 0.8); else c.setRGB(0.78, 0.78, 0.8).lerp(f.col, Math.min(1, k * 2)).multiplyScalar(1 + (f.b * tw - 1) * k); inst.setColorAt(i, c); }
      inst.instanceColor.needsUpdate = true;
      for (let i = 0; i < GN; i++) { if (k <= 0.001) c.setRGB(0.8, 0.8, 0.8); else c.copy(gcol[i % 5]).multiplyScalar(1 + 5 * k * (0.8 + 0.2 * Math.sin(t * 3 + i))); gi.setColorAt(i, c); } gi.instanceColor.needsUpdate = true;
      starM.color.set('#ffd54a').multiplyScalar(1 + 5 * k * (0.9 + 0.1 * Math.sin(t * 2))); leafM.emissiveIntensity = 0.12 * k;
    },
  };
  api.set(0); return api;
}
