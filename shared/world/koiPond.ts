/** Vũng Cá: góc hồ nông có đàn cá chép và hoa súng. Chỉ để ngắm: cá không phải đơn vị trong trận, server không biết tới. */
export const POND = { x: -144, z: 102, /** Bán kính cá được bơi (m), nhỏ hơn mép nước để không con nào chạm bờ. */ r: 3.7, fish: 9 } as const;

/** Chỗ của con cá thứ `i` lúc `t` giây: vòng lượn lệch tâm chồng thêm một nhịp chậm, luôn nằm trong bán kính cho phép. */
export function swim(i: number, t: number): { x: number; z: number } {
  const turn = i % 3 === 2 ? -1 : 1, pace = 0.16 + ((i * 7) % 5) * 0.022, a = turn * t * pace + i * 2.39996;
  const r = POND.r * (0.36 + 0.24 * Math.sin(i * 1.7) ** 2), drift = POND.r * 0.24, b = t * 0.047 + i * 0.9;
  const wave = Math.sin(t * 0.31 + i * 2.1) * POND.r * 0.03;
  return { x: Math.cos(a) * (r + wave) + Math.cos(b) * drift, z: Math.sin(a) * (r + wave) + Math.sin(b * 1.3) * drift };
}
