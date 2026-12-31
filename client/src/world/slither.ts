import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import type { Heightfield } from '../../../shared/terrain';
import { SLITHER, slitherPoint, type SlitherMark } from '../../../shared/world/serpentDen';
import { limb, mergeColored } from './shared';

/** Dấu trườn, vảy rụng và xác lột dẫn tới Khe Lôi Xà. Màu đất và màu vảy, không viền, không sáng, để khác hẳn vệt báo đòn. */

const WIDTH = 0.82;
/** Mặt cắt: lòng rãnh sẫm, hai bờ đất đùn lên sáng hơn, mép ngoài tan vào cỏ. [vị trí ngang, độ cao, màu, độ đục] */
const PROFILE: readonly (readonly [number, number, number, number])[] = [
  [-1, 0.03, 0x6c6748, 0], [-0.76, 0.09, 0x8b8163, 0.55], [-0.54, 0.08, 0x776a4c, 0.9], [-0.28, 0.035, 0x584b35, 0.95], [0, 0.03, 0x4c402e, 0.95],
  [0.28, 0.035, 0x584b35, 0.95], [0.54, 0.08, 0x776a4c, 0.9], [0.76, 0.09, 0x8b8163, 0.55], [1, 0.03, 0x6c6748, 0],
];

function groove(hf: Heightfield, m: SlitherMark, pos: number[], col: number[], idx: number[], rand: () => number): void {
  const N = 132, w = PROFILE.length, base = pos.length / 3, c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = slitherPoint(m, t), a = slitherPoint(m, Math.max(0, t - 0.01)), b = slitherPoint(m, Math.min(1, t + 0.01));
    const d = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / d, nz = -(b.x - a.x) / d;
    const end = Math.min(1, Math.min(t, 1 - t) / 0.14), rough = 0.86 + rand() * 0.28;
    // Vảy bụng cày thành nếp ngang đều nhau trong lòng rãnh.
    const rib = i % 4 < 2 ? 1 : 0;
    PROFILE.forEach(([u, h, hex, alpha], k) => {
      const s = u * WIDTH * 0.5 * (0.6 + 0.4 * end) * (Math.abs(u) > 0.7 ? rough : 1), x = p.x + nx * s, z = p.z + nz * s;
      pos.push(x, hf.heightAt(x, z) + 0.02 + h * end * (Math.abs(u) > 0.4 ? rough : 1) + (Math.abs(u) < 0.4 ? rib * 0.022 * end : 0), z);
      c.set(hex).multiplyScalar((0.88 + rand() * 0.24) * (Math.abs(u) < 0.4 ? 0.8 + rib * 0.42 : 1));
      col.push(c.r, c.g, c.b, alpha * end);
      if (i && k) {
        const q = base + i * w + k;
        idx.push(q - w - 1, q - 1, q, q - w - 1, q, q - w);
      }
    });
  }
}

/** Một vảy: phiến khiên cong, gốc tròn, ngọn nhọn, có gờ giữa. Dài 1. */
function scaleShape(): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], [R, C] = [6, 4];
  for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) {
    const t = r / R, u = c / C - 0.5, wide = 0.74 * Math.sin(Math.PI * (0.14 + 0.86 * t)) ** 0.65;
    pos.push(u * wide, 0.16 * Math.sin(Math.PI * t) + 0.09 * (1 - Math.abs(u) * 2) - 0.1 * (u * 2) ** 2, t - 0.5);
    if (r && c) {
      const q = r * (C + 1) + c;
      idx.push(q - C - 2, q - 1, q, q - C - 2, q, q - C - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildSlither(hf: Heightfield): THREE.Group {
  const rand = mulberry32(6606), out = new THREE.Group(), pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const m of SLITHER) groove(hf, m, pos, col, idx, rand);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const track = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  track.name = 'slither-track';

  const each = 8, scales = new THREE.InstancedMesh(scaleShape(), new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.25, side: THREE.DoubleSide }), SLITHER.length * each);
  const at = new THREE.Object3D(), tint = new THREE.Color();
  SLITHER.forEach((m, i) => {
    for (let k = 0; k < each; k++) {
      const p = slitherPoint(m, 0.1 + 0.8 * rand()), a = rand() * Math.PI * 2, off = 0.35 + rand() * 0.75, s = k < 2 ? 0.3 + rand() * 0.08 : 0.15 + rand() * 0.1;
      const x = p.x + Math.sin(a) * off, z = p.z + Math.cos(a) * off;
      at.position.set(x, hf.heightAt(x, z) + s * 0.16, z);
      at.rotation.set((rand() - 0.3) * 0.9, rand() * 6.28, (rand() - 0.5) * 0.9);
      at.scale.setScalar(s);
      at.updateMatrix();
      scales.setMatrixAt(i * each + k, at.matrix);
      scales.setColorAt(i * each + k, tint.set([0x1f8a8c, 0x2fa9a4, 0x17636e][k % 3]).offsetHSL(0, 0, (rand() - 0.5) * 0.08));
    }
  });
  scales.name = 'slither-scales';

  const skins = SLITHER.filter((m) => m.skin).map((m, i) => {
    const pts = Array.from({ length: 9 }, (_, k) => {
      const t = k / 8, along = (t - 0.5) * 2.9, side = 1.25 + 0.3 * Math.sin(t * 7 + i);
      const x = m.x + Math.sin(m.yaw) * along + Math.cos(m.yaw) * side, z = m.z + Math.cos(m.yaw) * along - Math.sin(m.yaw) * side;
      return new THREE.Vector3(x, hf.heightAt(x, z) + 0.1, z);
    });
    return { geo: limb(pts, 0.17, 10, 46, 0.2), color: 0xc9cdb0, jitter: 0.35, seed: i + 1 };
  });
  const skin = new THREE.Mesh(mergeColored(skins), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, transparent: true, opacity: 0.86, flatShading: true, side: THREE.DoubleSide }));
  skin.name = 'slither-skin';
  scales.castShadow = skin.castShadow = true;
  for (const o of [track, scales, skin]) o.receiveShadow = true;
  out.add(track, scales, skin);
  return out;
}
