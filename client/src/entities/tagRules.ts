/**
 * Bảng tên nào được hiện khi màn hình đông, tính thuần trên toạ độ màn hình để kiểm thử được.
 * Thứ tự giành chỗ: mục tiêu, kẻ đang đe dọa mình, đồng đội, mình, NPC, quái, người khác, linh thú.
 */
export const TAG_RANK = { target: 0, danger: 1, party: 2, self: 3, npc: 4, beast: 5, player: 6 } as const;
export type TagRole = keyof typeof TAG_RANK;
/** `full`: đủ dòng; `name`: chỉ tên; `off`: ẩn. */
export type TagMode = 'full' | 'name' | 'off';

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface TagSpot {
  id: number;
  role: TagRole;
  /** Khoảng cách tới camera (m). */
  dist: number;
  full: Rect;
  name: Rect;
  /** Dòng phụ nhỏ quá không đọc nổi: chỉ hiện tên. */
  tiny?: boolean;
}

export const TAG_LIMITS = {
  /** Từ chừng này người khác trong tầm nhìn thì coi là đông. */
  crowd: 8,
  /** Lúc đông: số bảng tên của người lạ được giữ, và của quái. */
  others: 8,
  beasts: 4,
  /** Lúc đông: người lạ xa hơn mức này thì ẩn tên. */
  farPlayer: 28,
  /** Bảng đang hiện được lấn chừng này điểm ảnh rồi mới bị ẩn, để không nhấp nháy. */
  grace: 5,
  keep: 0.85,
} as const;

export const hits = (a: Rect, b: Rect, slack = 0): boolean =>
  a.x0 < b.x1 - slack && a.x1 > b.x0 + slack && a.y0 < b.y1 - slack && a.y1 > b.y0 + slack;

/**
 * `keepClear`: vùng không cho bảng tên thứ yếu phủ lên (thân mục tiêu, thanh vận chiêu, gợi ý phá thế, vòng báo đòn).
 * Mục tiêu, kẻ đe dọa và đồng đội luôn được hiện; các bảng còn lại nhường chỗ.
 */
export function layoutTags(spots: readonly TagSpot[], keepClear: readonly Rect[], was: ReadonlyMap<number, TagMode>): Map<number, TagMode> {
  const crowded = spots.filter((s) => s.role === 'player' || s.role === 'party').length >= TAG_LIMITS.crowd;
  // Bảng đang hiện được coi như gần hơn một chút, để hai người đứng ngang nhau không thay phiên nhấp nháy.
  const near = (s: TagSpot) => s.dist * ((was.get(s.id) ?? 'off') === 'off' ? 1 : TAG_LIMITS.keep);
  const order = [...spots].sort((a, b) => TAG_RANK[a.role] - TAG_RANK[b.role] || near(a) - near(b) || a.id - b.id);
  const out = new Map<number, TagMode>();
  const taken: Rect[] = [];
  const used = { player: 0, beast: 0 };
  for (const s of order) {
    const low = TAG_RANK[s.role] >= TAG_RANK.npc;
    const held = (was.get(s.id) ?? 'off') !== 'off';
    const slack = held ? TAG_LIMITS.grace : 0;
    const free = (r: Rect) => ![...(low ? keepClear : []), ...taken].some((t) => hits(r, t, slack));
    let mode: TagMode;
    if (!low) mode = !s.tiny && (s.role === 'target' || free(s.full)) ? 'full' : 'name';
    else {
      const stranger = s.role === 'player' || s.role === 'beast' ? s.role : null;
      const short = s.tiny || (crowded && s.role === 'player');
      if (crowded && stranger && (used[stranger] >= (stranger === 'player' ? TAG_LIMITS.others : TAG_LIMITS.beasts) || (s.role === 'player' && s.dist > TAG_LIMITS.farPlayer * (held ? 1.1 : 1)))) mode = 'off';
      else if (!short && free(s.full)) mode = 'full';
      else mode = free(s.name) ? 'name' : 'off';
      if (stranger && mode !== 'off') used[stranger]++;
    }
    out.set(s.id, mode);
    if (mode !== 'off') taken.push(mode === 'full' ? s.full : s.name);
  }
  return out;
}
