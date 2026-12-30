import * as THREE from 'three';
import type { Heightfield } from '../../../shared/terrain';
import type { RockSpot } from '../../../shared/world/rockLayout';
import { ROCK_KINDS } from '../../../shared/world/rockLayout';
import { LodInstances } from './lodInstances';
import { displace, mergeColored } from './shared';

/**
 * Đá trang trí: sáu kiểu dựng bằng code (lưới gộp, đỉnh biến dạng bằng `displace`), vẽ bằng
 * `InstancedMesh` theo từng kiểu — tất định và ít draw call.
 */

interface RockKindDef {
  base: number;
  ridge: number;
  flat: number;
  jitter: number;
  noise: number;
  seed: number;
}

const KIND_DEFS: readonly RockKindDef[] = [
  { base: 0x8a857a, ridge: 0xa39d90, flat: 0.85, jitter: 0.22, noise: 0.34, seed: 1 },
  { base: 0x747a80, ridge: 0x939aa2, flat: 1.15, jitter: 0.18, noise: 0.42, seed: 2 },
  { base: 0x8f8878, ridge: 0xb0a791, flat: 0.75, jitter: 0.28, noise: 0.3, seed: 3 },
  { base: 0x6f7264, ridge: 0x8a8f7f, flat: 0.95, jitter: 0.24, noise: 0.38, seed: 4 },
  { base: 0x9a9488, ridge: 0xbab3a2, flat: 1.35, jitter: 0.2, noise: 0.28, seed: 5 },
  { base: 0x676d68, ridge: 0x868d88, flat: 0.65, jitter: 0.3, noise: 0.46, seed: 6 },
];

function rockGeometry(kind: number, low = false): THREE.BufferGeometry {
  const def = KIND_DEFS[kind % KIND_DEFS.length];
  const detail = (kind % 2 === 0 ? 1 : 2) - (low ? 1 : 0);
  const parts: { geo: THREE.BufferGeometry; color: THREE.ColorRepresentation; jitter?: number; seed?: number }[] = [];

  // Thân đá: cầu ico méo, chân chôn xuống đất, đỉnh vát.
  const body = new THREE.IcosahedronGeometry(1, detail);
  const P = body.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i);
    let y = P.getY(i);
    let z = P.getZ(i);
    y = y < 0 ? y * 0.35 : y * (0.9 + 0.25 * ((x + 1) * 0.5));
    x *= def.flat * (0.78 + 0.24 * Math.sin(kind * 1.7 + z * 1.4));
    z *= 0.92;
    P.setXYZ(i, x, y, z);
  }
  displace(body, def.noise, def.seed, 1.9);
  body.translate(0, 0.42, 0);
  parts.push({ geo: body, color: def.base, jitter: def.jitter, seed: def.seed });

  // Mặt vát sáng hơn ở phía trên.
  const cap = new THREE.IcosahedronGeometry(0.62, detail);
  const C = cap.attributes.position;
  for (let i = 0; i < C.count; i++) {
    C.setXYZ(i, C.getX(i) * def.flat * 0.9, C.getY(i) * 0.42 + 0.72, C.getZ(i) * 0.86);
  }
  displace(cap, def.noise * 0.7, def.seed + 17, 2.3);
  parts.push({ geo: cap, color: def.ridge, jitter: def.jitter * 0.7, seed: def.seed + 4 });

  // Một mảnh đá vụn bên cạnh cho dáng không đối xứng.
  if (kind % 2 === 0) {
    const chip = new THREE.IcosahedronGeometry(0.38, detail);
    chip.translate(0.78, 0.16, -0.42);
    displace(chip, 0.25, def.seed + 31, 2.0);
    parts.push({ geo: chip, color: def.base, jitter: def.jitter, seed: def.seed + 9 });
  }

  const geo = mergeColored(parts);
  geo.computeVertexNormals();
  return geo;
}

/** Đá vẽ ở mọi khoảng cách, xa thì bớt mặt. */
const ROCK_RANGE = { far: 55, radius: 4000, shadow: 60 } as const;

export function createRocks(hf: Heightfield, spots: readonly RockSpot[], shadowMinHeight: number): { group: THREE.Group; update(cam: THREE.Vector3, player: THREE.Vector3): void } {
  const lods: LodInstances[] = [];
  const last = new THREE.Vector3(Infinity, 0, 0);
  const group = new THREE.Group();
  group.name = 'decorative-rocks';
  const byKind: RockSpot[][] = Array.from({ length: ROCK_KINDS }, () => []);
  for (const s of spots) byKind[s.kind % ROCK_KINDS].push(s);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 });
  const dummy = new THREE.Object3D();
  for (let k = 0; k < ROCK_KINDS; k++) {
    const list = byKind[k];
    if (list.length === 0) continue;
    const geo = rockGeometry(k);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = `rocks-${k}`;
    inst.receiveShadow = true;
    inst.castShadow = false;
    // Đá lớn mới đổ bóng: tách thành hai lưới để bật/tắt theo chất lượng mà không phải dựng lại.
    let hasTall = false;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const y = hf.heightAt(s.x, s.z) - 0.12 * s.scale;
      dummy.position.set(s.x, y, s.z);
      dummy.rotation.set(0, s.rot, 0);
      dummy.scale.set(s.scale, s.scale * (0.82 + (i % 5) * 0.06), s.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (s.height > shadowMinHeight) hasTall = true;
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    const far = new THREE.InstancedMesh(rockGeometry(k, true), mat, list.length);
    far.name = `${inst.name}-xa`;
    far.receiveShadow = true;
    inst.userData.tallRock = far.userData.tallRock = hasTall;
    const lod = new LodInstances(inst, far);
    lods.push(lod);
    group.add(...lod.meshes);
  }
  return {
    group,
    update(cam, player) {
      if ((cam.x - last.x) ** 2 + (cam.z - last.z) ** 2 < 64) return;
      last.copy(cam);
      for (const l of lods) l.update(cam, player, ROCK_RANGE);
    },
  };
}
