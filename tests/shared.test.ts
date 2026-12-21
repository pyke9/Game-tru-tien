import { describe, expect, it } from 'vitest';
import { SIM_DT, SPAWN_PLATEAU_HEIGHT, WATER_LEVEL } from '../shared/constants';
import { SECTS, getSect } from '../shared/data/sects';
import { stepMovement, spawnState, type MoveInput, type MoveState } from '../shared/movement';
import { canFly, computeStats, expToNext, realmForLevel } from '../shared/progression';
import { validateName } from '../shared/protocol';
import { Heightfield, getHeightfield, rawHeight } from '../shared/terrain';
import { HALL, PAVILIONS, hallBaseY, isSheltered, pavilionBaseY } from '../shared/structures';

const hf = getHeightfield();
const idle = (over: Partial<MoveInput> = {}): MoveInput => ({
  seq: 0, mx: 0, mz: 0, camYaw: 0, jump: false, up: false, down: false, fly: false, ...over,
});
const walker = { runSpeed: 6, canFly: false };
const flyer = { runSpeed: 6, canFly: true };

function run(s: MoveState, steps: number, inp: MoveInput, p = walker): MoveState {
  for (let i = 0; i < steps; i++) s = stepMovement(s, inp, p, hf);
  return s;
}

describe('địa hình', () => {
  it('tất định: hai lần dựng cho cùng kết quả', () => {
    const a = new Heightfield(64);
    const b = new Heightfield(64);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
  });

  it('quảng trường xuất phát bằng phẳng và cao hơn mặt nước', () => {
    for (const [x, z] of [[0, 0], [10, -12], [-20, 5]]) {
      expect(hf.heightAt(x, z)).toBeCloseTo(SPAWN_PLATEAU_HEIGHT, 3);
    }
    expect(SPAWN_PLATEAU_HEIGHT).toBeGreaterThan(WATER_LEVEL);
  });

  it('heightAt khớp rawHeight tại điểm lưới', () => {
    const x = -hf.half + 100 * hf.step;
    const z = -hf.half + 77 * hf.step;
    expect(hf.heightAt(x, z)).toBeCloseTo(rawHeight(x, z), 4);
  });

  it('có núi cao để ngự kiếm có ý nghĩa', () => {
    let max = -Infinity;
    for (const v of hf.data) max = Math.max(max, v);
    expect(max).toBeGreaterThan(60);
  });
});

describe('mái che tĩnh', () => {
  it('nhận đúng người dưới mái đình và ngoài mái', () => {
    const pavilion = PAVILIONS[0];
    const y = pavilionBaseY(hf, pavilion.x, pavilion.z) + 1.8;
    expect(isSheltered(hf, pavilion.x, y, pavilion.z)).toBe(true);
    expect(isSheltered(hf, pavilion.x + 20, y, pavilion.z)).toBe(false);
  });

  it('nhận đúng mái chính điện và không che người đứng trên mái', () => {
    const base = hallBaseY(hf);
    expect(isSheltered(hf, HALL.x, base + 4, HALL.z)).toBe(true);
    expect(isSheltered(hf, HALL.x, base + 14, HALL.z)).toBe(false);
  });
});

describe('di chuyển', () => {
  it('đứng yên trên mặt đất thì không trôi', () => {
    const s = run(spawnState(hf, 0, 0), 60, idle());
    expect(s.x).toBe(0);
    expect(s.z).toBe(0);
    expect(s.y).toBeCloseTo(SPAWN_PLATEAU_HEIGHT, 3);
    expect(s.grounded).toBe(true);
  });

  it('chạy tới 1 giây đi đúng tốc độ, theo hướng camera', () => {
    const s = run(spawnState(hf, 0, 0), 30, idle({ mz: 1 }));
    // camYaw = 0: tiến về -Z.
    expect(s.z).toBeCloseTo(-6, 1);
    expect(Math.abs(s.x)).toBeLessThan(1e-6);
    const r = run(spawnState(hf, 0, 0), 30, idle({ mz: 1, camYaw: Math.PI / 2 }));
    expect(r.x).toBeCloseTo(-6, 1);
  });

  it('đi chéo không nhanh hơn đi thẳng', () => {
    const s = run(spawnState(hf, 0, 0), 30, idle({ mz: 1, mx: 1 }));
    expect(Math.hypot(s.x, s.z)).toBeCloseTo(6, 1);
  });

  it('nhảy lên rồi rơi xuống đất', () => {
    let s = stepMovement(spawnState(hf, 0, 0), idle({ jump: true }), walker, hf);
    expect(s.grounded).toBe(false);
    expect(s.y).toBeGreaterThan(SPAWN_PLATEAU_HEIGHT);
    s = run(s, 60, idle());
    expect(s.grounded).toBe(true);
    expect(s.y).toBeCloseTo(SPAWN_PLATEAU_HEIGHT, 3);
  });

  it('chưa đủ cấp thì không ngự kiếm được', () => {
    const s = run(spawnState(hf, 0, 0), 10, idle({ fly: true, up: true }), walker);
    expect(s.flying).toBe(false);
  });

  it('ngự kiếm: bay lên, bay nhanh, hạ xuống chạm đất thì thu kiếm', () => {
    let s = run(spawnState(hf, 0, 0), 30, idle({ fly: true, up: true }), flyer);
    expect(s.flying).toBe(true);
    expect(s.y).toBeGreaterThan(SPAWN_PLATEAU_HEIGHT + 8);
    const before = s.z;
    s = run(s, 30, idle({ fly: true, mz: 1 }), flyer);
    expect(before - s.z).toBeCloseTo(16, 0);
    s = run(s, 120, idle({ fly: true, down: true }), flyer);
    expect(s.flying).toBe(false);
    expect(s.grounded).toBe(true);
  });

  it('tất định: cùng chuỗi input cho cùng kết quả', () => {
    const seq = Array.from({ length: 200 }, (_, i) =>
      idle({ seq: i, mz: Math.sin(i * 0.1), mx: Math.cos(i * 0.07), camYaw: i * 0.03, jump: i % 37 === 0 }));
    const go = () => seq.reduce((s, inp) => stepMovement(s, inp, walker, hf), spawnState(hf, 3, 4));
    expect(go()).toEqual(go());
  });

  it('không đi ra khỏi bản đồ', () => {
    const s = run(spawnState(hf, 0, 0), 30 * 60, idle({ fly: true, mz: 1, up: true }), flyer);
    expect(Math.abs(s.z)).toBeLessThanOrEqual(hf.half);
  });

  it('dt đúng bằng 1/30 giây', () => {
    expect(SIM_DT).toBeCloseTo(1 / 30, 10);
  });
});

describe('môn phái và chỉ số', () => {
  it('có đủ 6 môn phái với id không trùng', () => {
    expect(SECTS).toHaveLength(6);
    expect(new Set(SECTS.map((s) => s.id)).size).toBe(6);
  });

  it('chỉ số tăng theo cấp và đúng vai trò', () => {
    const tank = computeStats(getSect('huyen_nham')!, 30);
    const assassin = computeStats(getSect('huyet_anh')!, 30);
    const healer = computeStats(getSect('bich_thuy')!, 30);
    expect(tank.maxHp).toBeGreaterThan(assassin.maxHp);
    expect(assassin.critChance).toBeGreaterThan(tank.critChance);
    expect(healer.maxMp).toBeGreaterThan(tank.maxMp);
    expect(computeStats(getSect('lang_tieu')!, 10).maxHp).toBeGreaterThan(computeStats(getSect('lang_tieu')!, 1).maxHp);
  });

  it('cảnh giới, kinh nghiệm và mốc ngự kiếm', () => {
    expect(realmForLevel(1).name).toBe('Luyện Khí');
    expect(realmForLevel(16).name).toBe('Trúc Cơ');
    expect(realmForLevel(60).name).toBe('Nguyên Anh');
    expect(expToNext(10)).toBeGreaterThan(expToNext(9));
    expect(canFly(19)).toBe(false);
    expect(canFly(20)).toBe(true);
  });
});

describe('tên nhân vật', () => {
  it('nhận tên tiếng Việt, từ chối tên sai', () => {
    expect(validateName('  Lý   Thanh Phong ')).toBe('Lý Thanh Phong');
    expect(validateName('a')).toBeNull();
    expect(validateName('<script>')).toBeNull();
    expect(validateName('x'.repeat(17))).toBeNull();
    expect(validateName(42)).toBeNull();
  });
});
