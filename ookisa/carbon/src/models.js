import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ITEM_MAP } from './items.js';
import { getSurfaceTextures } from './textures.js';

const KONPEITO_PALETTE = ['#ff9ebb', '#9bf6ff', '#fdffb6', '#caffbf', '#ffc6ff'];

function makePhysicalMat(opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    roughness: 0.45,
    metalness: 0.0,
    ...opts
  });
}

function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function addEyes(parent, xSpread, y, z, radius, pupilScale = 0.55) {
  const whiteMat = makePhysicalMat({ color: '#ffffff', roughness: 0.15, clearcoat: 0.8 });
  const darkMat = makePhysicalMat({ color: '#1b1d24', roughness: 0.08, clearcoat: 1.0 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  for (const s of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(s * xSpread, y, z);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 12), whiteMat);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * pupilScale, 10, 10), darkMat);
    pupil.position.z = radius * 0.62;
    const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 8, 8), glintMat);
    glint.position.set(radius * 0.22, radius * 0.25, radius * 0.98);
    eyeGroup.add(sclera, pupil, glint);
    parent.add(eyeGroup);
  }
}

function buildAngryPuffs(scale = 1) {
  const g = new THREE.Group();
  g.visible = false;
  const redMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  const steamMat = makePhysicalMat({
    color: '#fff5f5',
    roughness: 0.7,
    transparent: true,
    opacity: 0.92
  });

  // Comic cross-vein / exclamation mark + steam puffs
  for (const s of [-1, 1]) {
    const puff = new THREE.Group();
    puff.position.set(s * 0.28 * scale, 0.18 * scale, 0.08 * scale);
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.065 * scale, 10, 10), steamMat);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.048 * scale, 10, 10), steamMat);
    b2.position.set(s * 0.05 * scale, 0.05 * scale, 0);
    puff.add(b1, b2);
    g.add(puff);
  }

  const mark = new THREE.Group();
  mark.position.set(0, 0.3 * scale, 0.12 * scale);
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.11 * scale, 0.028 * scale, 0.028 * scale), redMat);
  bar1.rotation.z = Math.PI * 0.25;
  const bar2 = bar1.clone();
  bar2.rotation.z = -Math.PI * 0.25;
  mark.add(bar1, bar2);
  g.add(mark);
  return g;
}

export function createItemModel(itemId, variantSeed = 0) {
  const item = ITEM_MAP[itemId];
  const outer = new THREE.Group();
  const rig = new THREE.Group();
  outer.add(rig);
  const parts = {};

  switch (itemId) {
    case 'rice': {
      const tex = getSurfaceTextures('powder');
      const mat = makePhysicalMat({
        color: '#fcfaf0',
        roughness: 0.28,
        transmission: 0.32,
        thickness: 0.4,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
        sheen: 0.4,
        sheenColor: new THREE.Color('#fffdf7'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.25, 0.25)
      });
      const geo = new THREE.SphereGeometry(0.5, 20, 16);
      geo.scale(1.38, 0.92, 0.72);
      const grain = new THREE.Mesh(geo, mat);
      const germ = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        makePhysicalMat({ color: '#ede3c4', roughness: 0.7 })
      );
      germ.position.set(0.52, 0.16, 0.12);
      rig.add(grain, germ);
      break;
    }

    case 'konpeito': {
      const tex = getSurfaceTextures('powder');
      const col = KONPEITO_PALETTE[Math.abs(variantSeed) % KONPEITO_PALETTE.length];
      const mat = makePhysicalMat({
        color: col,
        roughness: 0.58,
        transmission: 0.28,
        thickness: 0.5,
        sheen: 0.85,
        sheenRoughness: 0.7,
        sheenColor: new THREE.Color('#ffffff'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65)
      });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), mat);
      rig.add(core);
      const dirs = [
        [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
        [0.7, 0, 0.7], [-0.7, 0, 0.7], [0.7, 0, -0.7], [-0.7, 0, -0.7],
        [0, 0.7, 0.7], [0, -0.7, 0.7], [0, 0.7, -0.7], [0, -0.7, -0.7]
      ];
      const hornGeo = new THREE.ConeGeometry(0.13, 0.24, 8);
      for (const [dx, dy, dz] of dirs) {
        const v = new THREE.Vector3(dx, dy, dz).normalize();
        const horn = new THREE.Mesh(hornGeo, mat);
        horn.position.copy(v).multiplyScalar(0.36);
        horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
        rig.add(horn);
      }
      break;
    }

    case 'marble': {
      const glassMat = makePhysicalMat({
        color: '#dff6ff',
        roughness: 0.03,
        transmission: 0.92,
        ior: 1.52,
        thickness: 1.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 24), glassMat);
      rig.add(sphere);

      const colors = ['#00b4d8', '#ffbe0b', '#ff4d6d'];
      colors.forEach((c, idx) => {
        const ribbonGeo = new THREE.TorusKnotGeometry(0.16, 0.042, 36, 8, 2, 3);
        const rMat = makePhysicalMat({ color: c, roughness: 0.25, emissive: c, emissiveIntensity: 0.12 });
        const rib = new THREE.Mesh(ribbonGeo, rMat);
        rib.rotation.set(idx * 1.1, idx * 0.8, 0.4);
        rib.scale.set(0.85, 1.35, 0.55);
        rig.add(rib);
      });
      break;
    }

    case 'strawberry': {
      const tex = getSurfaceTextures('strawberry');
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const y = t * 0.92;
        const r = Math.sin(Math.pow(t, 0.62) * Math.PI) * (0.46 + t * 0.14);
        pts.push(new THREE.Vector2(Math.max(0.002, r), y));
      }
      const berryGeo = new THREE.LatheGeometry(pts, 24);
      const berryMat = makePhysicalMat({
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.22,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        sheen: 0.35,
        sheenColor: new THREE.Color('#ff8fa3')
      });
      const berry = new THREE.Mesh(berryGeo, berryMat);
      rig.add(berry);

      const leafMat = makePhysicalMat({
        color: '#2dc653',
        roughness: 0.45,
        side: THREE.DoubleSide
      });
      const calyx = new THREE.Group();
      calyx.position.y = 0.9;
      for (let i = 0; i < 6; i++) {
        const leafGeo = new THREE.ConeGeometry(0.13, 0.34, 5);
        leafGeo.scale(1, 1, 0.22);
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        const ang = (i / 6) * Math.PI * 2;
        leaf.rotation.y = ang;
        leaf.rotation.z = Math.PI * 0.42;
        leaf.position.set(Math.cos(ang) * 0.14, 0.02, Math.sin(ang) * 0.14);
        calyx.add(leaf);
      }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.035, 0.16, 8), leafMat);
      stem.position.y = 0.08;
      stem.rotation.z = 0.18;
      calyx.add(stem);
      rig.add(calyx);
      parts.secondary = calyx;
      break;
    }

    case 'pudding': {
      const custardMat = makePhysicalMat({
        color: '#ffd447',
        roughness: 0.14,
        transmission: 0.25,
        thickness: 0.8,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        sheen: 0.45,
        sheenColor: new THREE.Color('#fff3b0')
      });
      const caramelMat = makePhysicalMat({
        color: '#4a1904',
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03
      });
      const jiggleGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.68, 28), custardMat);
      body.position.y = 0.34;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.37, 0.14, 28), caramelMat);
      cap.position.y = 0.67;
      const saucePool = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.03, 28), caramelMat);
      saucePool.position.y = 0.015;
      jiggleGroup.add(saucePool, body, cap);
      rig.add(jiggleGroup);
      parts.jiggle = jiggleGroup;
      break;
    }

    case 'bubble': {
      const mat = makePhysicalMat({
        color: '#e8fbff',
        roughness: 0.01,
        metalness: 0.05,
        transmission: 0.9,
        ior: 1.33,
        thickness: 0.08,
        iridescence: 1.0,
        iridescenceIOR: 1.35,
        iridescenceThicknessMinimum: 120,
        iridescenceThicknessMaximum: 680,
        clearcoat: 1.0,
        clearcoatRoughness: 0.01,
        transparent: true,
        opacity: 0.88
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 24), mat);
      rig.add(sphere);
      parts.jiggle = sphere;
      break;
    }

    case 'apple': {
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const ang = t * Math.PI;
        const r = Math.sin(ang) * (0.48 + 0.08 * Math.sin(ang * 2 - 0.5));
        const y = (1 - Math.cos(ang)) * 0.46 - (t > 0.88 ? (t - 0.88) * 0.45 : 0) + (t < 0.12 ? (0.12 - t) * 0.25 : 0);
        pts.push(new THREE.Vector2(Math.max(0.01, r), Math.max(0, y)));
      }
      const appleMat = makePhysicalMat({
        color: '#dc1f32',
        roughness: 0.2,
        clearcoat: 0.88,
        clearcoatRoughness: 0.14,
        sheen: 0.3,
        sheenColor: new THREE.Color('#ffd166')
      });
      const apple = new THREE.Mesh(new THREE.LatheGeometry(pts, 26), appleMat);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.032, 0.2, 8),
        makePhysicalMat({ color: '#5c3a21', roughness: 0.8 })
      );
      stem.position.y = 0.88;
      stem.rotation.z = -0.22;
      const leafGeo = new THREE.SphereGeometry(0.11, 10, 8);
      leafGeo.scale(1.4, 0.22, 0.7);
      const leaf = new THREE.Mesh(leafGeo, makePhysicalMat({ color: '#4ad66d', roughness: 0.38 }));
      leaf.position.set(0.12, 0.94, 0);
      leaf.rotation.z = 0.35;
      rig.add(apple, stem, leaf);
      parts.secondary = leaf;
      break;
    }

    case 'water': {
      const waterMat = makePhysicalMat({
        color: '#3ac8ff',
        roughness: 0.02,
        transmission: 0.9,
        ior: 1.333,
        thickness: 1.2,
        attenuationColor: new THREE.Color('#0096c7'),
        attenuationDistance: 1.5,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02
      });
      const geo = new THREE.IcosahedronGeometry(0.46, 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ripple = 1 + 0.08 * Math.sin(x * 7 + y * 5) * Math.cos(z * 6);
        pos.setXYZ(i, x * ripple * 1.06, y * ripple * 0.96, z * ripple * 1.06);
      }
      geo.computeVertexNormals();
      const blobGroup = new THREE.Group();
      const mainBlob = new THREE.Mesh(geo, waterMat);
      mainBlob.position.y = 0.46;
      blobGroup.add(mainBlob);

      // Crown satellite droplets
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + 0.4;
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), waterMat);
        drop.position.set(Math.cos(ang) * 0.36, 0.82 + (i % 2) * 0.08, Math.sin(ang) * 0.36);
        blobGroup.add(drop);
      }
      rig.add(blobGroup);
      parts.jiggle = blobGroup;
      break;
    }

    case 'pillow': {
      const tex = getSurfaceTextures('fiber');
      const mat = makePhysicalMat({
        color: '#ffeef6',
        roughness: 0.78,
        sheen: 0.9,
        sheenRoughness: 0.65,
        sheenColor: new THREE.Color('#ffffff'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7)
      });
      const geo = new RoundedBoxGeometry(1.0, 0.34, 0.68, 6, 0.13);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const centerPlump = Math.cos(x * 1.5) * Math.cos(z * 2.1);
        pos.setY(i, y * (0.68 + 0.45 * Math.max(0, centerPlump)));
      }
      geo.computeVertexNormals();
      const cushion = new THREE.Mesh(geo, mat);
      cushion.position.y = 0.18;
      const trimMat = makePhysicalMat({ color: '#cdb4db', roughness: 0.65 });
      const button = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), trimMat);
      button.position.y = 0.18;
      rig.add(cushion, button);
      parts.jiggle = cushion;
      break;
    }

    case 'soccer': {
      const tex = getSurfaceTextures('roughStone');
      const whiteMat = makePhysicalMat({
        color: '#f8f9fa',
        roughness: 0.35,
        clearcoat: 0.35,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.18, 0.18)
      });
      const blackMat = makePhysicalMat({
        color: '#1e2229',
        roughness: 0.42,
        clearcoat: 0.25
      });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 24), whiteMat);
      rig.add(ball);
      // 12 icosahedral pentagon patches
      const phi = (1 + Math.sqrt(5)) / 2;
      const verts = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
      ];
      const patchGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.04, 5);
      for (const [vx, vy, vz] of verts) {
        const dir = new THREE.Vector3(vx, vy, vz).normalize();
        const patch = new THREE.Mesh(patchGeo, blackMat);
        patch.position.copy(dir).multiplyScalar(0.49);
        patch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        rig.add(patch);
      }
      break;
    }

    case 'cat': {
      const tex = getSurfaceTextures('fur');
      const furMat = makePhysicalMat({
        color: '#f4a261',
        roughness: 0.72,
        sheen: 0.85,
        sheenColor: new THREE.Color('#ffd8a8'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65)
      });
      const creamMat = makePhysicalMat({ color: '#fff8ee', roughness: 0.75, sheen: 0.7 });
      const pinkMat = makePhysicalMat({ color: '#ff9ebb', roughness: 0.45 });

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 10, 16), furMat);
      body.rotation.z = Math.PI * 0.5;
      body.position.set(-0.04, 0.28, 0);
      rig.add(body);

      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), creamMat);
      chest.position.set(0.18, 0.27, 0);
      rig.add(chest);

      for (const [lx, lz] of [[0.18, 0.1], [0.18, -0.1], [-0.2, 0.1], [-0.2, -0.1]]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 6, 10), furMat);
        leg.position.set(lx, 0.12, lz);
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), creamMat);
        paw.position.set(lx + 0.02, 0.04, lz);
        rig.add(leg, paw);
      }

      const head = new THREE.Group();
      head.position.set(0.28, 0.46, 0);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), furMat);
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), creamMat);
      muzzle.position.set(0.14, -0.04, 0);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pinkMat);
      nose.position.set(0.22, -0.01, 0);
      head.add(skull, muzzle, nose);

      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 4), furMat);
        ear.position.set(0.02, 0.2, s * 0.11);
        ear.rotation.x = s * -0.22;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 4), pinkMat);
        inner.position.set(0.04, 0.19, s * 0.11);
        inner.rotation.x = s * -0.22;
        head.add(ear, inner);
      }
      // Eyes facing +X
      const eyeGroup = new THREE.Group();
      eyeGroup.rotation.y = Math.PI * 0.5;
      addEyes(eyeGroup, 0.075, 0.03, 0.155, 0.036);
      head.add(eyeGroup);
      rig.add(head);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-0.28, 0.34, 0);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.14, 0.16, 0),
        new THREE.Vector3(-0.1, 0.34, 0.04)
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.042, 8, false), furMat);
      tailPivot.add(tail);
      rig.add(tailPivot);

      parts.head = head;
      parts.tail = tailPivot;
      break;
    }

    case 'watermelon': {
      const tex = getSurfaceTextures('watermelon');
      const rindMat = makePhysicalMat({
        map: tex.map,
        roughness: 0.18,
        clearcoat: 0.82,
        clearcoatRoughness: 0.12
      });
      const whole = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 24), rindMat);
      whole.position.y = 0.5;
      const vine = new THREE.Mesh(
        new THREE.TorusGeometry(0.06, 0.016, 8, 16, Math.PI * 1.4),
        makePhysicalMat({ color: '#386641', roughness: 0.6 })
      );
      vine.position.set(0, 1.02, 0);
      whole.add(vine);
      rig.add(whole);

      // Cute picnic halves for Reality split!
      const slices = new THREE.Group();
      slices.visible = false;
      const fleshMat = makePhysicalMat({ color: '#ff2a55', roughness: 0.32, sheen: 0.3 });
      for (const s of [-1, 1]) {
        const half = new THREE.Group();
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(0.48, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
          rindMat
        );
        shell.rotation.z = Math.PI;
        const topDisk = new THREE.Mesh(new THREE.CircleGeometry(0.46, 22), fleshMat);
        topDisk.rotation.x = -Math.PI * 0.5;
        half.add(shell, topDisk);
        half.position.set(s * 0.28, 0.42, 0);
        half.rotation.z = s * -0.35;
        slices.add(half);
      }
      rig.add(slices);
      parts.whole = whole;
      parts.slices = slices;
      break;
    }

    case 'bunny': {
      const tex = getSurfaceTextures('fur');
      const whiteFur = makePhysicalMat({
        color: '#fffcf7',
        roughness: 0.76,
        sheen: 0.9,
        sheenColor: new THREE.Color('#ffffff'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55)
      });
      const pinkMat = makePhysicalMat({
        color: '#ffafcc',
        roughness: 0.42,
        transmission: 0.22,
        thickness: 0.2
      });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), whiteFur);
      body.scale.set(1.15, 0.95, 0.9);
      body.position.set(-0.03, 0.23, 0);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), whiteFur);
      tail.position.set(-0.28, 0.2, 0);
      const head = new THREE.Group();
      head.position.set(0.14, 0.44, 0);
      head.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), whiteFur));
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), pinkMat);
      nose.position.set(0.16, -0.01, 0);
      head.add(nose);
      const eyeG = new THREE.Group();
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.075, 0.02, 0.14, 0.03, 0.65);
      head.add(eyeG);

      const earsGroup = new THREE.Group();
      earsGroup.position.set(0, 0.14, 0);
      for (const s of [-1, 1]) {
        const earGeo = new THREE.CapsuleGeometry(0.046, 0.26, 6, 12);
        earGeo.scale(0.65, 1, 1);
        const ear = new THREE.Mesh(earGeo, whiteFur);
        ear.position.set(-0.02, 0.16, s * 0.065);
        ear.rotation.x = s * -0.14;
        ear.rotation.z = 0.12;
        const innerGeo = new THREE.CapsuleGeometry(0.028, 0.2, 4, 8);
        innerGeo.scale(0.4, 1, 1);
        const inner = new THREE.Mesh(innerGeo, pinkMat);
        inner.position.set(0.01, 0.16, s * 0.065);
        inner.rotation.x = s * -0.14;
        inner.rotation.z = 0.12;
        earsGroup.add(ear, inner);
      }
      head.add(earsGroup);

      for (const s of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 6, 10), whiteFur);
        foot.rotation.z = Math.PI * 0.5;
        foot.position.set(0.06, 0.055, s * 0.11);
        rig.add(foot);
      }
      rig.add(body, tail, head);
      parts.head = head;
      parts.secondary = earsGroup;
      break;
    }

    case 'dog': {
      const tex = getSurfaceTextures('fur');
      const goldMat = makePhysicalMat({
        color: '#e5a23c',
        roughness: 0.72,
        sheen: 0.8,
        sheenColor: new THREE.Color('#ffe5b4'),
        normalMap: tex.normalMap
      });
      const earMat = makePhysicalMat({ color: '#b56e18', roughness: 0.75 });
      const noseMat = makePhysicalMat({ color: '#1a1a1d', roughness: 0.12, clearcoat: 1.0 });
      const collarMat = makePhysicalMat({ color: '#e63946', roughness: 0.4 });

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.48, 10, 16), goldMat);
      torso.rotation.z = Math.PI * 0.5;
      torso.position.set(-0.04, 0.42, 0);
      rig.add(torso);

      for (const [lx, lz] of [[0.22, 0.11], [0.22, -0.11], [-0.26, 0.11], [-0.26, -0.11]]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.26, 6, 10), goldMat);
        leg.position.set(lx, 0.18, lz);
        rig.add(leg);
      }

      const head = new THREE.Group();
      head.position.set(0.32, 0.62, 0);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 14), goldMat);
      const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.12, 8, 12), goldMat);
      snout.rotation.z = Math.PI * 0.5;
      snout.position.set(0.14, -0.04, 0);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), noseMat);
      nose.position.set(0.24, -0.01, 0);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 8, 20), collarMat);
      collar.rotation.y = Math.PI * 0.5;
      collar.rotation.x = 0.5;
      collar.position.set(-0.06, -0.11, 0);
      head.add(skull, snout, nose, collar);

      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, 6, 10), earMat);
        ear.scale.set(0.55, 1, 1);
        ear.position.set(-0.02, -0.04, s * 0.16);
        ear.rotation.x = s * 0.25;
        head.add(ear);
      }
      const eyeG = new THREE.Group();
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.075, 0.04, 0.14, 0.028);
      head.add(eyeG);
      rig.add(head);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-0.36, 0.48, 0);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.26, 6, 10), goldMat);
      tail.position.set(-0.12, 0.1, 0);
      tail.rotation.z = 0.75;
      tailPivot.add(tail);
      rig.add(tailPivot);

      parts.head = head;
      parts.tail = tailPivot;
      break;
    }

    case 'snowman': {
      const tex = getSurfaceTextures('powder');
      const snowMat = makePhysicalMat({
        color: '#f7fbff',
        roughness: 0.72,
        sheen: 0.85,
        sheenColor: new THREE.Color('#ffffff'),
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85)
      });
      const redMat = makePhysicalMat({ color: '#e63946', roughness: 0.55 });
      const orangeMat = makePhysicalMat({ color: '#fb8500', roughness: 0.4 });
      const coalMat = makePhysicalMat({ color: '#212529', roughness: 0.6 });

      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), snowMat);
      bottom.scale.y = 0.9;
      bottom.position.y = 0.28;
      const top = new THREE.Group();
      top.position.y = 0.66;
      top.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 22, 18), snowMat));
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 10, 22), redMat);
      scarf.rotation.x = Math.PI * 0.5;
      scarf.position.y = -0.17;
      const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.18, 10), orangeMat);
      carrot.rotation.x = Math.PI * 0.5;
      carrot.position.set(0, 0, 0.27);
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 18), redMat);
      bucket.position.set(0.04, 0.25, 0);
      bucket.rotation.z = -0.18;
      addEyes(top, 0.075, 0.05, 0.195, 0.025, 0.85);
      top.add(scarf, carrot, bucket);

      for (const s of [-1, 1]) {
        const twig = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.022, 0.34, 6),
          makePhysicalMat({ color: '#5c3a21', roughness: 0.85 })
        );
        twig.position.set(s * 0.38, 0.42, 0);
        twig.rotation.z = s * -0.85;
        rig.add(twig);
      }
      rig.add(bottom, top);
      parts.head = top;
      break;
    }

    case 'bicycle': {
      const metalTex = getSurfaceTextures('brushedMetal');
      const frameMat = makePhysicalMat({
        color: '#ff4d5a',
        metalness: 0.65,
        roughness: 0.22,
        clearcoat: 0.8,
        normalMap: metalTex.normalMap
      });
      const chromeMat = makePhysicalMat({ color: '#e9ecef', metalness: 0.9, roughness: 0.15 });
      const tireMat = makePhysicalMat({ color: '#212529', roughness: 0.85 });
      const seatMat = makePhysicalMat({ color: '#5c3a21', roughness: 0.6 });

      const wheels = [];
      for (const wx of [-0.48, 0.48]) {
        const wGroup = new THREE.Group();
        wGroup.position.set(wx, 0.3, 0);
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.036, 12, 28), tireMat);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.014, 8, 24), chromeMat);
        wGroup.add(tire, rim);
        for (let i = 0; i < 6; i++) {
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.46, 4), chromeMat);
          spoke.rotation.z = (i / 6) * Math.PI;
          wGroup.add(spoke);
        }
        rig.add(wGroup);
        wheels.push(wGroup);
      }
      const addTube = (p1, p2, r = 0.022, mat = frameMat) => {
        const v1 = new THREE.Vector3(...p1);
        const v2 = new THREE.Vector3(...p2);
        const diff = new THREE.Vector3().subVectors(v2, v1);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, diff.length(), 8), mat);
        mesh.position.copy(v1).addScaledVector(diff, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
        rig.add(mesh);
      };
      addTube([-0.48, 0.3, 0], [-0.08, 0.28, 0]);
      addTube([-0.48, 0.3, 0], [-0.18, 0.64, 0]);
      addTube([-0.08, 0.28, 0], [-0.18, 0.64, 0]);
      addTube([-0.08, 0.28, 0], [0.34, 0.64, 0]);
      addTube([-0.18, 0.64, 0], [0.34, 0.64, 0]);
      addTube([0.48, 0.3, 0], [0.3, 0.84, 0], 0.02, chromeMat);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8), chromeMat);
      handle.rotation.x = Math.PI * 0.5;
      handle.position.set(0.28, 0.84, 0);
      const basket = new THREE.Mesh(
        new RoundedBoxGeometry(0.2, 0.18, 0.26, 3, 0.02),
        makePhysicalMat({ color: '#d4a373', roughness: 0.75 })
      );
      basket.position.set(0.42, 0.72, 0);
      const saddle = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.06, 0.14, 4, 0.025), seatMat);
      saddle.position.set(-0.2, 0.7, 0);
      rig.add(handle, basket, saddle);
      parts.wheels = wheels;
      break;
    }

    case 'girl':
    case 'adult': {
      const isGirl = itemId === 'girl';
      const tex = getSurfaceTextures('fiber');
      const skinMat = makePhysicalMat({
        color: '#ffdbac',
        roughness: 0.45,
        transmission: 0.12,
        thickness: 0.3,
        sheen: 0.35,
        sheenColor: new THREE.Color('#ffb5a7')
      });
      const topMat = makePhysicalMat({
        color: isGirl ? '#ff6b8b' : '#3a86ff',
        roughness: 0.68,
        sheen: 0.5,
        normalMap: tex.normalMap
      });
      const bottomMat = makePhysicalMat({
        color: isGirl ? '#ffd166' : '#343a40',
        roughness: 0.72,
        normalMap: tex.normalMap
      });
      const hairMat = makePhysicalMat({
        color: isGirl ? '#4a2c1d' : '#2b2118',
        roughness: 0.48,
        sheen: 0.4
      });
      const shoeMat = makePhysicalMat({
        color: isGirl ? '#e63946' : '#f8f9fa',
        roughness: 0.4
      });

      // Legs
      const legSpread = isGirl ? 0.08 : 0.095;
      const legH = isGirl ? 0.32 : 0.44;
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.CapsuleGeometry(isGirl ? 0.048 : 0.058, legH, 6, 10),
          isGirl ? skinMat : bottomMat
        );
        leg.position.set(s * legSpread, legH * 0.5 + 0.06, 0);
        const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.17, 3, 0.025), shoeMat);
        shoe.position.set(s * legSpread, 0.035, 0.03);
        rig.add(leg, shoe);
      }

      if (isGirl) {
        // Flared berry dress + yellow ribbon
        const dress = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 20), topMat);
        dress.position.y = 0.46;
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 18), bottomMat);
        collar.rotation.x = Math.PI * 0.5;
        collar.position.y = 0.65;
        rig.add(dress, collar);
      } else {
        const hips = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.16, 0.2, 4, 0.04), bottomMat);
        hips.position.y = 0.54;
        const torso = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.38, 0.22, 5, 0.06), topMat);
        torso.position.y = 0.78;
        rig.add(hips, torso);
      }

      const shoulderY = isGirl ? 0.63 : 0.92;
      const shoulderX = isGirl ? 0.16 : 0.21;
      const arms = [];
      for (const s of [-1, 1]) {
        const armPivot = new THREE.Group();
        armPivot.position.set(s * shoulderX, shoulderY, 0);
        const arm = new THREE.Mesh(
          new THREE.CapsuleGeometry(isGirl ? 0.04 : 0.048, isGirl ? 0.22 : 0.32, 6, 10),
          isGirl ? skinMat : topMat
        );
        arm.position.y = -(isGirl ? 0.12 : 0.17);
        armPivot.rotation.z = s * 0.18;
        armPivot.add(arm);
        rig.add(armPivot);
        arms.push(armPivot);
      }

      const head = new THREE.Group();
      head.position.y = isGirl ? 0.82 : 1.14;
      const headR = isGirl ? 0.165 : 0.15;
      const face = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 18), skinMat);
      head.add(face);
      addEyes(head, headR * 0.38, headR * 0.06, headR * 0.86, headR * 0.16);

      // Smile / cheeks
      const blushMat = makePhysicalMat({ color: '#ff8fa3', roughness: 0.6 });
      for (const s of [-1, 1]) {
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.13, 8, 8), blushMat);
        cheek.scale.z = 0.35;
        cheek.position.set(s * headR * 0.56, -headR * 0.12, headR * 0.82);
        head.add(cheek);
      }

      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(headR * 1.06, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
        hairMat
      );
      hairCap.rotation.x = -0.22;
      head.add(hairCap);

      if (isGirl) {
        const pigtails = new THREE.Group();
        for (const s of [-1, 1]) {
          const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), hairMat);
          bun.position.set(s * 0.19, 0.05, -0.02);
          const rib = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), bottomMat);
          rib.position.set(s * 0.15, 0.1, 0.04);
          pigtails.add(bun, rib);
        }
        head.add(pigtails);
        parts.secondary = pigtails;
      }

      const angry = buildAngryPuffs(isGirl ? 0.9 : 1.15);
      angry.position.y = headR * 0.9;
      head.add(angry);

      rig.add(head);
      parts.head = head;
      parts.arms = arms;
      parts.angry = angry;
      break;
    }

    case 'car':
    case 'bus': {
      const isBus = itemId === 'bus';
      const metalTex = getSurfaceTextures('brushedMetal');
      const bodyMat = makePhysicalMat({
        color: isBus ? '#2ec4b6' : '#0096c7',
        metalness: 0.48,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        normalMap: metalTex.normalMap
      });
      const roofMat = makePhysicalMat({
        color: '#f8f9fa',
        metalness: 0.25,
        roughness: 0.22,
        clearcoat: 0.8
      });
      const glassMat = makePhysicalMat({
        color: '#a8dadc',
        roughness: 0.05,
        transmission: 0.65,
        ior: 1.5,
        clearcoat: 1.0
      });
      const tireMat = makePhysicalMat({ color: '#1b1d21', roughness: 0.82 });
      const hubMat = makePhysicalMat({ color: '#dee2e6', metalness: 0.85, roughness: 0.2 });
      const lightMat = new THREE.MeshStandardMaterial({
        color: '#fff3b0',
        emissive: '#ffd166',
        emissiveIntensity: 0.8
      });
      const tailMat = new THREE.MeshStandardMaterial({
        color: '#ff4d6d',
        emissive: '#e63946',
        emissiveIntensity: 0.65
      });

      const chassis = new THREE.Group();
      if (isBus) {
        const lower = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.42, 0.62, 4, 0.06), bodyMat);
        lower.position.y = 0.34;
        const upper = new THREE.Mesh(new RoundedBoxGeometry(2.38, 0.38, 0.6, 4, 0.06), roofMat);
        upper.position.y = 0.64;
        const winBand = new THREE.Mesh(new RoundedBoxGeometry(2.41, 0.24, 0.61, 2, 0.02), glassMat);
        winBand.position.y = 0.6;
        chassis.add(lower, upper, winBand);
      } else {
        const lower = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.28, 0.66, 5, 0.08), bodyMat);
        lower.position.y = 0.26;
        const cabin = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.26, 0.58, 5, 0.09), bodyMat);
        cabin.position.set(-0.06, 0.48, 0);
        const glass = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.19, 0.59, 3, 0.04), glassMat);
        glass.position.set(-0.06, 0.48, 0);
        chassis.add(lower, cabin, glass);
      }

      const frontX = isBus ? 1.2 : 0.71;
      for (const sz of [-0.2, 0.2]) {
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), lightMat);
        hl.position.set(frontX, 0.28, sz);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.09), tailMat);
        tl.position.set(-frontX, 0.3, sz);
        chassis.add(hl, tl);
      }
      rig.add(chassis);

      const wheelXs = isBus ? [-0.82, 0.0, 0.82] : [-0.42, 0.42];
      const wheels = [];
      for (const wx of wheelXs) {
        for (const wz of [-0.31, 0.31]) {
          const w = new THREE.Group();
          w.position.set(wx, 0.14, wz);
          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 18), tireMat);
          tire.rotation.x = Math.PI * 0.5;
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.095, 14), hubMat);
          hub.rotation.x = Math.PI * 0.5;
          w.add(tire, hub);
          rig.add(w);
          wheels.push(w);
        }
      }
      parts.jiggle = chassis;
      parts.wheels = wheels;
      break;
    }

    case 'vending': {
      const metalTex = getSurfaceTextures('brushedMetal');
      const redMat = makePhysicalMat({
        color: '#e5383b',
        metalness: 0.45,
        roughness: 0.25,
        clearcoat: 0.7,
        normalMap: metalTex.normalMap
      });
      const whiteMat = makePhysicalMat({ color: '#f8f9fa', roughness: 0.3 });
      const darkMat = makePhysicalMat({ color: '#212529', roughness: 0.6 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: '#fffdf7',
        emissive: '#e0fbfc',
        emissiveIntensity: 0.55
      });

      const box = new THREE.Mesh(new RoundedBoxGeometry(0.56, 1.0, 0.4, 4, 0.03), redMat);
      box.position.y = 0.5;
      const frontPanel = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.52, 0.03, 2, 0.015), glowMat);
      frontPanel.position.set(0, 0.66, 0.195);
      const slot = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.14, 0.04, 2, 0.01), darkMat);
      slot.position.set(0, 0.16, 0.195);
      rig.add(box, frontPanel, slot);

      const canColors = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 5; c++) {
          const can = new THREE.Mesh(
            new THREE.CylinderGeometry(0.028, 0.028, 0.09, 10),
            makePhysicalMat({ color: canColors[c], metalness: 0.6, roughness: 0.2 })
          );
          can.position.set(-0.16 + c * 0.08, 0.56 + r * 0.18, 0.215);
          rig.add(can);
        }
      }
      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.12, 0.41), whiteMat);
      sideStripe.position.y = 0.34;
      rig.add(sideStripe);
      break;
    }

    case 'elephant': {
      const tex = getSurfaceTextures('roughStone');
      const skinMat = makePhysicalMat({
        color: '#7f8792',
        roughness: 0.85,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2)
      });
      const ivoryMat = makePhysicalMat({ color: '#f8f3e3', roughness: 0.28, clearcoat: 0.4 });

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.56, 12, 18), skinMat);
      body.rotation.z = Math.PI * 0.5;
      body.position.set(-0.08, 0.58, 0);
      rig.add(body);

      for (const [lx, lz] of [[0.22, 0.18], [0.22, -0.18], [-0.36, 0.18], [-0.36, -0.18]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.46, 14), skinMat);
        leg.position.set(lx, 0.23, lz);
        rig.add(leg);
      }

      const head = new THREE.Group();
      head.position.set(0.42, 0.72, 0);
      head.add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 16), skinMat));
      const eyeG = new THREE.Group();
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.19, 0.05, 0.16, 0.032, 0.7);
      head.add(eyeG);

      const ears = new THREE.Group();
      for (const s of [-1, 1]) {
        const earGeo = new THREE.SphereGeometry(0.24, 14, 12);
        earGeo.scale(0.22, 1.15, 0.92);
        const ear = new THREE.Mesh(earGeo, skinMat);
        ear.position.set(-0.06, 0.02, s * 0.27);
        ear.rotation.y = s * -0.35;
        ears.add(ear);

        const tuskCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.14, -0.1, s * 0.12),
          new THREE.Vector3(0.34, -0.16, s * 0.14),
          new THREE.Vector3(0.46, -0.04, s * 0.11)
        ]);
        const tusk = new THREE.Mesh(new THREE.TubeGeometry(tuskCurve, 12, 0.028, 8, false), ivoryMat);
        head.add(tusk);
      }
      head.add(ears);

      const trunkPivot = new THREE.Group();
      trunkPivot.position.set(0.22, -0.02, 0);
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.18, -0.22, 0),
        new THREE.Vector3(0.14, -0.46, 0),
        new THREE.Vector3(0.25, -0.5, 0)
      ]);
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 16, 0.065, 10, false), skinMat);
      trunkPivot.add(trunk);
      head.add(trunkPivot);
      rig.add(head);

      parts.head = head;
      parts.secondary = trunkPivot;
      parts.ears = ears;
      break;
    }

    case 'whale': {
      const tex = getSurfaceTextures('roughStone');
      const skinMat = makePhysicalMat({
        color: '#265985',
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.35, 0.35)
      });
      const bellyMat = makePhysicalMat({
        color: '#cde5f2',
        roughness: 0.22,
        clearcoat: 0.9
      });

      const bodyGeo = new THREE.CapsuleGeometry(0.26, 1.9, 14, 24);
      bodyGeo.rotateZ(Math.PI * 0.5);
      bodyGeo.scale(1, 0.82, 0.92);
      const body = new THREE.Mesh(bodyGeo, skinMat);
      body.position.y = 0.28;

      const bellyGeo = new THREE.CapsuleGeometry(0.21, 1.4, 10, 18);
      bellyGeo.rotateZ(Math.PI * 0.5);
      bellyGeo.scale(1, 0.55, 0.85);
      const belly = new THREE.Mesh(bellyGeo, bellyMat);
      belly.position.set(0.14, 0.19, 0);
      rig.add(body, belly);

      const eyeG = new THREE.Group();
      eyeG.position.set(0.72, 0.28, 0);
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.22, 0, 0, 0.032, 0.75);
      rig.add(eyeG);

      for (const s of [-1, 1]) {
        const finGeo = new THREE.ConeGeometry(0.11, 0.48, 8);
        finGeo.scale(0.3, 1, 1);
        const fin = new THREE.Mesh(finGeo, skinMat);
        fin.position.set(0.28, 0.16, s * 0.34);
        fin.rotation.x = s * 1.18;
        fin.rotation.z = -0.35;
        rig.add(fin);
      }

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-1.12, 0.28, 0);
      const flukeGeo = new THREE.ConeGeometry(0.28, 0.42, 6);
      flukeGeo.scale(1, 1, 0.18);
      flukeGeo.rotateX(Math.PI * 0.5);
      flukeGeo.rotateY(Math.PI * 0.5);
      const flukes = new THREE.Mesh(flukeGeo, skinMat);
      flukes.scale.z = 1.6;
      tailPivot.add(flukes);
      rig.add(tailPivot);

      // Blowhole water spout
      const spout = new THREE.Group();
      spout.position.set(0.68, 0.5, 0);
      const spoutMat = makePhysicalMat({
        color: '#e0fbfc',
        roughness: 0.1,
        transmission: 0.7,
        transparent: true,
        opacity: 0.85
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 14), spoutMat);
      cone.rotation.z = Math.PI;
      cone.position.y = 0.21;
      spout.add(cone);
      rig.add(spout);

      parts.tail = tailPivot;
      parts.secondary = spout;
      break;
    }

    case 'trex': {
      const tex = getSurfaceTextures('roughStone');
      const dinoMat = makePhysicalMat({
        color: '#52794f',
        roughness: 0.74,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1)
      });
      const bellyMat = makePhysicalMat({ color: '#d8e2dc', roughness: 0.78 });
      const toothMat = makePhysicalMat({ color: '#fffdf7', roughness: 0.25 });

      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.52, 10, 16), dinoMat);
      torso.rotation.z = -0.78;
      torso.position.set(0.05, 0.56, 0);
      const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 8, 12), bellyMat);
      belly.rotation.z = -0.78;
      belly.position.set(0.1, 0.5, 0);
      rig.add(torso, belly);

      for (const s of [-1, 1]) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 8, 12), dinoMat);
        thigh.position.set(-0.04, 0.34, s * 0.16);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10), dinoMat);
        shin.position.set(-0.02, 0.14, s * 0.16);
        const foot = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.06, 0.13, 2, 0.02), dinoMat);
        foot.position.set(0.04, 0.03, s * 0.16);
        // Comical tiny T-Rex arms!
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.11, 5, 8), dinoMat);
        arm.position.set(0.3, 0.56, s * 0.15);
        arm.rotation.z = -0.9;
        rig.add(thigh, shin, foot, arm);
      }

      const head = new THREE.Group();
      head.position.set(0.38, 0.84, 0);
      const snout = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.2, 0.22, 4, 0.05), dinoMat);
      snout.position.set(0.08, 0.04, 0);
      const jaw = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.09, 0.19, 3, 0.03), dinoMat);
      jaw.position.set(0.07, -0.09, 0);
      jaw.rotation.z = -0.14;
      head.add(snout, jaw);
      for (let t = 0; t < 4; t++) {
        for (const s of [-1, 1]) {
          const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 5), toothMat);
          tooth.rotation.z = Math.PI;
          tooth.position.set(0.02 + t * 0.06, -0.05, s * 0.08);
          head.add(tooth);
        }
      }
      const eyeG = new THREE.Group();
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.11, 0.08, 0.02, 0.032);
      head.add(eyeG);
      rig.add(head);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-0.2, 0.42, 0);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-0.38, -0.04, 0),
        new THREE.Vector3(-0.76, 0.04, 0)
      ]);
      const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.1, 10, false), dinoMat);
      tailPivot.add(tail);
      rig.add(tailPivot);

      parts.head = head;
      parts.tail = tailPivot;
      break;
    }

    case 'giraffe': {
      const tex = getSurfaceTextures('giraffe');
      const coatMat = makePhysicalMat({
        map: tex.map,
        normalMap: tex.normalMap,
        roughness: 0.72,
        sheen: 0.5
      });
      const hornMat = makePhysicalMat({ color: '#5c3317', roughness: 0.65 });

      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.24, 8, 14), coatMat);
      body.rotation.z = Math.PI * 0.42;
      body.position.set(-0.02, 0.48, 0);
      rig.add(body);

      for (const [lx, lz] of [[0.11, 0.08], [0.11, -0.08], [-0.14, 0.08], [-0.14, -0.08]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.46, 10), coatMat);
        leg.position.set(lx, 0.23, lz);
        rig.add(leg);
      }

      const neckPivot = new THREE.Group();
      neckPivot.position.set(0.11, 0.56, 0);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.085, 0.56, 12), coatMat);
      neck.position.set(0.08, 0.26, 0);
      neck.rotation.z = -0.26;
      neckPivot.add(neck);

      const head = new THREE.Group();
      head.position.set(0.16, 0.55, 0);
      const skull = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.09, 6, 12), coatMat);
      skull.rotation.z = Math.PI * 0.45;
      head.add(skull);
      for (const s of [-1, 1]) {
        const ossi = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.07, 6), hornMat);
        ossi.position.set(-0.02, 0.08, s * 0.03);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), hornMat);
        tip.position.set(-0.02, 0.12, s * 0.03);
        head.add(ossi, tip);
      }
      const eyeG = new THREE.Group();
      eyeG.rotation.y = Math.PI * 0.5;
      addEyes(eyeG, 0.048, 0.02, 0.02, 0.018);
      head.add(eyeG);
      neckPivot.add(head);
      rig.add(neckPivot);

      parts.secondary = neckPivot;
      parts.head = head;
      break;
    }

    case 'house': {
      const stoneTex = getSurfaceTextures('roughStone');
      const wallMat = makePhysicalMat({
        color: '#f6efe2',
        roughness: 0.82,
        normalMap: stoneTex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55)
      });
      const roofMat = makePhysicalMat({
        color: '#c85a32',
        roughness: 0.52,
        clearcoat: 0.2,
        normalMap: stoneTex.normalMap
      });
      const woodMat = makePhysicalMat({ color: '#7f4f24', roughness: 0.65 });
      const winMat = new THREE.MeshStandardMaterial({
        color: '#fff3b0',
        emissive: '#ffd166',
        emissiveIntensity: 0.65,
        roughness: 0.1
      });
      const bushMat = makePhysicalMat({ color: '#40916c', roughness: 0.78 });

      const walls = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.68, 0.96, 3, 0.02), wallMat);
      walls.position.y = 0.34;
      const roofGeo = new THREE.ConeGeometry(0.88, 0.44, 4);
      roofGeo.rotateY(Math.PI * 0.25);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.scale.set(1.06, 1, 0.94);
      roof.position.y = 0.88;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), roofMat);
      chimney.position.set(0.28, 0.96, -0.18);

      const door = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.3, 0.04, 2, 0.01), woodMat);
      door.position.set(0, 0.15, 0.48);
      for (const wx of [-0.3, 0.3]) {
        for (const wy of [0.22, 0.5]) {
          const w = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.16, 0.04, 2, 0.01), winMat);
          w.position.set(wx, wy, 0.48);
          rig.add(w);
        }
      }
      for (const bx of [-0.42, 0.42]) {
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bushMat);
        bush.position.set(bx, 0.09, 0.52);
        rig.add(bush);
      }
      rig.add(walls, roof, chimney, door);
      break;
    }

    case 'airplane': {
      const metalTex = getSurfaceTextures('brushedMetal');
      const whiteMat = makePhysicalMat({
        color: '#f8f9fa',
        metalness: 0.35,
        roughness: 0.16,
        clearcoat: 1.0,
        normalMap: metalTex.normalMap
      });
      const blueMat = makePhysicalMat({
        color: '#1d4ed8',
        metalness: 0.45,
        roughness: 0.2,
        clearcoat: 0.9
      });
      const darkGlass = makePhysicalMat({ color: '#1e293b', roughness: 0.05, clearcoat: 1.0 });

      const planeGroup = new THREE.Group();
      planeGroup.position.y = 0.28;
      const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 1.38, 12, 22), whiteMat);
      fuselage.rotation.z = Math.PI * 0.5;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.133, 1.2, 20), blueMat);
      stripe.rotation.z = Math.PI * 0.5;
      stripe.scale.set(1, 1, 0.25);
      stripe.position.y = -0.02;
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), darkGlass);
      cockpit.position.set(0.74, 0.04, 0);
      planeGroup.add(fuselage, stripe, cockpit);

      const wings = new THREE.Group();
      for (const s of [-1, 1]) {
        const wingGeo = new THREE.BoxGeometry(0.32, 0.028, 0.85);
        const wing = new THREE.Mesh(wingGeo, whiteMat);
        wing.position.set(0.02, -0.02, s * 0.46);
        wing.rotation.y = s * -0.28;
        const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.2, 14), blueMat);
        engine.rotation.z = Math.PI * 0.5;
        engine.position.set(0.08, -0.08, s * 0.34);
        const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.32), whiteMat);
        hStab.position.set(-0.68, 0.03, s * 0.18);
        hStab.rotation.y = s * -0.25;
        wings.add(wing, engine, hStab);
      }
      const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 4), blueMat);
      tailFin.scale.set(1.2, 1, 0.16);
      tailFin.position.set(-0.68, 0.22, 0);
      tailFin.rotation.z = 0.22;
      planeGroup.add(wings, tailFin);

      // Landing gear struts so bottom sits on ground
      const gearMat = makePhysicalMat({ color: '#343a40', roughness: 0.7 });
      for (const gx of [-0.1, 0.52]) {
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), gearMat);
        gear.position.set(gx, 0.08, 0);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), gearMat);
        wheel.rotation.x = Math.PI * 0.5;
        wheel.position.set(gx, 0.035, 0);
        rig.add(gear, wheel);
      }
      rig.add(planeGroup);
      parts.secondary = wings;
      break;
    }

    case 'dome': {
      const quiltTex = getSurfaceTextures('domeQuilt');
      const stoneTex = getSurfaceTextures('roughStone');
      const roofMat = makePhysicalMat({
        color: '#f8f9fc',
        roughness: 0.38,
        transmission: 0.22,
        thickness: 0.5,
        sheen: 0.65,
        sheenColor: new THREE.Color('#ffffff'),
        normalMap: quiltTex.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1)
      });
      const wallMat = makePhysicalMat({
        color: '#9aa5b4',
        roughness: 0.7,
        normalMap: stoneTex.normalMap
      });
      const glassBandMat = makePhysicalMat({
        color: '#4ea8de',
        metalness: 0.3,
        roughness: 0.12,
        clearcoat: 0.9
      });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.22, 36), wallMat);
      base.position.y = 0.11;
      const concourse = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.07, 36), glassBandMat);
      concourse.position.y = 0.15;

      const roofGroup = new THREE.Group();
      roofGroup.position.y = 0.21;
      const membrane = new THREE.Mesh(
        new THREE.SphereGeometry(0.94, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.44),
        roofMat
      );
      membrane.scale.y = 0.36;
      // Iconic slight tilt of Tokyo Dome roof!
      membrane.rotation.z = -0.04;
      roofGroup.add(membrane);

      rig.add(base, concourse, roofGroup);
      parts.jiggle = roofGroup;
      break;
    }

    case 'tower': {
      const metalTex = getSurfaceTextures('brushedMetal');
      const redMat = makePhysicalMat({
        color: '#eb3b24',
        metalness: 0.55,
        roughness: 0.28,
        clearcoat: 0.5,
        normalMap: metalTex.normalMap
      });
      const whiteMat = makePhysicalMat({
        color: '#f8f9fa',
        metalness: 0.45,
        roughness: 0.3,
        normalMap: metalTex.normalMap
      });
      const deckMat = new THREE.MeshStandardMaterial({
        color: '#fff8e7',
        emissive: '#ffd166',
        emissiveIntensity: 0.45,
        roughness: 0.2
      });

      const levels = 7;
      for (let i = 0; i < levels; i++) {
        const t0 = i / levels;
        const t1 = (i + 1) / levels;
        const y0 = t0 * 0.76;
        const y1 = t1 * 0.76;
        // Curved Eiffel/Tokyo Tower taper profile
        const r0 = 0.18 * Math.pow(1 - t0 * 0.82, 1.65) + 0.022;
        const r1 = 0.18 * Math.pow(1 - t1 * 0.82, 1.65) + 0.022;
        const mat = i % 2 === 0 ? redMat : whiteMat;

        // 4 corner legs + horizontal truss frame
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const p0 = new THREE.Vector3(sx * r0, y0, sz * r0);
            const p1 = new THREE.Vector3(sx * r1, y1, sz * r1);
            const diff = new THREE.Vector3().subVectors(p1, p0);
            const leg = new THREE.Mesh(
              new THREE.CylinderGeometry(0.0085, 0.011, diff.length(), 6),
              mat
            );
            leg.position.copy(p0).addScaledVector(diff, 0.5);
            leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
            rig.add(leg);
          }
        }
        const ring = new THREE.Mesh(new THREE.BoxGeometry(r1 * 2.05, 0.012, r1 * 2.05), mat);
        ring.position.y = y1;
        rig.add(ring);
      }

      // Main Deck & Top Deck
      const mainDeck = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.055, 0.19, 2, 0.01), deckMat);
      mainDeck.position.y = 0.34;
      const topDeck = new THREE.Mesh(new RoundedBoxGeometry(0.095, 0.04, 0.095, 2, 0.008), deckMat);
      topDeck.position.y = 0.64;

      // Spire antenna (alternating red & white)
      for (let s = 0; s < 4; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.009 - s * 0.0015, 0.011 - s * 0.0015, 0.06, 8),
          s % 2 === 0 ? whiteMat : redMat
        );
        seg.position.y = 0.79 + s * 0.06;
        rig.add(seg);
      }
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.016, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#ff3b30' })
      );
      beacon.position.y = 1.02;
      rig.add(mainDeck, topDeck, beacon);
      break;
    }

    default: {
      const fallback = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 16, 16),
        makePhysicalMat({ color: item?.primaryColor || '#ffd166' })
      );
      fallback.position.y = 0.5;
      rig.add(fallback);
    }
  }

  // Normalize rig cleanly so min.y = 0, centered on X/Z, and exact height = item.height!
  rig.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const rawHeight = Math.max(0.0001, size.y);
  const scaleFactor = item.height / rawHeight;
  rig.scale.setScalar(scaleFactor);
  rig.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

  enableShadows(outer);
  outer.userData = {
    itemId,
    item,
    rig,
    parts,
    measuredWidth: size.x * scaleFactor,
    measuredHeight: item.height,
    measuredDepth: size.z * scaleFactor
  };
  return outer;
}

// Fast instanced batch builder when count > 65 so hundreds/thousands of stacked items run at 60fps!
const instancedProtoCache = new Map();

function getInstancedPrototype(itemId) {
  if (instancedProtoCache.has(itemId)) return instancedProtoCache.get(itemId);
  const item = ITEM_MAP[itemId];
  let geo;
  let mat;

  if (itemId === 'rice') {
    geo = new THREE.SphereGeometry(0.5, 10, 8);
    geo.scale(item.width, item.height, item.depth);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({ color: '#fcfaf0', roughness: 0.3, sheen: 0.5 });
  } else if (itemId === 'konpeito') {
    geo = new THREE.IcosahedronGeometry(item.height * 0.52, 0);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({ color: '#ffffff', roughness: 0.55, sheen: 0.8 });
  } else if (itemId === 'marble' || itemId === 'bubble' || itemId === 'apple' || itemId === 'soccer' || itemId === 'watermelon') {
    geo = new THREE.SphereGeometry(item.height * 0.5, 14, 12);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({
      color: item.primaryColor,
      roughness: itemId === 'bubble' || itemId === 'marble' ? 0.05 : 0.25,
      transmission: itemId === 'bubble' || itemId === 'marble' ? 0.82 : 0,
      clearcoat: 0.85
    });
  } else if (itemId === 'strawberry') {
    const tex = getSurfaceTextures('strawberry');
    geo = new THREE.ConeGeometry(item.width * 0.52, item.height, 12);
    geo.rotateX(Math.PI);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({ map: tex.map, roughness: 0.24, clearcoat: 0.8 });
  } else if (itemId === 'pudding') {
    geo = new THREE.CylinderGeometry(item.width * 0.38, item.width * 0.5, item.height, 14);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({ color: '#ffd447', roughness: 0.15, clearcoat: 0.95 });
  } else if (itemId === 'water') {
    geo = new THREE.IcosahedronGeometry(item.height * 0.5, 2);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({
      color: '#3ac8ff',
      roughness: 0.04,
      transmission: 0.85,
      ior: 1.333,
      clearcoat: 1.0
    });
  } else if (itemId === 'tower') {
    geo = new THREE.ConeGeometry(item.width * 0.45, item.height, 4);
    geo.translate(0, item.height * 0.5, 0);
    mat = makePhysicalMat({ color: item.primaryColor, metalness: 0.5, roughness: 0.3 });
  } else if (itemId === 'dome') {
    geo = new THREE.SphereGeometry(item.width * 0.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    geo.scale(1, (item.height / (item.width * 0.5)), 1);
    mat = makePhysicalMat({ color: '#f8f9fc', roughness: 0.4 });
  } else {
    geo = new RoundedBoxGeometry(item.width * 0.88, item.height * 0.94, item.depth * 0.88, 2, Math.min(item.width, item.height) * 0.18);
    geo.translate(0, item.height * 0.47, 0);
    mat = makePhysicalMat({
      color: item.primaryColor,
      roughness: 0.45,
      metalness: item.textureTags.includes('金属光沢') ? 0.45 : 0.05,
      clearcoat: item.textureTags.includes('濡れ感') ? 0.85 : 0.15
    });
  }

  const proto = { geo, mat };
  instancedProtoCache.set(itemId, proto);
  return proto;
}

export function createInstancedBatch(itemId, count) {
  const { geo, mat } = getInstancedPrototype(itemId);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  if (itemId === 'konpeito') {
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      color.set(KONPEITO_PALETTE[i % KONPEITO_PALETTE.length]);
      mesh.setColorAt(i, color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return mesh;
}
