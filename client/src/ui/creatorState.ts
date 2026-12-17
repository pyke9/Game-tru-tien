/**
 * Trạng thái Character_Creator (Yêu cầu 1.2 đến 1.4): reducer thuần, không DOM, không Three.js.
 * `login.ts` giữ một `CreatorState`, mỗi thao tác của người chơi thay bằng trạng thái mới rồi vẽ lại.
 */
import { defaultAppearance, randomAppearance, type Appearance } from '../../../shared/appearance';
import {
  BUILD_RANGE,
  EYE_COLORS,
  FACES,
  GENDERS,
  HAIRS,
  HAIR_COLORS,
  HEIGHT_RANGE,
  SKIN_COLORS,
  signatureHair,
  type Gender,
  type HairShape,
} from '../../../shared/data/appearance';

export interface CreatorState {
  sectId: string;
  ap: Appearance;
  /** Người chơi đã tự chọn kiểu tóc (bấm ô Kiểu tóc hoặc "Ngẫu nhiên"); khi đó đổi phái không đổi tóc. */
  hairTouched: boolean;
}

/** Trạng thái đầu: Default_Appearance của phái, tóc chưa tự chọn. */
export function initCreator(sectId: string): CreatorState {
  return { sectId, ap: defaultAppearance(sectId), hairTouched: false };
}

const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));

/** Tóc theo phái nếu có kiểu đặc trưng, không thì giữ chỉ số hiện tại (kẹp vào miền). */
function sectHair(gender: Gender, sectId: string, fallback: number): number {
  const sig = signatureHair(gender, sectId);
  return sig >= 0 ? sig : clampInt(fallback, 0, HAIRS[gender].length - 1);
}

/**
 * Đặt một tham số. Giá trị ngoài miền bị kẹp vào Appearance_Catalog nên kết quả luôn hợp lệ.
 * Đặt `hair` đánh dấu `hairTouched`. Đổi giới tính giữ chỉ số khuôn mặt/tóc (kẹp theo danh sách
 * của giới mới); nếu tóc chưa tự chọn thì lấy kiểu đặc trưng phái của giới mới.
 */
export function setParam(s: CreatorState, k: keyof Appearance, v: number | Gender): CreatorState {
  const ap = { ...s.ap };
  let hairTouched = s.hairTouched;
  if (k === 'gender') {
    const g: Gender = (GENDERS as readonly unknown[]).includes(v) ? (v as Gender) : ap.gender;
    ap.gender = g;
    ap.face = clampInt(ap.face, 0, FACES[g].length - 1);
    ap.hair = hairTouched ? clampInt(ap.hair, 0, HAIRS[g].length - 1) : sectHair(g, s.sectId, ap.hair);
    return { ...s, ap, hairTouched };
  }
  const n = typeof v === 'number' && Number.isFinite(v) ? v : ap[k];
  switch (k) {
    case 'face':
      ap.face = clampInt(n, 0, FACES[ap.gender].length - 1);
      break;
    case 'hair':
      ap.hair = clampInt(n, 0, HAIRS[ap.gender].length - 1);
      hairTouched = true;
      break;
    case 'hairColor':
      ap.hairColor = clampInt(n, 0, HAIR_COLORS.length - 1);
      break;
    case 'skin':
      ap.skin = clampInt(n, 0, SKIN_COLORS.length - 1);
      break;
    case 'eye':
      ap.eye = clampInt(n, 0, EYE_COLORS.length - 1);
      break;
    case 'height':
      ap.height = clampInt(n, HEIGHT_RANGE.min, HEIGHT_RANGE.max);
      break;
    case 'build':
      ap.build = clampInt(n, BUILD_RANGE.min, BUILD_RANGE.max);
      break;
  }
  return { ...s, ap, hairTouched };
}

/** Đổi phái (1.4): giữ mọi tham số; tóc thành kiểu đặc trưng phái mới chỉ khi chưa tự chọn tóc. */
export function changeSect(s: CreatorState, sectId: string): CreatorState {
  const ap = { ...s.ap };
  if (!s.hairTouched) ap.hair = sectHair(ap.gender, sectId, ap.hair);
  return { sectId, ap, hairTouched: s.hairTouched };
}

/** "Ngẫu nhiên" (1.3): Appearance ngẫu nhiên trong catalog; tóc ngẫu nhiên tính là đã chọn. */
export function randomize(s: CreatorState, rng: () => number): CreatorState {
  return { sectId: s.sectId, ap: randomAppearance(rng), hairTouched: true };
}

/** Bước tới/lùi vòng tròn trong danh sách `n` phần tử (ô mũi tên trái/phải). */
export function cycle(i: number, delta: number, n: number): number {
  return (((i + delta) % n) + n) % n;
}

const FACE_LABELS: Record<string, string> = {
  m_kiem: 'Kiếm khách',
  m_hien: 'Hiền hòa',
  m_thu_sinh: 'Thư sinh',
  m_vo_tuong: 'Võ tướng',
  m_lang_tu: 'Lãng tử',
  m_thieu_nien: 'Thiếu niên',
  m_lanh: 'Lạnh lùng',
  m_phuc_hau: 'Phúc hậu',
  f_thuy: 'Thủy mị',
  f_hoa: 'Như hoa',
  f_kiem: 'Nữ kiếm',
  f_hien: 'Hiền thục',
  f_lanh: 'Băng lãnh',
  f_tieu_muoi: 'Tiểu muội',
  f_quy_phi: 'Quý phi',
  f_hiep_nu: 'Hiệp nữ',
};

const HAIR_LABELS: Record<HairShape, string> = {
  topknot: 'Búi đỉnh',
  long: 'Tóc dài xõa',
  bald: 'Đầu trọc',
  scholar: 'Khăn thư sinh',
  hood: 'Mũ trùm',
  ponytail: 'Đuôi ngựa',
  elder: 'Búi lão',
  bun: 'Búi tròn',
  crew: 'Tóc ngắn',
  wild: 'Tóc bờm',
  braid: 'Tết bím',
  twinBuns: 'Song búi',
  bob: 'Ngang vai',
  halfUp: 'Búi nửa đầu',
};

/** Tên khuôn mặt tiếng Việt cho ô chọn. */
export function faceLabel(gender: Gender, face: number): string {
  const f = FACES[gender][face];
  return f ? (FACE_LABELS[f.id] ?? f.id) : '?';
}

/** Tên kiểu tóc tiếng Việt cho ô chọn. */
export function hairLabel(gender: Gender, hair: number): string {
  const h = HAIRS[gender][hair];
  return h ? (HAIR_LABELS[h.shape] ?? h.id) : '?';
}
