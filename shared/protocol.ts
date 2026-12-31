import type { GuildRank, GuildView } from './guild';
import type { BuffStat, StatusType } from './combat';
import type { EquipSlot, Rarity } from './data/items';
import type { QuestLog } from './data/quests';
import type { GearVis } from './data/visuals';
import type { Bag, EnhanceMap, Equipment } from './inventory';
import type { MoveInput, MoveState } from './movement';
import type { ChatChannel, PartyView, TradeView } from './social';
import type { EnvView, WeatherState } from './gameClock';

/** Giao thức client ⇄ server (JSON qua WebSocket). Trường `t` là loại tin. */

/** Một dòng trong màn hình chọn nhân vật. */
export interface CharSummary {
  id: number;
  name: string;
  sectId: string;
  level: number;
  guild: string | null;
  lastLoginAt: string;
  /** Appearance mã hóa bằng Appearance_Codec (`encodeAppearance`). */
  ap: string;
}

/** Số nhân vật tối đa mỗi tài khoản. */
export const MAX_CHARS_PER_ACCOUNT = 4;

export interface CharacterInfo {
  id: number;
  name: string;
  sectId: string;
  level: number;
  exp: number;
  /** Bang hội (hiện trên bảng tên; cùng bang không đánh nhau). */
  guildId?: number | null;
  guild?: string | null;
  /** Linh căn; null hoặc thiếu = chưa thức tỉnh. */
  root?: import('./elements').ElementId | null;
  /**
   * Appearance mã hóa bằng Appearance_Codec. Gửi trong roster, `pjoin` và `pinfo` (một lần khi Player
   * vào tầm nhìn), không nằm trong `PlayerTuple` của snapshot (1.8, 1.9).
   */
  ap: string;
}

// ---------- Client → Server ----------
export type GroundDropTuple = [id: number, x: number, z: number, item: string | 0, n: number, rarity: Rarity];
export interface BossView {
  id: string; name: string; hp: number; maxHp: number; endsAt: number;
  top: [id: number, contribution: number][]; myRank: number | null;
}
export interface BossScheduleView {
  id: string; name: string; zone: string; level: number; nextMs: number; times: string[]; x: number; z: number;
}

export type ClientMessage =
  | { t: 'travel'; action: string }
  | { t: 'field'; id: string; pick?: number }
  | { t: 'kin_talk'; topic: string; choice: string }
  /** Kể cho Tố Lam về một loài đã gặp. */
  | { t: 'sketch'; beast: string }
  | { t: 'kin_gift'; npc: string; slot: number }
  | { t: 'kin_pick'; npc: string }
  | { t: 'fate'; choice: string }
  | { t: 'journey'; stage: import('./journey').Stage; action: string }
  /** Ngồi thiền / đứng dậy. */
  | { t: 'meditate'; on: boolean }
  /** Bắt đầu đột phá ở lôi đài (`pill` = dùng đan phá cảnh) hoặc rút lui. */
  | { t: 'ascend'; pill: boolean }
  | { t: 'ascend_cancel' }
  /** Thức tỉnh hoặc đổi linh căn. */
  | { t: 'root'; id: string }
  | { t: 'mount'; id: string }
  | { t: 'dismount' }
  | { t: 'pet'; id: string | null }
  | { t: 'title'; id: string | null }
  | { t: 'pickup'; id: number }
  // --- Trước khi vào game (sảnh): đăng nhập / đăng ký, chọn nhân vật ---
  | { t: 'auth'; v: number; mode: 'login' | 'register'; user: string; pass: string }
  | { t: 'auth'; v: number; mode: 'token'; token: string }
  | { t: 'logout'; token?: string }
  /** `ap` = Appearance mã hóa bằng `encodeAppearance`; Lobby kiểm tra trước khi tạo (1.5, 1.6). */
  | { t: 'char_create'; name: string; sectId: string; ap: string }
  | { t: 'char_delete'; id: number; confirm: string }
  | { t: 'char_claim'; name: string }
  | { t: 'play'; id: number }
  /** Đổi mật khẩu (ở sảnh hoặc trong game). Thành công thì mọi phiên "ghi nhớ" cũ bị thu hồi. */
  | { t: 'change_pass'; old: string; pass: string }
  /** Rời thế giới, về màn hình chọn nhân vật (giữ đăng nhập). Không được khi đang giao chiến. */
  | { t: 'leave' }
  | ({ t: 'input' } & MoveInput)
  | { t: 'ping'; c: number }
  | { t: 'dev'; cmd: string }
  /** Dùng kỹ năng lên mục tiêu (null = không chọn). */
  | { t: 'dao' | 'daoswitch' | 'skillup'; id: string }
  | { t: 'skillreset' }
  | { t: 'skill'; sk: string; d: number | null }
  /** Bật đánh thường tự lặp lên mục tiêu; null = tắt. */
  | { t: 'auto'; d: number | null }
  | { t: 'respawn' }
  // ----- NPC, nhiệm vụ, túi đồ (server kiểm tra khoảng cách, điều kiện, số lượng) -----
  | { t: 'talk'; npc: string }
  /** Đang mở hội thoại hoặc cửa hàng với NPC này (null là đã đóng): NPC đứng lại đợi. */
  | { t: 'npc_hold'; npc: string | null }
  | { t: 'qaccept'; q: string }
  | { t: 'qturnin'; q: string }
  | { t: 'qabandon'; q: string }
  | { t: 'buy'; npc: string; item: string; n: number }
  | { t: 'sell'; npc: string; slot: number; n: number }
  /** Mặc trang bị ở ô túi. */
  | { t: 'equip'; slot: number }
  | { t: 'unequip'; eq: EquipSlot }
  /** Cường hóa: `src` là ô túi (số) hoặc ô trang bị đang mặc (tên ô). `charm` = dùng Hộ Mạch Phù. */
  | { t: 'enhance'; npc: string; src: number | EquipSlot; charm: boolean }
  | { t: 'craft'; npc: string; recipe: string; n: number }
  /** Dùng vật phẩm ở ô túi (thuốc). */
  | { t: 'use'; slot: number }
  /** Đổi chỗ / gộp hai ô túi. */
  | { t: 'move'; from: number; to: number }
  | { t: 'destroy'; slot: number }
  // ----- Xã hội -----
  /** Chat; whisper cần `to` là tên người nhận. */
  | { t: 'chat'; ch: ChatChannel; text: string; to?: string }
  | { t: 'party_invite'; name: string }
  | { t: 'guild_create'; npc: string; name: string }
  | { t: 'guild_invite'; name: string }
  | { t: 'guild_answer'; from: number; accept: boolean }
  | { t: 'guild_leave' }
  | { t: 'guild_kick'; name: string }
  | { t: 'guild_rank'; name: string; rank: GuildRank }
  | { t: 'guild_lead'; name: string }
  | { t: 'guild_disband' }
  | { t: 'guild_notice'; text: string }
  /** Tuyên chiến với bang khác (theo tên); bang chủ / phó bang bên kia phải chấp nhận. */
  | { t: 'war_declare'; guild: string }
  | { t: 'war_answer'; from: number; accept: boolean }
  /** Đầu hàng trận đang đánh với bang `enemy` (id). */
  | { t: 'war_surrender'; enemy: number }
  | { t: 'party_answer'; from: number; accept: boolean }
  | { t: 'party_leave' }
  | { t: 'party_kick'; id: number }
  | { t: 'party_lead'; id: number }
  /** Bật/tắt chế độ PK (chỉ Trung lập). */
  | { t: 'pk'; on: boolean }
  | { t: 'trade_req'; id: number }
  | { t: 'trade_answer'; from: number; accept: boolean }
  /** Đặt đồ (chỉ số ô túi) và vàng muốn đưa; đổi đề nghị thì cả hai bên mất khóa. */
  | { t: 'trade_offer'; slots: number[]; gold: number }
  | { t: 'trade_lock' }
  | { t: 'dharma'; form?: string }
  | { t: 'vow'; id: string | null }
  | { t: 'trade_confirm' }
  | { t: 'trade_cancel' };

// ---------- Snapshot ----------
export const FLAG_FLYING = 1;
export const FLAG_GROUNDED = 2;
export const FLAG_DEAD = 4;
export const FLAG_STEALTH = 8;
export const FLAG_CASTING = 16;
export const FLAG_MOVING = 32;
export const FLAG_COMBAT = 64;
/** Trung lập đang bật PK. */
export const FLAG_PK = 128;
export const FLAG_MEDITATE = 256;
/** Quái đang ở thế đứng pha hai (chỉ dùng trong gói quái). */
export const FLAG_STANCE = 512;
/** Quái đang ủi đất kiếm ăn; đang nằm nghỉ. */
export const FLAG_FORAGE = 1024;
export const FLAG_REST = 2048;
/** Quái là đầu đàn của bãi. */
export const FLAG_LEADER = 4096;
/** Bóng giả của Kính Yêu. */
export const FLAG_DECOY = 8192;
/** Pháp tướng đang hiện: (cờ >> FORM_SHIFT) & 3 là thứ tự trong FORMS, 0 = không. */
export const FORM_SHIFT = 9;

/** Người chơi: [id, x, y, z, yaw, cờ, %HP]. */
export type PlayerTuple = [number, number, number, number, number, number, number];
/** Quái: [id, x, y, z, yaw, cờ, %HP, chỉ số loại quái trong MONSTERS, cấp]. */
export interface SummonInfo { ownerId: number; summonId: string; name: string; hostile: boolean }
export type MonsterTuple = [number, number, number, number, number, number, number, number, number, SummonInfo?];

export interface StatusView {
  key: string;
  name: string;
  type: StatusType;
  /** Tick hết hạn. */
  endTick: number;
  pct: number;
  stat?: BuffStat;
  debuff: boolean;
}

/** Trạng thái chiến đấu của chính mình, gửi kèm mỗi snapshot. */
export type DeployableTuple = [id: number, x: number, z: number, radius: number, ticksLeft: number];

export interface SelfCombat {
  cult?: import('./breakthrough').CultivationView;
  journey?: import('./journey').JourneyView;
  /** Pháp tướng: [khí thế, tick tan]. */
  dh?: [number, number];
  mounts?: string[];
  mounting?: {id:string; end:number} | null;
  remountAt?: number;
  pets?: import('./data/spiritPets').PetRecord[];
  activePet?: string | null;
  petReadyAt?: number;
  daily?: import('./data/dailyQuests').DailyState;
  dailyResetAt?: number;
  achievements?: import('./data/achievements').AchievementView;
  dao?: string | null;
  skillLevels?: Record<string, number>;
  skillPoints?: number;
  skillResets?: number;
  resource?: { name: string; value: number; max: number };
  hp: number;
  mp: number;
  maxHp: number;
  maxMp: number;
  dead: boolean;
  /** Tick sớm nhất được hồi sinh. */
  respawnTick: number;
  cast: { sk: string; start: number; end: number } | null;
  /** Tick sẵn sàng của từng kỹ năng đang hồi. */
  cds: Record<string, number>;
  gcd: number;
  auto: number | null;
  st: StatusView[];
  combat: boolean;
  pk: boolean;
}

/** Thành viên tổ đội trong snapshot: [id, %HP, %MP, x, z, đã gục 0/1, cấp]. */
export type PartyTuple = [number, number, number, number, number, number, number];

export type HitKind = 'dmg' | 'heal' | 'miss' | 'absorb' | 'immune';

export type CombatEvent =
  /** Dùng kỹ năng (để client vẽ hiệu ứng). sk của quái: mon_melee | mon_ranged | mon_special. */
  | { k: 'use'; s: number; sk: string; rank?: number; d: number | null }
  /** Bắt đầu vận công; `x/z` là tâm hiệu ứng (mục tiêu vùng hoặc vị trí người thi triển). */
  | { k: 'cast'; s: number; sk: string; rank?: number; end: number; x: number; z: number }
  | { k: 'int'; s: number }
  | { k: 'tg'; s: number; sk: string; x: number; z: number; yaw: number; sh: import('./telegraph').TgShape; r: number; a?: number; w?: number; at: number; p?: import('./data/monsters').BossPose }
  | { k: 'tgx'; s: number }
  /** Boss đang ngủ vừa bị đánh thức, dậy trong `t` giây. Chỉ gửi đúng lúc xảy ra: người vào sau không thấy lại. */
  | { k: 'rise'; s: number; t: number }
  /** Đầu đàn gọi bầy tới giúp. */
  | { k: 'howl'; s: number }
  | { k: 'swordBurst'; s: number; d: number }
  /** Chiêu khống chế của `s` làm `d` lộ sơ hở. */
  | { k: 'open'; s: number; d: number }
  | { k: 'relic'; s: number; relic: import('./journey').Relic }
  | { k: 'charge'; s: number; d: number | null; result: 'hit' | 'miss' | 'stun' | 'perfect' }
  | { k: 'hit'; s: number; d: number; a: number; h: HitKind; c?: 1; p?: 1; el?: import('./elements').ElementId; x?: 1 | -1 }
  /** Một thế thiên kiếp giáng xuống (ai ở gần cũng thấy). */
  | { k: 'bolt'; s: number; sh: import('./telegraph').TgShape; x: number; z: number; yaw: number; r: number; a?: number; w?: number }
  /** Đột phá xong: `realm` là thứ tự cảnh giới định bước vào. */
  | { k: 'ascend'; s: number; realm: number; ok: boolean }
  | { k: 'dharma'; s: number; f: import('./path').FormId }
  | { k: 'vanish'; d: number }
  | { k: 'die'; d: number; s: number | null };

// ---------- Server → Client ----------
export type ServerMessage =
  | { t: 'bossSchedule'; serverMs: number; tz: string; entries: BossScheduleView[] }
  | { t: 'skillbook'; texts: Record<string, string> }
  | {
      t: 'auth_ok';
      user: string;
      /** Token "ghi nhớ đăng nhập" (chỉ gửi khi đăng nhập bằng mật khẩu / đăng ký). */
      token?: string;
      admin: boolean;
      chars: CharSummary[];
      /** Số nhân vật cũ (trước khi có tài khoản) chưa ai nhận. */
      legacy: number;
    }
  | { t: 'chars'; chars: CharSummary[]; legacy: number }
  /** Kết quả đổi mật khẩu; `token` = phiên mới thay cho phiên cũ đã bị thu hồi. */
  | { t: 'pass_result'; ok: boolean; message: string; token?: string }
  /** Không rời game được (đang giao chiến...). */
  | { t: 'leave_denied'; message: string }
  /** Lỗi ở sảnh, không ngắt kết nối (sai mật khẩu, tên trùng...). */
  | { t: 'lobby_error'; code: string; message: string }
  | {
      t: 'welcome';
      skillTexts?: Record<string, string>;
      selfId: number;
      tick: number;
      dev: boolean;
      isNew: boolean;
      character: CharacterInfo;
      state: MoveState;
      roster: CharacterInfo[];
      env: EnvView;
      /** Chỗ đứng của NPC đang đi lại. */
      npcs?: import('./npcLife').NpcLifeView;
      /** Zone hiện tại áp thời tiết/gió cho player này. */
      currentZoneId?: number;
    }
  | { t: 'weather'; w: WeatherState }
  | { t: 'npcs'; v: import('./npcLife').NpcLifeView }
  | { t: 'error'; code: string; message: string }
  | {
      t: 'snap';
      boss?: BossView;
      gd?: GroundDropTuple[];
      dp?: DeployableTuple[];
      tick: number;
      ack: number;
      you: MoveState;
      me: SelfCombat;
      companions?: Record<number,{mount?:string; pet?:string}>;
      titles?: Record<number,string>;
      ps: PlayerTuple[];
      ms: MonsterTuple[];
      encounters?: Record<number, {
        guard: number; phase: number;
        /** Tên pha riêng của boss; bỏ trống thì dùng tên pha chung. */
        label?: string;
        action?: string; until?: number; resistant?: number;
        combo?: number; covered?: boolean;
        /** Sơ hở còn tới tick này; `mine` là do chính mình mở. */
        open?: number; mine?: boolean;
      }>;
      ev: CombatEvent[];
      /** Thành viên tổ đội (kể cả ở xa ngoài tầm nhìn). */
      pt?: PartyTuple[];
    }
  | { t: 'pjoin'; player: CharacterInfo }
  | { t: 'pleave'; id: number; name: string }
  | { t: 'pinfo'; player: CharacterInfo }
  /** Hình trang bị của Player `id` (Yêu cầu 2.3, 3.1): gửi khi người đó vào AOI 200 m của mình và khi đổi trang bị. */
  | { t: 'pvis'; id: number; v: GearVis }
  | { t: 'sys'; text: string }
  /** Thông báo chỉ gửi cho mình: không dùng được kỹ năng, nhận kinh nghiệm... */
  | { t: 'achievement'; id: string }
  | { t: 'travel'; view: import('./expeditions').TravelView }
  | { t: 'field'; view: import('./field').FieldView }
  | { t: 'kin'; view: import('./kin').KinView }
  | { t: 'sketch'; view: import('./sketch').SketchSave }
  | { t: 'path'; view: import('./path').PathView }
  /** Lời đáp sau một món quà. */
  | { t: 'kin_say'; npc: string; text: string }
  /** Kết cục một kỳ ngộ. */
  | { t: 'fate_end'; id: string; text: string; gains: string[] }
  | { t: 'notice'; text: string; kind: 'fail' | 'exp' | 'level' | 'loot' | 'quest' }
  /** Toàn bộ túi đồ, trang bị, vàng: gửi khi vào game và mỗi lần thay đổi. */
  | { t: 'inv'; gold: number; bag: Bag; eq: Equipment; enh: EnhanceMap }
  /** Kết quả một lần cường hóa (để cửa sổ lò rèn hiện hiệu ứng). */
  | { t: 'forge'; ok: boolean; item: string; from: number; to: number; text: string }
  /** Nhật ký nhiệm vụ: gửi khi vào game và mỗi lần thay đổi. */
  | { t: 'quests'; log: QuestLog }
  | { t: 'chat'; ch: ChatChannel; from: string; fromId: number; text: string; to?: string }
  /** Tổ đội hiện tại; null = không trong tổ đội. */
  | { t: 'party'; p: PartyView | null }
  | { t: 'party_invite'; fromId: number; from: string }
  | { t: 'guild'; g: GuildView | null }
  | { t: 'guild_invite'; fromId: number; from: string; guild: string }
  /** Bang `guild` (id `fromGuild`) tuyên chiến với bang mình; trả lời bằng war_answer với from = fromGuild. */
  | { t: 'war_request'; fromGuild: number; guild: string; by: string }
  /** Danh sách bang đang bang chiến với nhau (cho mọi người: tính thù địch, tô đỏ bảng tên). */
  | { t: 'wars'; pairs: [number, number][] }
  | { t: 'trade_req'; fromId: number; from: string }
  /** Trạng thái giao dịch; null kèm lý do khi kết thúc. */
  | { t: 'trade'; v: TradeView | null; reason?: string }
  | { t: 'pong'; c: number; tick: number; ms: number };

/** Tên nhân vật: 2–16 ký tự chữ (có dấu), số, khoảng trắng hoặc gạch dưới. */
export const NAME_PATTERN = /^[\p{L}\p{N}_ ]{2,16}$/u;

export function validateName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  return NAME_PATTERN.test(name) ? name : null;
}

/** Id quái bắt đầu từ số này để không trùng id người chơi. */
export const MONSTER_ID_BASE = 1_000_000;
export const SUMMON_ID_BASE = 1_000_000_000;
export const isSummonId = (id: number) => id >= SUMMON_ID_BASE && id < DEPLOYABLE_ID_BASE;
export const DEPLOYABLE_ID_BASE = 2_000_000_000;
export const isMonsterId = (id: number) => id >= MONSTER_ID_BASE && id < SUMMON_ID_BASE;
