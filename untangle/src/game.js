import * as THREE from 'three';
import { V, clamp, lerp, rng } from './util.js';
import { mat } from './mat.js';
import { TEX, shapeBadge } from './tex.js';
import { KINDS, plug as makePlug, orientPlug, cableMat, PLUG_S, PLUG_BODY, CONN_S } from './parts.js';
import { ROOM, R, LIFT, PILE, CATSPOT, ORDER, LAYOUT, buildRoom, addMachines, contactShadows, makeOutlet, outletInfo, connectedPath, routeFor, layRoute, roomWorld, World, filletPath } from './room.js';
import { Rope, resampleN } from './rope.js';
import { Cat, Person } from './cat.js';
import { buildGarden, TREE } from './garden.js';
import { sun, aimSun, beam, glowSprite, glowDecal, skyDome } from './env.js';
import { Sparkles, Papers, Rings, Guide } from './fx.js';
import { Sound } from './audio.js';
import { Director, fitShot } from './cam.js';

const ease = (t) => t * t * (3 - 2 * t);
const GARDEN_S = 2.3; // the rainbow plug is seen from further away, so it is drawn bigger
// light moods: room morning -> golden garden -> starry night
const MOOD = {
  room: { sky: new THREE.Color('#aebdff'), gnd: new THREE.Color('#6f6070'), sun: new THREE.Color('#ffd9a0'), sunI: 9 },
  gold: { sky: new THREE.Color('#ffe0bd'), gnd: new THREE.Color('#7a6a58'), sun: new THREE.Color('#ffc488'), sunI: 2.6, hemiI: 0.75, exp: 0.96 },
  night: { sky: new THREE.Color('#93a9ff'), gnd: new THREE.Color('#3a3452'), sun: new THREE.Color('#a9b8ff'), sunI: 0.45, hemiI: 0.4, exp: 1.1 },
};
const SUNDIR = V(-0.44, -0.5, 1);
const CAT_IDLE = V(0.0, 0, 2.2); // between the plugs' rays, in front of the pile
// how forgiving the controls are (5-year-olds): see magnetR() / grabR()
const HELP_AFTER = 20; // seconds without progress before the cat carries the plug near its outlet
// stages: the living room fills up step by step. Stage 1 = two cables lying apart (no tangle), then one new cable
// per stage in a pile that gets a little more tangled each time. Woken machines and plugged cables stay.
const STAGES = [['lamp', 'tv'], ['aqua'], ['fan'], ['kotatsu']];
const STAGE_POWER = [0.5, 0.68, 0.84, 1]; // the room gets a little brighter after every stage
const INTRO_TOY = V(-0.78, 0.12, 0.5); // the bit of the lamp cord the cat plays with at the start
const RAINBOW_COLS = ['#ff5a7a', '#ffd93d', '#5fd36a', '#3da5ff', '#9b6bff'];
const RAINBOW_WAY = [V(1.3, R, -3.2), V(0.75, R, -3.95), V(0.1, R, -4.75), V(-0.15, R, -5.55), V(0.35, R, -6.05), V(0.95, R, -5.7), V(0.9, R, -5.05), V(0.3, R, -4.85), V(-0.25, R, -4.7), V(-0.6, R, -4.45)];
const CAT_GARDEN = V(2.05, 0, -4.9); // where the cat waits in the garden (clear of the cord)
const popK = (k) => Math.max(0.001, k < 1 ? ease(k) * (1 + 0.3 * Math.sin(Math.PI * k)) : 1);
const DOOR = V(1.35, 0, -2.5);
// camera shots (A = low, child's eye level; B = dollhouse overview)
const SHOTS = {
  introA: { pos: V(0.5, 0.62, 2.55), target: V(-0.45, 0.3, 0.55), fov: 40 },
  roomB: { pos: V(0.6, 5.3, 7.0), target: V(-0.1, 0.5, -0.1), fov: 40 },
  doorA: { pos: V(0.25, 0.45, -0.55), target: V(1.2, 2.0, -9.0), fov: 62 },
  gardenB: { pos: V(2.3, 6.0, -1.2), target: V(1.1, 0.5, -6.4), fov: 46 },
  finaleA: { pos: V(0.35, 0.55, -2.85), target: V(1.2, 3.5, -10.2), fov: 70 },
  freeB: { pos: V(7.2, 7.8, 9.8), target: V(0.7, 3.0, -5.2), fov: 46 },
};

export class Game {
  constructor(stage, Q) {
    this.S = stage; this.Q = Q; this.scene = stage.scene; this.cam = stage.cam; this.dir = new Director(this.cam);
    this.t = 0; this.timers = []; this.phase = 'load'; this.cables = {}; this.connected = []; this.hold = null; this.power = 0; this.powerT = -1;
    this.sound = new Sound(); this.ray = new THREE.Raycaster(); this.w = innerWidth; this.h = innerHeight; this.idleT = 0; this.progressT = 0; this.lastHeld = null; this.hintsGiven = 0; this.catTok = 0; this.inviteT = 2; this.inviteI = 0;
    this.skyMix = { a: 'void', b: 'void', t: 1, from: null }; this.flash = 0; this.lastInput = 0;
  }
  // ---------------------------------------------------------------- build
  async build() {
    const sc = this.scene; const yieldUI = () => new Promise(r => setTimeout(r, 0));
    this.sky = skyDome(sc);
    this.hemi = new THREE.HemisphereLight('#aebdff', '#6f6070', 0.45); sc.add(this.hemi);
    this.sun = sun(sc, { intensity: 9, color: '#ffd9a0', dir: SUNDIR, size: 4.6 });
    const PL = (c) => { const L = new THREE.PointLight(c, 0, 0, 2); sc.add(L); return L; };
    this.fill = PL('#ffe2bd'); this.fill.position.set(1.0, 1.7, -1.9); this.fill.intensity = 0.8;
    this.treeL1 = PL('#ffd9a0'); this.treeL2 = PL('#ff9ad0');
    await yieldUI();
    const room = buildRoom(sc); this.room = room; this.door = room.door; this.curtains = room.curtains;
    this.M = addMachines(sc); this.blobs = contactShadows(sc).by; for (const b of Object.values(this.blobs)) b.userData.s0 = b.scale.clone();
    const lc = { lamp: ['#ffc27a', 1.7], tv: ['#9fdcff', 1.3], aqua: ['#5fd0ff', 1.3], kotatsu: ['#ff8a3a', 0.9] };
    for (const k of ORDER) { const m = this.M[k]; if (lc[k]) { const L = PL(lc[k][0]); L.position.copy(m.group.localToWorld(m.lightPos.clone())); m.setLight(L, lc[k][1]); } m.set(0); m.kT = 0; }
    await yieldUI();
    this.world = roomWorld(false); for (const k of ORDER) this.world.noCollideNear.push({ x: this.M[k].exit.x, z: this.M[k].exit.z, r: 0.45 });
    this.fx = new THREE.Group(); sc.add(this.fx); this.spark = new Sparkles(this.fx); this.papers = new Papers(this.fx); this.rings = new Rings(this.fx); this.guide = new Guide(this.fx);
    // outlets, cables, plugs
    ORDER.forEach((k, i) => this.cables[k] = this.makeCable(k, i)); this.stage = 0;
    // gold-star outlet in the room (appears when all five are awake)
    const go = makeOutlet('tree'); sc.add(go.group); go.group.scale.setScalar(0.001); this.goldOutlet = go;
    this.cat = new Cat({ scale: 1.5 }); sc.add(this.cat.group); this.cat.onYawn = () => this.sound.yawn();
    this.beam = beam(sc, { x: room.mid, w: 0.16, z: -2.36, dir: SUNDIR, opacity: 0.16 });
    this.strip = this.makeStrip(); sc.add(this.strip.mesh);
    await yieldUI();
    this.garden = buildGarden(sc); this.tree = this.garden.tree;
    this.family = [
      new Person({ h: 1.74, coat: '#4f74c9', pants: '#3a3d4c', hair: '#2e2420', scarf: '#ffcf5a' }),
      new Person({ h: 1.62, coat: '#e58a6a', pants: '#4a3f55', hair: '#5a3626', scarf: '#fff2d6' }),
      new Person({ h: 1.06, coat: '#ff9fc0', pants: '#8a6fc0', hair: '#3b2a22', hat: '#ff6f91', pigtails: true }),
    ];
    this.family.forEach(p => { sc.add(p.group); p.group.position.set(1.35, 0, -3.0); });
    // tree socket hint
    const s = this.tree.socket; this.treeGlow = glowSprite(sc, s.pos.clone().add(s.n.clone().multiplyScalar(0.12)), KINDS.tree.col, 1.2, 0);
    this.treeBadge = this.badge('tree', s.pos.clone().add(s.n.clone().multiplyScalar(0.35)).add(V(0, 0.55, 0)));
    this.fog = new THREE.Fog('#2e3754', 200, 400); sc.fog = this.fog;
    this.onResize(innerWidth, innerHeight);
    this.dir.set(this.Q.has('fast') ? this.shots.roomB : SHOTS.introA);
  }
  afterCompile() {
    // (everything was visible for shader compilation) only the first stage is in the room at the start: two machines, two plugs
    for (const k of ORDER) this.setPresent(this.cables[k], STAGES[0].includes(k));
    this.garden.group.visible = false; this.family.forEach(p => p.group.visible = false); this.treeGlow.visible = false;
    for (const c of Object.values(this.cables)) c.rope.render();
    this.cat.group.position.copy(CATSPOT); this.cat.heading = 0.35; this.cat.group.rotation.y = 0.35; this.cat.setPose('bat', 0.01);
    this.sound.setLayer('birds', true);
    const sceneQ = this.Q.get('scene'); const auto = sceneQ ? 5 : (+this.Q.get('auto') || 0);
    if (this.Q.has('fast') || auto || sceneQ) { this.startPlay(true); for (let i = 0; i < auto; i++) this.connect(this.cables[ORDER[i]], true); if (sceneQ === 'garden') this.toGarden(true); if (sceneQ === 'free') { this.toGarden(true); this.finale(true); } }
    else this.intro();
  }
  makeCable(k, i) {
    const m = this.M[k]; const lay = routeFor(k, m.exit); const route = lay.pts; const mt = cableMat(KINDS[k].col);
    const rope = new Rope(route, { radius: R, material: mt, world: this.world }); this.scene.add(rope.mesh); mt.userData.u.uLen.value = rope.length;
    const p = makePlug(k); this.scene.add(p);
    const o = makeOutlet(k); this.scene.add(o.group);
    const I = o.info; const glow = glowDecal(this.scene, LAYOUT[k].outlet.p.clone(), I.n, KINDS[k].col, 1.25, 0);
    const badge = this.badge(k, I.center.clone().add(I.face.clone().multiplyScalar(0.32)).add(V(0, 0.42, 0)));
    const tail = route[route.length - 1].clone().sub(route[route.length - 3]).setY(0).normalize();
    const c = { k, outBase: 1, rope, plug: p, mat: mt, outlet: o.group, info: I, glow, badge, state: 'loose', dir: tail, hint: 0, emph: 0, prox: 0, wrongFlash: 0, lit: 0, hop: 0, lift: 0, cGlow: 0, crossings: lay.crossings, active: true };
    rope.endLift = 0.06; this.posePlug(c);
    return c;
  }
  // a machine (with its cable, plug and outlet) that belongs to a later stage is not in the room yet
  setPresent(c, on) {
    c.active = on; this.M[c.k].group.visible = on; c.rope.mesh.visible = on; c.plug.visible = on; c.outlet.visible = on; c.glow.visible = on; c.badge.visible = false;
    const b = this.blobs[c.k]; if (b) b.visible = on; if (on) this.world.off.delete(c.k); else this.world.off.add(c.k);
  }
  tween(dur, fn) { const t0 = this.t; return new Promise((res) => { const st = () => { const k = clamp((this.t - t0) / dur, 0, 1); fn(k); if (k < 1) this.after(1 / 60).then(st); else res(); }; st(); }); }
  badge(k, pos) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: shapeBadge(KINDS[k].shape, KINDS[k].col), transparent: true, opacity: 0, depthWrite: false, depthTest: false })); s.position.copy(pos); s.scale.set(0.34, 0.34, 1); s.renderOrder = 30; this.scene.add(s); return s; }
  // light strip along the base of the walls: electricity running round the room
  makeStrip() {
    const P = [V(-2.975, 0, 2.48), V(-2.975, 0, -2.475), V(2.975, 0, -2.475), V(2.975, 0, 2.48)]; const pos = [], sArr = [], idx = []; let s = 0; const segs = [];
    for (let i = 0; i < 3; i++) { const a = P[i], b = P[i + 1]; const L = a.distanceTo(b); const n = Math.ceil(L / 0.1); for (let j = 0; j <= n; j++) { const p = a.clone().lerp(b, j / n); const ss = s + L * j / n; pos.push(p.x, 0.098, p.z, p.x, 0.125, p.z); sArr.push(ss, ss); } segs.push({ a, b, s0: s, L }); s += L; }
    const nv = pos.length / 6; for (let i = 0; i < nv - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sv', new THREE.Float32BufferAttribute(sArr, 1)); g.setIndex(idx);
    const u = { uFront: { value: -1 }, uSrc: { value: 0 }, uBase: { value: 0 }, uCol: { value: new THREE.Color('#ffe7a8') }, uT: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float sv; varying float vS; void main(){ vS=sv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uFront,uSrc,uBase,uT; uniform vec3 uCol; varying float vS; void main(){ float d=abs(vS-uSrc); float lit=step(d,uFront); float edge=exp(-pow((d-uFront)/0.25,2.0)); float a=lit*uBase*(0.75+0.25*sin(vS*3.0-uT*2.0)) + edge*step(0.0,uFront)*1.6; gl_FragColor=vec4(uCol*a, 1.0); }' });
    const mesh2 = new THREE.Mesh(g, m); mesh2.renderOrder = 4; mesh2.frustumCulled = false;
    const sOf = (p) => { let best = 0, bd = 1e9; for (const sg of segs) { const ab = sg.b.clone().sub(sg.a); const t = clamp(V(p.x, 0, p.z).sub(sg.a).dot(ab) / (sg.L * sg.L), 0, 1); const q = sg.a.clone().add(ab.multiplyScalar(t)); const d = q.distanceTo(V(p.x, 0, p.z)); if (d < bd) { bd = d; best = sg.s0 + t * sg.L; } } return best; };
    return { mesh: mesh2, u, sOf, total: s };
  }
  onResize(w, h) {
    this.w = w; this.h = h; const asp = w / h; this.spark && this.spark.setScale(h * (this.S.quality.dpr || 1)); this.guide && this.guide.setScale(h * (this.S.quality.dpr || 1));
    const roomPts = []; for (const x of [-3.12, 3.12]) for (const z of [-2.62, 2.5]) { roomPts.push(V(x, 0, z)); roomPts.push(V(x, 2.6, z)); }
    const freePts = [...roomPts, V(TREE.x - 4, 0, TREE.z), V(TREE.x + 4, 0, TREE.z), V(TREE.x, 8.6, TREE.z), V(TREE.x - 3.5, 6.5, TREE.z), V(TREE.x + 3.5, 6.5, TREE.z)];
    const gardenPts = [V(-0.2, 0, -3.3), V(2.6, 0, -3.3), V(-0.5, 0, -8.5), V(2.8, 0, -8.5), V(1.4, 1.5, -9.6)];
    this.shots = { ...SHOTS, roomB: fitShot(SHOTS.roomB, roomPts, asp, 0.025), freeB: fitShot(SHOTS.freeB, freePts, asp, 0.03), gardenB: fitShot(SHOTS.gardenB, gardenPts, asp, 0.04) };
    if (this.curShot && !this.dir.moving && this.shots[this.curShot]) this.dir.set(this.shots[this.curShot]);
  }
  shot(name, dur = 2, opt) { this.curShot = name; const s = this.shots[name]; return dur > 0 ? this.dir.to(s, dur, opt) : (this.dir.set(s), Promise.resolve()); }
  after(sec) { return new Promise((res) => this.timers.push({ t: this.t + sec, fn: res })); }
  unlockAudio() { this.sound.unlock(); }
  visibility(v) { this.sound.suspend(!v); }
  // ---------------------------------------------------------------- phases
  async intro() {
    this.phase = 'intro'; this.curShot = 'introA'; const cat = this.cat; cat.batting = 1; cat.look = INTRO_TOY.clone(); cat.autoYawn = false;
    const tok = ++this.catTok;
    await this.after(2.0); if (this.phase !== 'intro') return; cat.jump(0.1, 0.4); this.sound.chirp(0);
    await this.after(1.4); if (this.phase !== 'intro') return; cat.batting = 0; cat.setPose('sit'); cat.look = this.cam.position.clone(); cat.setEyes('happy'); this.sound.meow();
    await this.after(1.3); if (this.phase !== 'intro') return; cat.setEyes('open');
    this.shot('roomB', 3.4, { arc: 0.8 });
    this.catGoIdle(tok);
    await this.after(3.5); if (this.phase !== 'intro') return;
    this.startPlay(false);
  }
  skipIntro() { if (this.phase !== 'intro') return; this.shot('roomB', 1.3); this.catGoIdle(++this.catTok); this.startPlay(false); }
  startPlay(instant) {
    this.phase = 'play'; this.idleT = 0; this.progressT = 0; this.cat.autoYawn = true; this.cat.batting = 0;
    if (instant) { this.shot('roomB', 0); this.cat.group.position.copy(CAT_IDLE); this.cat.faceTo(V(0.6, 0, 7)); this.cat.group.rotation.y = this.cat.heading; this.cat.setPose('sit', 0.01); }
    // plugs say hello one by one
    ORDER.forEach((k, i) => this.after(0.4 + i * 0.32).then(() => { const c = this.cables[k]; if (c.active && c.state === 'loose') { c.hop = 0.5; this.sound.bell(72 + [0, 2, 4, 7, 9][i], { dur: 0.8, gain: 0.05 }); } }));
  }
  async catGoIdle(tok) {
    const cat = this.cat; cat.batting = 0; cat.look = null; cat.sleep = false; cat.setEyes('open');
    if (this.connected.includes('kotatsu') && this.phase === 'play') return this.catKotatsu(tok);
    await cat.walkPath(this.catPath(cat.pos, CAT_IDLE), 0.8); if (tok !== this.catTok) return;
    cat.faceTo(V(0.6, 0, 7)); cat.setPose('sit');
  }
  // ---------------------------------------------------------------- per-frame
  update(dt) {
    this.t += dt; const t = this.t;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].t <= t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    this.dir.update(dt);
    if (this.hold) this.updateHold(dt);
    if (this.catPush) this.updateCatPush(dt);
    // ropes
    const sub = Math.min(4, Math.ceil(dt / (1 / 120))); const h = dt / sub;
    for (const c of this.allCables()) {
      if (!c.active) continue; const r = c.rope; let changed = false;
      if (r.mode === 'sim' && r.awake) { for (let s = 0; s < sub; s++) r.step(h); changed = true; }
      if (c.morph) { this.updateMorph(c, dt); changed = true; }
      if (c.grow) { c.grow.k = Math.min(1, c.grow.k + dt / c.grow.dur); r.drawFrac = ease(c.grow.k); changed = true; if (c.grow.k >= 1) { const f = c.grow.done; c.grow = null; f && f(); } }
      if (changed || c.dirty) { r.render(); c.dirty = false; }
      if (c.mag) this.updateMagnet(c, dt);
      this.posePlug(c, dt);
      this.updateOutletGlow(c, dt);
      c.mat.userData.u.uTime.value = t;
      if (c.pulse) { c.pulse.k += dt / c.pulse.dur; const u = c.mat.userData.u; u.uPulse.value = c.pulse.from + (c.pulse.to - c.pulse.from) * Math.min(1, c.pulse.k); u.uPulseAmp.value = 3 * Math.sin(Math.PI * Math.min(1, c.pulse.k)) + 0.5; if (c.pulse.k >= 1) { u.uPulseAmp.value = 0; const f = c.pulse.done; c.pulse = null; f && f(); } }
      const u = c.mat.userData.u; c.mat.emissiveIntensity += (Math.max(0.2, c.cGlow || 0) - c.mat.emissiveIntensity) * Math.min(1, dt * 3); u.uFlow.value = c.cGlow > 0 ? 1 : 0;
    }
    // machines
    for (const k of ORDER) { const m = this.M[k]; const want = m.kT; if (Math.abs(m.k - want) > 0.001) m.set(m.k + clamp(want - m.k, -dt * 0.9, dt * 0.9)); m.update(dt, t); }
    if (this.M.fan.k > 0.6) { const b = this.M.fan.blow(); this.papers.blow(b.o, b.d, this.phase === 'play' || this.phase === 'toGarden' ? 0.7 : 0.15, dt); }
    this.papers.update(dt, t, true);
    this.cat.update(dt); for (const p of this.family) if (p.group.visible) p.update(dt);
    this.spark.update(dt); this.rings.update(dt);
    this.updateWorldLight(dt);
    this.beam.userData.update(t, this.beamK ?? 1);
    this.curtains.sway(t, 1 + this.M.fan.k * 3);
    if (this.tree.k > 0 || this.treeSpark > 0) { this.treeSpark = Math.max(0, (this.treeSpark || 0) - dt); this.tree.set(this.tree.k, t, this.treeSpark > 0 ? 1 - Math.abs(this.treeSpark - 1) : 0); }
    if (this.fairyK !== undefined) this.garden.fairy.set(this.fairyK, this.fairyWave ?? 1, t);
    // gentle hints when nothing happens for a while (no text: the cat helps, outlets glow)
    const helpPhase = this.phase === 'play' || this.phase === 'garden';
    // the cat helps when a plug has not made it in for a while (it never takes a plug out of the child's hand)
    if (helpPhase && !this.catBusy) { this.progressT += dt; if (this.progressT > HELP_AFTER && !this.hold && !this.pending && !this.allCables().some(c => c.mag)) { this.progressT = 0; this.catHelp(); } }
    // guidance stream: sparkles flow from the carried plug to the one outlet it belongs to
    { const gc = this.hold ? this.hold.c : this.allCables().find(c => c.mag); this.guide.update(dt, t, gc ? gc.plug.position : null, gc ? gc.info.center.clone().addScaledVector(gc.info.face, 0.1) : null, gc ? KINDS[gc.k].col : null, !!gc); }
    if (helpPhase && !this.hold && !this.catBusy) { this.inviteT -= dt; if (this.inviteT < 0) { this.inviteT = 3.2; const loose = this.looseCables(); if (loose.length) loose[this.inviteI++ % loose.length].hop = 0.5; } }
    if (this.phase === 'free') { this.starT = (this.starT ?? 8) - dt; if (this.starT < 0) { this.starT = 14 + Math.random() * 10; this.shootingStar(); } }
    this.updateShooting(dt);
    this.sound.tick();
  }
  allCables() { const l = Object.values(this.cables); if (this.rainbow) l.push(this.rainbow); return l; }
  updateWorldLight(dt) {
    // power: 0 = sleepy morning, 1 = electricity back
    const p = this.power; const S = this.S; const g = this.garK ?? 0; // g: 0 room only, 1 garden revealed
    if (this.powerT >= 0) { this.powerT += dt; this.strip.u.uFront.value = this.powerT * 4.2; this.strip.u.uBase.value = Math.min(1, this.powerT * 0.8) * 0.55; }
    this.strip.u.uT.value = this.t;
    const n = this.nightK || 0; const A = MOOD.room, B = MOOD.gold, N = MOOD.night;
    this.hemi.color.copy(A.sky).lerp(B.sky, g).lerp(N.sky, n); this.hemi.groundColor.copy(A.gnd).lerp(B.gnd, g).lerp(N.gnd, n);
    this.hemi.intensity = lerp(lerp(0.42 + 0.3 * p, B.hemiI, g), N.hemiI, n); this.fill.intensity = (0.5 + 0.7 * p) * (1 - 0.5 * n);
    this.sun.color.copy(A.sun).lerp(B.sun, g).lerp(N.sun, n); this.sun.intensity = lerp(lerp(A.sunI, B.sunI, g), N.sunI, n);
    S.renderer.toneMappingExposure = lerp(lerp(0.94 + 0.08 * p, B.exp, g), N.exp, n) + (this.expAdd || 0);
    this.curtains.mat.emissiveIntensity = (0.55 + 0.15 * p) * (1 - (this.curtains.k || 0) * 0.6);
    this.flash = Math.max(0, this.flash - dt * 1.2); S.bloom.strength = 0.5 + this.flash * 0.6 + (this.bloomAdd || 0);
    if (this.skyMix.from) { const m = this.skyMix; m.k = Math.min(1, m.k + dt / m.dur); this.sky.mix(m.from, m.to, ease(m.k)); this.fog.color.copy(this.sky.horizon()); if (m.k >= 1) this.skyMix.from = null; }
  }
  nightTo(v, dur) { const a = this.nightK || 0, t0 = this.t; const st = () => { const k = clamp((this.t - t0) / dur, 0, 1); this.nightK = lerp(a, v, ease(k)); if (k < 1) this.after(1 / 30).then(st); }; st(); }
  skyTo(name, dur) { const cur = this.skyName || 'void'; this.skyMix = { from: cur, to: name, k: 0, dur }; this.skyName = name; }
  // ---------------------------------------------------------------- plugs & outlets
  posePlug(c, dt = 0) {
    const p = c.plug; const r = c.rope; const inner = p.userData.inner;
    if (c.state === 'connected' || c.state === 'connecting') { if ((!c.morph || c.morph.plugDone) && !c.snapping) { if (c.state === 'connected' || c.morph) p.scale.setScalar(CONN_S); orientPlug(p, c.info.back.clone(), c.info.face.clone().negate()); } }
    else if (c.state === 'held' || c.state === 'catpush' || c.state === 'hopback' || c.state === 'magnet') { orientPlug(p, c.backPos.clone(), c.dir.clone()); }
    else if (r.drawFrac < 1) { this.poseTip(c); }
    else { const e = r.end, pe = r.prevEnd; const d = e.clone().sub(pe); d.y = 0; if (d.lengthSq() > 1e-6) c.dir.lerp(d.normalize(), Math.min(1, dt * 8)).normalize(); orientPlug(p, e, c.dir.clone().setY(0).normalize()); }
    // hop (invitation), lift when held
    if (c.hop > 0) c.hop = Math.max(0, c.hop - dt); const hp = c.hop > 0 ? Math.sin(Math.PI * (1 - c.hop / 0.5)) : 0;
    c.lift += ((c.state === 'held' ? 1 : 0) - c.lift) * Math.min(1, dt * 10);
    if (c.state !== 'catpush' && c.roll) { let r = c.roll % (Math.PI * 2); if (r > Math.PI) r -= Math.PI * 2; if (r < -Math.PI) r += Math.PI * 2; c.roll = r * Math.max(0, 1 - dt * 6); } // the cat rolls the plug like a little log
    inner.position.y = hp * 0.07; inner.rotation.z = hp * 0.25 * Math.sin(this.t * 20) + (c.roll || 0); inner.scale.setScalar(1 + 0.22 * c.lift + hp * 0.08);
  }
  // while a cable crawls out, its plug rides on the tip
  poseTip(c) {
    const r = c.rope; const a = r.tube.at(r.drawFrac), b = r.tube.at(Math.max(0, r.drawFrac - 0.01)); const d = a.clone().sub(b).setY(0); if (d.lengthSq() > 1e-8) c.dir.copy(d.normalize());
    orientPlug(c.plug, a, c.dir.clone()); if (r.drawFrac > 0.001 && Math.random() < 0.6) this.spark.emit(a, { color: c.k === 'tree' ? RAINBOW_COLS[Math.floor(Math.random() * 5)] : KINDS[c.k].col, n: 1, speed: 0.3, size: 0.1, life: 0.6 });
  }
  updateOutletGlow(c, dt) {
    const isTree = c.k === 'tree';
    const hintOn = isTree ? 0.45 : (c.hint > 0 ? 0.28 + 0.12 * Math.sin(this.t * 2.4 + c.k.length) : 0);
    c.wrongFlash = Math.max(0, c.wrongFlash - dt * 1.5); c.emph = Math.max(0, c.emph - dt);
    const emph = c.emph > 0 ? 0.7 + 0.3 * Math.sin(this.t * 6) : 0;
    const carried = (this.hold && this.hold.c === c) || c.state === 'magnet'; const pulse = 0.5 + 0.5 * Math.sin(this.t * 7);
    const someoneCarried = !!this.hold || this.allCables().some(o => o.state === 'magnet');
    c.dimK = (c.dimK ?? 0) + (((someoneCarried && !carried) ? 1 : 0) - (c.dimK ?? 0)) * Math.min(1, dt * 6);
    let g = Math.max(hintOn, c.prox, emph, c.wrongFlash * 0.8, carried ? 0.75 + 0.25 * pulse : 0); if (c.state === 'connected') g = 0.35 + 0.1 * Math.sin(this.t * 1.5);
    g *= 1 - 0.75 * c.dimK;
    c.pul = (c.pul ?? 0) + ((carried ? 1 : 0) - (c.pul ?? 0)) * Math.min(1, dt * 6); c.outlet.scale.setScalar(c.outBase * (1 + c.pul * (0.18 + 0.2 * pulse)));
    if (c.outlet.userData.setDim) c.outlet.userData.setDim(c.dimK);
    if (c.state === 'connected') c.lit = Math.min(1, c.lit + dt * 2);
    c.g = (c.g ?? 0) + (g - (c.g ?? 0)) * Math.min(1, dt * 8);
    if (c.outlet && c.outlet.userData.set) c.outlet.userData.set(c.g, c.lit);
    c.glow.material.opacity = c.g * 0.85; const s = (isTree ? 1.3 : 1.0) + c.g * 0.6 + c.pul * (0.5 + 0.5 * pulse); c.glow.scale.set(s, s, 1);
    const showBadge = c.state !== 'connected' && c.dimK < 0.5 && (carried || c.prox > 0.15 || c.emph > 0 || c.wrongFlash > 0.2 || (isTree && c.state !== 'connected'));
    c.bOp = (c.bOp ?? 0) + ((showBadge ? Math.max(0.55, c.g) : 0) - (c.bOp ?? 0)) * Math.min(1, dt * 6);
    c.badge.material.opacity = c.bOp; const bs = 0.3 + c.g * 0.12 + c.pul * 0.12 * pulse + Math.sin(this.t * 3) * 0.015; c.badge.scale.set(bs, bs, 1); c.badge.visible = c.bOp > 0.01;
    // the plug glows a little when it is held / connected
    const pg = c.state === 'connected' ? 0.9 : c.state === 'magnet' ? 1 : c.state === 'held' ? 0.35 + c.prox * 0.6 : (c.hint > 0 ? 0.08 : 0); c.pg = (c.pg ?? 0) + (pg - (c.pg ?? 0)) * Math.min(1, dt * 6); c.plug.userData.setGlow(c.pg);
  }
  // ---------------------------------------------------------------- input
  screenOf(v) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, z: p.z }; }
  rayAt(pt) { this.ray.setFromCamera(new THREE.Vector2(pt.x / this.w * 2 - 1, -(pt.y / this.h) * 2 + 1), this.cam); return this.ray; }
  planeAt(pt, y) { const r = this.rayAt(pt).ray; const t = (y - r.origin.y) / r.direction.y; if (!(t > 0)) return null; return r.origin.clone().add(r.direction.clone().multiplyScalar(t)); }
  draggable() { if (this.phase === 'play') return ORDER.map(k => this.cables[k]).filter(c => c.active && (c.state === 'loose' || c.state === 'catpush' || c.state === 'hopback')); if ((this.phase === 'garden' || this.phase === 'free') && this.rainbow && this.rainbow.state !== 'connecting' && this.rainbow.state !== 'magnet') return [this.rainbow]; return []; }
  down(pt) {
    this.lastInput = this.t; this.idleT = 0;
    if (this.phase === 'intro') { this.skipIntro(); }
    const cands = this.draggable(); let best = null, bd = 1e9, rad = 0;
    for (const c of cands) { const sp = this.screenOf(c.plug.position); const d = Math.hypot(sp.x - pt.x, sp.y - pt.y); if (d < bd) { bd = d; best = c; rad = this.grabR(c); } }
    if (best && bd > rad) { // maybe the finger is on the cable itself: take that cable's plug
      const hits = this.rayAt(pt).intersectObjects(cands.map(c => c.rope.mesh), false); best = hits.length ? cands.find(c => c.rope.mesh === hits[0].object) : null;
    }
    if (best && best.state === 'connected') { this.pending = { c: best, x: pt.x, y: pt.y, pt }; return; }
    if (best) return this.grab(best, pt);
    this.tapWorld(pt);
  }
  // generous touch targets: twice the old radius (about 18% of the short side) for loose plugs
  grabR(c) { const base = Math.max(64, Math.min(this.w, this.h) * 0.09); return c.state === 'connected' ? base : base * 2; }
  // the right outlet pulls the plug in once it is within about a quarter of the screen
  magnetR() { return Math.max(this.w, this.h) * 0.25; }
  screenDist(c) { const a = this.screenOf(c.plug.position), b = this.screenOf(c.info.center); return Math.hypot(a.x - b.x, a.y - b.y); }
  move(pt) { if (this.pending) { const P = this.pending; if (Math.hypot(pt.x - P.x, pt.y - P.y) > 28) { this.pending = null; this.grab(P.c, pt); } return; }
    if (this.hold) { const H = this.hold; H.pt = pt; H.moved = Math.max(H.moved, Math.hypot(pt.x - H.p0.x, pt.y - H.p0.y)); return; } if (this.orbitDrag) { const d = this.orbitDrag; this.dir.orbit.vy = -(pt.x - d.x) / this.w * 3 / 0.016 * 0.2; this.dir.orbit.vp = (pt.y - d.y) / this.h * 1.5 / 0.016 * 0.2; d.x = pt.x; d.y = pt.y; } }
  up(pt) { if (this.pending) { const P = this.pending; this.pending = null; this.tapWorld(P.pt); this.orbitDrag = null; return; } if (this.hold) this.release(); this.orbitDrag = null; }
  grab(c, pt) {
    if (c.state === 'catpush') { this.catPush = null; this.cat.pushing = 0; this.cat.setPose('sit'); this.catBusy = false; ++this.catTok; }
    const fromSocket = c.state === 'connected'; if (fromSocket && c.k === 'tree') this.unplugTree();
    c.state = 'held'; c.plug.scale.setScalar(c.k === 'tree' ? GARDEN_S : PLUG_S); const r = c.rope; r.wake(); r.endPin = r.end.clone(); c.backPos = r.end.clone(); c.grip = c.plug.position.clone();
    this.hold = { c, pt, p0: { x: pt.x, y: pt.y }, moved: 0, armed: !fromSocket, level: -1, wrongCD: 0, t0: this.t }; this.sound.pick(); this.sound.humSet(true, 0); this.lastHeld = c;
    this.sound.bell(84 + (ORDER.indexOf(c.k) + 1) * 2, { t: 0.08, dur: 1.2, gain: 0.05 }); // a little 'look there' chime as the guide appears
    if (this.cat && !this.catBusy) this.cat.look = c.grip;
    this.spark.emit(c.plug.position, { color: KINDS[c.k].col, n: 6, speed: 0.6, size: 0.1, life: 0.6 });
  }
  updateHold(dt) {
    const H = this.hold, c = H.c; const tgt = this.planeAt(H.pt, LIFT); if (!tgt) return;
    const W = c.k === 'tree' ? this.gardenWorld : this.world; W.clampPoint(tgt, 0.16); tgt.y = Math.max(LIFT, tgt.y);
    c.grip.lerp(tgt, 1 - Math.exp(-dt * 6.5)); // floats after the finger
    // guidance: the matching outlet glows brighter and the tone rises as the plug gets closer
    const A = c.info.approach; const d = Math.hypot(c.grip.x - A.x, c.grip.z - A.z); c.prox = clamp(1 - (d - 0.3) / 3.4, 0, 1) ** 1.3;
    const lvl = Math.floor(c.prox * 7); if (lvl > H.level && lvl > 0) this.sound.near(lvl); H.level = Math.max(H.level, lvl); if (lvl < H.level - 1) H.level = lvl;
    this.sound.humSet(true, c.prox);
    // wrong outlets push the plug back gently
    H.wrongCD -= dt;
    if (c.k !== 'tree') for (const k of ORDER) { if (k === c.k) continue; const o = this.cables[k]; if (o.state === 'connected' || !o.active) continue; const B = o.info.approach; const dx = c.grip.x - B.x, dz = c.grip.z - B.z; const dd = Math.hypot(dx, dz); if (dd < 0.5) { const s = 0.5 / (dd || 1e-3); c.grip.x = B.x + dx * s; c.grip.z = B.z + dz * s; if (H.wrongCD < 0) { H.wrongCD = 0.8; o.wrongFlash = 1; this.sound.bounce(); this.rings.spawn(o.info.center.clone().add(o.info.face.clone().multiplyScalar(0.08)), o.info.face, KINDS[k].col, { size: 0.5, life: 0.6 }); } } }
    // plug direction: continues the cable, turns towards the outlet when near
    const r = c.rope; const prev = r.point(r.n - 3); const along = c.grip.clone().sub(prev); along.y = 0; if (along.lengthSq() < 1e-6) along.copy(c.dir);
    along.normalize(); const nearK = clamp(1 - (d - 0.2) / 1.2, 0, 1); const want = along.lerp(c.info.face.clone().negate(), nearK).normalize(); want.y -= 0.15 * (1 - nearK); c.dir.lerp(want.normalize(), Math.min(1, dt * 10)).normalize();
    c.backPos.copy(c.grip).addScaledVector(c.dir, -0.12 * c.plug.scale.x); r.endPin.copy(c.backPos); r.wake();
    // magnet: inside ~1/4 of the screen from the right outlet the plug flies in by itself (after a tiny drag or a short hold)
    // (a plug just pulled out of its socket in free play must leave the range once before it is pulled back in)
    const sd = this.screenDist(c); if (!H.armed && sd > this.magnetR() * 1.05) H.armed = true;
    if (H.armed && (d < 0.42 || (sd < this.magnetR() && (H.moved > 18 || this.t - H.t0 > 0.25)))) this.magnetTo(c);
  }
  release() {
    const H = this.hold; this.hold = null; const c = H.c; this.sound.humSet(false); if (this.cat && !this.catBusy) this.cat.look = null;
    if (c.state !== 'held') return; c.prox = 0;
    const A = c.info.approach; const d = Math.hypot(c.grip.x - A.x, c.grip.z - A.z);
    // (a plug pulled out of its socket in free play and let go nearby stays out, so things can be switched off)
    if (d < 0.75 || (H.armed && this.screenDist(c) < this.magnetR())) return this.magnetTo(c);
    // near a wrong outlet: hop back towards the middle of the room
    let wrong = null; if (c.k !== 'tree') for (const k of ORDER) { const o = this.cables[k]; if (k !== c.k && o.active && o.state !== 'connected' && Math.hypot(c.grip.x - o.info.approach.x, c.grip.z - o.info.approach.z) < 0.85) wrong = o; }
    if (wrong) { c.state = 'hopback'; const from = c.backPos.clone(); const to = from.clone().lerp(V(PILE.x, R + 0.06, PILE.z), 0.35); to.y = R + 0.06; this.sound.bounce(); wrong.wrongFlash = 1; this.hopAnim(c, from, to, 0.45); return; }
    c.state = 'loose'; c.rope.endPin = null; c.rope.wake(); this.sound.drop();
  }
  magnetTo(c) {
    if (c.state === 'magnet' || c.state === 'connecting' || c.state === 'connected') return;
    if (this.hold && this.hold.c === c) { this.hold = null; this.sound.humSet(false); }
    if (c.state === 'catpush') { this.catPush = null; this.cat.pushing = 0; this.cat.setPose('sit', 0.3); this.catBusy = false; ++this.catTok; }
    const r = c.rope; r.wake(); if (!c.grip) c.grip = c.plug.position.clone(); if (!c.backPos) c.backPos = r.end.clone();
    const from = c.grip.clone(); const to = c.info.approach.clone(); const dist = from.distanceTo(to);
    c.state = 'magnet'; c.prox = 1; c.mag = { from, to, k: 0, dur: clamp(0.3 + dist * 0.12, 0.35, 0.8), lift: 0.15 + dist * 0.08 };
    this.sound.near(5); this.after(0.12).then(() => this.sound.near(7));
  }
  updateMagnet(c, dt) {
    const M = c.mag; M.k = Math.min(1, M.k + dt / M.dur); const e = ease(M.k); const r = c.rope;
    c.grip.lerpVectors(M.from, M.to, e); c.grip.y += Math.sin(Math.PI * e) * M.lift;
    c.dir.lerp(c.info.face.clone().negate(), Math.min(1, dt * 8)).normalize();
    c.backPos.copy(c.grip).addScaledVector(c.dir, -0.12 * c.plug.scale.x); r.endPin = c.backPos.clone(); r.wake();
    if (Math.random() < 0.6) this.spark.emit(c.plug.position, { color: KINDS[c.k].col, n: 2, speed: 0.25, size: 0.1, life: 0.5, grav: 0 });
    if (M.k >= 1) { c.mag = null; c.state = 'held'; this.connect(c); }
  }
  hopAnim(c, from, to, dur) { c.hopA = { from, to, k: 0, dur }; const step = () => { if (c.state !== 'hopback') return; c.hopA.k = Math.min(1, c.hopA.k + 1 / 60 / dur); const e = ease(c.hopA.k); c.backPos.lerpVectors(from, to, e); c.backPos.y += Math.sin(Math.PI * e) * 0.35; c.rope.endPin = c.backPos.clone(); c.rope.wake(); if (c.hopA.k < 1) this.after(1 / 60).then(step); else { c.state = 'loose'; c.rope.endPin = null; } }; step(); }
  tapWorld(pt) {
    const ray = this.rayAt(pt); const objs = [];
    for (const k of ORDER) objs.push([this.M[k].group, 'm:' + k]); objs.push([this.cat.group, 'cat']);
    if (this.garden.group.visible) { objs.push([this.tree.group, 'tree']); this.family.forEach((p, i) => objs.push([p.group, 'p:' + i])); }
    let best = null, bd = 1e9; for (const [o, name] of objs) { if (!o.visible) continue; const hit = ray.intersectObject(o, true)[0]; if (hit && hit.distance < bd) { bd = hit.distance; best = { name, hit }; } }
    if (!best) { // near the cat on screen counts as touching the cat
      const sp = this.screenOf(this.cat.pos.clone().add(V(0, 0.3, 0))); if (Math.hypot(sp.x - pt.x, sp.y - pt.y) < Math.min(this.w, this.h) * 0.07) best = { name: 'cat' };
    }
    if (!best) { if (this.phase === 'free') { this.orbitDrag = { x: pt.x, y: pt.y }; if (this.rayAt(pt).ray.direction.y > 0.05) this.shootingStar(pt); } return; }
    const n = best.name;
    if (n.startsWith('m:')) { const k = n.slice(2); const m = this.M[k]; m.jiggle(1); this.sound.tap(k); if (m.k < 0.5 && this.phase === 'play') { const c = this.cables[k]; if (c.state === 'loose') c.hop = 0.5; c.emph = Math.max(c.emph, 1.5); } else this.spark.emit(m.group.position.clone().add(V(0, 0.9, 0)), { color: KINDS[k].col, n: 10, speed: 0.8, size: 0.1 }); }
    if (n === 'cat') this.petCat();
    if (n === 'tree') { this.treeSpark = 2; const p = best.hit.point; this.spark.emit(p, { color: ['#ffe7a0', '#ff9ad0', '#9ad8ff', '#b8ffa0'][Math.floor(Math.random() * 4)], n: 26, speed: 1.6, size: 0.22, life: 1.4, grav: -0.3 }); this.sound.sparkle(); }
    if (n.startsWith('p:')) { const p = this.family[+n.slice(2)]; p.wave(2); this.sound.bell(86, { dur: 1, gain: 0.06 }); this.sound.bell(91, { t: 0.1, dur: 1, gain: 0.05 }); }
    if (this.phase === 'free' && n !== 'tree') this.orbitDrag = { x: pt.x, y: pt.y };
  }
  petCat() { const c = this.cat; this.sound.meow(); if (c.sleep) { c.setEyes('happy'); this.sound.purr(1.6); this.after(1.5).then(() => { if (c.sleep) c.setEyes('closed'); }); return; } c.jump(0.14, 0.45); c.setEyes('happy'); this.after(1.2).then(() => { if (!c.sleep) c.setEyes('open'); }); this.spark.emit(c.pos.clone().add(V(0, 0.45, 0)), { color: '#ffd0e0', n: 8, speed: 0.5, size: 0.09 }); }
  // ---------------------------------------------------------------- connecting
  connect(c, instant = false) {
    if (c.state === 'connecting' || c.state === 'connected') return;
    if (this.hold && this.hold.c === c) { this.hold = null; this.sound.humSet(false); }
    if (c.k === 'tree') return this.connectTree(c, instant);
    c.state = 'connecting'; c.prox = 0; const r = c.rope; r.endPin = null; r.mode = 'morph';
    const path = connectedPath(c.k, this.M[c.k].exit); const pts = resampleN(path, r.n); const to = new Float32Array(r.n * 3); pts.forEach((p, i) => to.set([p.x, p.y, p.z], i * 3));
    c.mat.userData.u.uLen.value = path.getLength();
    const first = this.connected.length === 0; this.connected.push(c.k); this.idleT = 0; this.progressT = 0;
    const done = () => { c.state = 'connected'; c.cGlow = 1.1; this.wakeMachine(c.k, first); };
    if (instant) { r.setPoints(to); r.render(); c.state = 'connected'; c.lit = 1; c.cGlow = 1.1; this.M[c.k].kT = 1; this.M[c.k].set(1); this.sound.setLayer(c.k, true); if (first) this.powerOn(true); this.onWoke(c.k, true); return; }
    c.morph = { from: r.p.slice(), to, k: 0, dur: 1.5, plugDone: false, done };
    this.sound.plugIn(); this.flash = 0.6;
    const at = c.info.center.clone().add(c.info.face.clone().multiplyScalar(0.1));
    this.rings.spawn(at, c.info.face, KINDS[c.k].col, { size: 0.9, life: 0.8 }); this.spark.emit(at, { color: KINDS[c.k].col, n: 22, speed: 1.3, size: 0.13, life: 0.9 });
    if (first) this.powerOn(false, c.info.center);
    if (this.cat && !this.catBusy) { this.cat.look = at; }
  }
  updateMorph(c, dt) {
    const M = c.morph; M.k = Math.min(1, M.k + dt / M.dur); const r = c.rope; const n = r.n; const T = M.k; const out = r.p;
    for (let i = 0; i < n; i++) { const f = i / (n - 1); const loc = ease(clamp(T * 1.8 - (1 - f) * 0.8, 0, 1)); const lift = Math.sin(Math.PI * loc) * 0.32 * Math.sin(Math.PI * clamp(f, 0.05, 0.95)); for (let k = 0; k < 3; k++) out[i * 3 + k] = lerp(M.from[i * 3 + k], M.to[i * 3 + k], loc) + (k === 1 ? lift : 0); }
    // the plug flies into the outlet first
    const pf = ease(clamp(T * 3, 0, 1)); if (!M.plugDone) { const b0 = V(M.from[(n - 1) * 3], M.from[(n - 1) * 3 + 1], M.from[(n - 1) * 3 + 2]); const b = b0.lerp(c.info.back, pf); const d = c.dir.clone().lerp(c.info.face.clone().negate(), pf).normalize(); c.plug.scale.setScalar(lerp(PLUG_S, CONN_S, pf)); orientPlug(c.plug, b, d); if (pf >= 1) M.plugDone = true; }
    if (M.k >= 1) { c.morph = null; r.mode = 'static'; c.cGlow = 0.9; c.pulse = { from: 1, to: 0, k: 0, dur: 0.9, done: M.done }; }
  }
  powerOn(instant, at) {
    this.powerT = instant ? 100 : 0; this.strip.u.uSrc.value = at ? this.strip.sOf(at) : 0; this.sound.setLayer('power', true);
    const total = this.strip.total; const src = this.strip.u.uSrc.value;
    for (const k of ORDER) { const c = this.cables[k]; if (!c.active) continue; const dt = instant ? 0 : Math.abs(this.strip.sOf(c.info.center) - src) / 4.2; this.after(dt).then(() => { c.hint = 1; if (!instant && c.state !== 'connected') { this.rings.spawn(c.info.center.clone().add(c.info.face.clone().multiplyScalar(0.06)), c.info.face, KINDS[k].col, { size: 0.6, life: 0.7 }); this.sound.bell(84 + ORDER.indexOf(k) * 2, { dur: 1, gain: 0.04 }); } }); }
    if (instant) { this.power = Math.max(this.power, 0.3); return; }
    this.sound.powerOn(); this.flash = 1; this.powerTo(0.3, 2.2);
  }
  powerTo(v, dur) { if (dur <= 0) { this.power = v; return; } const a = this.power; this.tween(dur, (k) => { this.power = lerp(a, v, ease(k)); }); }
  wakeMachine(k, first) {
    const m = this.M[k]; m.kT = 1; m.jiggle(1.2); this.sound.wake(k); this.sound.setLayer(k, true);
    const top = m.group.position.clone().add(V(0, k === 'lamp' ? 1.4 : k === 'tv' ? 1.1 : k === 'aqua' ? 1.0 : k === 'fan' ? 1.0 : 0.5, 0));
    this.spark.emit(top, { color: KINDS[k].col, n: 24, speed: 1.2, size: 0.14, life: 1.2, up: 0.8 }); this.spark.emit(top, { color: '#ffffff', n: 10, speed: 0.8, size: 0.1, life: 1 });
    if (k === 'fan') { const b = this.M.fan.blow(); this.papers.blow(b.o, b.d, 1, 6); }
    this.onWoke(k, false);
  }
  onWoke(k, instant) {
    if (!instant && !this.catBusy && this.phase === 'play') { const cat = this.cat; if (!cat.sleep) { cat.jump(0.16, 0.5); cat.setEyes('happy'); this.after(1.3).then(() => { if (!cat.sleep) cat.setEyes('open'); }); } }
    if (k === 'kotatsu' && this.phase === 'play') { if (instant) this.catKotatsu(++this.catTok, true); else this.after(1.6).then(() => { if (!this.catBusy) this.catKotatsu(++this.catTok); }); }
    if (this.phase !== 'play' || !STAGES[this.stage].every(q => this.cables[q].state === 'connected')) return;
    if (this.stage < STAGES.length - 1) return this.stageClear(instant);
    this.phase = 'done5'; this.powerTo(1, instant ? 0 : 1.5); if (!instant) this.after(k === 'kotatsu' ? 7.5 : 3.6).then(() => this.toGarden(false));
  }
  // ---------------------------------------------------------------- stages
  // every cable of the stage is in: the machines cheer, the room brightens a little, then the next machine
  // arrives and its cable crawls out into a new pile in the middle of the rug (the cat helps bring it)
  async stageClear(instant) {
    const next = this.stage + 1; this.stage = next;
    if (instant) { this.powerTo(STAGE_POWER[next - 1], 0); for (const k of STAGES[next]) this.bringCable(this.cables[k], true); return; }
    this.phase = 'stageUp'; const tok = ++this.catTok; this.catBusy = true; const cat = this.cat;
    await this.after(1.2);
    this.cheer(); this.powerTo(STAGE_POWER[next - 1], 1.8);
    await this.after(2.0);
    for (const k of STAGES[next]) await this.bringCable(this.cables[k], false, tok);
    this.phase = 'play'; this.progressT = 0; this.idleT = 0; this.inviteT = 2.5;
    if (tok === this.catTok) { this.catBusy = false; this.catGoIdle(tok); }
  }
  cheer() {
    this.flash = Math.max(this.flash, 0.45); this.sound.bell(79, { dur: 1, gain: 0.05 }); this.sound.bell(83, { t: 0.12, dur: 1, gain: 0.05 }); this.sound.bell(86, { t: 0.24, dur: 1.2, gain: 0.05 }); this.sound.bell(91, { t: 0.36, dur: 1.4, gain: 0.05 });
    for (const k of this.connected) { const m = this.M[k]; m.jiggle(1.3); const c = this.cables[k]; c.cGlow = 1.2; this.after(1.2).then(() => { if (c.state === 'connected') c.cGlow = 0.9; });
      const top = m.group.position.clone().add(V(0, k === 'lamp' ? 1.4 : k === 'kotatsu' ? 0.6 : 1.0, 0)); this.spark.emit(top, { color: KINDS[k].col, n: 16, speed: 1.0, size: 0.13, life: 1.1, up: 0.8 }); this.spark.emit(top, { color: '#ffffff', n: 6, speed: 0.7, size: 0.09, life: 0.9 }); }
    const cat = this.cat; if (!cat.sleep) { cat.jump(0.16, 0.5); cat.setEyes('happy'); this.sound.meow(); this.after(1.3).then(() => { if (!cat.sleep) cat.setEyes('open'); }); }
  }
  async bringCable(c, instant, tok) {
    const k = c.k; const m = this.M[k]; this.setPresent(c, true);
    if (instant) { if (this.power > 0) c.hint = 1; return; }
    // 1) the machine pops in (asleep), 2) its outlet appears on the wall
    c.state = 'appearing'; c.rope.drawFrac = 0; c.rope.render(); c.plug.visible = false; c.outBase = 0.001; const blob = this.blobs[k];
    this.sound.bell(76, { dur: 0.9, gain: 0.06 }); this.sound.bell(83, { t: 0.1, dur: 1, gain: 0.05 });
    this.spark.emit(m.group.position.clone().add(V(0, 0.6, 0)), { color: KINDS[k].col, n: 26, speed: 1.2, size: 0.14, life: 1.1, up: 0.6 });
    this.rings.spawn(m.group.position.clone().add(V(0, 0.03, 0)), V(0, 1, 0), KINDS[k].col, { size: 1.2, life: 0.8 });
    await this.tween(0.7, (q) => { const s = popK(q); m.group.scale.setScalar(s); if (blob) blob.scale.set(blob.userData.s0.x * s, blob.userData.s0.y * s, 1); });
    await this.after(0.25);
    this.sound.bell(88, { dur: 0.9, gain: 0.05 }); this.rings.spawn(c.info.center.clone().add(c.info.face.clone().multiplyScalar(0.06)), c.info.face, KINDS[k].col, { size: 0.8, life: 0.8 });
    await this.tween(0.5, (q) => { c.outBase = popK(q); }); c.hint = 1;
    // 3) the cat trots to the rug and the new cord crawls out of the machine into a loose pile there
    const cat = this.cat; const side = PILE.clone().add(V(0.75, 0, 0.55)); side.y = 0;
    if (tok === this.catTok) { cat.sleep = false; cat.setEyes('open'); cat.walkPath(this.catPath(cat.pos, side), 1.2).then(() => { if (tok !== this.catTok) return; cat.faceTo(PILE); cat.setPose('bat', 0.3); cat.batting = 1; cat.look = PILE.clone().add(V(0, 0.15, 0)); }); }
    await this.after(0.5);
    c.plug.visible = true; this.sound.whoosh();
    await new Promise((res) => { c.grow = { k: 0, dur: clamp(c.rope.length / 2.2, 1.8, 3.2), done: res }; });
    c.state = 'loose'; c.hop = 0.5; c.emph = 2; this.sound.bell(84, { dur: 0.8, gain: 0.05 }); this.spark.emit(c.plug.position, { color: KINDS[k].col, n: 14, speed: 0.7, size: 0.1 });
    cat.batting = 0; cat.look = c.plug.position.clone(); await this.after(0.8); cat.look = null;
  }
  // ---------------------------------------------------------------- the cat
  catPath(from, to) {
    // tiny A* on a 0.2 m grid of the room floor
    const cs = 0.2, x0 = -2.8, z0 = -2.3, nx = 29, nz = 24; const here = (k) => !this.cables[k] || this.cables[k].active; const blocked = (x, z) => { for (const s of this.world.solids) { if (s.tag && this.world.off.has(s.tag)) continue; if (s.r) { if (Math.hypot(x - s.x, z - s.z) < s.r + 0.2) return true; } else if (x > s.x0 - 0.2 && x < s.x1 + 0.2 && z > s.z0 - 0.2 && z < s.z1 + 0.2) return true; } if (here('kotatsu') && x > 0.55 && x < 2.05 && z > 0.3 && z < 1.8) return true; for (const [mx, mz, mk] of [[-2.6, -1.8, 'lamp'], [2.45, -1.05, 'fan']]) if (here(mk) && Math.hypot(x - mx, z - mz) < 0.4) return true; return false; };
    const inRoom = (p) => p.x > -3 && p.x < 3 && p.z > -2.5 && p.z < 2.5; if (!inRoom(from) || !inRoom(to)) return [to.clone()];
    const ci = (p) => [clamp(Math.round((p.x - x0) / cs), 0, nx - 1), clamp(Math.round((p.z - z0) / cs), 0, nz - 1)];
    const [sx, sz] = ci(from), [tx, tz] = ci(to); const key = (i, j) => j * nx + i; const open = [[sx, sz]]; const g = new Map([[key(sx, sz), 0]]); const came = new Map(); const hfn = (i, j) => Math.hypot(i - tx, j - tz);
    let found = false; let guard = 0;
    while (open.length && guard++ < 4000) { open.sort((a, b) => (g.get(key(...a)) + hfn(...a)) - (g.get(key(...b)) + hfn(...b))); const [i, j] = open.shift(); if (i === tx && j === tz) { found = true; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const wx = x0 + a * cs, wz = z0 + b * cs; if (blocked(wx, wz) && !(a === tx && b === tz)) continue; const ng = g.get(key(i, j)) + Math.hypot(di, dj); if (ng < (g.get(key(a, b)) ?? 1e9)) { g.set(key(a, b), ng); came.set(key(a, b), [i, j]); open.push([a, b]); } } }
    if (!found) return [to.clone()];
    const cells = []; let cur = [tx, tz]; while (cur && !(cur[0] === sx && cur[1] === sz)) { cells.unshift(V(x0 + cur[0] * cs, 0, z0 + cur[1] * cs)); cur = came.get(key(...cur)); }
    // thin out straight runs
    const out = []; for (let i = 0; i < cells.length; i++) if (i === cells.length - 1 || i % 3 === 2) out.push(cells[i]); out[out.length - 1] = to.clone(); return out;
  }
  looseCables() { if (this.phase === 'garden') return this.rainbow && this.rainbow.state === 'loose' ? [this.rainbow] : []; return ORDER.map(k => this.cables[k]).filter(c => c.active && c.state === 'loose'); }
  async catHelp() {
    const loose = this.looseCables(); if (!loose.length) return; const garden = this.phase === 'garden'; const W = garden ? this.gardenWorld : this.world;
    // the plug the child was trying last (if it is still out), otherwise the one nearest to its outlet
    const c = (this.lastHeld && loose.includes(this.lastHeld)) ? this.lastHeld : loose.sort((a, b) => a.rope.end.distanceTo(a.info.approach) - b.rope.end.distanceTo(b.info.approach))[0];
    const tok = ++this.catTok; this.catBusy = true; this.hintsGiven++; const cat = this.cat;
    const bail = () => { if (tok === this.catTok) { this.catBusy = false; this.progressT = 0; } };
    if (cat.sleep) { cat.sleep = false; cat.setEyes('open'); cat.setPose('stand'); cat.group.position.set(1.72, 0, 2.05); await this.after(0.4); if (tok !== this.catTok) return bail(); }
    // where to bring it: just in front of the outlet, well inside the magnet range
    const A = c.info.approach.clone().setY(0); const plugP = c.rope.end.clone().setY(0); const toA = A.clone().sub(plugP); const distA = toA.length();
    const goal = A.clone().addScaledVector(toA.normalize(), -Math.min(0.35, distA * 0.5)); W.clampPoint(goal, 0.15); goal.y = 0;
    // route for the plug (around furniture in the room)
    let route = garden ? [goal.clone()] : this.catPath(plugP, goal); if (!route.length) route = [goal.clone()];
    const first = route[0].clone().sub(plugP).setY(0); if (first.lengthSq() < 1e-6) first.copy(toA); first.normalize();
    const stand = plugP.clone().addScaledVector(first, -0.5); W.clampPoint(stand, 0.25); stand.y = 0;
    cat.look = c.plug.position.clone();
    await cat.walkPath(this.catPath(cat.pos, stand), 1.0); if (tok !== this.catTok || c.state !== 'loose') return bail();
    cat.faceTo(route[0]); cat.setPose('push', 0.3); cat.pushing = 1; cat.look = null; this.sound.meow();
    c.state = 'catpush'; c.rope.wake(); c.backPos = c.rope.end.clone(); c.rope.endPin = c.backPos.clone(); c.emph = 8;
    const y = c.backPos.y; const pts = [c.backPos.clone(), ...route.map(p => V(p.x, y, p.z))];
    let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
    await new Promise((res) => { this.catPush = { c, pts, len, s: 0, speed: 0.6, res }; });
    if (tok !== this.catTok) return bail();
    cat.pushing = 0; if (c.state === 'catpush') { c.state = 'loose'; c.rope.endPin = null; c.dir.copy(c.info.face).negate().setY(0).normalize(); }
    // step aside so the plug is plainly visible (and free to touch), then sit and look at the outlet
    { const pp = c.rope.end.clone().setY(0); const away = cat.pos.clone().setY(0).sub(pp); away.y = 0; if (away.lengthSq() < 1e-4) away.set(1, 0, 0); away.normalize();
      const sideV = V(-away.z, 0, away.x); const camSide = this.cam.position.clone().setY(0).sub(pp); if (sideV.dot(camSide) > 0) sideV.negate();
      const to = pp.clone().addScaledVector(sideV, 0.55).addScaledVector(away, 0.15); W.clampPoint(to, 0.25); to.y = 0;
      cat.setPose('stand', 0.2); await cat.walkPath([to], 0.9); if (tok !== this.catTok) return bail(); }
    cat.setPose('sit', 0.35); cat.faceTo(c.info.center); cat.look = c.info.center.clone(); this.sound.meow(); c.emph = 5; c.hop = 0.5; this.progressT = 0;
    await this.after(3.2); if (tok !== this.catTok) return bail();
    this.catBusy = false; cat.look = null; if (garden) { cat.faceTo(TREE); cat.setPose('sit', 0.4); } else this.catGoIdle(tok);
  }
  updateCatPush(dt) {
    const P = this.catPush; const c = P.c; if (c.state !== 'catpush') { this.catPush = null; P.res(); return; }
    P.s = Math.min(P.len, P.s + dt * P.speed);
    // position along the polyline and the local direction of travel
    let s = P.s, i = 1; while (i < P.pts.length - 1 && s > P.pts[i].distanceTo(P.pts[i - 1])) { s -= P.pts[i].distanceTo(P.pts[i - 1]); i++; }
    const a = P.pts[i - 1], b = P.pts[i]; const seg = b.clone().sub(a); const L = seg.length() || 1e-6; const tdir = seg.clone().divideScalar(L).setY(0).normalize();
    c.backPos.copy(a).addScaledVector(seg, Math.min(1, s / L)); c.rope.endPin.copy(c.backPos); c.rope.wake();
    // the plug lies sideways and rolls like a little log while the cat pushes it
    const side = V(-tdir.z, 0, tdir.x); c.dir.lerp(side, Math.min(1, dt * 8)).normalize(); c.roll = (c.roll || 0) + dt * P.speed / 0.09;
    this.cat.group.position.copy(c.backPos).addScaledVector(tdir, -0.5).setY(0); this.cat.faceTo(c.backPos);
    if (P.s >= P.len) { this.catPush = null; P.res(); }
  }
  async catKotatsu(tok, instant) {
    const cat = this.cat; this.catBusy = false;
    if (instant) { cat.group.position.set(1.72, 0, 1.58); cat.heading = 0; cat.group.rotation.y = 0; cat.setPose('loaf', 0.01); cat.sleep = true; cat.setEyes('closed'); return; }
    await cat.walkPath(this.catPath(cat.pos, V(1.72, 0, 2.25)), 0.8); if (tok !== this.catTok) return;
    cat.faceTo(V(1.72, 0, 1.0)); cat.setPose('crouch', 0.3); await this.after(0.5); if (tok !== this.catTok) return;
    await cat.walkPath([V(1.72, 0, 1.75)], 0.5); if (tok !== this.catTok) return;
    cat.setPose('crouch', 0.01); await this.after(0.6); if (tok !== this.catTok) return;
    cat.group.position.set(1.72, 0, 1.58); cat.heading = 0; cat.group.rotation.y = 0; cat.setPose('loaf', 0.5); cat.sleep = true; cat.setEyes('closed'); cat.look = null; this.sound.purr(2);
  }
  // ---------------------------------------------------------------- to the garden
  async toGarden(instant) {
    this.phase = 'toGarden'; ++this.catTok; this.catBusy = true; this.catPush = null; const cat = this.cat;
    // the gold outlet appears, curtains & door open, the garden is revealed
    const G = this.goldOutlet; const gi = outletInfo('tree');
    this.garden.group.visible = true; this.garK = 0; this.world = roomWorld(true);
    this.gardenWorld = this.makeGardenWorld();
    this.makeRainbow(gi);
    const sunGold = V(0.3, -0.36, 1);
    if (instant) {
      G.group.scale.setScalar(1); this.curtains.set(1); this.door.set(1); this.beamK = 0; this.garK = 1; this.skyTo('twilight', 0.01); this.sky.setStars(0.4); this.garden.lanterns.set(1);
      aimSun(this.sun, sunGold, V(0.8, 0, -5), 13); this.nightK = 0.3; this.fog.near = 30; this.fog.far = 110;
      this.rainbow.grow = null; this.rainbow.rope.drawFrac = 1; this.rainbow.rope.render(); cat.sleep = false; cat.setEyes('open'); cat.setPose('sit', 0.01); cat.group.position.copy(CAT_GARDEN); cat.faceTo(TREE); cat.group.rotation.y = cat.heading; cat.look = TREE.clone().add(V(0, 3, 0));
      this.phase = 'garden'; this.shot('gardenB', 0); this.catBusy = false; this.sound.setLayer('birds', false); return;
    }
    for (const k of ORDER) this.M[k].jiggle(1.4); this.sound.door(); this.flash = 1;
    for (let i = 0; i < 3; i++) { const b = this.M.fan.blow(); this.papers.blow(b.o, b.d, 1, 4); }
    this.spark.emit(gi.center, { color: KINDS.tree.col, n: 40, speed: 1.6, size: 0.16, life: 1.4 });
    const t0 = this.t; const anim = () => { const k = clamp((this.t - t0) / 3.0, 0, 1); G.group.scale.setScalar(Math.max(0.001, Math.min(1, k * 3) * (1 + 0.15 * Math.sin(Math.min(1, k * 3) * Math.PI)))); this.curtains.set(ease(clamp((k - 0.15) / 0.6, 0, 1))); this.door.set(ease(clamp((k - 0.35) / 0.65, 0, 1))); this.beamK = 1 - k; this.garK = k; this.fog.near = lerp(12, 30, k); this.fog.far = lerp(14, 110, k); if (k < 1) this.after(1 / 60).then(anim); }; anim();
    this.skyTo('golden', 2.5); aimSun(this.sun, sunGold, V(0.8, 0, -5), 13); this.sound.setLayer('birds', false);
    // cat leaves the kotatsu and goes to the door
    cat.sleep = false; cat.setEyes('open'); if (cat.pos.z > 1.4 && cat.pos.x > 1.2) cat.group.position.set(1.72, 0, 2.1);
    // (the camera only drops to the cat's eye level once the cat sits at the door, so it never walks through the shot)
    const atDoor = cat.walkPath(this.catPath(cat.pos, V(0.95, 0, -2.0)), 1.15).then(() => { cat.faceTo(V(1.0, 0, -9)); cat.setPose('lookup', 0.5); });
    await Promise.race([atDoor, this.after(5.5)]); await this.after(0.4);
    this.shot('doorA', 2.6);
    await this.after(2.8);
    // the rainbow cord crawls out into the garden
    this.sound.whoosh(); this.skyTo('twilight', 7); this.nightTo(0.3, 7); this.rainbow.grow = { k: 0, dur: 3.8, done: null };
    const tLan = this.t; const lan = () => { const k = clamp((this.t - tLan) / 5, 0, 1); this.garden.lanterns.set(k); this.sky.setStars(k * 0.45); if (k < 1) this.after(1 / 30).then(lan); }; this.after(2).then(lan);
    this.after(1.2).then(() => { cat.setPose('stand'); cat.walkPath([V(1.6, 0, -3.3), V(2.05, 0, -4.2), CAT_GARDEN.clone()], 0.8).then(() => { cat.faceTo(TREE); cat.setPose('sit'); cat.look = this.tree.socket.pos.clone(); }); });
    await this.after(4.0);
    this.shot('gardenB', 3.0, { arc: 1.0 });
    await this.after(3.0);
    this.phase = 'garden'; this.idleT = 0; this.progressT = 0; this.hintsGiven = 0; this.catBusy = false; this.rainbow.hint = 1;
    this.rainbow.plug.userData.inner && (this.rainbow.hop = 0.5);
  }
  makeGardenWorld() {
    const W = new World(); const { X, Z } = ROOM; const [d0, d1] = ROOM.door;
    W.wall(-X, -Z, -X, Z); W.wall(X, -Z, X, Z); W.wall(-X, -Z, d0, -Z); W.wall(d1, -Z, X, -Z); W.wall(-9.3, -16.8, 9.3, -16.8, 1.2); W.wall(-9.3, -2.6, -9.3, -16.8); W.wall(9.3, -2.6, 9.3, -16.8);
    W.solids.push({ x: TREE.x, z: TREE.z, r: 0.75, h: 3 }); const sp = this.tree.socket.pos; W.solids.push({ x: sp.x, z: sp.z - 0.12, r: 0.22, h: 0.8 });
    return W;
  }
  makeRainbow(gi) {
    const tex = TEX.rainbow().clone(); tex.needsUpdate = true; tex.wrapS = THREE.RepeatWrapping;
    const lay = layRoute([gi.back.clone(), gi.back.clone().add(gi.face.clone().multiplyScalar(0.16)), V(gi.center.x - 0.15, R, -1.95), V(2.0, R, -2.2), V(1.35, R, -2.42), ...RAINBOW_WAY.map(p => p.clone())]); const pts = lay.pts;
    const mt = cableMat('#ffffff', { map: tex, rainbow: true }); const W = this.gardenWorld;
    const rope = new Rope(pts, { radius: 0.058, material: mt, world: W, seg: 0.09 }); tex.repeat.set(rope.length * 0.35, 1); mt.userData.u.uLen.value = rope.length; mt.userData.u.uDir.value = -1;
    rope.endLift = 0.1; rope.drawFrac = 0; this.scene.add(rope.mesh); rope.render();
    const ptex = TEX.rainbow().clone(); ptex.needsUpdate = true; ptex.wrapS = THREE.RepeatWrapping; ptex.repeat.set(0.16, 1);
    const p = makePlug('tree', { map: ptex, scale: GARDEN_S }); this.scene.add(p);
    const p0 = makePlug('tree', { map: ptex, scale: CONN_S }); orientPlug(p0, gi.back.clone(), gi.face.clone().negate()); this.scene.add(p0); p0.userData.setGlow(1);
    const s = this.tree.socket; const faceFlat = s.n.clone().setY(0).normalize();
    const info = { center: s.pos.clone(), face: s.n.clone(), faceFlat, back: s.pos.clone().add(s.n.clone().multiplyScalar(0.047 * 1.45 + PLUG_BODY * CONN_S - 0.012)), approach: s.pos.clone().add(faceFlat.clone().multiplyScalar(0.6)).setY(LIFT) };
    const c = { k: 'tree', outBase: s.group.scale.x, rope, plug: p, mat: mt, outlet: s.group, info, glow: this.treeGlow, badge: this.treeBadge, state: 'loose', dir: V(0, 0, -1), hint: 0, emph: 0, prox: 0, wrongFlash: 0, lit: 0, hop: 0, lift: 0, cGlow: 0.5, crossings: lay.crossings, active: true };
    this.treeGlow.visible = true; this.rainbow = c;
    // until it starts to crawl out, the cord stays rolled up at the outlet
    c.grow = { k: 0, dur: 1e9 };
    return c;
  }
  // ---------------------------------------------------------------- finale
  connectTree(c, instant) {
    c.state = 'connecting'; c.prox = 0; const r = c.rope; r.endPin = null; r.mode = 'static';
    const from = c.plug.position.clone(); const fromDir = c.dir.clone();
    const go = () => { c.state = 'connected'; c.lit = 1; c.cGlow = 1.2; };
    if (instant) { orientPlug(c.plug, c.info.back.clone(), c.info.face.clone().negate()); this.snapRopeEnd(c); go(); return; }
    this.sound.plugIn(); this.flash = 0.6; this.spark.emit(c.info.center, { color: KINDS.tree.col, n: 30, speed: 1.4, size: 0.15 }); this.rings.spawn(c.info.center.clone().add(c.info.face.clone().multiplyScalar(0.1)), c.info.face, KINDS.tree.col, { size: 1.2 });
    const t0 = this.t; c.snapping = true; const anim = () => { const k = clamp((this.t - t0) / 0.3, 0, 1); this.snapRopeEnd(c, k); if (k < 1) this.after(1 / 60).then(anim); else { c.snapping = false; go(); c.pulse = { from: 0, to: 1, k: 0, dur: 1.4, done: () => this.lightTree(false) }; } }; anim();
    if (this.phase === 'garden') this.finale(false); else if (this.phase === 'free') { /* re-plug in free play */ }
  }
  snapRopeEnd(c, k = 1) { const r = c.rope; const n = r.n; const back = c.info.back; const d = c.info.face.clone().negate();
    const cur = r.end; const b = cur.clone().lerp(back, k); c.plug.scale.setScalar(lerp(GARDEN_S, CONN_S, k)); orientPlug(c.plug, b, c.dir.clone().lerp(d, k).normalize());
    // pull the last few particles smoothly towards the plug
    const m = Math.min(8, n - 1); const anchor = r.point(n - 1 - m); for (let i = 1; i <= m; i++) { const f = i / m; const idx = n - 1 - m + i; const target = anchor.clone().lerp(b.clone().addScaledVector(c.info.face, 0.0), f); target.y = lerp(anchor.y, b.y, f * f); const cp = r.point(idx); cp.lerp(target, k); r.p.set([cp.x, cp.y, cp.z], idx * 3); }
    c.dirty = true; }
  lightTree(instant) {
    this.sound.setLayer('tree', true);
    if (instant) { this.tree.set(1, this.t); this.treeL1.intensity = 9; this.treeL2.intensity = 4; this.fairyK = 1; return; }
    this.sound.wake('tree'); this.flash = 0.9; this.bloomAdd = 0.2; this.after(2.5).then(() => this.bloomAdd = 0.08);
    const t0 = this.t; const anim = () => { const k = clamp((this.t - t0) / 0.35, 0, 1); this.tree.set(ease(k), this.t); this.treeL1.intensity = 9 * k; this.treeL2.intensity = 4 * k; if (k < 1) this.after(1 / 60).then(anim); }; anim();
    const T = TREE.clone(); this.treeL1.position.copy(T).add(V(0, 3.6, 5.5)); this.treeL2.position.copy(T).add(V(-3.4, 5.5, 1.2));
    for (let i = 0; i < 6; i++) this.after(i * 0.15).then(() => { const a = Math.random() * 6.28; this.spark.emit(T.clone().add(V(Math.cos(a) * 2.5, 3.5 + Math.random() * 3, Math.sin(a) * 2 + 1)), { color: ['#fff2b0', '#ffd0e8', '#d0f0ff', '#c8ffb0'][i % 4], n: 30, speed: 2.2, size: 0.3, life: 1.8, grav: -0.2 }); });
    this.fairyK = 0; this.fairyWave = 0; const tf = this.t; const fa = () => { const k = clamp((this.t - tf) / 2.5, 0, 1); this.fairyK = k; if (k < 1) this.after(1 / 30).then(fa); else this.fairyWave = 1; }; this.after(0.4).then(fa);
    this.skyTo('night', 3); this.nightTo(1, 3); const ts = this.t; const st = () => { const k = clamp((this.t - ts) / 3, 0, 1); this.sky.setStars(0.45 + 0.55 * k); if (k < 1) this.after(1 / 30).then(st); }; st();
    this.family.forEach(p => { p.lookUp = 1; }); this.family[2].wave(4);
    if (this.cat) { this.cat.setPose('lookup', 0.5); this.cat.setEyes('happy'); this.after(2).then(() => this.cat.setEyes('open')); }
  }
  unplugTree() {
    const c = this.rainbow; c.state = 'loose'; c.lit = 0; c.cGlow = 0.5; c.rope.mode = 'sim';
    const t0 = this.t; const k0 = this.tree.k; const anim = () => { const k = clamp((this.t - t0) / 0.6, 0, 1); this.tree.set(k0 * (1 - k), this.t); this.treeL1.intensity = 9 * (1 - k); this.treeL2.intensity = 4 * (1 - k); if (k < 1) this.after(1 / 60).then(anim); }; anim();
    this.sound.setLayer('tree', false); this.sound.drop();
  }
  async finale(instant) {
    this.phase = 'finale'; const cat = this.cat; const look = TREE.clone();
    const spots = [V(-0.6, 0, -6.45), V(0.42, 0, -6.3), V(-0.08, 0, -6.55)];
    this.family.forEach((p, i) => { p.group.visible = true; });
    if (instant) {
      this.family.forEach((p, i) => { p.group.position.copy(spots[i]); p.group.rotation.y = Math.atan2(look.x - spots[i].x, look.z - spots[i].z); p.lookUp = 1; });
      this.connectTree(this.rainbow, true); this.lightTree(true); this.skyTo('night', 0.01); this.nightK = 1; this.sky.setStars(1); cat.group.position.set(0.9, 0, -6.45); cat.faceTo(look); cat.group.rotation.y = cat.heading; cat.setPose('lookup', 0.01);
      this.phase = 'free'; this.shot('freeB', 0); return;
    }
    this.family.forEach((p, i) => { p.group.position.set(1.0 + i * 0.4, 0, -2.9); p.group.rotation.y = Math.PI; this.after(0.2 + i * 0.35).then(() => p.walkTo(spots[i], 1.1).then(() => { p.group.rotation.y = Math.atan2(look.x - spots[i].x, look.z - spots[i].z); })); });
    cat.walkPath([V(0.9, 0, -6.45)], 0.8).then(() => { cat.faceTo(look); cat.setPose('lookup', 0.5); cat.look = null; });
    this.shot('finaleA', 2.8);
    await this.after(9.0);
    this.shot('freeB', 4.0, { arc: 1.5 });
    await this.after(4.0);
    this.phase = 'free';
  }
  // shooting star across the night sky (free play, or when the sky is touched)
  shootingStar(pt) {
    if (!this.garden.group.visible) return; const from = pt ? this.planeAt(pt, 14) : null; const a = from || V(-12 + Math.random() * 10, 16 + Math.random() * 4, -20 - Math.random() * 6); const d = V(1, -0.35, 0.2).normalize();
    (this.shooting ||= []).push({ p: a.clone(), d, t: 0 }); this.sound.bell(93, { dur: 1.2, gain: 0.05 }); this.sound.bell(98, { t: 0.15, dur: 1.2, gain: 0.04 });
  }
  updateShooting(dt) { if (!this.shooting) return; this.shooting = this.shooting.filter(s => { s.t += dt; s.p.addScaledVector(s.d, dt * 14); this.spark.emit(s.p, { color: '#fff6d0', n: 2, speed: 0.05, size: 0.5, life: 0.5, grav: 0 }); return s.t < 1.2; }); }
}
