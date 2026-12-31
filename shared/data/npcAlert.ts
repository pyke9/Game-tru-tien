/** Lý Tuần Sơn báo động khi boss thế giới xuất hiện. */
export const ALERT_BY = 'ly_tuan_son';
/** Đứng chốt báo động bao lâu (ms), và khi nào hô câu nào. */
export const ALERT_MS = 60_000;
export const ALERT_SHOUTS: readonly { at: number; ms: number; text: (name: string, zone: string, level: number) => string }[] = [
  { at: 800, ms: 7000, text: (n, z, lv) => `Báo động! ${n} đã xuất hiện ở ${z}. Ai dưới cấp ${lv} thì đừng tới gần!` },
  { at: 22_000, ms: 6000, text: (_, z) => `Đội tuần sơn giữ cổng tây! Người chưa đủ sức, đừng đi về phía ${z}.` },
  { at: 44_000, ms: 7000, text: () => 'Đi thì đi thành đội. Ta đếm người lúc đi, lúc về cũng phải đủ từng ấy.' },
];
