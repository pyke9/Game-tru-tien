import type { MeshStandardMaterial } from 'three';

// Keep the authored finish for fittings and restore it on every gear swap.
export function bladeFinish(m: MeshStandardMaterial, wood: boolean, rough: number, metal: number) {
  const edge = m.name === 'Edge';
  const blade = edge || m.name === 'Blade' || m.name === 'Fuller';
  m.roughness = blade && wood ? 0.85 : edge ? Math.max(0.22, rough) : rough;
  // Leave a diffuse component on steel in scenes without an environment map.
  m.metalness = blade ? (wood ? 0 : Math.min(metal, edge ? 0.58 : 0.74)) : metal;
}

export const jadeFinish = {
  color: 0x5fcf9a, roughness: 0.28, metalness: 0,
  clearcoat: 0.76, clearcoatRoughness: 0.14,
};
