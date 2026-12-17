import type { Gender, HairShape } from '../../../shared/data/appearance';
import type { Motif } from './characterTextures';

/** Ngoại hình nhân vật: kiểu tóc / mũ, vũ khí, phụ kiện, hoa văn vải, tỉ lệ thân. */

/** Hình tóc dựng được; trùng `HairShape` của Appearance_Catalog. */
export type Hair = HairShape;
export type Weapon = 'sword' | 'staff' | 'talisman' | 'fan' | 'banner' | 'daggers' | 'none' | 'hammer';
export type Extra =
  | 'sash'
  | 'beads'
  | 'orbs'
  | 'scarf'
  | 'talismans'
  | 'cape'
  | 'apron'
  | 'beard'
  | 'shoulderPads'
  | 'mask'
  | 'kasaya'
  | 'pendant'
  | 'gourd';

/** Ngoại hình gốc theo phái / kiểu NPC (bảng `SECT_LOOKS`, `NPC_LOOKS`), chưa ghép Appearance. */
export interface BaseLook {
  hair: Hair;
  weapon: Weapon;
  extras: Extra[];
  /** Bán kính miệng tay áo (0.075 hẹp .. 0.15 rộng). */
  sleeve: number;
  /** Độ dài áo ngoài: 1 = gần chạm đất, 0.5 = tới gối. */
  skirt: number;
  /** Tỉ lệ thân (vai rộng / người to). */
  build: number;
  hairColor: number;
  skin: number;
  eye: number;
  /** Nét mặt mềm, mi cong. */
  soft: boolean;
  motif: Motif;
  /** Màu áo trong (mặc định: màu phụ pha trắng). */
  inner?: number;
  wrinkles?: boolean;
  mark?: number;
  lips?: number;
}

/** Look cuối cùng do `resolveLook` ghép từ phái + Appearance (+ kiểu NPC). */
export interface Look extends BaseLook {
  gender: Gender;
  /** Chỉ số trong FACES[gender]. */
  face: number;
  /** Hệ số chiều cao 0,92 .. 1,08. */
  height: number;
}

export type NpcStyle = 'elder' | 'smith' | 'granny' | 'guard' | 'healer';

export const SECT_LOOKS: Record<string, BaseLook> = {
  lang_tieu: {
    hair: 'topknot', weapon: 'sword', extras: ['sash', 'pendant'], sleeve: 0.101, skirt: 0.95, build: 1,
    hairColor: 0x15110f, skin: 0xf2cfae, eye: 0x3a2a1e, soft: false, motif: 'cloud', inner: 0xf4f6fb,
  },
  huyen_nham: {
    hair: 'bald', weapon: 'staff', extras: ['beads', 'kasaya'], sleeve: 0.128, skirt: 0.9, build: 1.15,
    hairColor: 0x15110f, skin: 0xe2b48a, eye: 0x3a2a1e, soft: false, motif: 'lattice', mark: 0xc0392b,
  },
  thien_co: {
    hair: 'scholar', weapon: 'talisman', extras: ['talismans', 'sash', 'pendant'], sleeve: 0.150, skirt: 1, build: 0.95,
    hairColor: 0x1d1714, skin: 0xf3d3b5, eye: 0x4a3a6a, soft: false, motif: 'lattice',
  },
  bich_thuy: {
    hair: 'long', weapon: 'fan', extras: ['sash', 'pendant'], sleeve: 0.143, skirt: 1, build: 0.88,
    hairColor: 0x1b1210, skin: 0xf6dac0, eye: 0x2a5a5a, soft: true, motif: 'wave', lips: 0xc8606a, mark: 0x35b3a8,
  },
  u_minh: {
    hair: 'hood', weapon: 'banner', extras: ['orbs', 'cape'], sleeve: 0.120, skirt: 1, build: 1,
    hairColor: 0x0f0f12, skin: 0xcdb8a6, eye: 0x9be36a, soft: false, motif: 'vine',
  },
  huyet_anh: {
    hair: 'ponytail', weapon: 'daggers', extras: ['scarf', 'mask', 'shoulderPads'], sleeve: 0.079, skirt: 0.62, build: 0.95,
    hairColor: 0x120c0c, skin: 0xeccaa8, eye: 0x6a1a1a, soft: false, motif: 'flame',
  },
};

export const NPC_LOOKS: Record<NpcStyle, BaseLook> = {
  elder: {
    hair: 'elder', weapon: 'none', extras: ['beard', 'sash', 'gourd'], sleeve: 0.150, skirt: 1, build: 0.95,
    hairColor: 0xe8e6e0, skin: 0xf0cba8, eye: 0x3a2a1e, soft: false, motif: 'cloud', wrinkles: true,
  },
  smith: {
    hair: 'bald', weapon: 'hammer', extras: ['apron'], sleeve: 0.075, skirt: 0.55, build: 1.28,
    hairColor: 0x2a201a, skin: 0xd09a70, eye: 0x2a1a10, soft: false, motif: 'plain',
  },
  granny: {
    hair: 'bun', weapon: 'none', extras: ['pendant'], sleeve: 0.113, skirt: 1, build: 0.86,
    hairColor: 0xb8b4ae, skin: 0xefcaa6, eye: 0x3a2a1e, soft: true, motif: 'vine', wrinkles: true,
  },
  guard: {
    hair: 'topknot', weapon: 'sword', extras: ['shoulderPads', 'cape'], sleeve: 0.082, skirt: 0.75, build: 1.15,
    hairColor: 0x15110f, skin: 0xe2b48a, eye: 0x2a1a10, soft: false, motif: 'lattice',
  },
  healer: {
    hair: 'long', weapon: 'none', extras: ['sash', 'gourd'], sleeve: 0.128, skirt: 1, build: 0.88,
    hairColor: 0x1b1210, skin: 0xf6dac0, eye: 0x2a5a3a, soft: true, motif: 'vine', lips: 0xc8706a,
  },
};
