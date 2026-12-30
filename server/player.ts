import { petBonus, PET_MIN_LEVEL } from '../shared/data/spiritPets';
import type { WebSocket } from 'ws';
import { FLY_MIN_CLEARANCE, INPUT_TOKENS_MAX, MAX_WALK_SLOPE, STEP_DOWN, WORLD_SIZE } from '../shared/constants';
import { encodeAppearance } from '../shared/appearance';
import { getSect, type Faction, type SectDef } from '../shared/data/sects';
import { groundHeight, surfaceHeight, type MoveInput, type MoveState } from '../shared/movement';
import { floorAt, resolveCollisions } from '../shared/structures';
import { characterStats } from '../shared/inventory';
import { PLAYER_BODY } from '../shared/telegraph';
import { applyRoot, type ElementId } from '../shared/elements';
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
  readonly bodyRadius = PLAYER_BODY;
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

  get element(): ElementId | null {
    return this.record.root ?? null;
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
    const s = applyRoot(characterStats(this.sect, this.level, this.record.eq, this.record.enh, petBonus(this.pet)), this.element);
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
      root: this.element,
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
    const g = surfaceHeight(this.hf, x, z, s.y);
    this.state = { ...s, x, z, y: s.flying ? Math.max(s.y, g + 0.6) : g, vy: 0, grounded: !s.flying };
  }

  /**
   * Lướt theo hướng (dx, dz) tối đa `distance` mét, dừng lại trước vách quá dốc khi đi bộ.
   */
  dash(dx: number, dz: number, distance: number): void {
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    this.sweepTo(this.state.x + (dx / len) * distance, this.state.z + (dz / len) * distance, true);
  }

  /**
   * Lướt thẳng tới (tx, tz) theo từng bước nhỏ, dùng cùng luật va chạm và mặt đứng với đi bộ:
   * không xuyên tường, không lọt xuống dưới nền công trình, ra khỏi mép nền thì rơi theo trọng lực.
   * `stopAtSlope`: dừng trước vách quá dốc khi không ngự kiếm.
   */
  sweepTo(tx: number, tz: number, stopAtSlope = false): void {
    const lim = WORLD_SIZE / 2 - 5;
    tx = clamp(tx, -lim, lim);
    tz = clamp(tz, -lim, lim);
    const { flying } = this.state;
    let { x, y, z } = this.state;
    const dist = Math.hypot(tx - x, tz - z);
    if (dist < 1e-6) return;
    const ux = (tx - x) / dist;
    const uz = (tz - z) / dist;
    // Bước nhỏ hơn bán kính thân nên không nhảy qua tường mỏng.
    const count = Math.ceil(dist / 0.25);
    const step = dist / count;
    for (let i = 0; i < count; i++) {
      const nx = x + ux * step;
      const nz = z + uz * step;
      if (stopAtSlope && !flying) {
        const ground = groundHeight(this.hf, nx, nz);
        const onFloor = floorAt(this.hf, nx, nz, y) >= ground;
        if (!onFloor && ground > y && ground - groundHeight(this.hf, x, z) > MAX_WALK_SLOPE * step) break;
      }
      const to = resolveCollisions(this.hf, nx, nz, y);
      // Bị vật cản đẩy lại quá nửa bước: dừng trước vật cản.
      if ((to.x - x) * ux + (to.z - z) * uz < step * 0.5) break;
      const surface = surfaceHeight(this.hf, to.x, to.z, y);
      const ny = flying ? Math.max(y, surface + FLY_MIN_CLEARANCE) : surface >= y - STEP_DOWN ? surface : y;
      // Xuống thấp hơn có thể chạm khối mà ở độ cao cũ còn đi qua phía trên được.
      const fit = resolveCollisions(this.hf, to.x, to.z, ny);
      if (Math.hypot(fit.x - to.x, fit.z - to.z) > 1e-3) break;
      x = to.x;
      y = ny;
      z = to.z;
    }
    this.state = { ...this.state, x, y, z, vy: 0, grounded: !flying && y <= surfaceHeight(this.hf, x, z, y) };
  }
}
