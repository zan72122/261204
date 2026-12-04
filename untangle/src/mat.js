import * as THREE from 'three';
// Material factory (ported from the mockup renderer, "real" style only).
// Physical materials (clearcoat) only where they matter for the look: cables, plugs, outlets.
// Everything else is MeshStandardMaterial so the iPad GPU keeps up.
export const Q = { physical: true };
export function mat(color, o = {}) {
  const c = new THREE.Color(color);
  const em = o.emissive !== undefined ? new THREE.Color(o.emissive) : new THREE.Color(0x000000);
  if (o.basic) return new THREE.MeshBasicMaterial({ color: c, transparent: !!o.transparent, opacity: o.opacity ?? 1, side: o.side ?? THREE.FrontSide, toneMapped: o.toneMapped ?? true, map: o.map || null, depthWrite: o.depthWrite ?? true, blending: o.blending ?? THREE.NormalBlending });
  const common = {
    color: c, emissive: em, emissiveIntensity: o.ei ?? 1, transparent: !!o.transparent, opacity: o.opacity ?? 1,
    side: o.side ?? THREE.FrontSide, depthWrite: o.depthWrite ?? true, map: o.map || null,
    roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, bumpMap: o.bumpMap || null, bumpScale: o.bumpScale ?? 1,
    roughnessMap: o.roughMap || null, envMapIntensity: o.env ?? 1, emissiveMap: o.emissiveMap || null,
  };
  if (Q.physical && (o.phys || o.transmission)) {
    const m = new THREE.MeshPhysicalMaterial({ ...common, clearcoat: o.clear ?? 0, clearcoatRoughness: o.clearRough ?? 0.3 });
    if (o.transmission) { m.transmission = o.transmission; m.thickness = o.thickness ?? 0.05; m.ior = 1.4; }
    return m;
  }
  // clearcoat look approximated by a slightly lower roughness
  if (o.clear) common.roughness = Math.max(0.12, common.roughness - o.clear * 0.12);
  return new THREE.MeshStandardMaterial(common);
}
