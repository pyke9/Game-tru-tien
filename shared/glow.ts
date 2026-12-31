/**
 * Enhance_Glow (Yêu cầu 3): luật thuần cho hiệu ứng phát sáng vũ khí theo cấp cường hóa.
 * Không import Three.js hay client; phần vẽ ở CharacterModel đọc các tham số này.
 */

export type GlowTier = 0 | 1 | 2 | 3;
export type GlowQuality = 'high' | 'low';
export type GlowLod = 'full' | 'reduced' | 'proxy';

export interface GlowParams {
  /** Cường độ viền sáng Fresnel (0..1). */
  rim: number;
  /** Cường độ emissive của vũ khí; từ bậc 2 vượt GLOW_BLOOM_THRESHOLD. */
  emissive: number;
  /** Số hạt sáng bay quanh vũ khí. */
  particles: number;
  /** Hào quang quanh vũ khí (bậc 3). */
  aura: boolean;
  /** Vệt sáng theo đường vung (bậc 3, chỉ Cao). */
  trail: boolean;
}

/** Độ mạnh viền sáng theo phẩm chất vũ khí. Độ sáng giữ dưới ngưỡng bloom để viền gọn quanh lưỡi, không lóa ra nền. */
export const QUALITY_RIM = { common: 0, fine: 0.45, rare: 0.65, epic: 0.9 } as const;
/** Viền phẩm chất ở khung này: mức đồ họa thấp và người ở xa thì tắt hẳn. */
export function qualityRim(rarity: keyof typeof QUALITY_RIM, on: boolean, lod: GlowLod): number {
  return !on || lod !== 'full' ? 0 : QUALITY_RIM[rarity];
}

/** Ngưỡng bloom của `UnrealBloomPass` trong `client/src/world/postfx.ts`. */
export const GLOW_BLOOM_THRESHOLD = 0.92;
/** Hệ số hạt ở chế độ Thấp (bảng con số: hạt ×0,45). */
export const GLOW_LOW_PARTICLE_FACTOR = 0.45;
/** Hệ số bùng sáng tối đa khi vào pha phóng (3.10). */
export const RELEASE_FLASH_MAX = 1.5;
/** Thời gian trả về mức của mốc sau bùng sáng, giây (3.10). */
export const RELEASE_FLASH_DURATION = 0.3;

/** Tham số ở Cao, LOD đầy đủ, theo bậc. */
const HIGH: readonly GlowParams[] = [
  { rim: 0, emissive: 0, particles: 0, aura: false, trail: false },
  { rim: 0.45, emissive: 0.35, particles: 0, aura: false, trail: false },
  { rim: 0.75, emissive: 1.6, particles: 24, aura: false, trail: false },
  { rim: 1, emissive: 2.4, particles: 40, aura: true, trail: true },
];

/** 0: +0..+3, 1: +4..+6 (viền nhẹ), 2: +7..+9 (phát sáng + hạt), 3: +10 (hào quang + vệt vung). */
export function glowTier(e: number): GlowTier {
  if (!Number.isFinite(e) || e < 4) return 0;
  if (e < 7) return 1;
  if (e < 10) return 2;
  return 3;
}

/**
 * Tham số theo bậc, chất lượng và LOD.
 * Thấp (3.7): giữ rim/emissive, nhân hạt với 0,45, tắt trail.
 * Giản lược (16.6): tắt hạt và trail. Khối đơn giản: không có vũ khí nên tắt hết.
 */
export function glowParams(tier: GlowTier, quality: GlowQuality, lod: GlowLod): GlowParams {
  if (lod === 'proxy') return { ...HIGH[0] };
  const base = HIGH[tier] ?? HIGH[0];
  const p: GlowParams = { ...base };
  if (quality === 'low') {
    p.particles = Math.floor(base.particles * GLOW_LOW_PARTICLE_FACTOR);
    p.trail = false;
  }
  if (lod === 'reduced') {
    p.particles = 0;
    p.trail = false;
  }
  return p;
}

/** Cường hóa từ `from` lên `to` có vượt sang mốc Enhance_Glow cao hơn không (3.8: hiệu ứng và âm thanh lên mốc). */
export function isGlowUp(from: number, to: number): boolean {
  return glowTier(to) > glowTier(from);
}

/** Hệ số nhân emissive tại t giây kể từ đầu pha phóng: 1,5 tại t = 0, giảm tuyến tính về 1 tại 0,3 s. */
export function releaseFlash(t: number): number {
  if (Number.isNaN(t) || t >= RELEASE_FLASH_DURATION) return 1;
  if (t <= 0) return RELEASE_FLASH_MAX;
  return RELEASE_FLASH_MAX - (RELEASE_FLASH_MAX - 1) * (t / RELEASE_FLASH_DURATION);
}
