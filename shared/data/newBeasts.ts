import type { TwoPhaseFight } from './bossFights';
import type { MonsterDef, SpawnZone } from './monsters';

/**
 * Loài và boss mới của đợt X14–X20. Hình của chúng chưa có quyền phân phối nên bãi chỉ mở khi máy chủ có file
 * (`ServerOptions.newBeasts`, bản dev và LAN). Bản phát hành giữ định nghĩa ở đây nhưng không thả con nào.
 */
const boss = { aggressive: true, boss: true, hpMul: 6, atkMul: 1.4, defMul: 1.4, expBase: 240, aggroRange: 15, leashRange: 45 } as const;

export const NEW_BEASTS: readonly MonsterDef[] = [
  { id: 'cu_chuong_hung', name: 'Cự Chưởng Hùng', shape: 'boar', color: 0x4a3a34, scale: 1.25, aggressive: true, damageType: 'physical', hpMul: 1.25, atkMul: 1.12, defMul: 1.4, attackRange: 2.6, attackCooldown: 2.5, moveSpeed: 4.6, aggroRange: 10, leashRange: 35, expBase: 48,
    special: { name: 'Cự Chưởng', shape: 'cone', angle: 1.5, radius: 5.5, cooldown: 7, windup: 1.3, coef: 1.4, pose: 'Sweep', blocked: true } },
  { id: 'long_nhan_ngac', name: 'Long Nhãn Ngạc', shape: 'boar', color: 0x3c6b54, scale: 1.25, aggressive: true, damageType: 'physical', hpMul: 1.15, atkMul: 1.05, defMul: 1.4, attackRange: 2.4, attackCooldown: 2.2, moveSpeed: 4.8, aggroRange: 9, leashRange: 30, expBase: 42,
    special: { name: 'Ngạc Lao', shape: 'line', radius: 8, width: 2.2, cooldown: 8, windup: 1.2, coef: 1.25 } },
  { id: 'tuyet_ung', name: 'Tuyết Ưng', shape: 'spirit', color: 0x9fd0ea, scale: 1.15, aggressive: true, damageType: 'physical', hpMul: 0.9, atkMul: 1.05, defMul: 0.9, attackRange: 2.4, attackCooldown: 1.9, moveSpeed: 6.6, aggroRange: 13, leashRange: 42, expBase: 40,
    special: { name: 'Ưng Kích', shape: 'circle', at: 'target', reach: 12, radius: 2.6, cooldown: 7, windup: 1.3, coef: 1.3, pose: 'Slam', dive: true } },
  { id: 'tuyet_ho', name: 'Tuyết Hồ', shape: 'wolf', color: 0xf0f4ff, scale: 1.05, aggressive: true, damageType: 'magic', hpMul: 0.9, atkMul: 1.05, defMul: 0.9, attackRange: 2.2, attackCooldown: 1.8, moveSpeed: 6.4, aggroRange: 11, leashRange: 40, expBase: 40,
    special: { name: 'Hàn Vĩ', shape: 'cone', angle: 1.2, radius: 6, cooldown: 8, windup: 1.1, coef: 1.25, pose: 'Slam' } },
  { id: 'bang_long', name: 'Băng Long', shape: 'serpent', color: 0x2f8fd8, scale: 2.2, damageType: 'magic', attackRange: 3.4, attackCooldown: 2.2, moveSpeed: 4.6, ...boss },
  { id: 'bach_ho', name: 'Bạch Hổ', shape: 'wolf', color: 0xf4f1e6, scale: 1.7, damageType: 'physical', attackRange: 3, attackCooldown: 2, moveSpeed: 6.6, ...boss },
  { id: 'kinh_yeu', name: 'Kính Yêu', shape: 'spirit', color: 0x8a4fc8, scale: 1.3, damageType: 'magic', attackRange: 3.2, attackCooldown: 2.1, moveSpeed: 5, ...boss },
];

/** Chỗ đặt chọn bằng cách quét địa hình: khô, bằng, ngoài đường mòn, cách bãi khác từ 9 m trở lên. */
export const NEW_ZONES: readonly SpawnZone[] = [
  { id: 'bia_co_moc', monsterId: 'cu_chuong_hung', minLevel: 66, maxLevel: 66, x: -347, z: 367, radius: 9, count: 1, respawnSec: 40 },
  { id: 'ben_nhan_ngac', monsterId: 'long_nhan_ngac', minLevel: 19, maxLevel: 21, x: -33, z: -292, radius: 8, count: 3, respawnSec: 25 },
  { id: 'vach_tuyet_ung', monsterId: 'tuyet_ung', minLevel: 55, maxLevel: 57, x: -366, z: 100, radius: 11, count: 3, respawnSec: 25 },
  { id: 'doi_tuyet_ho', monsterId: 'tuyet_ho', minLevel: 46, maxLevel: 48, x: -27, z: 371, radius: 11, count: 4, respawnSec: 25 },
  { id: 'dai_bang_long', monsterId: 'bang_long', minLevel: 50, maxLevel: 50, x: 48, z: 296, radius: 3, count: 1, respawnSec: 120 },
  { id: 'bai_bach_ho', monsterId: 'bach_ho', minLevel: 57, maxLevel: 57, x: -309, z: 196, radius: 3, count: 1, respawnSec: 120 },
  { id: 'san_kinh_anh', monsterId: 'kinh_yeu', minLevel: 45, maxLevel: 45, x: 41, z: 364, radius: 3, count: 1, respawnSec: 120 },
];

/** Vòng băng quanh chỗ người chơi đứng, hở một khoảng 100° để chạy ra. */
const CAGE = { shape: 'cone', angle: 4.54, at: 'target', reach: 14, radius: 5, pose: 'Web' } as const;
const BREATH = { name: 'Băng Tức', shape: 'cone', radius: 9, pose: 'Slam' } as const;
const POUNCE = { name: 'Hổ Vồ', shape: 'line', radius: 12, width: 3 } as const;
const PAWS = { name: 'Song Chưởng', shape: 'cone', angle: 2.2, radius: 5.5, pose: 'Slam' } as const;
const BEAM = { name: 'Kính Quang', shape: 'line', radius: 11, width: 2.4, pose: 'Slam' } as const;
const SHATTER = { name: 'Toái Kính', shape: 'circle', radius: 5, pose: 'Web' } as const;

export const NEW_FIGHTS: readonly TwoPhaseFight[] = [
  {
    id: 'bang_long', breakAt: 0.5, label: 'Hàn khí', rest: 2.3,
    shift: { name: 'Hàn Dực', shape: 'circle', radius: 6.5, windup: 2.2, cooldown: 0, coef: 0.9, pose: 'Shift' },
    moves: [
      [{ name: 'Băng Lao', ...CAGE, windup: 1.8, cooldown: 11, coef: 1.2 }, { ...BREATH, angle: 1.1, windup: 1.6, cooldown: 6, coef: 1.35 }],
      [{ name: 'Băng Lao', ...CAGE, windup: 1.6, cooldown: 9, coef: 1.25 }, { ...BREATH, angle: 1.45, windup: 1.45, cooldown: 5, coef: 1.4 }],
    ],
  },
  {
    id: 'bach_ho', breakAt: 0.5, label: 'Nổi giận', rest: 2.2,
    shift: { name: 'Hổ Khiếu', shape: 'circle', radius: 7, windup: 2, cooldown: 0, coef: 0.9, pose: 'Shift' },
    moves: [
      [{ ...POUNCE, windup: 1.35, cooldown: 9, coef: 1.3 }, { ...PAWS, windup: 1.3, cooldown: 6, coef: 1.35 }],
      [{ ...POUNCE, windup: 1.15, cooldown: 7, coef: 1.35 }, { ...PAWS, windup: 1.15, cooldown: 5, coef: 1.4 }],
    ],
  },
  {
    id: 'kinh_yeu', breakAt: 0.5, label: 'Phân ảnh', rest: 2.4,
    shift: { name: 'Phân Ảnh', shape: 'circle', radius: 5, windup: 2, cooldown: 0, coef: 0.8, pose: 'Shift' },
    moves: [
      [{ ...SHATTER, windup: 1.6, cooldown: 9, coef: 1.3 }, { ...BEAM, windup: 1.4, cooldown: 5, coef: 1.3 }],
      [{ ...SHATTER, windup: 1.45, cooldown: 8, coef: 1.3 }, { ...BEAM, windup: 1.25, cooldown: 5, coef: 1.35 }],
    ],
  },
];
