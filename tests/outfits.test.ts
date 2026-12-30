import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { OUTFIT_SLOTS, PLAIN, outfitOf, wholeOutfit, type OutfitPick, type OutfitSet } from '../client/src/entities/humanOutfit';
import { VISUALS } from '../shared/data/visuals';
import { realPerson } from './helpers/person';

// K7: hai bộ trang phục tách phần, đổi từng phần trên hai nhân vật K5, đo trên file GLB thật.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const HEROES = ['nam_lang_tieu', 'nu_lang_tieu'] as const;
const still = { speed: 0, flying: false, grounded: true, vy: 0 };
const gear = (tier: number | null) => ({ w: tier ? `w_lang_tieu_t${tier}` : null, h: null, b: tier ? `b_t${tier}` : null, f: null, ring: 0, e: 0, dao: null }) as never;
type Inside = { meshes: { full: THREE.SkinnedMesh[] }; handSword: THREE.Object3D; hipSword: THREE.Object3D; mats: { m: THREE.MeshStandardMaterial }[]; dyes: Map<string, { base: THREE.Color; amount: { value: number } }>; joined: THREE.Object3D[] };
const inside = (c: GltfCharacter) => c as unknown as Inside;
const shown = (c: GltfCharacter) => inside(c).meshes.full.filter((m) => m.visible).map((m) => m.name).sort();
const swordsOf = (o: THREE.Object3D) => { const out: string[] = []; o.traverseVisible((x) => void (/^(Sword|Scabbard|Van_kiem|Nhac_kiem|Van_vo|Nhac_vo)$/.test(x.name) && out.push(x.name))); return out; };

describe('Trang phục tách phần', () => {
  it('đổi từng phần 120 lần: đủ mảnh, không mất tóc, kiếm đúng chỗ, vật liệu không phình', async () => {
    for (const id of HEROES) {
      const c = await realPerson(id), s = inside(c);
      c.update(1 / 60, still, 0);
      const hair = shown(c).filter((n) => /^(Hair|Crown|Head|Eyes|Hands|Shoes)/.test(n));
      const [mats, hand, hip] = [s.mats.length, s.handSword.position.clone(), s.hipSword.position.clone()];
      const first = shown(c);
      let seed = 7;
      const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
      const pick: Record<string, OutfitSet | null> = { ...PLAIN };
      for (let i = 0; i < 120; i++) {
        pick[OUTFIT_SLOTS[rnd(5)]] = ([null, 'Van', 'Nhac'] as const)[rnd(3)];
        c.wearOutfit({ ...pick } as unknown as OutfitPick);
        expect(c.root.getObjectByName('Mantle_' + id)?.visible).toBe(pick.vai === null);
        c.update(1 / 60, still, i / 60);
        const now = shown(c);
        for (const slot of ['ao', 'vai', 'dai', 'ta'] as const) {
          const on = new Set(now.filter((n) => new RegExp(`^(Van|Nhac)_${slot}(_|$)`).test(n)).map((n) => n.split('_')[0]));
          expect([...on], `${id} ${slot}`).toEqual(pick[slot] ? [pick[slot]] : []);
        }
        expect(now.some((n) => /^(Robe|Van_ao|Nhac_ao)$/.test(n)), 'luôn có áo').toBe(true);
        expect(now.filter((n) => /^(Hair|Crown|Head|Eyes|Hands|Shoes)/.test(n))).toEqual(hair);
        expect(swordsOf(s.hipSword)).toEqual([pick.kiem ? `${pick.kiem}_kiem` : 'Sword']);
        expect(swordsOf(s.hipSword.parent!)).toContain(pick.kiem ? `${pick.kiem}_vo` : 'Scabbard');
      }
      expect(s.mats.length).toBe(mats);
      expect(s.handSword.position.distanceTo(hand)).toBe(0);
      expect(s.hipSword.position.distanceTo(hip)).toBe(0);
      c.wearOutfit(null);
      expect(shown(c)).toEqual(first);
    }
  }, 30_000);

  it('mặc theo bậc áo; bậc thấp và phái khác giữ đồ gốc; màu theo món', async () => {
    const sets = [1, 2, 3, 4, 5, 6, 7].map((t) => outfitOf(gear(t), 'lang_tieu').set);
    expect(sets).toEqual([null, null, null, 'Van', 'Nhac', 'Nhac', 'Van']);
    const c = await realPerson('nu_lang_tieu');
    c.setGear(gear(6));
    expect(shown(c)).toContain('Nhac_vai');
    expect(shown(c)).not.toContain('Armor_Shoulder');
    const want = VISUALS.find((v) => v.id === 'b_t6')!.palette[0];
    expect(inside(c).dyes.get('Nhac_ao')!.base.getHex()).toBe(want);
    c.setGear(gear(2));
    expect(shown(c).some((n) => /^(Van|Nhac)_/.test(n))).toBe(false);
    const other = await realPerson('nam_bich_thuy');
    other.setGear({ ...(gear(6) as object), w: null } as never);
    expect(shown(other).some((n) => /^(Van|Nhac)_/.test(n))).toBe(false);
    expect(shown(other)).toContain('Armor_Shoulder');
  });

  const POSES = { đứng: {}, chạy: { speed: 5.5 }, 'đánh': { combat: true }, 'cưỡi thú': { seated: 1, seatHeight: 1 } } as const;
  it.each(['Van', 'Nhac'] as const)('bộ %s không lút vào áo khi đứng, chạy, đánh, cưỡi thú', async (set) => {
    for (const id of HEROES) for (const [pose, a] of Object.entries(POSES)) {
      const c = await realPerson(id);
      c.wearOutfit(wholeOutfit(set));
      let t = 0;
      for (let i = 0; i < 50; i++) c.update(1 / 60, { ...still, ...a }, (t += 1 / 60));
      if (pose === 'đánh') { c.playAttack(1); for (let i = 0; i < 16; i++) c.update(1 / 60, { ...still, ...a }, (t += 1 / 60)); }
      c.root.updateMatrixWorld(true);
      const posed = (name: string) => {
        const m = inside(c).meshes.full.find((x) => x.name === name)!, n = m.geometry.attributes.position.count, out: THREE.Vector3[] = [];
        for (let i = 0; i < n; i++) out.push(m.localToWorld(m.getVertexPosition(i, new THREE.Vector3())));
        // Bỏ ống tay: tay áo buông trước đai là đúng, không phải lút.
        const [si, sw] = [m.geometry.attributes.skinIndex, m.geometry.attributes.skinWeight];
        const arm = out.map((_, i) => /Arm|Hand/.test(m.skeleton.bones[[0, 1, 2, 3].map((k) => [sw.getComponent(i, k), si.getComponent(i, k)]).sort((x, y) => y[0] - x[0])[0][1]].name));
        return { p: out, arm, idx: m.geometry.index!.array };
      };
      for (const [outer, inner] of [['ta', 'ao_vat'], ['dai', 'ao'], ['vai', 'ao']]) {
        const o = posed(`${set}_${outer}`), i = posed(`${set}_${inner}`), core = c.root.getObjectByName(outer === 'vai' ? 'Spine2' : 'Hips')!.getWorldPosition(new THREE.Vector3());
        // Đứng ở mặt ngoài của mảnh, nhìn ra theo pháp tuyến: gặp lớp áo trong vòng 5 cm nghĩa là áo trồi ra che mảnh.
        const ray = new THREE.Ray(), hit = new THREE.Vector3();
        let bad = 0, all = 0;
        for (let k = 0; k < o.idx.length; k += 3 * 7) {
          const [x, y, z] = [o.p[o.idx[k]], o.p[o.idx[k + 1]], o.p[o.idx[k + 2]]], mid = x.clone().add(y).add(z).divideScalar(3), n = y.clone().sub(x).cross(z.clone().sub(x)).normalize();
          if (n.dot(mid.clone().sub(core).normalize()) < 0.3) continue;
          all++;
          ray.set(mid, n);
          for (let q = 0; q < i.idx.length; q += 3) {
            const v = i.p[i.idx[q]];
            if (outer === 'dai' && i.arm[i.idx[q]]) continue;
            if (v.distanceToSquared(mid) > 0.0225) continue;
            if (ray.intersectTriangle(v, i.p[i.idx[q + 1]], i.p[i.idx[q + 2]], false, hit) && hit.distanceTo(mid) < 0.05) { bad++; break; }
          }
        }
        expect(bad / all, `${id} ${pose}: ${outer} lút vào áo`).toBeLessThan(pose === 'cưỡi thú' ? 0.09 : 0.04);
      }
    }
  }, 60_000);
});
