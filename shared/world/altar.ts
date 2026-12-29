/** Lôi đài: nơi độ kiếp của mọi cảnh giới (xem shared/breakthrough.ts). Đặt trên bãi bằng phía tây động phủ. */
export const ALTAR = { x: -132, z: -48 };
/** Nền đá phủ trọn vùng đấu; cây, đá và cỏ được dọn khỏi vùng này. */
export const ALTAR_FLOOR = 17;
export const ALTAR_CLEAR = 22;
export const ALTAR_PILLAR = { ring: 18.5, radius: 0.7, height: 5.2 };

export const nearAltar = (x: number, z: number, r = ALTAR_CLEAR) => Math.hypot(x - ALTAR.x, z - ALTAR.z) < r;

/** Tám trụ khắc phù ở tám hướng, đứng ngoài ranh giới trận đấu. */
export const altarPillars = () => Array.from({ length: 8 }, (_, i) => {
  const a = ((i + 0.5) / 8) * Math.PI * 2;
  return { x: ALTAR.x + Math.sin(a) * ALTAR_PILLAR.ring, z: ALTAR.z + Math.cos(a) * ALTAR_PILLAR.ring, yaw: a };
});
