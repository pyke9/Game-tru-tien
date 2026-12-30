import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROCK_KING } from '../shared/data/rockKing';
import { SERPENT_KING } from '../shared/data/serpentKing';
import { loadGlb } from './helpers/glb';

// Q4: tắt tên và màu, chỉ còn bóng dáng thì người chơi vẫn phải phân biệt được các đòn của một boss lúc nó lấy đà.
const N = 40;
/** Góc nhìn của người chơi quanh boss và độ cao camera khi đánh. */
const YAWS = [0, 0.8, 1.6, 2.4, 3.14], PITCH = 0.35;

/** Bóng dáng của lưới đã theo xương, quy về ô vuông N×N có cỡ cố định so với thân. */
async function silhouettes(id: string, at: readonly (readonly [string, number])[]): Promise<Uint8Array[][]> {
  const { scene, animations } = await loadGlb(id);
  const mixer = new THREE.AnimationMixer(scene), meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => void (o instanceof THREE.SkinnedMesh && /_LOD1/.test(o.name + o.parent!.name) && meshes.push(o)));
  if (!meshes.length) scene.traverse((o) => void (o instanceof THREE.SkinnedMesh && meshes.push(o)));
  const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3()).length() * 1.3;
  return at.map(([clip, u]) => {
    mixer.stopAllAction();
    const c = animations.find((a) => a.name === clip)!;
    expect(c, clip).toBeTruthy();
    mixer.clipAction(c).play();
    mixer.setTime(c.duration * u);
    scene.updateMatrixWorld(true);
    const tris = meshes.map((m) => {
      m.skeleton.update();
      const p = m.geometry.attributes.position, v = new Float32Array(p.count * 3), q = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) m.getVertexPosition(i, q).applyMatrix4(m.matrixWorld).toArray(v, i * 3);
      return { v, idx: m.geometry.index!.array };
    });
    return YAWS.map((y) => {
      const grid = new Uint8Array(N * N), [sy, cy, sp, cp] = [Math.sin(y), Math.cos(y), Math.sin(PITCH), Math.cos(PITCH)];
      for (const { v, idx } of tris) {
        const flat = (i: number): [number, number] => {
          const [x, h, z] = [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]], far = x * sy + z * cy;
          return [((x * cy - z * sy) / size + 0.5) * N, ((h * cp - far * sp) / size + 0.35) * N];
        };
        for (let t = 0; t < idx.length; t += 3) {
          const [a, b, c2] = [flat(idx[t]), flat(idx[t + 1]), flat(idx[t + 2])];
          const steps = Math.max(1, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(a[0] - c2[0], a[1] - c2[1])) * 1.5));
          for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
            const [f, g] = [i / steps, j / steps];
            const px = Math.floor(a[0] + (b[0] - a[0]) * f + (c2[0] - a[0]) * g), py = Math.floor(a[1] + (b[1] - a[1]) * f + (c2[1] - a[1]) * g);
            if (px >= 0 && py >= 0 && px < N && py < N) grid[py * N + px] = 1;
          }
        }
      }
      return grid;
    });
  });
}

const overlap = (a: Uint8Array, b: Uint8Array) => {
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; any += a[i] | b[i]; }
  return both / any;
};

describe.each([ROCK_KING, SERPENT_KING])('Bóng dáng lấy đà của $id', (king) => {
  it('mỗi đòn một dáng, nhìn từ hướng nào cũng khác nhau từ giữa lúc báo đòn', async () => {
    // Đòn không có clip riêng dùng cả clip Charge; clip riêng nện xuống ở giữa clip.
    const poses = [...new Set([king.shift, ...king.moves.flat()].map((m) => m.pose ?? 'Charge'))];
    const at = poses.flatMap((p) => [0.5, 0.9].map((w) => [p, p === 'Charge' ? w : w / 2] as const));
    const shapes = await silhouettes(king.id, at);
    const seen: string[] = [], same: string[] = [];
    for (let i = 0; i < poses.length; i++) for (let j = i + 1; j < poses.length; j++) for (const w of [0, 1]) {
      const each = YAWS.map((_, y) => overlap(shapes[i * 2 + w][y], shapes[j * 2 + w][y]));
      const mean = each.reduce((s, v) => s + v, 0) / each.length;
      seen.push(`${poses[i]}/${poses[j]} ${w ? 90 : 50}%: ${mean.toFixed(2)} (cao nhất ${Math.max(...each).toFixed(2)})`);
      if (mean > 0.7) same.push(seen.at(-1)!);
    }
    if (process.env.SHOW) console.log(king.id + '\n' + seen.join('\n'));
    expect(same).toEqual([]);
  }, 30_000);
});
