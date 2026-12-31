import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { glowQuality, setGlowQuality } from '../client/src/entities/enhanceGlow';
import { GLOW_BLOOM_THRESHOLD, QUALITY_RIM, qualityRim } from '../shared/glow';
import { RARITY_COLORS, getItem, rarityOfTier, type Rarity } from '../shared/data/items';
import { visOf } from '../shared/data/visuals';
import type { WeaponEdge } from '../client/src/entities/weaponEdge';
import { realPerson } from './helpers/person';

// R6: viền sáng theo phẩm chất vũ khí.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => { setGlowQuality('high'); vi.unstubAllGlobals(); });
const RANKS: Rarity[] = ['common', 'fine', 'rare', 'epic'];

it('phẩm chất cao hơn sáng hơn, đồ họa thấp và người ở xa tắt hẳn', () => {
  const v = RANKS.map((r) => qualityRim(r, true, 'full'));
  expect(v[0]).toBe(0);
  for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1]);
  for (const r of RANKS) for (const [q, lod] of [[false, 'full'], [true, 'reduced'], [true, 'proxy']] as const) expect(qualityRim(r, q, lod)).toBe(0);
  // Chỉ viền thôi thì chưa đủ để lóa ra nền.
  for (const r of RANKS) {
    const c = new THREE.Color(RARITY_COLORS[r]).multiplyScalar(QUALITY_RIM[r]);
    expect(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, r).toBeLessThan(GLOW_BLOOM_THRESHOLD);
  }
});

it.each(['lang_tieu', 'huyen_nham', 'thien_co', 'bich_thuy', 'u_minh', 'huyet_anh'])('%s: màu viền theo món đang cầm, đổi món và đổi đồ họa là đổi ngay', async (sect) => {
  const c = await realPerson(`nam_${sect}` as 'nam_lang_tieu'), s = c as unknown as { edge: WeaponEdge; handSword: THREE.Object3D };
  let t = 0;
  const extra = (tier: number, q: 'high' | 'low') => {
    setGlowQuality(q);
    const id = `w_${sect}_${tier}`;
    expect(getItem(id)!.rarity).toBe(rarityOfTier(tier));
    c.setGear(visOf({ weapon: id }, {}, sect));
    c.update(1 / 30, { speed: 0, flying: false, grounded: true, vy: 0 }, (t += 1 / 30));
    let shown = 0, bad = 0;
    s.handSword.traverse((o) => {
      if (o.name !== 'enhanceEdge') return;
      if (o.visible) shown++;
      if ((o as THREE.Mesh).castShadow) bad++;
    });
    expect(bad).toBe(0);
    return { shown, color: s.edge.material.color.getHex(), alpha: s.edge.material.opacity };
  };
  for (const tier of [1, 4, 5, 6]) {
    const got = extra(tier, 'high'), rarity = rarityOfTier(tier);
    if (tier === 1) expect(got.shown).toBe(0);
    else expect([got.shown > 0, got.color, got.alpha], `bậc ${tier}`).toEqual([true, new THREE.Color(RARITY_COLORS[rarity]).getHex(), QUALITY_RIM[rarity]]);
    expect(extra(tier, 'low').shown, 'đồ họa thấp').toBe(0);
  }
  expect(glowQuality.q).toBe('low');
  c.dispose();
});
