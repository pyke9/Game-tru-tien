import type { Appearance } from '../../../shared/appearance';
import { EYE_COLORS, FACES, HAIRS, HAIR_COLORS, SKIN_COLORS, type Gender } from '../../../shared/data/appearance';
import type { SectDef } from '../../../shared/data/sects';
import { NPC_LOOKS, SECT_LOOKS, type BaseLook, type Look, type NpcStyle } from './characterLooks';

/**
 * Ghép Look cuối cùng từ phái + Appearance (+ kiểu NPC). Hàm thuần, không đọc trạng thái ngoài:
 * cùng đầu vào cho cùng Look trên mọi client (1.12).
 *
 * Trang phục, vũ khí, phụ kiện, hoa văn, áo trong, ấn ký lấy từ `SECT_LOOKS` (hoặc `NPC_LOOKS` khi có `npc`).
 * Thân, mặt, tóc và màu lấy từ Appearance. Với `defaultAppearance(sect.id)`, `hair`, `hairColor`,
 * `skin`, `eye`, `build` trùng `SECT_LOOKS[sect.id]` (1.15).
 * Chỉ số ngoài danh mục (dữ liệu chưa qua kiểm tra) rơi về giá trị của Look gốc.
 */
export function resolveLook(sect: Pick<SectDef, 'id'>, ap: Appearance, npc?: NpcStyle): Look {
  const base: BaseLook = npc ? NPC_LOOKS[npc] : (SECT_LOOKS[sect.id] ?? SECT_LOOKS.lang_tieu);
  const face = FACES[ap.gender]?.[ap.face];
  const hair = HAIRS[ap.gender]?.[ap.hair];
  // Nhân vật nữ không để râu (kiểu NPC trưởng lão có 'beard').
  const extras = ap.gender === 'female' ? base.extras.filter((e) => e !== 'beard') : [...base.extras];
  return {
    ...base,
    extras,
    gender: ap.gender,
    face: ap.face,
    hair: hair?.shape ?? base.hair,
    hairColor: HAIR_COLORS[ap.hairColor] ?? base.hairColor,
    skin: SKIN_COLORS[ap.skin] ?? base.skin,
    eye: EYE_COLORS[ap.eye] ?? base.eye,
    soft: face?.soft ?? base.soft,
    lips: face ? face.lips : base.lips,
    height: ap.height / 100,
    build: ap.build / 100,
  };
}

/** Giới tính và khuôn mặt của kiểu NPC khi không có Appearance riêng. */
export const NPC_FACES: Record<NpcStyle, { gender: Gender; face: number }> = {
  elder: { gender: 'male', face: 1 },
  smith: { gender: 'male', face: 7 },
  granny: { gender: 'female', face: 3 },
  guard: { gender: 'male', face: 3 },
  healer: { gender: 'female', face: 0 },
};

/** Look của kiểu NPC không có Appearance: giữ nguyên `NPC_LOOKS` (tóc, màu, vóc dáng, môi), chiều cao 1. */
export function npcLook(npc: NpcStyle): Look {
  const base = NPC_LOOKS[npc];
  const f = NPC_FACES[npc];
  return { ...base, extras: [...base.extras], gender: f.gender, face: f.face, height: ({elder:1.055,smith:1.02,granny:.91,guard:1.07,healer:.965})[npc] };
}
