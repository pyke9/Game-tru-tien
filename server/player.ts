import { petBonus, PET_MIN_LEVEL } from '../shared/data/spiritPets';
import type { WebSocket } from 'ws';
import { INPUT_TOKENS_MAX, MAX_WALK_SLOPE, WORLD_SIZE } from '../shared/constants';
import { encodeAppearance } from '../shared/appearance';
import { getSect, type Faction, type SectDef } from '../shared/data/sects';
import { groundHeight, type MoveInput, type MoveState } from '../shared/movement';
import { characterStats } from '../shared/inventory';
import type { CharacterInfo } from '../shared/protocol';
import { clamp } from '../shared/rng';
import type { Heightfield } from '../shared/terrain';
import type { CharacterRecord } from './characterStore';
import type { Status, Unit, UnitStats, Vec3 } from './units';

export interface CastState {
  skillId: string;
  targetId: number;
  start: number;
  end: number;
  x: number;
  z: number;
}

/** Một người chơi đang kết nối: vừa là phiên mạng, vừa là đơn vị chiến đấu. */
export class PlayerSession implements Unit {
  readonly kind = 'player' as const;
  readonly bodyRadius = 0.4;
  sect: SectDef;
  faction: Faction;
  stats!: UnitStats;
  maxHp = 1;
  maxMp = 1;
  hp = 1;
  mp = 1;
  statuses: Status[] = [];
  alive = true;
  nextSkillChangeTick = 0;
  lastCombatTick = -100000;
  lastAttacker?: { id: number; tick: number };
  diedTick = 0;

  // Mạng / di chuyển
  inputs: MoveInput[] = [];
  /** Seq lớn nhất đã nhận (để loại input trùng/cũ). */
  lastSeq = -1;
  /** Seq của input cuối cùng đã mô phỏng xong: client đối chiếu dự đoán theo số này. */
  ackSeq = -1;
  /** Id những Player (kể cả mình) mà phiên này đã nhận `pvis` và vẫn còn trong AOI (Yêu cầu 2.3, 3.1). */
  seenVis = new Set<number>();
  lastInputAt = Date.now();
  tokens = INPUT_TOKENS_MAX;

  // Chiến đấu
  cooldowns = new Map<string, number>();
  gcdUntil = 0;
  attackReadyTick = 0;
  auto: number | null = null;
  cast: CastState | null = null;
  /** Đòn đầu tiên sau khi thoát tàng hình được cộng bạo kích. */
  stealthOpener = false;

  // Xã hội
  /** Chế độ PK (chỉ Trung lập bật được). Không lưu: vào lại game luôn tắt. */
  /** Tài khoản sở hữu; quyền quản trị (lệnh dev). */
  accountId = 0;
  admin = false;
  mount: string | null = null;
  mounting: {id:string; end:number} | null = null;
  remountAt = 0;
  mountRequestAt = 0;
  petRequestAt = 0;
  get pet() {
    return this.alive && this.level >= PET_MIN_LEVEL
      ? this.record.pets?.find(p => p.id === this.record.activePet) : undefined;
  }
  pk = false;
  party: number | null = null;
  /** Bang hội (id + tên) — nguồn chính là GuildStore, gán khi đăng nhập / vào / rời bang. */
  guild: number | null = null;
  guildName: string | null = null;
  /** Id các bang đang bang chiến với bang của người này (WarSystem cập nhật). */
  wars: number[] = [];
  /** Id người đang giao dịch cùng. */
  tradeWith: number | null = null;
  /** Thời điểm (ms) các tin chat gần đây, để giới hạn tốc độ. */
  chatTimes: number[] = [];
  lastWorldChat = 0;
  /**
   * Appearance mã hóa sẵn, chỉ để gửi trong CharacterInfo (roster, `pjoin`, `pinfo`).
   * Mô phỏng (va chạm, tầm đánh, tốc độ) không đọc Appearance (1.13).
   */
  readonly apCode: string;

  constructor(
    readonly id: number,
    readonly ws: WebSocket,
    readonly record: CharacterRecord,
    public state: MoveState,
    private hf: Heightfield,
  ) {
    this.sect = getSect(record.sectId)!;
    this.faction = this.sect.faction;
    this.apCode = encodeAppearance(record.ap);
    this.refreshStats(true);
    // Khôi phục HP/MP lúc thoát game lần trước.
    if (record.hp !== null && record.hp > 0) this.hp = Math.min(this.maxHp, record.hp);
    if (record.mp !== null && record.mp >= 0) this.mp = Math.min(this.maxMp, record.mp);
  }

  get name(): string {
    return this.record.name;
  }
  get level(): number {
    return this.record.level;
  }
  set level(v: number) {
    this.record.level = v;
  }

  /** Tính lại chỉ số theo cấp và trang bị. `fill` = hồi đầy HP/MP (khi vào game, lên cấp, hồi sinh). */
  refreshStats(fill: boolean): void {
    const s = characterStats(this.sect, this.level, this.record.eq, this.record.enh, petBonus(this.pet));
    this.stats = { ...s, level: this.level };
    this.maxHp = s.maxHp;
    this.maxMp = s.maxMp;
    if (fill) {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
    } else {
      this.hp = Math.min(this.hp, this.maxHp);
      this.mp = Math.min(this.mp, this.maxMp);
    }
  }

  info(): CharacterInfo {
    return {
      id: this.id,
      name: this.name,
      sectId: this.record.sectId,
      level: this.level,
      exp: this.record.exp,
      guildId: this.guild,
      guild: this.guildName,
      ap: this.apCode,
    };
  }

  pos(): Vec3 {
    return this.state;
  }
  yaw(): number {
    return this.state.yaw;
  }
  flying(): boolean {
    return this.state.flying;
  }

  moveTo(x: number, z: number): void {
    const lim = WORLD_SIZE / 2 - 5;
    x = clamp(x, -lim, lim);
    z = clamp(z, -lim, lim);
    const s = this.state;
    const g = groundHeight(this.hf, x, z);
    this.state = { ...s, x, z, y: s.flying ? Math.max(s.y, g + 0.6) : g, vy: 0, grounded: !s.flying };
  }

  /**
   * Lướt theo hướng (dx, dz) tối đa `distance` mét, dừng lại trước vách quá dốc khi đi bộ.
   */
  dash(dx: number, dz: number, distance: number): void {
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    dx /= len;
    dz /= len;
    let x = this.state.x;
    let z = this.state.z;
    const step = 0.5;
    for (let d = 0; d < distance; d += step) {
      const nx = x + dx * step;
      const nz = z + dz * step;
      if (!this.state.flying && groundHeight(this.hf, nx, nz) - groundHeight(this.hf, x, z) > MAX_WALK_SLOPE * step) break;
      x = nx;
      z = nz;
    }
    this.moveTo(x, z);
  }
}
