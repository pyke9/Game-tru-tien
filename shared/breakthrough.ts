import { MAX_LEVEL, REALMS, expToNext } from './progression';
import type { TgShape } from './telegraph';

/**
 * Tu luyện và đột phá: tâm cảnh, thương thế, tỉ lệ dẫn kiếp, kịch bản thiên kiếp.
 * Mọi con số cân bằng của phần này nằm ở đây, dùng chung máy chủ, máy khách và công cụ mô phỏng.
 */

export const MIND = {
  max: 100,
  start: 30,
  /** Thiền chỉ nuôi tâm cảnh tới mức này; phần còn lại phải đi làm việc mới có. */
  meditateCap: 60,
  /** Số giây thiền để thêm 1 điểm. */
  meditateSec: 4,
  quest: 4,
  daily: 4,
  boss: 10,
  death: -8,
  fail: -15,
  /** Sang cảnh giới mới phải rèn lại tâm cảnh. */
  keepAfterSuccess: 0.5,
} as const;

export const MEDITATE = {
  /** Hồi thêm mỗi giây khi thiền, tính theo phần của tối đa. */
  hpPerSec: 0.04,
  mpPerSec: 0.05,
  /** Mỗi giây thiền chữa thêm chừng này giây thương thế. */
  healExtraSec: 2,
} as const;

export const INJURY = { seconds: 300, damagePct: -15 } as const;

export const RATE = {
  /** Tâm cảnh đầy cộng chừng này. */
  mind: 0.3,
  pill: 0.3,
  /** Tích lũy dư tu vi (tới `surplusFull` lần mức cần) cộng tối đa chừng này. */
  surplus: 0.1,
  surplusFull: 0.5,
  /** Mỗi lần thất bại để lại cảm ngộ cho lần sau. */
  perFail: 0.1,
  failMax: 0.2,
} as const;

/**
 * chase: sét rơi ngay chỗ đứng. scatter2/3/5: sét rơi rải rác quanh người.
 * cross: hai vệt lôi cắt nhau qua chỗ đứng. fan: quạt lôi từ tâm đài. half: nửa lôi đài nổ tung.
 * cage: vòng sét khép quanh người, đứng yên mới an toàn.
 * slash: tâm ma chém một đường thẳng tới người chơi.
 */
export type Pattern = 'chase' | 'scatter2' | 'scatter3' | 'scatter5' | 'cross' | 'fan' | 'half' | 'cage' | 'slash';

export interface BreakthroughDef {
  /** Cảnh giới sẽ bước vào. */
  realmId: string;
  /** Cấp viên mãn của cảnh giới cũ, bị chặn ở đây tới khi độ kiếp xong. */
  cap: number;
  pill: string;
  base: number;
  /** Tên trận kiếp. */
  title: string;
  /** Các đợt thiên lôi, mỗi đợt gồm những thế cùng lúc. */
  waves: readonly (readonly Pattern[])[];
  windupSec: number;
  gapSec: number;
  /** Máu mất khi trúng một thế, theo phần của tối đa. */
  hitPct: number;
  demonHp: number;
  demonAtk: number;
  /** Thế xen vào khi đánh tâm ma, lặp lại theo thứ tự. */
  demonPatterns: readonly (readonly Pattern[])[];
  demonEverySec: number;
  /** Những gì mở ra ở cảnh giới mới (chỉ ghi thứ đã có trong game). */
  unlocks: readonly string[];
}

export const BREAKTHROUGHS: readonly BreakthroughDef[] = [
  {
    realmId: 'truc_co', cap: 15, pill: 'dan_truc_co', base: 0.4, title: 'Tứ Trọng Lôi Kiếp',
    waves: [['chase'], ['chase', 'scatter2'], ['cross'], ['chase', 'scatter3']],
    windupSec: 1.8, gapSec: 1.2, hitPct: 0.36, demonHp: 4.5, demonAtk: 1.2,
    demonPatterns: [['slash'], ['chase']], demonEverySec: 6,
    unlocks: ['Linh thức: dò linh mạch ở Cửa Động và Thạch Cốc để dưỡng thương, độn mạch', 'Ngự kiếm phi hành từ cấp 20', 'Trang bị và đan dược bậc 4'],
  },
  {
    realmId: 'kim_dan', cap: 30, pill: 'dan_ngung_dan', base: 0.3, title: 'Lục Trọng Tử Lôi Kiếp',
    waves: [['chase', 'scatter2'], ['cross'], ['fan'], ['chase', 'scatter5'], ['cross', 'chase'], ['fan', 'scatter3']],
    windupSec: 1.7, gapSec: 1.1, hitPct: 0.4, demonHp: 5.5, demonAtk: 1.4,
    demonPatterns: [['slash'], ['chase', 'scatter2'], ['cross']], demonEverySec: 5.5,
    unlocks: ['Chọn một trong ba Đạo của môn phái', 'Trang bị bậc 5 từ cấp 35'],
  },
  {
    realmId: 'nguyen_anh', cap: 45, pill: 'dan_ket_anh', base: 0.2, title: 'Cửu Trọng Thiên Phạt',
    waves: [['chase', 'scatter3'], ['cross'], ['half'], ['chase', 'scatter5'], ['fan', 'chase'], ['cross', 'scatter3'], ['half'], ['fan', 'scatter3'], ['cross', 'chase']],
    windupSec: 1.6, gapSec: 1, hitPct: 0.42, demonHp: 6, demonAtk: 1.5,
    demonPatterns: [['slash', 'chase'], ['cross'], ['half']], demonEverySec: 5.5,
    unlocks: ['Trang bị bậc 6 từ cấp 50', 'Năm vùng săn từ Núi Hàn Sương tới Đài Vô Cực'],
  },
  {
    realmId: 'hoa_than', cap: 60, pill: 'dan_hoa_than', base: 0.1, title: 'Vấn Tâm Thiên Kiếp',
    waves: [['cage'], ['chase', 'scatter5'], ['half'], ['cage'], ['fan', 'chase'], ['cross', 'scatter3'], ['cage'], ['half'], ['fan', 'scatter5'], ['cross', 'chase'], ['cage']],
    windupSec: 1.6, gapSec: 0.9, hitPct: 0.42, demonHp: 6, demonAtk: 1.5,
    demonPatterns: [['slash', 'chase'], ['cage'], ['cross'], ['half']], demonEverySec: 5.5,
    unlocks: ['Pháp tướng: chọn một trong ba, hiện bằng phím T', 'Trang bị bậc 7 từ cấp 65', 'Năm vùng săn từ Bãi Tịch Vân tới Vực Quy Khư'],
  },
];

export const TRIB = {
  /** Lôi đài: mọi thế đều nằm trong bán kính này, rời khỏi là thất bại. */
  radius: 16,
  /** Phải đứng gần tâm chừng này mới bắt đầu được. */
  startRange: 4,
  gatherSec: 3,
  limitSec: 210,
  circleR: 3,
  lineW: 3.4,
  /** Vòng sét khép: năm cột cách người chừng này, chừa lại chỗ đang đứng. */
  cageDist: 4.5,
  /** Thế rộng cần chạy xa hơn nên báo trước lâu hơn; đứng sát rìa vẫn phải kịp thoát. */
  fanWindup: 1.35,
  fanAngle: Math.PI / 3,
  halfWindup: 2.1,
  /** Tâm ma yếu hoặc mạnh theo tâm cảnh: 0 điểm thì ×1,25 máu, 100 điểm thì ×0,85. */
  demonMind: [1.25, 0.85],
  /** Tâm ma soi theo lối đánh: phái đánh chậm gặp tâm ma mỏng hơn, phái tự hồi máu gặp tâm ma dày hơn, thích khách mỏng máu gặp tâm ma mỏng. */
  demonRole: { tank: 0.72, healer: 1.3, assassin: 0.8 } as Record<string, number>,
} as const;

export interface Cultivation {
  mind: number;
  /** Số lần thất bại liên tiếp ở cảnh giới hiện tại. */
  fails: number;
  /** Thời điểm (ms) khỏi thương thế kinh mạch; 0 = lành. */
  hurtUntil: number;
}

export interface Strike {
  sh: TgShape;
  x: number;
  z: number;
  yaw: number;
  r: number;
  a?: number;
  w?: number;
  /** Tick báo trước và tick giáng xuống. */
  from: number;
  at: number;
}

export interface TribView {
  phase: 'gather' | 'lightning' | 'demon';
  realm: string;
  wave: number;
  waves: number;
  until: number;
  strikes: Strike[];
  enemy?: number;
}

export interface CultivationView extends Cultivation {
  meditating?: boolean;
  trib?: TribView;
}

export const breakthroughAt = (level: number) => BREAKTHROUGHS.find((b) => b.cap === level);

/** Cấp cao nhất đạt được mà chưa cần độ kiếp thêm. */
export const isCapped = (level: number) => !!breakthroughAt(level);

/** Đã tích đủ tu vi để đột phá. */
export const isReady = (level: number, exp: number) => isCapped(level) && exp >= expToNext(level);

/** Đọc dữ liệu lưu; nhân vật cũ chưa có thì nhận mức khởi đầu. Cảnh giới suy từ cấp nên không cần chuyển đổi gì thêm. */
export function readCultivation(raw: unknown): Cultivation {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Cultivation>;
  const num = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
  return {
    mind: num(r.mind, 0, MIND.max, MIND.start),
    fails: Math.floor(num(r.fails, 0, 99, 0)),
    hurtUntil: num(r.hurtUntil, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

export interface RatePart {
  key: 'base' | 'mind' | 'pill' | 'surplus' | 'fails';
  name: string;
  value: number;
  max: number;
}

/** Tỉ lệ dẫn kiếp và từng phần tạo nên nó; giao diện hiện đúng những con số máy chủ dùng để gieo. */
export function breakthroughRate(level: number, exp: number, c: Cultivation, pill: boolean): { total: number; parts: RatePart[] } {
  const def = breakthroughAt(level);
  if (!def) return { total: 0, parts: [] };
  const need = expToNext(level);
  const surplus = Math.max(0, Math.min(1, (exp / need - 1) / RATE.surplusFull));
  const parts: RatePart[] = [
    { key: 'base', name: 'Căn cơ cảnh giới', value: def.base, max: def.base },
    { key: 'mind', name: 'Tâm cảnh', value: (RATE.mind * c.mind) / MIND.max, max: RATE.mind },
    { key: 'pill', name: 'Đan dược', value: pill ? RATE.pill : 0, max: RATE.pill },
    { key: 'surplus', name: 'Tu vi dư', value: RATE.surplus * surplus, max: RATE.surplus },
    { key: 'fails', name: 'Cảm ngộ thất bại', value: Math.min(RATE.failMax, c.fails * RATE.perFail), max: RATE.failMax },
  ];
  // Làm tròn tới phần trăm để số trên màn hình đúng là số được gieo.
  const total = Math.min(1, Math.round(parts.reduce((s, p) => s + p.value, 0) * 100) / 100);
  return { total, parts };
}

export const demonHpMul = (def: BreakthroughDef, mind: number, role: string) =>
  def.demonHp * (TRIB.demonRole[role] ?? 1) * (TRIB.demonMind[0] + ((TRIB.demonMind[1] - TRIB.demonMind[0]) * mind) / MIND.max);

/** Dựng các thế của một đợt quanh lôi đài. `rng` do máy chủ cấp để kiểm thử lặp lại được. */
export function makeStrikes(
  patterns: readonly Pattern[],
  center: { x: number; z: number },
  player: { x: number; z: number },
  demon: { x: number; z: number } | null,
  now: number,
  windupTicks: number,
  rng: () => number,
): Strike[] {
  const out: Strike[] = [];
  const at = now + windupTicks;
  const toward = (a: { x: number; z: number }, b: { x: number; z: number }) =>
    Math.hypot(b.x - a.x, b.z - a.z) < 0.01 ? rng() * Math.PI * 2 : Math.atan2(b.x - a.x, b.z - a.z);
  for (const p of patterns) {
    switch (p) {
      case 'chase':
        out.push({ sh: 'circle', x: player.x, z: player.z, yaw: 0, r: TRIB.circleR, from: now, at });
        break;
      case 'scatter2': case 'scatter3': case 'scatter5': {
        const n = Number(p.slice(7));
        const turn = rng() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          // Chia đều quanh người chơi và giữ khoảng cách để luôn còn khe thoát.
          const a = turn + (i / n) * Math.PI * 2;
          const d = 7 + rng() * 3;
          let x = player.x + Math.sin(a) * d;
          let z = player.z + Math.cos(a) * d;
          const off = Math.hypot(x - center.x, z - center.z);
          const lim = TRIB.radius - TRIB.circleR;
          if (off > lim) {
            x = center.x + ((x - center.x) * lim) / off;
            z = center.z + ((z - center.z) * lim) / off;
          }
          out.push({ sh: 'circle', x, z, yaw: 0, r: TRIB.circleR, from: now, at });
        }
        break;
      }
      case 'cage': {
        const turn = rng() * Math.PI * 2;
        for (let i = 0; i < 5; i++) {
          const a = turn + (i / 5) * Math.PI * 2;
          out.push({ sh: 'circle', x: player.x + Math.sin(a) * TRIB.cageDist, z: player.z + Math.cos(a) * TRIB.cageDist, yaw: 0, r: TRIB.circleR, from: now, at });
        }
        break;
      }
      case 'cross': {
        const base = rng() * Math.PI;
        const len = TRIB.radius * 2;
        for (const yaw of [base, base + Math.PI / 2]) {
          out.push({ sh: 'line', x: player.x - (Math.sin(yaw) * len) / 2, z: player.z - (Math.cos(yaw) * len) / 2, yaw, r: len, w: TRIB.lineW, from: now, at });
        }
        break;
      }
      case 'fan':
        out.push({ sh: 'cone', x: center.x, z: center.z, yaw: toward(center, player), r: TRIB.radius, a: TRIB.fanAngle, from: now, at: now + Math.round(windupTicks * TRIB.fanWindup) });
        break;
      case 'half':
        out.push({ sh: 'cone', x: center.x, z: center.z, yaw: toward(center, player), r: TRIB.radius, a: Math.PI, from: now, at: now + Math.round(windupTicks * TRIB.halfWindup) });
        break;
      case 'slash':
        if (demon) out.push({ sh: 'line', x: demon.x, z: demon.z, yaw: toward(demon, player), r: 14, w: TRIB.lineW, from: now, at });
        break;
    }
  }
  return out;
}

/** Kiểm tra cấu hình: chạy cùng `npm run balance` và trong kiểm thử. */
export function validateBreakthroughs(hasItem: (id: string) => boolean): string[] {
  const errors: string[] = [];
  const caps = REALMS.slice(0, -1).map((r) => r.maxLevel);
  if (BREAKTHROUGHS.length !== caps.length) errors.push('Thiếu trận kiếp cho một cảnh giới');
  BREAKTHROUGHS.forEach((b, i) => {
    if (b.cap !== caps[i] || REALMS[i + 1]?.id !== b.realmId || b.cap >= MAX_LEVEL) errors.push(b.realmId + ' sai cấp hoặc cảnh giới');
    if (!hasItem(b.pill)) errors.push(b.realmId + ' thiếu đan ' + b.pill);
    if (!(b.base > 0 && b.base < 1) || !(b.hitPct > 0 && b.hitPct < 1)) errors.push(b.realmId + ' tỉ lệ ngoài khoảng');
    if (b.base + RATE.mind + RATE.pill + RATE.surplus + RATE.failMax < 1) errors.push(b.realmId + ' chuẩn bị đủ vẫn không đạt 100%');
    if (!b.waves.length || !b.demonPatterns.length) errors.push(b.realmId + ' thiếu đợt kiếp');
  });
  return errors;
}
