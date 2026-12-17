/**
 * Tư thế chờ và động tác chờ (Yêu cầu 4.14, 4.15): mỗi phái có một tư thế đứng cơ sở và danh sách
 * fidget ngẫu nhiên, mỗi kiểu NPC có tư thế đứng. Thuần toán, không phụ thuộc Three.js, để kiểm thử
 * bằng vitest.
 *
 * `PoseDelta` là phần cộng vào `Pose` cơ sở (`ZERO_POSE`), không phải thay thế hoàn toàn. Dấu hiệu
 * dễ đọc: chỉ đặt các trường đổi, phần còn lại = 0.
 */
import type { Pose } from '../animBlender';
import type { NpcStyle } from '../characterLooks';

export type PoseDelta = Partial<Pose>;

export interface FidgetDef {
  id: string;
  /** Thời lượng chạy (giây). */
  dur: number;
  /** Nội suy tại `u ∈ [0, 1]` trong một lần fidget. */
  pose: (u: number, time: number) => PoseDelta;
}

export interface IdleSet {
  /** Tư thế đứng cơ sở (nhìn quanh nhẹ, thở); `time` dùng cho dao động. */
  base: (time: number) => PoseDelta;
  fidgets: readonly FidgetDef[];
}

/** Khoảng chờ giữa hai lần fidget (giây). */
export const FIDGET_WAIT_MIN = 8;
export const FIDGET_WAIT_MAX = 15;

function hash(seed: number, k: number): number {
  let n = (seed + k * 0x9e3779b1) | 0;
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) | 0;
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39) | 0;
  return (n ^ (n >>> 15)) >>> 0;
}

/**
 * Lịch fidget tiếp theo cho lần thứ `k` (k = 0, 1, 2, ...). Cùng `seed, k` luôn cho cùng kết quả.
 */
export function nextFidget(seed: number, k: number, count: number): { wait: number; index: number } {
  if (!(count > 0)) return { wait: FIDGET_WAIT_MIN, index: 0 };
  const h1 = hash(seed, k * 2 + 1);
  const h2 = hash(seed, k * 2 + 2);
  const wait = FIDGET_WAIT_MIN + (h1 / 0xffffffff) * (FIDGET_WAIT_MAX - FIDGET_WAIT_MIN);
  const index = h2 % count;
  return { wait, index };
}

// ---------- Fidget phổ dụng ----------
function stretchArms(u: number): PoseDelta {
  // Vươn vai: cánh tay đưa lên hai bên.
  const s = Math.sin(u * Math.PI);
  return {
    shLX: -1.2 * s,
    shRX: -1.2 * s,
    shLZ: 0.6 * s,
    shRZ: -0.6 * s,
    elbL: -0.2 * s,
    elbR: -0.2 * s,
    chestX: -0.08 * s,
    headX: -0.1 * s,
  };
}

function lookAround(u: number): PoseDelta {
  // Ngó quanh.
  const s = Math.sin(u * Math.PI * 2);
  return { headY: 0.6 * s, chestX: 0.02 * Math.abs(s) };
}

function shiftWeight(u: number): PoseDelta {
  // Đổi trọng tâm: nghiêng người sang bên, chân kia thẳng.
  const s = Math.sin(u * Math.PI);
  return {
    roll: 0.05 * s,
    kneeL: 0.15 * s,
    legLX: -0.08 * s,
    shLZ: -0.05 * s,
  };
}

function rollNeck(u: number): PoseDelta {
  const s = Math.sin(u * Math.PI);
  return { headX: 0.15 * s, headY: 0.2 * Math.sin(u * Math.PI * 2) };
}

// ---------- Fidget phái-đặc trưng ----------
function checkSword(u: number): PoseDelta {
  // Lăng Tiêu: tay phải đặt vào chuôi kiếm sau lưng.
  const s = Math.sin(u * Math.PI);
  return { shRX: -0.8 * s, shRZ: 0.4 * s, elbR: -1.0 * s, headY: 0.15 * s };
}

function graspStaff(u: number): PoseDelta {
  // Huyền Nham: hai tay chống trượng.
  const s = Math.sin(u * Math.PI);
  return { shRX: -0.3 * s, shLX: -0.3 * s, elbR: -1.2 * s, elbL: -1.2 * s, chestX: -0.04 * s };
}

function fanOpen(u: number): PoseDelta {
  // Thanh Tiêu: xòe quạt.
  const s = Math.sin(u * Math.PI);
  return { shRX: -0.5 * s, elbR: -1.2 * s, wristR: 0.4 * s, headY: 0.2 * s };
}

function prayPose(u: number): PoseDelta {
  // Linh Hà: chắp tay trước ngực.
  const s = Math.sin(u * Math.PI);
  return { shLX: -0.5 * s, shRX: -0.5 * s, shLZ: 0.5 * s, shRZ: -0.5 * s, elbL: -1.2 * s, elbR: -1.2 * s };
}

function flickTalisman(u: number): PoseDelta {
  // Huyễn Âm: xoay cổ tay phù.
  const s = Math.sin(u * Math.PI);
  return { shRX: -0.6 * s, elbR: -0.8 * s, wristR: 0.9 * s };
}

function knifeTwirl(u: number): PoseDelta {
  // U Minh: xoay đao giấu tay.
  const s = Math.sin(u * Math.PI);
  return { shRX: -0.4 * s, elbR: -1.3 * s, wristR: 0.9 * s, lean: 0.03 * s };
}

// ---------- Base pose mỗi phái ----------
function langTieuBase(time: number): PoseDelta {
  return {
    // Đứng chéo chân, kiếm sau lưng (nhịp thở nhẹ).
    legLX: -0.06,
    legRX: 0.04,
    kneeL: 0.08,
    kneeR: 0.06,
    chestX: Math.sin(time * 1.9) * 0.012,
    headY: Math.sin(time * 0.37) * 0.2,
  };
}

function huyenNhamBase(time: number): PoseDelta {
  return {
    legLX: -0.02,
    legRX: 0.02,
    kneeL: 0.05,
    kneeR: 0.05,
    shLX: -0.25,
    shRX: -0.25,
    shLZ: 0.1,
    shRZ: -0.1,
    chestX: Math.sin(time * 1.9) * 0.012,
  };
}

function thanhTieuBase(time: number): PoseDelta {
  return {
    legLX: -0.03,
    legRX: 0.05,
    shLZ: -0.12,
    shRZ: 0.12,
    headY: Math.sin(time * 0.4) * 0.22,
    chestX: Math.sin(time * 1.9) * 0.012,
  };
}

function linhHaBase(time: number): PoseDelta {
  return {
    shLX: -0.2,
    shRX: -0.2,
    shLZ: 0.2,
    shRZ: -0.2,
    elbL: -0.6,
    elbR: -0.6,
    headX: -0.08,
    chestX: -0.04 + Math.sin(time * 1.9) * 0.01,
  };
}

function huyenAmBase(time: number): PoseDelta {
  return {
    legLX: -0.04,
    legRX: 0.04,
    shLX: 0.1,
    shRX: 0.1,
    headY: Math.sin(time * 0.5) * 0.25,
    chestX: Math.sin(time * 1.9) * 0.012,
  };
}

function uMinhBase(time: number): PoseDelta {
  return {
    legLX: -0.08,
    legRX: 0.05,
    kneeL: 0.12,
    kneeR: 0.1,
    lean: 0.05,
    bob: -0.02,
    shLZ: -0.2,
    shRZ: 0.2,
    chestX: Math.sin(time * 1.9) * 0.01,
  };
}

const COMMON_FIDGETS: FidgetDef[] = [
  { id: 'lookAround', dur: 3.5, pose: lookAround },
  { id: 'shiftWeight', dur: 2.8, pose: shiftWeight },
  { id: 'rollNeck', dur: 2.2, pose: rollNeck },
];

export const SECT_IDLE: Record<string, IdleSet> = {
  lang_tieu: {
    base: langTieuBase,
    fidgets: [
      { id: 'checkSword', dur: 2.6, pose: checkSword },
      { id: 'stretch', dur: 3.0, pose: stretchArms },
      ...COMMON_FIDGETS,
    ],
  },
  huyen_nham: {
    base: huyenNhamBase,
    fidgets: [
      { id: 'graspStaff', dur: 2.8, pose: graspStaff },
      { id: 'rollNeck', dur: 2.4, pose: rollNeck },
      ...COMMON_FIDGETS,
    ],
  },
  thanh_tieu: {
    base: thanhTieuBase,
    fidgets: [
      { id: 'fanOpen', dur: 2.6, pose: fanOpen },
      { id: 'stretch', dur: 3.0, pose: stretchArms },
      ...COMMON_FIDGETS,
    ],
  },
  linh_ha: {
    base: linhHaBase,
    fidgets: [
      { id: 'pray', dur: 3.2, pose: prayPose },
      { id: 'lookAround', dur: 3.5, pose: lookAround },
      ...COMMON_FIDGETS,
    ],
  },
  huyen_am: {
    base: huyenAmBase,
    fidgets: [
      { id: 'flickTalisman', dur: 2.4, pose: flickTalisman },
      { id: 'rollNeck', dur: 2.4, pose: rollNeck },
      ...COMMON_FIDGETS,
    ],
  },
  u_minh: {
    base: uMinhBase,
    fidgets: [
      { id: 'knifeTwirl', dur: 2.4, pose: knifeTwirl },
      { id: 'shiftWeight', dur: 2.8, pose: shiftWeight },
      ...COMMON_FIDGETS,
    ],
  },
};

// ---------- NPC_IDLE (5 kiểu, trả tư thế đứng cơ sở) ----------
function npcElder(time: number): PoseDelta {
  return {
    // Chắp tay sau lưng
    shLX: 0.35,
    shRX: 0.35,
    shLZ: 0.25,
    shRZ: -0.25,
    elbL: -0.9,
    elbR: -0.9,
    chestX: Math.sin(time * 1.9) * 0.01,
  };
}

function npcGranny(time: number): PoseDelta {
  return {
    shLX: 0.35,
    shRX: 0.35,
    shLZ: 0.25,
    shRZ: -0.25,
    elbL: -0.9,
    elbR: -0.9,
    chestX: 0.32,
    headX: -0.3,
    lean: 0.05 + Math.sin(time * 0.8) * 0.01,
  };
}

function npcGuard(time: number): PoseDelta {
  return {
    // Khoanh tay
    shLX: -0.55,
    shRX: -0.55,
    shLZ: 0.3,
    shRZ: -0.3,
    elbL: -1.85,
    elbR: -1.85,
    headY: Math.sin(time * 0.3) * 0.4,
  };
}

function npcHealer(_time: number): PoseDelta {
  return {
    shLX: -0.35,
    shRX: -0.35,
    shLZ: 0.35,
    shRZ: -0.35,
    elbL: -1.15,
    elbR: -1.15,
  };
}

function npcSmith(_time: number): PoseDelta {
  return { shLZ: -0.25, elbL: -0.5 };
}

export const NPC_IDLE: Record<NpcStyle, (time: number) => PoseDelta> = {
  elder: npcElder,
  granny: npcGranny,
  guard: npcGuard,
  healer: npcHealer,
  smith: npcSmith,
};

/** Cộng delta vào `base`, trả object mới (không dùng để perf nóng). */
export function mergeDelta(base: PoseDelta, add: PoseDelta): PoseDelta {
  const out: PoseDelta = { ...base };
  for (const k of Object.keys(add) as (keyof Pose)[]) {
    out[k] = (out[k] ?? 0) + (add[k] ?? 0);
  }
  return out;
}
