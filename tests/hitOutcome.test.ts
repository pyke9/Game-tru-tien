import { describe, expect, it } from 'vitest';
import { paddedCover } from '../client/src/fx/groundDecal';
import { NO_DAMAGE, chargeLabel, planHitFeedback, reached } from '../client/src/fx/hitFeedback';
import { SKILL_FX } from '../client/src/fx/skillFx/defs';
import { impactKind, phaseLayers } from '../client/src/fx/skillFx/variants';
import type { CombatEvent } from '../shared/protocol';
import { PLAYER_BODY } from '../shared/telegraph';

const NONE = ['miss', 'absorb', 'immune'] as const;

describe('Trúng, trượt, khiên đỡ', () => {
  it('mọi chiêu của người và quái có hiệu ứng riêng cho từng kết quả, không nổ hiệu ứng trúng khi không trúng', () => {
    for (const def of SKILL_FX.values()) {
      const look = (h: 'dmg' | (typeof NONE)[number]) => phaseLayers(def, 'impact', 1, null, impactKind(h, false)).map((l) => l.builder).join();
      const seen = NONE.map(look);
      expect(new Set(seen).size, def.id).toBe(3);
      for (const s of seen) expect(s, def.id).not.toBe('');
      if (look('dmg')) expect(seen, def.id).not.toContain(look('dmg'));
    }
  });
  it('không trúng thì không dừng hình, rung hay đẩy người', () => {
    for (const h of NONE) {
      const p = planHitFeedback({ s: 1, d: 2, a: 500, h }, 2, 1000, true);
      expect([p.stop, p.shake, p.knock]).toEqual([0, null, null]);
    }
  });
  it('mỗi kết quả một chữ; khiên đỡ cú lao không bị gọi là hụt', () => {
    expect(new Set(NONE.map((h) => NO_DAMAGE[h].text)).size).toBe(3);
    expect(NO_DAMAGE.miss.sfx).not.toBe(NO_DAMAGE.absorb.sfx);
    expect(chargeLabel('hit', 'Húc', 'dmg')).toBe('Húc trúng!');
    expect(chargeLabel('miss', 'Húc', 'miss')).toBe('Húc hụt');
    expect(chargeLabel('miss', 'Húc')).toBe('Húc hụt');
    expect(chargeLabel('miss', 'Vồ', 'absorb')).toBe('Khiên đỡ cú vồ');
  });
  it('chỉ đòn thuộc đúng chiêu vùng mới tính là trúng mình', () => {
    const zone = { k: 'use', s: 9, sk: 'mon_special', d: null } as const;
    const next = { k: 'use', s: 9, sk: 'mon_melee', d: 1 } as const;
    const hit = (d: number, h: 'dmg' | 'absorb' = 'dmg', p?: 1): CombatEvent => ({ k: 'hit', s: 9, d, a: 5, h, ...(p ? { p } : {}) });
    expect(reached([zone, hit(1)], zone, 1)).toBe(true);
    expect(reached([zone, hit(2), hit(1, 'absorb')], zone, 1)).toBe(true);
    expect(reached([hit(1), zone, hit(2)], zone, 1)).toBe(false);
    expect(reached([zone, next, hit(1)], zone, 1)).toBe(false);
    expect(reached([zone, hit(1, 'dmg', 1)], zone, 1)).toBe(false);
  });
  it('cú lao và chiêu hồi máu không vẽ vòng tròn ngoài vùng đã báo', () => {
    for (const id of ['mon_dash', 'mon_heal'])
      for (const p of Object.values(SKILL_FX.get(id)!.phases)) for (const l of p!.layers) expect(['legacyMonster', 'shockwave', 'lingerSparks'], id).not.toContain(l.builder);
  });
  it('lưới vệt báo phủ kín vùng đã nới theo thân người', () => {
    expect(paddedCover({ kind: 'line', len: 9, width: 2 }, PLAYER_BODY)).toEqual({ shape: { kind: 'line', len: 9.8, width: 2.8 }, back: 0.4 });
    expect(paddedCover({ kind: 'cone', r: 5, angle: 1 }, 0.4)).toEqual({ shape: { kind: 'circle', r: 5.4 }, back: 0 });
  });
});
