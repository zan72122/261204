import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Merge the static meshes of a group by material to cut draw calls (the iPad GPU likes fewer, bigger draws).
export function mergeStatic(root, { keep = () => false } = {}) {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map(); const remove = [];
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || keep(o) || o.userData.dynamic) return;
    if (Array.isArray(o.material)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid + '|' + o.castShadow + '|' + o.receiveShadow + '|' + o.renderOrder;
    if (!buckets.has(key)) buckets.set(key, { m: o.material, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, gs: [] });
    buckets.get(key).gs.push(g); remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const b of buckets.values()) { const g = mergeGeometries(b.gs, false); if (!g) continue; const m = new THREE.Mesh(g, b.m); m.castShadow = b.cast; m.receiveShadow = b.recv; m.renderOrder = b.ro; root.add(m); }
  return root;
}
