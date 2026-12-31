import { SIM_HZ, WATER_LEVEL } from '../shared/constants';
import type { MonsterSpecial } from '../shared/data/monsters';
import { twoPhase } from '../shared/data/bossFights';
import { wolfCover } from '../shared/world/rockLayout';

const leap: MonsterSpecial = { name: 'Vồ', shape: 'line', width: 2.5, radius: 8, windup: 0.85, cooldown: 6, coef: 1.2 };
/** Pha cuồng hóa: khóa hướng rồi lao dài. Né ngang, dụ vào đá hoặc phá thế khi nó lấy đà. */
const hunt: MonsterSpecial = { name: 'Săn Mồi', shape: 'line', width: 3, radius: 14, windup: 1.6, cooldown: 14, coef: 1.2 };
const finale: MonsterSpecial = { name: 'Hắc Phong Tuyệt Sát', radius: 32, windup: 5, cooldown: 0, coef: 8 };
const renewal: MonsterSpecial = { name: 'Hồi sinh lực', radius: 3, windup: 3, cooldown: 12, coef: 0 };
import { resolveCollisions } from '../shared/structures';
import { moveModifiers } from '../shared/combat';
import { MONSTERS, attacksOnSight, getMonster, monsterIndex, monsterStats, type MonsterDef, type SpawnZone } from '../shared/data/monsters';
import { monsterElement, type ElementId } from '../shared/elements';
import { groundHeight } from '../shared/movement';
import { DASH_SPEED, isDash } from '../shared/telegraph';
import { FLAG_COMBAT, FLAG_DEAD, FLAG_DECOY, FLAG_FORAGE, FLAG_LEADER, FLAG_MOVING, FLAG_REST, FLAG_STANCE, MONSTER_ID_BASE, type MonsterTuple } from '../shared/protocol';
import type { Heightfield } from '../shared/terrain';
import type { CombatSystem } from './combat';
import type { Logger } from './logger';
import { dist2, dist3, hasStatus, inSafeZone, isHostile, secToTicks, type Status, type Unit, type UnitStats, type Vec3 } from './units';

/** Loài lao cả thân: bị trói chân là cú lao hỏng. */
const CHARGERS = new Set(['nham_lang', 'nham_giac_vuong', 'long_nhan_ngac', 'bach_ho']);
/** Loài ở bờ nước: không bước hay lao xuống chỗ sâu quá chừng này mét. */
const SHORE = new Set(['long_nhan_ngac']);
const WADE = 0.35;
/** Tuyết Hồ nhảy sang bên khi bị áp sát: tầm, quãng, tốc độ (m/s), giây hồi. */
const HOP = { near: 4.5, far: 3.4, speed: 12, cooldown: 7 } as const;
/** Giây cuối của báo đòn mà loài bổ nhào dùng để bay tới chỗ đáp, và khoảng chừa lại để không đè lên người. */
const DIVE = { sec: 0.45, short: 1.1 } as const;
/** Bóng giả của Kính Yêu: phần máu và phần công so với bản thật. */
const DECOY = { hp: 0.1, atk: 0.5 } as const;

/** Loài hiền có nếp sinh hoạt: đi quanh bãi, dừng lại ủi đất hoặc nằm nghỉ. */
const GRAZERS = new Set(['da_tru', 'tuyet_ho']);
/** Đang nằm mà có người tới gần chừng này mét thì đứng dậy. */
const WAKE_NEAR = 3;
/** Loài đi theo đàn có đầu đàn: mỗi trận đầu đàn gọi tối đa `helpers` con đang rảnh trong `reach` mét; con được gọi chỉ đuổi tới `leash` mét khỏi chỗ của nó. */
export const PACKS: Readonly<Record<string, { helpers: number; reach: number; leash: number }>> = { nham_lang: { helpers: 2, reach: 14, leash: 22 } };
/** Boss vùng cuộn mình ngủ khi vắng người. Bị đánh thức thì mất chừng này giây mới đánh, và thêm `calm` giây nữa mới ra chiêu đầu, để màn xuất hiện không che vệt báo. */
export const DENS: Readonly<Record<string, { rise: number; calm: number }>> = { nham_giac_vuong: { rise: 1.6, calm: 0.5 } };
export type Habit = 'forage' | 'rest';

type AiState = 'idle' | 'chase' | 'return';

export interface PendingSpecial {
  skill: MonsterSpecial;
  atTick: number;
  cx: number;
  cz: number;
  yaw: number;
}

/** Quái vật: một đơn vị chiến đấu có AI đơn giản (đi lang thang, đuổi, đánh, bỏ cuộc quay về). */
export class Monster implements Unit {
  readonly kind = 'monster' as const;
  readonly name: string;
  faction = null;
  /** Tâm ma không thuộc hệ nào nên trường này gán lại được. */
  element: ElementId | null;
  stats: UnitStats;
  maxHp: number;
  hp: number;
  mp = 0;
  maxMp = 0;
  statuses: Status[] = [];
  alive = true;
  lastCombatTick = -100000;
  readonly bodyRadius: number;

  x: number;
  y: number;
  z: number;
  private _yaw = 0;
  home: { x: number; z: number };
  state: AiState = 'idle';
  threat = new Map<number, number>();
  attackReadyTick = 0;
  specialReadyTick = 0;
  guard = 0;
  breakReady = 0;
  phase = 0;
  leapReady = 0;
  huntReady = 0;
  /** Tick dùng lại được từng chiêu của trận nhiều chiêu, theo tên. */
  moveReady = new Map<string, number>();
  /** Đòn vừa ra, để báo nguyên nhân khi người chơi gục. */
  lastMove = '';
  /** Sơ hở do khống chế mở ra; người khác đánh vào thì phá thế nhanh hơn. */
  opening: { by: number; until: number; allies: number; own: boolean } | null = null;
  openReady = 0;
  packOwner?: number;
  /** Quãng nhảy né còn lại. */
  hop: { yaw: number; left: number } | null = null;
  trialOwner?: number;
  /** Quái thử thách cổng thôn: sân đấu lấn vào vùng an toàn, nên nó vẫn đuổi chủ thử thách ở đó. */
  trialArena?: boolean;
  expedition?: { members:Set<number>; locked:boolean; credit:(id:number)=>void };
  patrol = false;
  trialChief = false;
  avoidedCharge = false;
  marks = new Map<number, { stage: number; end: number }>();

  get elite() {
    return this.trialChief || this.def.id === 'hac_phong_vuong' || !!twoPhase(this.def.id) || this.def.id === 'moc_linh' || this.def.id === 'thach_khoi';
  }

  encounter(player: Unit, tick: number) {
    const mark = this.marks.get(player.id);
    const combo = mark && mark.end > tick ? mark.stage : 0;
    if (this.def.worldBoss || (!combo && !this.elite && !this.pendingSpecial)) return;
    const cast = this.pendingSpecial;
    return {
      phase: this.phase, ...(this.phase > 0 && twoPhase(this.def.id) ? { label: twoPhase(this.def.id)!.label } : {}), guard: this.elite ? this.guard : -1, combo,
      action: hasStatus(this, 'stun') ? 'Choáng · Phản công' : cast?.skill.name,
      until: cast?.atTick,
      ...(this.opening && this.opening.until > tick ? { open: this.opening.until, mine: this.opening.by === player.id } : {}),
      resistant: this.breakReady > tick ? this.breakReady : undefined,
      covered: cast?.skill === finale && dist2(this, player.pos()) <= finale.radius + player.bodyRadius
        ? !player.flying() && wolfCover(this, player.pos()) : undefined,
    };
  }
  pendingSpecial: PendingSpecial | null = null;
  charge: { yaw: number; remaining: number; touched: Set<number>; skill?: MonsterSpecial } | null = null;
  wander: { x: number; z: number } | null = null;
  nextWanderTick = 0;
  /** Đang kiếm ăn hoặc nằm nghỉ; chỉ có khi chưa ai động tới. */
  habit: { kind: Habit; until: number } | null = null;
  /** Đầu đàn của bãi; con hồi sinh thay nó nhận lại vai này. */
  leader = false;
  /** Đầu đàn đã gọi bầy trong trận này. */
  rallied = false;
  /** Đang đánh giúp đầu đàn nào. */
  helps: number | null = null;
  /** Tick dậy xong sau khi bị đánh thức. */
  rousing = 0;
  diedTick = 0;
  moving = false;
  unreachableSince = -1;
  readonly typeIndex: number;

  constructor(
    readonly id: number,
    readonly def: MonsterDef,
    public level: number,
    x: number,
    z: number,
    private hf: Heightfield,
    readonly zone: SpawnZone | null,
  ) {
    this.name = def.name;
    this.element = monsterElement(def.id);
    this.typeIndex = monsterIndex(def.id);
    this.bodyRadius = 0.6 * def.scale;
    this.x = x;
    this.z = z;
    this.y = groundHeight(hf, x, z);
    this.home = { x, z };
    const s = monsterStats(def, level);
    this.stats = { ...s, level };
    this.maxHp = s.maxHp;
    this.hp = s.maxHp;
  }

  /** Đang chạy về chỗ cũ: miễn sát thương (người chơi thấy "Né tránh"). */
  get evading(): boolean {
    return this.state === 'return';
  }

  pos(): Vec3 {
    return this;
  }
  yaw(): number {
    return this._yaw;
  }
  flying(): boolean {
    return false;
  }
  moveTo(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.y = groundHeight(this.hf, x, z);
  }

  addThreat(id: number, amount: number): void {
    if (this.evading || !this.alive) return;
    this.threat.set(id, (this.threat.get(id) ?? 0) + amount);
  }

  /** Khiêu khích: đẩy người dùng chiêu lên đầu bảng thù hận. */
  taunt(id: number): void {
    if (this.evading || !this.alive) return;
    let max = 0;
    for (const v of this.threat.values()) max = Math.max(max, v);
    this.threat.set(id, max + 100);
  }

  /** Đi về phía (tx, tz) với tốc độ cho trước; dừng cách `stopAt` mét. Trả true nếu đã tới. */
  stepToward(tx: number, tz: number, speed: number, stopAt: number): boolean {
    const dx = tx - this.x;
    const dz = tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d <= stopAt) return true;
    const step = Math.min(d - stopAt, speed / SIM_HZ);
    const x = this.x + (dx / d) * step;
    const z = this.z + (dz / d) * step;
    if (this.shoreAt(x, z)) return false;
    const next = this.def.id === 'da_tru' ? resolveCollisions(this.hf, x, z, this.y) : { x, z };
    this.moveTo(next.x, next.z);
    this._yaw = Math.atan2(dx, dz);
    this.moving = true;
    return d - step <= stopAt + 1e-3;
  }

  /** Bước tới đây là loài ở bờ phải lội quá sâu. */
  shoreAt(x: number, z: number): boolean {
    return SHORE.has(this.def.id) && this.hf.heightAt(x, z) < WATER_LEVEL - WADE;
  }

  face(t: Vec3): void {
    this._yaw = Math.atan2(t.x - this.x, t.z - this.z);
  }

  tuple(): MonsterTuple {
    const flags =
      (this.alive ? 0 : FLAG_DEAD) | (this.moving ? FLAG_MOVING : 0) | (this.state === 'chase' ? FLAG_COMBAT : 0) |
      (this.phase > 0 && twoPhase(this.def.id) ? FLAG_STANCE : 0) |
      (this.habit?.kind === 'forage' ? FLAG_FORAGE : 0) | (this.habit?.kind === 'rest' ? FLAG_REST : 0) | (this.leader ? FLAG_LEADER : 0) |
      (this.def.id === 'kinh_yeu' && this.packOwner !== undefined ? FLAG_DECOY : 0);
    return [
      this.id,
      r2(this.x),
      r2(this.y),
      r2(this.z),
      r2(this._yaw),
      flags,
      Math.ceil((this.hp / this.maxHp) * 100),
      this.typeIndex,
      this.level,
    ];
  }
}

export interface MonsterWorld {
  readonly tick: number;
  players(): Iterable<Unit>;
  getUnit(id: number): Unit | undefined;
}

/** Sinh quái theo vùng, chạy AI mỗi tick, hồi sinh sau khi chết. */
export class MonsterManager {
  readonly monsters = new Map<number, Monster>();
  private nextId = MONSTER_ID_BASE;
  /** Quái tạo bằng lệnh dev: không hồi sinh, xóa sau khi chết. */
  private temporary = new Set<number>();

  constructor(
    private world: MonsterWorld,
    private combat: CombatSystem,
    private hf: Heightfield,
    private log: Logger,
    private rng: () => number = Math.random,
  ) {}

  spawnZones(zones: readonly SpawnZone[]): void {
    for (const z of zones) for (let i = 0; i < z.count; i++) this.spawnInZone(z, i === 0 && z.count > 1 && z.monsterId in PACKS);
    this.log.info(`Đã sinh ${this.monsters.size} quái ở ${zones.length} vùng`);
  }

  private randomPointInZone(z: SpawnZone): { x: number; z: number } {
    const a = this.rng() * Math.PI * 2;
    const r = Math.sqrt(this.rng()) * z.radius;
    return { x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r };
  }

  private spawnInZone(z: SpawnZone, leader = false): Monster {
    const def = getMonster(z.monsterId)!;
    const level = z.minLevel + Math.floor(this.rng() * (z.maxLevel - z.minLevel + 1));
    const p = this.randomPointInZone(z);
    const m = new Monster(this.nextId++, def, level, p.x, p.z, this.hf, z);
    m.leader = leader;
    this.sleep(m);
    this.monsters.set(m.id, m);
    return m;
  }

  private sleep(m: Monster): void {
    if (m.zone && m.def.id in DENS) m.habit = { kind: 'rest', until: Infinity };
  }

  /** Lệnh dev: sinh một con quái tạm cạnh vị trí cho trước. */
  removeTemporary(m: Monster): void {
    if (!this.temporary.delete(m.id)) return;
    this.onKilled(m);
    m.alive = false;
    this.monsters.delete(m.id);
  }

  returnWorldBoss(m: Monster): void {
    if (m.pendingSpecial) this.combat.cancelMonsterSpecial(m);
    m.x = m.home.x;
    m.z = m.home.z;
    m.y = groundHeight(this.hf, m.x, m.z);
    m.state = 'idle';
    m.threat.clear();
    m.unreachableSince = -1;
    m.wander = null;
    m.moving = false;
  }

  spawnAt(defId: string, level: number, x: number, z: number): Monster | null {
    const def = getMonster(defId);
    if (!def) return null;
    const m = new Monster(this.nextId++, def, level, x, z, this.hf, null);
    this.monsters.set(m.id, m);
    this.temporary.add(m.id);
    return m;
  }

  update(): void {
    const tick = this.world.tick;
    for (const m of [...this.monsters.values()]) {
      if (!this.monsters.has(m.id)) continue;
      for (const [id, mark] of m.marks) if (mark.end <= tick) m.marks.delete(id);
      if (m.alive && m.state === 'chase' && (m.pendingSpecial || m.charge || m.def.id === 'hac_phong_vuong' || twoPhase(m.def.id)) && !m.def.worldBoss) {
        const target = this.pickTarget(m);
        if (!target || dist2(m, m.home) > m.def.leashRange) {
          this.startReturn(m);
          continue;
        }
        if (m.def.id === 'hac_phong_vuong') this.advanceWolf(m, target);
        this.advanceFight(m);
      }
      const stopped = !m.alive || hasStatus(m, 'stun') || hasStatus(m, 'root') || hasStatus(m, 'bind');
      if (m.charge && stopped) {
        m.charge = null;
        // Đang lao mà bị chặn lại: báo client bỏ dáng lao, kẻo hình đánh tiếp cú đã hủy.
        if (m.alive) this.combat.emit({ k: 'tgx', s: m.id }, m.pos());
      }
      if (m.pendingSpecial) {
        if (!m.alive || hasStatus(m, 'stun') || ((m.def.id === 'da_tru' || m.pendingSpecial.skill === leap || (CHARGERS.has(m.def.id) && isDash(m.def.id, m.pendingSpecial.skill.shape))) && stopped)) {
          this.combat.cancelMonsterSpecial(m);
          if (!m.alive) {
            this.updateDead(m, tick);
            continue;
          }
        } else if (tick >= m.pendingSpecial.atTick) {
          const mirror = m.pendingSpecial.skill.name === 'Phân Ảnh';
          this.combat.resolveMonsterSpecial(m);
          if (mirror) this.splitMirror(m);
          continue;
        } else {
          // Quái đứng yên và không đánh thường trong thời gian báo trước.
          m.moving = false;
          if (m.pendingSpecial.skill.dive) this.swoop(m, m.pendingSpecial, tick);
          continue;
        }
      }
      if (!m.alive) {
        this.updateDead(m, tick);
        continue;
      }
      m.moving = false;
      // Bị đánh hay dính khống chế thì bỏ việc đang làm ngay ở tick này.
      if (m.habit && (m.threat.size > 0 || m.statuses.length > 0 || m.state !== 'idle')) {
        const den = m.zone && DENS[m.def.id];
        m.habit = null;
        if (den && m.threat.size > 0) {
          m.rousing = m.attackReadyTick = tick + secToTicks(den.rise);
          m.specialReadyTick = m.rousing + secToTicks(den.calm);
          this.combat.emit({ k: 'rise', s: m.id, t: den.rise }, m.pos());
        }
      }
      if (hasStatus(m, 'stun')) continue;
      if (m.rousing > tick) {
        m.state = 'chase';
        const t = this.pickTarget(m);
        if (t) m.face(t.pos());
        continue;
      }
      const mods = moveModifiers(m.statuses, false);
      if (m.charge) {
        this.stepCharge(m);
        continue;
      }
      if (m.hop) {
        if (mods.rooted || m.state !== 'chase') m.hop = null;
        else {
          this.stepHop(m, m.hop);
          continue;
        }
      }
      const speed = m.def.moveSpeed * mods.speedMul * (m.phase >= 2 ? 1.35 : 1);
      switch (m.state) {
        case 'idle':
          this.updateIdle(m, tick, speed, mods.rooted);
          break;
        case 'chase':
          this.updateChase(m, tick, speed, mods.rooted);
          break;
        case 'return':
          this.updateReturn(m, speed);
          break;
      }
    }
  }

  private updateDead(m: Monster, tick: number): void {
    if (this.temporary.has(m.id)) {
      if (tick - m.diedTick > secToTicks(5)) {
        this.monsters.delete(m.id);
        this.temporary.delete(m.id);
      }
      return;
    }
    const zone = m.zone!;
    if (tick - m.diedTick < secToTicks(zone.respawnSec)) return;
    // Hồi sinh ở điểm ngẫu nhiên trong vùng, cấp ngẫu nhiên.
    this.monsters.delete(m.id);
    this.spawnInZone(zone, m.leader);
  }

  /** Đầu đàn vào trận: gọi vài con gần nhất đang rảnh. Con đang bận đánh hoặc đang quay về thì thôi. */
  private rally(m: Monster, target: Unit): void {
    const p = PACKS[m.def.id];
    m.rallied = true;
    const idle = [...this.near(m, p.reach)].filter((w) => w !== m && w.zone === m.zone && w.alive && w.state === 'idle' && !w.threat.size);
    idle.sort((a, b) => dist2(a, m) - dist2(b, m));
    const called = idle.slice(0, p.helpers);
    for (const w of called) {
      w.addThreat(target.id, 1);
      w.helps = m.id;
      w.state = 'chase';
    }
    if (called.length) this.combat.emit({ k: 'howl', s: m.id }, m.pos());
  }

  /** Con được gọi bỏ về khi đi quá xa, hoặc khi đầu đàn chết hay bỏ cuộc mà chính nó chưa bị đánh. */
  private quits(m: Monster): boolean {
    if (m.helps === null) return false;
    const boss = this.monsters.get(m.helps);
    return dist2(m, m.home) > PACKS[m.def.id].leash || (m.hp >= m.maxHp && !(boss?.alive && boss.state === 'chase'));
  }

  private advanceWolf(m: Monster, target: Unit): void {
    const ratio = m.hp / m.maxHp;
    if (m.phase < 1 && ratio <= 0.7) {
      m.phase = 1;
      for (const side of [-1, 1]) {
        const pup = this.spawnAt('thanh_lang', 5, m.x, m.z + 3 * side)!;
        pup.packOwner = m.id;
        pup.addThreat(target.id, 1);
      }
    }
    if (m.phase < 2 && ratio <= 0.4) m.phase = 2;
    if (m.phase < 3 && ratio <= 0.15 && !hasStatus(m, 'stun')) {
      m.phase = 3;
      this.combat.cancelMonsterSpecial(m);
      m.charge = null;
      m.guard = 0;
      m.breakReady = 0;
      this.combat.monsterSpecial(m, finale);
    }
  }

  /** Đoạn cuối của báo đòn: bay thẳng tới chỗ đáp, dừng ngay trước tâm vùng. */
  private swoop(m: Monster, p: PendingSpecial, tick: number): void {
    const left = p.atTick - tick, d = Math.hypot(p.cx - m.x, p.cz - m.z) - DIVE.short;
    if (left > secToTicks(DIVE.sec) || d < 0.05 || hasStatus(m, 'root') || hasStatus(m, 'bind')) return;
    const yaw = Math.atan2(p.cx - m.x, p.cz - m.z), step = d / left;
    m.moveTo(m.x + Math.sin(yaw) * step, m.z + Math.cos(yaw) * step);
    m.moving = true;
  }

  private stepHop(m: Monster, h: { yaw: number; left: number }): void {
    const step = Math.min(h.left, HOP.speed / SIM_HZ);
    const x = m.x + Math.sin(h.yaw) * step, z = m.z + Math.cos(h.yaw) * step;
    const free = resolveCollisions(this.hf, x, z, groundHeight(this.hf, x, z));
    m.moveTo(free.x, free.z);
    m.moving = true;
    h.left -= step;
    if (h.left < 1e-6) m.hop = null;
  }

  /** Bóng giả đứng cạnh bản thật và cùng danh sách thù; là con phụ nên không rơi đồ, không cho kinh nghiệm. */
  private splitMirror(m: Monster): void {
    if (!m.alive || m.packOwner !== undefined) return;
    const a = m.yaw() + Math.PI / 2, twin = this.spawnAt(m.def.id, m.level, m.x + Math.sin(a) * 4, m.z + Math.cos(a) * 4)!;
    twin.packOwner = m.id;
    twin.maxHp = twin.hp = Math.max(1, Math.round(m.maxHp * DECOY.hp));
    twin.stats = { ...twin.stats, physAtk: twin.stats.physAtk * DECOY.atk, magicAtk: twin.stats.magicAtk * DECOY.atk };
    twin.home = { ...m.home };
    twin.phase = 1;
    twin.state = 'chase';
    twin.specialReadyTick = this.world.tick + secToTicks(3);
    for (const [id, v] of m.threat) twin.addThreat(id, v);
    const foe = this.pickTarget(m);
    if (foe) twin.face(foe.pos());
  }

  /** Boss hai pha hết máu pha đầu: vỡ giáp hoặc thoát xác. Đang choáng thì đợi tỉnh, để người chơi thấy trọn động tác. */
  private advanceFight(m: Monster): void {
    const f = twoPhase(m.def.id);
    if (!f || m.phase > 0 || m.packOwner !== undefined || m.hp / m.maxHp > f.breakAt || hasStatus(m, 'stun')) return;
    m.phase = 1;
    this.combat.cancelMonsterSpecial(m);
    m.charge = null;
    m.guard = 0;
    // Lúc vỡ giáp thì không phá thế được: ai cũng phải thấy nó đổi pha.
    m.breakReady = Math.max(m.breakReady, this.world.tick + secToTicks(f.shift.windup!));
    m.moveReady.clear();
    m.specialReadyTick = this.world.tick + secToTicks(f.shift.windup! + f.rest);
    this.combat.monsterSpecial(m, f.shift);
  }

  /** Chọn chiêu của boss hai pha; trả true khi đã ra chiêu. */
  private fightMove(m: Monster, target: Unit, tp: Vec3, d: number, tick: number, held: boolean): boolean {
    const f = twoPhase(m.def.id);
    if (!f || tick < m.specialReadyTick) return false;
    const dash = (shape?: string) => isDash(m.def.id, shape);
    const mv = f.moves[m.phase].find((s) => tick >= (m.moveReady.get(s.name) ?? 0) && d <= (s.reach ?? s.radius) - 1 && (!dash(s.shape) || (!held && d > 3)));
    if (!mv) return false;
    m.moveReady.set(mv.name, tick + secToTicks(mv.cooldown));
    m.specialReadyTick = tick + secToTicks(mv.windup! + f.rest);
    // Đòn đánh ra sau: quay lưng lại, đuôi chĩa về phía mục tiêu.
    m.face(mv.turn === Math.PI ? { x: 2 * m.x - tp.x, y: tp.y, z: 2 * m.z - tp.z } : tp);
    this.combat.monsterSpecial(m, mv, target);
    return true;
  }

  private resetEncounter(m: Monster): void {
    this.combat.cancelMonsterSpecial(m);
    m.charge = null;
    m.marks.clear();
    m.guard = m.phase = m.breakReady = m.leapReady = m.huntReady = m.openReady = m.specialReadyTick = 0;
    m.opening = null;
    m.moveReady.clear();
    m.rallied = false;
    m.helps = null;
    m.rousing = 0;
    m.hop = null;
    if (m.def.id === 'hac_phong_vuong' || (m.def.id === 'kinh_yeu' && m.packOwner === undefined)) {
      for (const pup of this.monsters.values()) if (pup.packOwner === m.id) this.removeTemporary(pup);
    }
  }

  private stepCharge(m: Monster): void {
    const c = m.charge!;
    // Quét từng đoạn ngắn để dừng trước đá, tường và cột mảnh.
    let budget = Math.min(DASH_SPEED / SIM_HZ, c.remaining);
    while (budget > 1e-6) {
      const step = Math.min(0.15, budget);
      const x = m.x + Math.sin(c.yaw) * step;
      const z = m.z + Math.cos(c.yaw) * step;
      if (m.shoreAt(x, z)) {
        // Tới mép nước thì ghìm lại trên bờ, không choáng.
        c.remaining = 0;
        break;
      }
      const pushed = resolveCollisions(this.hf, x, z, groundHeight(this.hf, x, z));
      if (Math.hypot(x - pushed.x, z - pushed.z) > 1e-6 || inSafeZone({ x, z })) {
        this.combat.addStatus(m, m, { id: 'wall_impact', damageType: 'physical' }, 'stun', 2, { name: 'Choáng sau va chạm' });
        this.combat.emit({ k: 'charge', s: m.id, d: null, result: 'stun' }, m.pos());
        m.charge = null;
        m.moving = false;
        return;
      }
      this.combat.sweepCharge(m, step);
      m.moveTo(x, z);
      m.moving = true;
      c.remaining -= step;
      budget -= step;
    }
    if (c.remaining < 1e-6) {
      if (m.trialOwner && !c.touched.has(m.trialOwner)) m.avoidedCharge = true;
      if (!c.touched.size) this.combat.emit({ k: 'charge', s: m.id, d: null, result: 'miss' }, m.pos());
      m.charge = null;
    }
  }

  private updateIdle(m: Monster, tick: number, speed: number, rooted: boolean): void {
    if (m.threat.size > 0) {
      m.state = 'chase';
      return;
    }
    if (attacksOnSight(m.def, m.level)) {
      let best: Unit | null = null;
      let bestD = m.patrol ? 3 : m.def.aggroRange;
      for (const p of this.world.players()) {
        if (!this.canEngage(m, p)) continue;
        const d = dist2(m, p.pos());
        if (d < bestD) {
          best = p;
          bestD = d;
        }
      }
      if (best) {
        m.addThreat(best.id, 1);
        m.state = 'chase';
        return;
      }
    }
    // Đi lang thang quanh chỗ xuất hiện.
    if (rooted) return;
    if (m.habit) {
      if (m.habit.until === Infinity) return;
      if (tick < m.habit.until && !(m.habit.kind === 'rest' && this.crowded(m))) return;
      m.habit = null;
      m.nextWanderTick = tick + secToTicks(1.5 + this.rng() * 2);
      return;
    }
    if (m.wander) {
      if (m.stepToward(m.wander.x, m.wander.z, speed * 0.4, 0.3)) {
        m.wander = null;
        if (GRAZERS.has(m.def.id) && m.zone) this.settle(m, tick);
      }
    } else if (tick >= m.nextWanderTick) {
      const a = this.rng() * Math.PI * 2;
      const r = 2 + this.rng() * 8;
      m.wander = this.inZone(m, { x: m.home.x + Math.cos(a) * r, z: m.home.z + Math.sin(a) * r });
      m.nextWanderTick = tick + secToTicks(4 + this.rng() * 6);
    }
  }

  /** Kéo điểm đến vào trong bãi: con ở sát mép không đi lạc ra đường. */
  private inZone(m: Monster, p: { x: number; z: number }): { x: number; z: number } {
    const z = m.zone, d = z ? Math.hypot(p.x - z.x, p.z - z.z) : 0;
    return !z || d <= z.radius ? p : { x: z.x + ((p.x - z.x) / d) * z.radius, z: z.z + ((p.z - z.z) / d) * z.radius };
  }

  /** Tới chỗ mới: phần lớn là ủi đất, đôi khi nằm nghỉ hoặc chỉ đứng. */
  private settle(m: Monster, tick: number): void {
    const r = this.rng();
    if (r < 0.55) m.habit = { kind: 'forage', until: tick + secToTicks(6 + this.rng() * 6) };
    else if (r < 0.8 && !this.crowded(m)) m.habit = { kind: 'rest', until: tick + secToTicks(12 + this.rng() * 10) };
  }
  private crowded(m: Monster): boolean {
    for (const p of this.world.players()) if (p.alive && !hasStatus(p, 'stealth') && dist2(m, p.pos()) < WAKE_NEAR) return true;
    return false;
  }

  /** Quái có thể nhắm người chơi này không: còn sống, không tàng hình, không ở vùng an toàn. */
  private canEngage(m: Monster, p: Unit): boolean {
    return p.alive && isHostile(m, p) && !hasStatus(p, 'stealth') && (m.trialArena || !inSafeZone(p.pos()));
  }

  private pickTarget(m: Monster): Unit | null {
    let best: Unit | null = null;
    let bestThreat = -1;
    for (const [id, v] of m.threat) {
      const u = this.world.getUnit(id);
      if (!u || !this.canEngage(m, u) || dist2(m, u.pos()) > m.def.leashRange * 1.5) {
        m.threat.delete(id);
        continue;
      }
      if (v > bestThreat) {
        best = u;
        bestThreat = v;
      }
    }
    return best;
  }

  private updateChase(m: Monster, tick: number, speed: number, rooted: boolean): void {
    const t = this.pickTarget(m);
    if (!t || dist2(m, m.home) > m.def.leashRange || this.quits(m)) {
      this.startReturn(m);
      return;
    }
    if (m.leader && !m.rallied) this.rally(m, t);
    const tp = t.pos();
    const reach = m.def.attackRange + m.bodyRadius + t.bodyRadius;
    const d = dist3(m, tp);
    const ranged = m.def.attackRange > 5;
    // Quái cận chiến không với tới người đang ngự kiếm trên cao; quá 6 giây thì bỏ cuộc.
    const tooHigh = !ranged && tp.y - groundHeight(this.hf, tp.x, tp.z) > 3;
    const drowned = m.shoreAt(tp.x, tp.z) && d > reach;
    if (tooHigh || drowned) {
      if (m.unreachableSince < 0) m.unreachableSince = tick;
      else if (tick - m.unreachableSince > secToTicks(6)) {
        this.startReturn(m);
        return;
      }
    } else {
      m.unreachableSince = -1;
    }

    if (m.def.id === 'moc_linh' && m.hp < m.maxHp * 0.7 && tick >= m.specialReadyTick) {
      m.specialReadyTick = tick + secToTicks(renewal.cooldown);
      this.combat.monsterSpecial(m, renewal);
      return;
    }
    if (m.def.id === 'thanh_lang' || (m.def.id === 'hac_phong_vuong' && m.phase === 0)) {
      if (m.def.id === 'thanh_lang') {
        const pack = [...this.near(tp, 20)].filter(w => w.alive && w.def.id === 'thanh_lang' && w.threat.has(t.id));
        const rank = pack.indexOf(m);
        const busy = pack.filter(w => w.pendingSpecial?.skill === leap || w.charge?.skill === leap);
        if (busy.length >= 2) return;
        if (rank >= 2 || (rank >= 0 && pack.length > 1 && d > 6)) {
          const yaw = t.yaw() + (rank % 2 ? 1 : -1) * Math.PI / 2;
          const radius = rank >= 2 ? 7 : 4;
          if (!rooted) m.stepToward(tp.x + radius*Math.sin(yaw), tp.z + radius*Math.cos(yaw), speed, 0.5);
          return;
        }
      }
      if (!rooted && !hasStatus(m, 'bind') && tick >= m.leapReady && d <= leap.radius && d > 2) {
        m.face(tp);
        m.leapReady = tick + secToTicks(leap.cooldown);
        this.combat.monsterSpecial(m, leap);
        return;
      }
    }
    if (m.def.id === 'tuyet_ho' && !rooted && !hasStatus(m, 'bind') && m.hp < m.maxHp && tick >= m.leapReady && d < HOP.near) {
      m.leapReady = tick + secToTicks(HOP.cooldown);
      m.face(tp);
      m.hop = { yaw: m.yaw() + (this.rng() < 0.5 ? 1 : -1) * Math.PI * 0.6, left: HOP.far };
      return;
    }
    if (this.fightMove(m, t, tp, d, tick, rooted || hasStatus(m, 'bind'))) return;
    if (m.def.special && tick >= m.specialReadyTick && d <= (m.def.special.reach ?? m.def.special.radius)
        && ((m.def.id !== 'da_tru' && !CHARGERS.has(m.def.id)) || (!rooted && !hasStatus(m, 'bind')))) {
      m.specialReadyTick = tick + secToTicks(m.def.special.cooldown);
      m.face(tp);
      this.combat.monsterSpecial(m, m.def.special, t);
      return;
    }
    if (m.def.id === 'hac_phong_vuong' && m.phase === 2 && !rooted && !hasStatus(m, 'bind')
        && tick >= m.huntReady && d <= hunt.radius - 2) {
      m.huntReady = tick + secToTicks(hunt.cooldown);
      m.face(tp);
      this.combat.monsterSpecial(m, hunt);
      return;
    }
    if (d > reach) {
      if (!rooted) m.stepToward(tp.x, tp.z, speed, Math.max(0.5, reach * 0.8));
      return;
    }
    m.face(tp);
    if (tick >= m.attackReadyTick) {
      m.attackReadyTick = tick + secToTicks(m.def.attackCooldown * (m.phase >= 2 ? 0.65 : 1));
      m.lastCombatTick = tick;
      this.combat.monsterAttack(m, t);
    }
  }

  private startReturn(m: Monster): void {
    if (m.def.worldBoss) return this.returnWorldBoss(m);
    this.resetEncounter(m);
    m.state = 'return';
    m.threat.clear();
    m.unreachableSince = -1;
    m.statuses = m.statuses.filter((s) => s.type !== 'dot');
  }

  private updateReturn(m: Monster, speed: number): void {
    m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * 0.02));
    if (m.stepToward(m.home.x, m.home.z, Math.max(speed, m.def.moveSpeed) * 1.6, 0.5)) {
      m.state = 'idle';
      m.hp = m.maxHp;
      m.statuses = [];
      m.wander = null;
      this.sleep(m);
    }
  }

  onKilled(m: Monster): void {
    m.habit = null;
    this.resetEncounter(m);
    m.diedTick = this.world.tick;
    m.threat.clear();
    m.state = 'idle';
    m.moving = false;
  }

  /** Quái trong bán kính, cho chiến đấu diện rộng và gửi snapshot. */
  *near(p: Vec3, radius: number): Iterable<Monster> {
    for (const m of this.monsters.values()) if (Math.abs(m.x - p.x) <= radius && Math.abs(m.z - p.z) <= radius && dist2(m, p) <= radius) yield m;
  }

  static types(): readonly MonsterDef[] {
    return MONSTERS;
  }
}

const r2 = (v: number) => Math.round(v * 100) / 100;
