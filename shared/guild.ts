/** Bang hội: hằng số, kiểu dữ liệu, kiểm tra tên và quyền hạn dùng chung client/server. */

export type GuildRank = 'leader' | 'officer' | 'member';
export const GUILD_RANK_NAMES: Record<GuildRank, string> = { leader: 'Bang chủ', officer: 'Phó bang', member: 'Thành viên' };
const RANK_ORDER: Record<GuildRank, number> = { leader: 0, officer: 1, member: 2 };

export const GUILD_CREATE_GOLD = 1000;
export const GUILD_CREATE_LEVEL = 10;
export const GUILD_MAX_MEMBERS = 30;
export const GUILD_MAX_OFFICERS = 4;
export const GUILD_NAME_MIN = 2;
export const GUILD_NAME_MAX = 12;
export const GUILD_NOTICE_MAX = 150;
/** NPC nhận lập bang. */
export const GUILD_NPC = 'van_hac';

export interface GuildMemberView {
  name: string;
  rank: GuildRank;
  online: boolean;
  level: number;
  sectId: string;
  /** Id phiên nếu đang trực tuyến (để chọn mục tiêu, mời tổ đội). */
  id: number | null;
}

export interface GuildView {
  id: number;
  name: string;
  notice: string;
  createdAt: string;
  members: GuildMemberView[];
  /** Các trận bang chiến đang diễn ra. */
  wars: WarView[];
  /** Vài trận gần nhất đã kết thúc (mới trước). */
  history: WarHistoryView[];
}

// ---------- Bang chiến ----------

/** Một trận đang diễn ra, nhìn từ phía bang mình. */
export interface WarView {
  id: number;
  enemyId: number;
  enemy: string;
  /** Số lần bang mình hạ thành viên bang địch, và ngược lại. */
  kills: number;
  deaths: number;
  /** Thời điểm kết thúc (ms, đồng hồ server). */
  endsAt: number;
  /** Số giây còn lại lúc gửi (client tự đếm ngược, không phụ thuộc đồng hồ máy). */
  left: number;
}

export type WarResult = 'win' | 'loss' | 'draw' | 'surrender' | 'enemy_surrender' | 'disbanded';
export const WAR_RESULT_NAMES: Record<WarResult, string> = {
  win: 'Thắng',
  loss: 'Thua',
  draw: 'Hòa',
  surrender: 'Đầu hàng',
  enemy_surrender: 'Địch đầu hàng',
  disbanded: 'Hủy (giải tán)',
};

export interface WarHistoryView {
  enemy: string;
  kills: number;
  deaths: number;
  result: WarResult;
  endedAt: string;
}

/** Thời lượng một trận (giây). Lệnh dev `war_time` rút ngắn để thử. */
export const WAR_DURATION_SEC = 30 * 60;
/** Tối đa số trận cùng lúc của một bang. */
export const WAR_MAX_ACTIVE = 3;
/** Lời tuyên chiến hết hạn sau chừng này giây nếu bên kia không trả lời. */
export const WAR_REQUEST_TIMEOUT_SEC = 60;
/** Không đầu hàng được trong chừng này giây đầu (tránh tuyên rồi đầu hàng ngay để lấy thành tích). */
export const WAR_SURRENDER_AFTER_SEC = 60;
/** Bang cần ít nhất chừng này thành viên để tuyên / nhận chiến. */
export const WAR_MIN_MEMBERS = 1;

/** Ai được tuyên chiến, nhận lời, đầu hàng. */
export function canDeclareWar(rank: GuildRank): boolean {
  return rank === 'leader' || rank === 'officer';
}

/** Chuẩn hóa tên bang: NFC, gộp khoảng trắng. */
export function normalizeGuildName(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
}

/** Lý do tên bang không hợp lệ, hoặc null. Chỉ chữ (có dấu), số và khoảng trắng. */
export function guildNameError(raw: unknown): string | null {
  const name = normalizeGuildName(raw);
  const len = [...name].length;
  if (len < GUILD_NAME_MIN || len > GUILD_NAME_MAX) return `Tên bang phải dài ${GUILD_NAME_MIN}–${GUILD_NAME_MAX} ký tự.`;
  if (!/^[\p{L}\p{M}\p{N} ]+$/u.test(name)) return 'Tên bang chỉ gồm chữ, số và khoảng trắng.';
  return null;
}

/** `actor` có quyền quản lý (mời ra, đổi chức) người giữ chức `target` không. */
export function canManage(actor: GuildRank, target: GuildRank): boolean {
  if (actor === 'leader') return target !== 'leader';
  return actor === 'officer' && target === 'member';
}

export function canInvite(rank: GuildRank): boolean {
  return rank === 'leader' || rank === 'officer';
}

/** Sắp xếp: chức vụ, trực tuyến trước, cấp cao trước. */
export function sortMembers(list: GuildMemberView[]): GuildMemberView[] {
  return [...list].sort(
    (a, b) => RANK_ORDER[a.rank] - RANK_ORDER[b.rank] || Number(b.online) - Number(a.online) || b.level - a.level || a.name.localeCompare(b.name),
  );
}

/** Lời mời vào bang hết hạn sau chừng này giây. */
export const INVITE_TIMEOUT_SEC_GUILD = 60;
