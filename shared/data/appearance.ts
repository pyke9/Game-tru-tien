/**
 * Appearance_Catalog: các lựa chọn hợp lệ của ngoại hình nhân vật (Yêu cầu 1.1).
 * Thuần dữ liệu, client và server cùng import. Không import gì từ client.
 */

export type Gender = 'male' | 'female';
export const GENDERS: readonly Gender[] = ['male', 'female'];

/**
 * Hình tóc mà client dựng được. 8 kiểu đầu khớp `buildHair` hiện có trong
 * `client/src/entities/characterParts.ts` (và kiểu `Hair` của `characterLooks.ts`),
 * các kiểu sau là kiểu mới.
 */
export type HairShape =
  | 'topknot' | 'long' | 'bald' | 'scholar' | 'hood' | 'ponytail' | 'elder' | 'bun'
  | 'crew' | 'wild' | 'braid' | 'twinBuns' | 'bob' | 'halfUp';

export interface FaceDef {
  id: string;
  /** Kiểu mắt (0 tròn .. 1 dài hẹp). */
  eyeShape: number;
  /** Độ dày/xếch lông mày (0 .. 1). */
  brow: number;
  /** Độ vuông của cằm (0 thon .. 1 vuông). */
  jaw: number;
  /** Nét mặt mềm, mi cong. */
  soft: boolean;
  /** Màu môi riêng (nếu có). */
  lips?: number;
}

export interface HairDef {
  id: string;
  shape: HairShape;
  /** Kiểu đặc trưng của môn phái (id phái), ví dụ đầu trọc Huyền Nham, mũ trùm U Minh. */
  sectSignature?: string;
  /** Cách xử lý khi đội mũ (1.17): 'tuck' = thay bằng bản thu gọn, 'hide' = ẩn hẳn. */
  underHat: 'tuck' | 'hide';
}

export const FACES: Record<Gender, readonly FaceDef[]> = {
  male: [
    { id: 'm_kiem', eyeShape: 0.6, brow: 0.7, jaw: 0.6, soft: false },
    { id: 'm_hien', eyeShape: 0.4, brow: 0.4, jaw: 0.4, soft: false },
    { id: 'm_thu_sinh', eyeShape: 0.5, brow: 0.3, jaw: 0.3, soft: false },
    { id: 'm_vo_tuong', eyeShape: 0.7, brow: 0.9, jaw: 0.9, soft: false },
    { id: 'm_lang_tu', eyeShape: 0.8, brow: 0.6, jaw: 0.5, soft: false },
    { id: 'm_thieu_nien', eyeShape: 0.2, brow: 0.3, jaw: 0.2, soft: true },
    { id: 'm_lanh', eyeShape: 0.9, brow: 0.8, jaw: 0.7, soft: false },
    { id: 'm_phuc_hau', eyeShape: 0.3, brow: 0.5, jaw: 0.8, soft: false },
  ],
  female: [
    { id: 'f_thuy', eyeShape: 0.5, brow: 0.2, jaw: 0.2, soft: true, lips: 0xc8606a },
    { id: 'f_hoa', eyeShape: 0.3, brow: 0.2, jaw: 0.1, soft: true, lips: 0xd0707a },
    { id: 'f_kiem', eyeShape: 0.7, brow: 0.5, jaw: 0.3, soft: true, lips: 0xb85a60 },
    { id: 'f_hien', eyeShape: 0.4, brow: 0.3, jaw: 0.2, soft: true, lips: 0xc87070 },
    { id: 'f_lanh', eyeShape: 0.9, brow: 0.6, jaw: 0.3, soft: true, lips: 0xa04a58 },
    { id: 'f_tieu_muoi', eyeShape: 0.1, brow: 0.2, jaw: 0.1, soft: true, lips: 0xe08088 },
    { id: 'f_quy_phi', eyeShape: 0.8, brow: 0.4, jaw: 0.2, soft: true, lips: 0xb03a4a },
    { id: 'f_hiep_nu', eyeShape: 0.6, brow: 0.6, jaw: 0.4, soft: true, lips: 0xb86068 },
  ],
};

/**
 * 10 kiểu mỗi giới tính. Mỗi giới đều có đủ 6 kiểu đặc trưng của 6 phái để đổi phái
 * trong Character_Creator luôn đặt được tóc đặc trưng (1.4).
 */
export const HAIRS: Record<Gender, readonly HairDef[]> = {
  male: [
    { id: 'm_topknot', shape: 'topknot', sectSignature: 'lang_tieu', underHat: 'tuck' },
    { id: 'm_bald', shape: 'bald', sectSignature: 'huyen_nham', underHat: 'hide' },
    { id: 'm_scholar', shape: 'scholar', sectSignature: 'thien_co', underHat: 'tuck' },
    { id: 'm_long', shape: 'long', sectSignature: 'bich_thuy', underHat: 'tuck' },
    { id: 'm_hood', shape: 'hood', sectSignature: 'u_minh', underHat: 'hide' },
    { id: 'm_ponytail', shape: 'ponytail', sectSignature: 'huyet_anh', underHat: 'tuck' },
    { id: 'm_elder', shape: 'elder', underHat: 'tuck' },
    { id: 'm_crew', shape: 'crew', underHat: 'hide' },
    { id: 'm_wild', shape: 'wild', underHat: 'tuck' },
    { id: 'm_braid', shape: 'braid', underHat: 'tuck' },
  ],
  female: [
    { id: 'f_topknot', shape: 'topknot', sectSignature: 'lang_tieu', underHat: 'tuck' },
    { id: 'f_bald', shape: 'bald', sectSignature: 'huyen_nham', underHat: 'hide' },
    { id: 'f_scholar', shape: 'scholar', sectSignature: 'thien_co', underHat: 'tuck' },
    { id: 'f_long', shape: 'long', sectSignature: 'bich_thuy', underHat: 'tuck' },
    { id: 'f_hood', shape: 'hood', sectSignature: 'u_minh', underHat: 'hide' },
    { id: 'f_ponytail', shape: 'ponytail', sectSignature: 'huyet_anh', underHat: 'tuck' },
    { id: 'f_bun', shape: 'bun', underHat: 'tuck' },
    { id: 'f_twin_buns', shape: 'twinBuns', underHat: 'tuck' },
    { id: 'f_bob', shape: 'bob', underHat: 'hide' },
    { id: 'f_half_up', shape: 'halfUp', underHat: 'tuck' },
  ],
};

/** 16 màu tóc; 5 màu đầu là `hairColor` của `SECT_LOOKS`, kế tiếp là màu của `NPC_LOOKS`. */
export const HAIR_COLORS: readonly number[] = [
  0x15110f, 0x1d1714, 0x1b1210, 0x0f0f12, 0x120c0c,
  0xe8e6e0, 0x2a201a, 0xb8b4ae,
  0x3b2618, 0x5a3a22, 0x7a4e2c, 0x2a2f3a, 0x4a1e1e, 0x8a8f99, 0x1e2a24, 0xc9b48a,
];

/** 10 màu da; 6 màu đầu là `skin` của `SECT_LOOKS`, kế tiếp là màu của `NPC_LOOKS`. */
export const SKIN_COLORS: readonly number[] = [
  0xf2cfae, 0xe2b48a, 0xf3d3b5, 0xf6dac0, 0xcdb8a6, 0xeccaa8,
  0xf0cba8, 0xd09a70, 0xefcaa6,
  0xb98260,
];

/** 12 màu mắt; 5 màu đầu là `eye` của `SECT_LOOKS`, kế tiếp là màu của `NPC_LOOKS`. */
export const EYE_COLORS: readonly number[] = [
  0x3a2a1e, 0x4a3a6a, 0x2a5a5a, 0x9be36a, 0x6a1a1a,
  0x2a1a10, 0x2a5a3a,
  0x1a1a1a, 0x5a4020, 0x2a3a6a, 0x7a6a3a, 0x5a5a62,
];

/** Chiều cao theo phần trăm, bước 1 (= 0,01). */
export const HEIGHT_RANGE = { min: 92, max: 108 } as const;
/** Vóc dáng theo phần trăm, bước 1 (= 0,01). */
export const BUILD_RANGE = { min: 85, max: 115 } as const;

export interface SectDefault {
  gender: Gender;
  face: number;
  /** Chỉ số trong HAIRS[gender]. */
  hair: number;
  /** Màu sao chép từ `SECT_LOOKS` (client/src/entities/characterLooks.ts). */
  hairColor: number;
  skin: number;
  eye: number;
  /** `SECT_LOOKS.build` × 100. */
  build: number;
}

/** Ngoại hình mặc định của từng phái (1.15): Bích Thủy nữ, các phái khác nam, chiều cao 100. */
export const SECT_DEFAULTS: Record<string, SectDefault> = {
  lang_tieu: { gender: 'male', face: 0, hair: 0, hairColor: 0x15110f, skin: 0xf2cfae, eye: 0x3a2a1e, build: 100 },
  huyen_nham: { gender: 'male', face: 3, hair: 1, hairColor: 0x15110f, skin: 0xe2b48a, eye: 0x3a2a1e, build: 115 },
  thien_co: { gender: 'male', face: 2, hair: 2, hairColor: 0x1d1714, skin: 0xf3d3b5, eye: 0x4a3a6a, build: 95 },
  bich_thuy: { gender: 'female', face: 0, hair: 3, hairColor: 0x1b1210, skin: 0xf6dac0, eye: 0x2a5a5a, build: 88 },
  u_minh: { gender: 'male', face: 6, hair: 4, hairColor: 0x0f0f12, skin: 0xcdb8a6, eye: 0x9be36a, build: 100 },
  huyet_anh: { gender: 'male', face: 4, hair: 5, hairColor: 0x120c0c, skin: 0xeccaa8, eye: 0x6a1a1a, build: 95 },
};

/** Chỉ số kiểu tóc đặc trưng của phái trong HAIRS[gender], hoặc -1. */
export function signatureHair(gender: Gender, sectId: string): number {
  return HAIRS[gender].findIndex((h) => h.sectSignature === sectId);
}
