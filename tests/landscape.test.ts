import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WATER_LEVEL } from '../shared/constants';
import { collidersFor } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { CLIFFS, CLIFF_RADIUS, OLD_TREE, shoreRocks } from '../shared/world/scenery';
import { trailMask } from '../shared/world/trails';
import { coverage, LEAF_CUT, shrink } from '../client/src/world/foliageAtlas';
import { COVER_SIZE, groundCover } from '../client/src/world/groundCover';
import { ancientTree, blossomTree, broadTree, bush, mapleTree, pineTree, type TreeGeo } from '../client/src/world/treeShapes';

const hf = getHeightfield();
const SEEDS = [5, 22, 39];
const SPECIES = { pineTree, broadTree, blossomTree, mapleTree, bush };
const box = (t: TreeGeo) => {
  const b = new THREE.Box3();
  for (const g of [t.trunk, t.crown]) if (g) b.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute));
  return b;
};
const tris = (t: TreeGeo) => ((t.trunk?.attributes.position.count ?? 0) + (t.crown?.attributes.position.count ?? 0)) / 3;

describe('L4 · Dáng cây', () => {
  it.each(Object.entries(SPECIES))('%s: bản xa nhẹ hơn mà vẫn giữ khung dáng của bản gần', (_, make) => {
    for (const seed of SEEDS) {
      const [near, far] = [make(seed), make(seed, true)];
      expect(tris(far)).toBeLessThan(tris(near) * 0.62);
      const [a, b] = [box(near), box(far)];
      const size = a.getSize(new THREE.Vector3());
      // Đổi hình ở 45 m: nửa mét là khoảng 11 điểm ảnh trên màn hình 1080p.
      const slack = Math.max(0.5, size.y * 0.12);
      for (const k of ['x', 'y', 'z'] as const) {
        expect(Math.abs(a.min[k] - b.min[k]), `${seed} ${k} dưới`).toBeLessThan(slack);
        expect(Math.abs(a.max[k] - b.max[k]), `${seed} ${k} trên`).toBeLessThan(slack);
      }
    }
  });

  it('cùng hạt giống cho cùng một cây, hạt giống khác cho dáng khác', () => {
    for (const make of Object.values(SPECIES)) {
      const at = (s: number) => [...make(s).crown!.attributes.position.array];
      expect(at(22)).toEqual(at(22));
      expect(at(22)).not.toEqual(at(39));
    }
  });

  it('chân mọi cây lớn cắm xuống dưới mặt đất', () => {
    for (const make of [pineTree, broadTree, blossomTree, mapleTree]) for (const s of SEEDS) expect(box(make(s)).min.y).toBeLessThan(0);
  });

  it('rễ và thân cổ thụ không lấn ra đường mòn', () => {
    const p = ancientTree(7, false, 1, OLD_TREE.lean).trunk!.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 1.2) continue;
      const [x, z] = [OLD_TREE.x + p.getX(i) * OLD_TREE.scale, OLD_TREE.z + p.getZ(i) * OLD_TREE.scale];
      expect(trailMask(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.6);
    }
  });
});

describe('L3 · Ảnh lá thu nhỏ', () => {
  it('giữ độ phủ của từng ô nên cây xa không trụi lá', () => {
    const [n, grid] = [128, 2];
    const d = new Uint8Array(n * n * 4);
    // Bốn ô: lá to, lá mảnh, chấm thưa, trống.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [cx, cy, u, v] = [x >> 6, y >> 6, x % 64, y % 64];
      // Viền mềm như ảnh vẽ thật; sọc lệch lưới điểm ảnh để không có hàng loạt giá trị trùng nhau.
      const a = cy === 0 ? (cx === 0 ? 20 - Math.hypot(u - 32, v - 32) : Math.sin(u * 0.93 + v * 0.17 + Math.sin(v * 0.11) * 2) * 2 - 0.9) : cx === 0 ? Math.sin(u * 0.61 + 1) * Math.sin(v * 0.47) * 3 - 1.7 : -1;
      d.set([90, 140, 60, Math.max(0, Math.min(1, a + 0.5)) * 255], (y * n + x) * 4);
    }
    const cover = coverage(d, n, grid);
    let [img, size]: [Uint8Array, number] = [d, n];
    while (size > 16) {
      img = shrink(img, size, grid, cover);
      size /= 2;
      const now = coverage(img, size, grid, LEAF_CUT);
      now.forEach((c, i) => expect(Math.abs(c - cover[i]), `ô ${i} ở ${size}`).toBeLessThan(0.12));
      expect(now[3]).toBe(0);
    }
  });
});

describe('L5–L7 · Nền, vách và bờ nước', () => {
  it('bản đồ nền: giữa đường có mép đường, dưới cổ thụ có bóng, chân vách có đá', () => {
    const d = groundCover(hf);
    const at = (x: number, z: number, ch: number) => d[(Math.floor(((z + hf.size / 2) / hf.size) * COVER_SIZE) * COVER_SIZE + Math.floor(((x + hf.size / 2) / hf.size) * COVER_SIZE)) * 4 + ch];
    expect(at(-70, 4, 1)).toBeGreaterThan(200);
    expect(at(OLD_TREE.x, OLD_TREE.z, 0)).toBeGreaterThan(200);
    for (const c of CLIFFS) expect(at(c.x, c.z, 2)).toBeGreaterThan(200);
  });

  it('vách đá và cổ thụ có va chạm, không chặn đường mòn', () => {
    const tags = collidersFor(hf).map((c) => c.tag);
    expect(tags.filter((t) => t === 'vách đá')).toHaveLength(CLIFFS.length);
    expect(tags).toContain('cổ thụ');
    for (const c of CLIFFS) for (let a = 0; a < 12; a++) {
      const r = CLIFF_RADIUS * c.scale;
      expect(trailMask(c.x + Math.cos(a / 12 * Math.PI * 2) * r, c.z + Math.sin(a / 12 * Math.PI * 2) * r)).toBeLessThan(0.7);
    }
  });

  it('đá ven hồ nằm sát mực nước và thấp hơn mức cần va chạm', () => {
    const rocks = shoreRocks(hf);
    expect(rocks.length).toBeGreaterThan(40);
    for (const r of rocks) {
      expect(Math.abs(hf.heightAt(r.x, r.z) - WATER_LEVEL)).toBeLessThan(0.6);
      expect(r.scale).toBeLessThan(1.2);
    }
  });
});
