import { describe, expect, it } from 'vitest';
import { SECTS } from '../shared/data/sects';
import {
  GLOW_BLOOM_THRESHOLD,
  GLOW_LOW_PARTICLE_FACTOR,
  glowParams,
  glowTier,
  isGlowUp,
  releaseFlash,
  type GlowTier,
} from '../shared/glow';

const TIERS: GlowTier[] = [0, 1, 2, 3];

describe('glowTier', () => {
  it('chia mốc +0..+3, +4..+6, +7..+9, +10', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(glowTier)).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3]);
  });

  it('giá trị lạ rơi về mốc 0, trên +10 vẫn là mốc 3', () => {
    expect(glowTier(-1)).toBe(0);
    expect(glowTier(Number.NaN)).toBe(0);
    expect(glowTier(12)).toBe(3);
  });
});

describe('glowParams', () => {
  it('Cao, đầy đủ: bật đúng thành phần theo mốc', () => {
    const p = TIERS.map((t) => glowParams(t, 'high', 'full'));
    expect(p[0]).toEqual({ rim: 0, emissive: 0, particles: 0, aura: false, trail: false });
    // Bậc 1: viền nhẹ, chưa bloom, chưa hạt.
    expect(p[1].rim).toBeGreaterThan(0);
    expect(p[1].emissive).toBeLessThan(GLOW_BLOOM_THRESHOLD);
    expect(p[1].particles).toBe(0);
    // Bậc 2: vượt ngưỡng bloom, có hạt, chưa hào quang.
    expect(p[2].emissive).toBeGreaterThan(GLOW_BLOOM_THRESHOLD);
    expect(p[2].particles).toBeGreaterThan(0);
    expect(p[2].aura || p[2].trail).toBe(false);
    // Bậc 3: hào quang và vệt vung.
    expect(p[3].emissive).toBeGreaterThan(GLOW_BLOOM_THRESHOLD);
    expect(p[3].aura && p[3].trail).toBe(true);
  });

  it('Thấp giữ viền và emissive, hạt ×0,45, tắt vệt vung', () => {
    for (const t of TIERS) {
      const hi = glowParams(t, 'high', 'full');
      const lo = glowParams(t, 'low', 'full');
      expect(lo.rim).toBe(hi.rim);
      expect(lo.emissive).toBe(hi.emissive);
      expect(lo.aura).toBe(hi.aura);
      expect(lo.particles).toBeLessThanOrEqual(hi.particles * GLOW_LOW_PARTICLE_FACTOR);
      expect(lo.trail).toBe(false);
    }
    expect(glowParams(2, 'low', 'full').particles).toBeGreaterThan(0);
  });

  it('giản lược tắt hạt và vệt vung; khối đơn giản tắt hết', () => {
    const r = glowParams(3, 'high', 'reduced');
    expect(r.particles).toBe(0);
    expect(r.trail).toBe(false);
    expect(r.emissive).toBe(glowParams(3, 'high', 'full').emissive);
    expect(glowParams(3, 'high', 'proxy')).toEqual(glowParams(0, 'high', 'full'));
  });

  it('trả bản sao, sửa kết quả không ảnh hưởng lần gọi sau', () => {
    const a = glowParams(2, 'high', 'full');
    a.particles = 999;
    expect(glowParams(2, 'high', 'full').particles).not.toBe(999);
  });
});

describe('releaseFlash', () => {
  it('1,5 tại 0, giảm tuyến tính về 1 tại 0,3 s', () => {
    expect(releaseFlash(0)).toBe(1.5);
    expect(releaseFlash(0.15)).toBeCloseTo(1.25, 10);
    expect(releaseFlash(0.3)).toBe(1);
    expect(releaseFlash(5)).toBe(1);
  });

  it('nằm trong [1; 1,5] và không tăng theo thời gian', () => {
    let prev = Infinity;
    for (let t = -0.1; t <= 0.5; t += 0.01) {
      const v = releaseFlash(t);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(1.5);
      expect(v).toBeLessThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('isGlowUp', () => {
  it('chỉ đúng khi cường hóa vượt sang mốc cao hơn', () => {
    expect(isGlowUp(3, 4)).toBe(true);
    expect(isGlowUp(6, 7)).toBe(true);
    expect(isGlowUp(9, 10)).toBe(true);
    expect(isGlowUp(0, 3)).toBe(false);
    expect(isGlowUp(4, 5)).toBe(false);
    expect(isGlowUp(7, 6)).toBe(false);
    expect(isGlowUp(10, 10)).toBe(false);
  });
});

describe('SectDef.glow', () => {
  it('mọi phái có màu glow hợp lệ, không trùng nhau', () => {
    for (const s of SECTS) {
      expect(Number.isInteger(s.glow)).toBe(true);
      expect(s.glow).toBeGreaterThan(0);
      expect(s.glow).toBeLessThanOrEqual(0xffffff);
    }
    expect(new Set(SECTS.map((s) => s.glow)).size).toBe(SECTS.length);
  });
});
