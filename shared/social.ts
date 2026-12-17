/** Chat, tổ đội, giao dịch: hằng số, kiểu dữ liệu và hàm kiểm tra dùng chung client/server. */

export type ChatChannel = 'say' | 'world' | 'party' | 'guild' | 'whisper';
export const CHAT_CHANNEL_NAMES: Record<ChatChannel, string> = {
  say: 'Khu vực',
  world: 'Thế giới',
  party: 'Tổ đội',
  guild: 'Bang hội',
  whisper: 'Mật',
};
export const CHAT_MAX_LENGTH = 200;
/** Bán kính kênh khu vực (m). */
export const SAY_RADIUS = 60;
/** Kênh thế giới: tối thiểu số giây giữa hai tin. */
export const WORLD_CHAT_COOLDOWN_SEC = 5;
/** Giới hạn chung: tối đa N tin trong 5 giây. */
export const CHAT_BURST = 5;

/** Làm sạch tin nhắn: bỏ ký tự điều khiển, gộp khoảng trắng, cắt độ dài. Trả về null nếu rỗng. */
export function sanitizeChat(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHAT_MAX_LENGTH);
  return text.length ? text : null;
}

// ---------- Tổ đội ----------

export const PARTY_MAX = 5;
/** Lời mời hết hạn sau (giây). */
export const INVITE_TIMEOUT_SEC = 60;
/** Thành viên ở trong bán kính này quanh quái bị hạ thì được chia kinh nghiệm và tiến độ nhiệm vụ. */
export const PARTY_SHARE_RADIUS = 100;
/** Thưởng kinh nghiệm thêm cho mỗi thành viên ngoài người đầu tiên (chia đều sau khi cộng). */
export const PARTY_EXP_BONUS = 0.2;

export interface PartyMemberView {
  id: number;
  name: string;
  sectId: string;
  level: number;
}

export interface PartyView {
  id: number;
  leader: number;
  members: PartyMemberView[];
}

/**
 * Kinh nghiệm mỗi người nhận khi tổ đội `n` người cùng hạ quái:
 * tổng = gốc × (1 + 20% × (n − 1)), chia đều. Đi đông nhận ít hơn đi một mình nhưng giết nhanh hơn nhiều.
 */
export function partyExpShare(base: number, n: number): number {
  if (n <= 1) return base;
  return Math.max(1, Math.round((base * (1 + PARTY_EXP_BONUS * (n - 1))) / n));
}

// ---------- Giao dịch ----------

export const TRADE_MAX_ITEMS = 6;
/** Khoảng cách tối đa để mời và duy trì giao dịch. */
export const TRADE_RANGE = 10;

export interface TradeItemView {
  slot: number;
  id: string;
  n: number;
  /** Cấp cường hóa (giữ nguyên khi sang tay người nhận). */
  e?: number;
}

export interface TradeSideView {
  items: TradeItemView[];
  gold: number;
  locked: boolean;
  confirmed: boolean;
}

export interface TradeView {
  partnerId: number;
  partnerName: string;
  mine: TradeSideView;
  theirs: TradeSideView;
}
