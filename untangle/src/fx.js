import * as THREE from 'three';
import { TEX } from './tex.js';
import { V, rng } from './util.js';
// pooled glow particles (sparkles, light motes)
export class Sparkles {
  constructor(parent, N = 260) {
    this.N = N; this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N);
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); this.g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: TEX.softGlow() }, scale: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float size; varying vec3 vC; uniform float scale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/(-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a, t.a); }',
    });
    this.mat = m; this.pts = new THREE.Points(this.g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 20; parent.add(this.pts);
    this.p = []; for (let i = 0; i < N; i++) this.p.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.1, c: new THREE.Color(), g: 0, drag: 1 }); this.i = 0;
  }
  setScale(h) { this.mat.uniforms.scale.value = h * 0.9; }
  emit(pos, { color = '#ffffff', n = 12, speed = 1, size = 0.12, life = 1, up = 0.5, grav = -0.6, spread = 1, drag = 0.96 } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) { const p = this.p[this.i]; this.i = (this.i + 1) % this.N; const d = V(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(speed * (0.3 + 0.7 * Math.random()) * spread); p.x = pos.x; p.y = pos.y; p.z = pos.z; p.vx = d.x; p.vy = d.y * 0.6 + up * speed; p.vz = d.z; p.life = p.max = life * (0.6 + 0.6 * Math.random()); p.s = size * (0.6 + 0.8 * Math.random()); p.c.copy(c); p.g = grav; p.drag = drag; }
  }
  update(dt) {
    for (let i = 0; i < this.N; i++) {
      const p = this.p[i]; if (p.life <= 0) { this.size[i] = 0; continue; } p.life -= dt; const f = Math.max(0, p.life / p.max);
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt; p.vz *= p.drag; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; const a = Math.sin(Math.PI * Math.min(1, (1 - f) * 4)) * f + f * 0.2; this.col[i * 3] = p.c.r * a; this.col[i * 3 + 1] = p.c.g * a; this.col[i * 3 + 2] = p.c.b * a; this.size[i] = p.s;
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.color.needsUpdate = true; this.g.attributes.size.needsUpdate = true;
  }
}
// guidance: a stream of sparkles flowing from the carried plug to its outlet along a soft arc
export class Guide {
  constructor(parent, N = 56) {
    this.N = N; const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: TEX.softGlow() }, scale: { value: 800 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float size; varying vec3 vC; uniform float scale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/(-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a, t.a); }',
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 22; this.pts.visible = false; parent.add(this.pts);
    this.u = new Float32Array(N); for (let i = 0; i < N; i++) this.u[i] = i / N; this.on = 0; this.c = new THREE.Color(); this.w = new THREE.Color('#ffffff');
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.m = new THREE.Vector3();
  }
  setScale(h) { this.mat.uniforms.scale.value = h * 0.9; }
  update(dt, t, from, to, color, on) {
    this.on += ((on ? 1 : 0) - this.on) * Math.min(1, dt * (on ? 8 : 4)); if (this.on < 0.01) { this.pts.visible = false; return; } this.pts.visible = true;
    if (from) { this.a.copy(from); this.b.copy(to); this.c.set(color); }
    const a = this.a, b = this.b, m = this.m.copy(a).lerp(b, 0.5); m.y += 0.35 + a.distanceTo(b) * 0.2;
    for (let i = 0; i < this.N; i++) {
      const u = this.u[i] = (this.u[i] + dt * 0.7) % 1; const v = 1 - u; const w = Math.sin(t * 6 + i * 2.1) * 0.035;
      this.pos[i * 3] = v * v * a.x + 2 * v * u * m.x + u * u * b.x + w; this.pos[i * 3 + 1] = v * v * a.y + 2 * v * u * m.y + u * u * b.y + Math.cos(t * 5 + i) * 0.03; this.pos[i * 3 + 2] = v * v * a.z + 2 * v * u * m.z + u * u * b.z - w;
      const k = Math.min(1, 0.25 + Math.sin(Math.PI * u)) * this.on * (0.75 + 0.25 * Math.sin(t * 13 + i * 1.7)); const tw = i % 3 === 0 ? this.w : this.c;
      this.col[i * 3] = tw.r * k; this.col[i * 3 + 1] = tw.g * k; this.col[i * 3 + 2] = tw.b * k; this.size[i] = (i % 3 === 0 ? 0.1 : 0.17) * (0.75 + 0.55 * Math.sin(Math.PI * u));
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.color.needsUpdate = true; this.g.attributes.size.needsUpdate = true;
  }
}
// colourful paper sheets that the fan blows around (no writing on them)
export class Papers {
  constructor(parent, N = 26) {
    const cols = ['#ff9fbf', '#ffe07a', '#9fd8ff', '#b8f0a8', '#d7b8ff', '#ffffff', '#ffc08a'];
    const geo = new THREE.PlaneGeometry(0.16, 0.12); this.items = []; const r = rng(9);
    for (let i = 0; i < N; i++) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide, roughness: 0.8 })); m.castShadow = true; m.visible = false; parent.add(m); this.items.push({ m, v: V(0, 0, 0), life: 0, spin: V(r() * 4, r() * 4, r() * 4), ph: r() * 6 }); }
    this.i = 0; this.acc = 0;
  }
  blow(o, d, rate, dt) { this.acc += rate * dt; while (this.acc > 1) { this.acc -= 1; const it = this.items[this.i]; this.i = (this.i + 1) % this.items.length; it.m.visible = true; it.m.position.copy(o).add(V((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3)); it.v.copy(d).multiplyScalar(1.1 + Math.random() * 0.8); it.v.y += 0.5 + Math.random() * 0.6; it.life = 5 + Math.random() * 2; } }
  update(dt, t, W) {
    for (const it of this.items) {
      if (!it.m.visible) continue; it.life -= dt; const p = it.m.position;
      it.v.multiplyScalar(Math.pow(0.4, dt)); it.v.y -= 0.35 * dt; const fl = Math.sin(t * 5 + it.ph); p.x += (it.v.x + fl * 0.15) * dt; p.y += (it.v.y + Math.cos(t * 4 + it.ph) * 0.1) * dt; p.z += it.v.z * dt;
      if (p.y < 0.02) { p.y = 0.02; it.v.set(0, 0, 0); it.m.rotation.set(-Math.PI / 2, 0, it.ph); } else { it.m.rotation.x += it.spin.x * dt; it.m.rotation.y += it.spin.y * dt; it.m.rotation.z += it.spin.z * dt * 0.5; }
      if (W) { p.x = Math.max(-2.9, Math.min(2.9, p.x)); p.z = Math.max(-2.4, Math.min(2.4, p.z)); }
      if (it.life < 0) { it.m.scale.multiplyScalar(0.9); if (it.m.scale.x < 0.05) { it.m.visible = false; it.m.scale.set(1, 1, 1); } }
    }
  }
}
// expanding soft ring (connect / power-on feedback)
export class Rings {
  constructor(parent) { this.parent = parent; this.list = []; this.geo = new THREE.RingGeometry(0.8, 1.0, 48, 1); }
  spawn(pos, normal, color, { size = 1, life = 0.9 } = {}) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); m.lookAt(pos.clone().add(normal)); m.renderOrder = 21; this.parent.add(m); this.list.push({ m, t: 0, life, size });
  }
  update(dt) { this.list = this.list.filter(r => { r.t += dt; const f = r.t / r.life; const s = 0.1 + r.size * f; r.m.scale.set(s, s, s); r.m.material.opacity = 0.9 * (1 - f); if (f >= 1) { this.parent.remove(r.m); r.m.material.dispose(); return false; } return true; }); }
}
