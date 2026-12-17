/**
 * Appearance_Codec và kiểm tra Appearance (Yêu cầu 1, 13.3, 16.5, 16.6). Hàm thuần, tất định.
 * Chỉ `server/lobby.ts`, `server/characterStore.ts` và client import file này;
 * mô phỏng server (`world.ts`, `combat.ts`, `shared/movement.ts`) không import (1.13).
 */
import {
  BUILD_RANGE,
  EYE_COLORS,
  FACES,
  GENDERS,
  HAIRS,
  HAIR_COLORS,
  HEIGHT_RANGE,
  SECT_DEFAULTS,
  SKIN_COLORS,
  type Gender,
} from './data/appearance';
import { mulberry32 } from './rng';

export interface Appearance {
  gender: Gender;
  /** Chỉ số trong FACES[gender]. */
  face: number;
  /** Chỉ số trong HAIRS[gender]. */
  hair: number;
  /** Chỉ số trong HAIR_COLORS. */
  hairColor: number;
  /** Chỉ số trong SKIN_COLORS. */
  skin: number;
  /** Chỉ số trong EYE_COLORS. */
  eye: number;
  /** 92..108 (phần trăm). */
  height: number;
  /** 85..115 (phần trăm). */
  build: number;
}

export const APPEARANCE_CODEC_VERSION = 1;
/** Số byte của chuỗi mã hóa (1 byte phiên bản + 4 byte chứa 30 bit). */
export const APPEARANCE_BYTES = 5;

/** Thứ tự kiểm tra và thứ tự gói bit: [tên, số bit]. */
const FIELDS: readonly (readonly [keyof Appearance, number])[] = [
  ['gender', 1],
  ['face', 3],
  ['hair', 4],
  ['hairColor', 4],
  ['skin', 4],
  ['eye', 4],
  ['height', 5],
  ['build', 5],
];

/** Tên tham số tiếng Việt cho thông báo lỗi ở Lobby. */
export const APPEARANCE_FIELD_NAMES: Record<keyof Appearance, string> = {
  gender: 'Giới tính',
  face: 'Khuôn mặt',
  hair: 'Kiểu tóc',
  hairColor: 'Màu tóc',
  skin: 'Màu da',
  eye: 'Màu mắt',
  height: 'Chiều cao',
  build: 'Vóc dáng',
};

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: readonly number[]): string {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | (b & 0xff);
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      out += B64[(acc >>> bits) & 63];
    }
    acc &= (1 << bits) - 1;
  }
  if (bits > 0) out += B64[(acc << (6 - bits)) & 63];
  return out;
}

/** Trả mảng byte, hoặc null nếu có ký tự lạ hoặc bit thừa cuối khác 0 (chuỗi không chuẩn). */
function fromBase64Url(s: string): number[] | null {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = B64.indexOf(s[i]);
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >>> bits) & 0xff);
    }
    acc &= (1 << bits) - 1;
  }
  if (acc !== 0) return null;
  return out;
}

function fieldValue(a: Appearance, k: keyof Appearance): number {
  switch (k) {
    case 'gender':
      return a.gender === 'female' ? 1 : 0;
    case 'height':
      return a.height - HEIGHT_RANGE.min;
    case 'build':
      return a.build - BUILD_RANGE.min;
    default:
      return a[k];
  }
}

/** Mã hóa Appearance hợp lệ thành 5 byte base64url (7 ký tự). */
export function encodeAppearance(a: Appearance): string {
  let packed = 0;
  for (const [k, n] of FIELDS) packed = packed * (1 << n) + (fieldValue(a, k) & ((1 << n) - 1));
  return toBase64Url([
    APPEARANCE_CODEC_VERSION,
    Math.floor(packed / 0x1000000) & 0xff,
    (packed >>> 16) & 0xff,
    (packed >>> 8) & 0xff,
    packed & 0xff,
  ]);
}

/**
 * Trả null nếu chuỗi sai định dạng, sai phiên bản hoặc độ dài byte khác 5.
 * Không kiểm tra miền giá trị (gọi `appearanceError` sau). Không ném ngoại lệ.
 */
export function decodeAppearance(s: unknown): Appearance | null {
  if (typeof s !== 'string' || s.length !== 7) return null;
  const bytes = fromBase64Url(s);
  if (!bytes || bytes.length !== APPEARANCE_BYTES || bytes[0] !== APPEARANCE_CODEC_VERSION) return null;
  if (bytes[1] & 0xc0) return null; // 2 bit cao không dùng phải bằng 0
  let packed = ((bytes[1] << 24) | (bytes[2] << 16) | (bytes[3] << 8) | bytes[4]) >>> 0;
  const v: Partial<Record<keyof Appearance, number>> = {};
  for (let i = FIELDS.length - 1; i >= 0; i--) {
    const [k, n] = FIELDS[i];
    v[k] = packed & ((1 << n) - 1);
    packed >>>= n;
  }
  return {
    gender: v.gender === 1 ? 'female' : 'male',
    face: v.face!,
    hair: v.hair!,
    hairColor: v.hairColor!,
    skin: v.skin!,
    eye: v.eye!,
    height: v.height! + HEIGHT_RANGE.min,
    build: v.build! + BUILD_RANGE.min,
  };
}

const inRange = (v: unknown, lo: number, hi: number): boolean =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Tên tham số đầu tiên sai miền, 'format' nếu không phải đối tượng, hoặc null nếu hợp lệ. */
export function appearanceError(a: unknown): keyof Appearance | 'format' | null {
  if (typeof a !== 'object' || a === null || Array.isArray(a)) return 'format';
  const r = a as Record<string, unknown>;
  if (typeof r.gender !== 'string' || !(GENDERS as readonly string[]).includes(r.gender)) return 'gender';
  const g = r.gender as Gender;
  if (!inRange(r.face, 0, FACES[g].length - 1)) return 'face';
  if (!inRange(r.hair, 0, HAIRS[g].length - 1)) return 'hair';
  if (!inRange(r.hairColor, 0, HAIR_COLORS.length - 1)) return 'hairColor';
  if (!inRange(r.skin, 0, SKIN_COLORS.length - 1)) return 'skin';
  if (!inRange(r.eye, 0, EYE_COLORS.length - 1)) return 'eye';
  if (!inRange(r.height, HEIGHT_RANGE.min, HEIGHT_RANGE.max)) return 'height';
  if (!inRange(r.build, BUILD_RANGE.min, BUILD_RANGE.max)) return 'build';
  return null;
}

const indexOr0 = (list: readonly number[], c: number) => Math.max(0, list.indexOf(c));

/** Default_Appearance của phái (1.15). Phái lạ dùng mặc định Lăng Tiêu. */
export function defaultAppearance(sectId: string): Appearance {
  const d = SECT_DEFAULTS[sectId] ?? SECT_DEFAULTS.lang_tieu;
  return {
    gender: d.gender,
    face: d.face,
    hair: d.hair,
    hairColor: indexOr0(HAIR_COLORS, d.hairColor),
    skin: indexOr0(SKIN_COLORS, d.skin),
    eye: indexOr0(EYE_COLORS, d.eye),
    height: 100,
    build: d.build,
  };
}

const pick = (rng: () => number, n: number): number => Math.min(n - 1, Math.floor(rng() * n));

/** Appearance ngẫu nhiên trong Appearance_Catalog (1.3). Tất định theo `rng`. */
export function randomAppearance(rng: () => number): Appearance {
  const gender = GENDERS[pick(rng, GENDERS.length)];
  return {
    gender,
    face: pick(rng, FACES[gender].length),
    hair: pick(rng, HAIRS[gender].length),
    hairColor: pick(rng, HAIR_COLORS.length),
    skin: pick(rng, SKIN_COLORS.length),
    eye: pick(rng, EYE_COLORS.length),
    height: HEIGHT_RANGE.min + pick(rng, HEIGHT_RANGE.max - HEIGHT_RANGE.min + 1),
    build: BUILD_RANGE.min + pick(rng, BUILD_RANGE.max - BUILD_RANGE.min + 1),
  };
}

/**
 * Dùng khi nạp Save_Data (1.14, 16.5, 16.6): hợp lệ thì giữ (bản sao chỉ gồm các trường Appearance),
 * không thì Default_Appearance của phái. Nhận cả đối tượng chỉ số lẫn chuỗi mã hóa.
 */
export function sanitizeAppearance(
  raw: unknown,
  sectId: string,
): { ap: Appearance; replaced: 'missing' | 'invalid' | null } {
  if (raw === undefined || raw === null) return { ap: defaultAppearance(sectId), replaced: 'missing' };
  const obj = typeof raw === 'string' ? decodeAppearance(raw) : raw;
  if (obj === null || appearanceError(obj) !== null) return { ap: defaultAppearance(sectId), replaced: 'invalid' };
  const a = obj as Appearance;
  return {
    ap: {
      gender: a.gender, face: a.face, hair: a.hair, hairColor: a.hairColor,
      skin: a.skin, eye: a.eye, height: a.height, build: a.build,
    },
    replaced: null,
  };
}

/** Băm chuỗi FNV-1a 32 bit, tất định trên mọi máy. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Appearance của dân làng (13.3): tất định theo id NPC, mọi client cho cùng kết quả. */
export function villagerAppearance(npcId: string): Appearance {
  return randomAppearance(mulberry32(hashString(npcId)));
}
