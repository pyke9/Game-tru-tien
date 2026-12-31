import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSlither } from '../client/src/world/slither';
import { WATER_LEVEL } from '../shared/constants';
import { SPAWN_ZONES } from '../shared/data/monsters';
import { resolveCollisions } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { nearestTrailPoint } from '../shared/world/trails';
import { SLITHER, slitherBare, slitherPoint } from '../shared/world/serpentDen';

// T6: lần theo dấu trườn từ đường mòn tới Khe Lôi Xà mà không cần mũi tên chỉ đường.
const hf = getHeightfield(), den = SPAWN_ZONES.find((z) => z.id === 'khe_loi_xa')!;
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('Dấu trườn tới Khe Lôi Xà', () => {
  it('đứng trên đường mòn thấy dấu đầu; cứ tới dấu gần nhất phía trước là vào bãi rắn', () => {
    const first = SLITHER[0], path = nearestTrailPoint(first.x, first.z);
    expect(path.d).toBeLessThan(6);
    const at = { x: path.x, z: path.z }, left = [...SLITHER], order: number[] = [];
    while (left.length) {
      left.sort((a, b) => far(a, at) - far(b, at));
      const m = left.shift()!;
      // Cách nhau vừa tầm nhìn trên cỏ; càng gần ổ càng dày.
      expect(far(m, at)).toBeLessThan(13);
      order.push(SLITHER.indexOf(m));
      at.x = m.x;
      at.z = m.z;
    }
    expect(order).toEqual(SLITHER.map((_, i) => i));
    expect(far(at, den)).toBeLessThan(den.radius + 8);
    expect(far(SLITHER.at(-1)!, SLITHER.at(-2)!)).toBeLessThan(far(SLITHER[1], SLITHER[0]) * 0.8);
  });

  it('nằm trên đất khô, đi bộ được, không cắt qua bãi quái khác, cỏ rạp đúng dưới vệt', () => {
    for (const m of SLITHER) for (let i = 0; i <= 10; i++) {
      const p = slitherPoint(m, i / 10), y = hf.heightAt(p.x, p.z);
      expect(y).toBeGreaterThan(WATER_LEVEL + 1);
      expect(resolveCollisions(hf, p.x, p.z, y)).toEqual({ x: p.x, z: p.z });
      for (const z of SPAWN_ZONES) if (z !== den) expect(far(p, z), z.id).toBeGreaterThan(z.radius);
      expect(slitherBare(p.x, p.z)).toBeGreaterThan(0.6);
    }
    expect(slitherBare(-196, 60)).toBe(0);
  });

  it('không giống vệt báo đòn: màu đất trầm, vảy xanh, không tự sáng, bám sát đất', () => {
    const g = buildSlither(hf), of = (n: string) => g.getObjectByName(n) as THREE.Mesh;
    const track = of('slither-track'), pos = track.geometry.attributes.position, col = track.geometry.attributes.color;
    const hsl = { h: 0, s: 0, l: 0 }, c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 7) {
      const up = pos.getY(i) - hf.heightAt(pos.getX(i), pos.getZ(i));
      expect(up).toBeGreaterThan(0);
      expect(up).toBeLessThan(0.16);
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).getHSL(hsl, THREE.SRGBColorSpace);
      // Vệt báo đòn đỏ cam rực: sắc độ dưới 0,07 và độ bão hòa trên 0,8.
      expect(hsl.s).toBeLessThan(0.45);
      expect(hsl.h).toBeGreaterThan(0.07);
    }
    const scales = of('slither-scales') as THREE.InstancedMesh;
    for (let i = 0; i < scales.count; i++) {
      scales.getColorAt(i, c);
      c.getHSL(hsl, THREE.SRGBColorSpace);
      expect(hsl.h).toBeGreaterThan(0.44);
      expect(hsl.h).toBeLessThan(0.56);
    }
    for (const o of [track, scales, of('slither-skin')]) {
      const m = o.material as THREE.MeshStandardMaterial;
      expect(m.emissive.getHex()).toBe(0);
      expect(m.blending).toBe(THREE.NormalBlending);
    }
  });
});
