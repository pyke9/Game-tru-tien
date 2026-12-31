import { MountSystem } from './mount';
import { SpiritPetSystem } from './spiritPet';
import { MOUNTS, mountSpeed } from '../shared/data/mounts';
import { SPIRIT_PETS, getPet } from '../shared/data/spiritPets';
import { ACHIEVEMENTS } from '../shared/data/achievements';
import { DailySystem } from './daily';
import { AchievementSystem } from './achievement';
import { KarmaSystem } from './karma';
import { ServerClock } from './serverClock';
import { BossSystem } from './boss';
import { LootSystem } from './loot';
import type { ServerStateStore } from './serverState';
import { SkillSystem } from './skillSystem';
import { Summon, SummonManager } from './summons';
import { getSkill, sectSkills } from '../shared/data/skills';
import { skillText } from '../shared/skillText';
import type { WebSocket } from 'ws';
import { IDLE_STEP_AFTER_MS, INPUT_TOKENS_MAX, SIM_HZ, SNAPSHOT_EVERY_TICKS } from '../shared/constants';
import { PK_OFF_DELAY_SEC, expForKill, moveModifiers } from '../shared/combat';
import { PARTY_SHARE_RADIUS, partyExpShare } from '../shared/social';
import { EQUIP_SLOTS, ITEM_TIERS, getItem, weaponFor, type EquipSlot } from '../shared/data/items';
import { MAX_ENHANCE } from '../shared/forge';
import { SPAWN_ZONES, getMonster, monsterExp } from '../shared/data/monsters';
import { NEW_ZONES } from '../shared/data/newBeasts';
import { BOSS_SCHEDULE } from '../shared/data/worldBosses';
import { visOf, type GearVis } from '../shared/data/visuals';
import { addItem, countItem } from '../shared/inventory';
import { DODGE_TICKS, sanitizeInput, spawnState, stepMovement, surfaceHeight } from '../shared/movement';
import { CultivationSystem } from './cultivation';
import { KinSystem } from './kin';
import { PathSystem } from './path';
import { MIND, isCapped, isReady } from '../shared/breakthrough';
import { ROOT_LEVEL } from '../shared/elements';
import { MAX_LEVEL, canFly, expToNext, realmForLevel } from '../shared/progression';
import {
  FLAG_CASTING,
  FLAG_DEAD,
  FLAG_FLYING,
  FLAG_GROUNDED,
  FLAG_PK,
  FLAG_MEDITATE,
  FORM_SHIFT,
  FLAG_STEALTH,
  isMonsterId,
  isSummonId,
  type CombatEvent,
  type PartyTuple,
  type PlayerTuple,
  type SelfCombat,
  type ServerMessage,
} from '../shared/protocol';
import type { Heightfield } from '../shared/terrain';
import type { CharacterRecord, CharacterStore } from './characterStore';
import type { Account, AccountStore } from './accounts';
import { Lobby, type LobbyWorld } from './lobby';
import { CombatSystem, type CombatWorld } from './combat';
import { ItemSystem, type GameServices } from './items';
import { QuestSystem } from './quests';
import { ForgeSystem } from './forge';
import { GuildSystem, type GuildWorld } from './guild';
import type { GuildStore } from './guildStore';
import { ChatSystem, PartySystem, TradeSystem, type SocialWorld } from './social';
import type { Logger } from './logger';
import { Monster, MonsterManager, type MonsterWorld } from './monsters';
import { PlayerSession } from './player';
import { Expeditions } from './expeditions';
import { EscortSystem } from './escort';
import { FieldSystem } from './field';
import { SketchSystem } from './sketch';
import { COUNTERS } from '../shared/field';
import { NpcLife } from './npcLife';
import { EnvironmentSystem, type EnvironmentConfig } from './environment';
import { dist2, hasStatus, secToTicks, statusViews, type Unit, type Vec3 } from './units';

/** Bán kính gửi dữ liệu (interest management): chỉ gửi người, quái, sự kiện ở gần. */
const AOI_RADIUS = 200;
const EVENT_RADIUS = 120;
const RESPAWN_DELAY_TICKS = secToTicks(5);

export interface WorldOptions {
  serverState: ServerStateStore;
  dev: boolean;
  /** Sinh quái theo vùng khi khởi động (kiểm thử có thể tắt). */
  spawnMonsters?: boolean;
  newBeasts?: readonly string[];
  rng?: () => number;
  /** Bang hội (SQLite). */
  guilds: GuildStore;
  accounts: AccountStore;
  /** Mọi tài khoản đều là quản trị (kiểm thử). */
  adminAll?: boolean;
  environment: EnvironmentConfig;
}

/** Thế giới do server nắm quyền: nhận input, mô phỏng di chuyển và chiến đấu, phát snapshot. */
/** Không được về chọn nhân vật trong chừng này giây sau lần giao chiến cuối (tránh thoát trận). */
const LEAVE_COMBAT_SEC = 6;
/** Mất kết nối giữa trận: nhân vật ở lại tối đa chừng này giây dù vẫn bị đánh. */
const MAX_LINGER_SEC = 30;
/** Cùng một hệ thống lỗi liên tục thì chỉ ghi log mỗi chừng này giây. */
const STEP_ERROR_LOG_SEC = 5;

/** Phần chiến đấu của nhân vật vừa rời thế giới, trả lại khi vào lại (chỉ giữ trong bộ nhớ). */
interface LeftCombat {
  cooldowns: Map<string, number>;
  lastCombatTick: number;
  pk: boolean;
}

export class World implements CombatWorld, MonsterWorld, GameServices, SocialWorld, GuildWorld, LobbyWorld {
  readonly sessions = new Map<number, PlayerSession>();
  /** Phiên đã mất kết nối giữa trận → tick muộn nhất phải rút khỏi thế giới. */
  private lingering = new Map<number, number>();
  /** Theo id nhân vật. */
  private leftCombat = new Map<number, LeftCombat>();
  private stepErrors = new Map<string, { loggedAt: number; skipped: number }>();
  tick = 0;
  readonly dev: boolean;
  readonly combat: CombatSystem;
  readonly monsters: MonsterManager;
  readonly bosses: BossSystem;
  readonly mounts: MountSystem;
  readonly pets = new SpiritPetSystem(this);
  readonly karma = new KarmaSystem();
  readonly achievements = new AchievementSystem(this);
  readonly daily: DailySystem;
  readonly loot: LootSystem;
  readonly clock: ServerClock;
  private stateStore: ServerStateStore;
  private scheduleEnabled: boolean;
  readonly summons: SummonManager;
  readonly items: ItemSystem;
  readonly quests: QuestSystem;
  readonly cultivation: CultivationSystem;
  readonly kin: KinSystem;
  readonly path: PathSystem;
  readonly forge: ForgeSystem;
  readonly guilds: GuildSystem;
  private lobby: Lobby;
  private adminAll?: boolean;
  readonly party: PartySystem;
  readonly chat: ChatSystem;
  readonly skills = new SkillSystem(() => this.tick, (p, dao) => {
    this.combat.deployables.removeAllOf(p.id, skill => skill.daoId === dao);
    this.summons.removeAllOf(p.id, unit => !!unit.skillId && getSkill(unit.skillId)?.daoId === dao);
  });
  readonly trade: TradeSystem;
  readonly environment: EnvironmentSystem;
  readonly npcLife: NpcLife;
  readonly expeditions = new Expeditions(this);
  readonly escort = new EscortSystem(this);
  readonly field: FieldSystem;
  readonly sketch: SketchSystem;
  private nextId = 1;
  private log: Logger;

  constructor(
    private store: CharacterStore,
    private hf: Heightfield,
    log: Logger,
    opts: WorldOptions,
  ) {
    this.log = log.child('world');
    this.dev = opts.dev;
    const rng = opts.rng ?? Math.random;
    this.combat = new CombatSystem(this, rng);
    this.summons = new SummonManager(hf, this.combat);
    this.monsters = new MonsterManager(this, this.combat, hf, log.child('monsters'), rng);
    this.mounts = new MountSystem(this,hf);
    this.items = new ItemSystem(this, log.child('items'), rng);
    this.quests = new QuestSystem(this, this.items, log.child('quests'), hf);
    this.cultivation = new CultivationSystem(this, hf, log.child('cultivation'), rng);
    this.kin = new KinSystem(this, hf, log.child('kin'), rng);
    this.path = new PathSystem(this, log.child('path'));
    this.forge = new ForgeSystem(this, this.items, log.child('forge'), rng);
    this.party = new PartySystem(this, log.child('party'));
    this.adminAll = opts.adminAll;
    this.lobby = new Lobby(opts.accounts, store, this, { dev: this.dev, adminAll: opts.adminAll }, log.child('lobby'));
    this.guilds = new GuildSystem(this, opts.guilds, this.items, log.child('guild'));
    this.chat = new ChatSystem(this, this.party, log.child('chat'), (p) => this.guilds.membersOf(p));
    this.trade = new TradeSystem(this, log.child('trade'));
    this.environment = new EnvironmentSystem(this, opts.environment);
    this.npcLife = new NpcLife({
      sessions: this.sessions,
      broadcast: (m) => this.broadcast(m),
      sense: () => ({
        rain: this.environment.climate?.kind === 'rain',
        bosses: [...this.bosses.active.values()].map((e) => ({ id: e.def.id, at: e.spawnMs })),
      }),
    });
    this.field = new FieldSystem(this, hf, rng);
    this.sketch = new SketchSystem(this);
    const now = Date.now();
    this.stateStore = opts.serverState;
    this.scheduleEnabled = opts.spawnMonsters ?? true;
    this.loot = new LootSystem(this.items, rng);
    this.bosses = new BossSystem(this, opts.serverState, log.child('boss'), opts.environment.tz);
    this.daily = new DailySystem(this,opts.environment.tz);
    this.clock = new ServerClock({
      onBossCue: (def, seconds) => this.bosses.onBossCue(def, seconds),
      onBossSpawn: (def, at) => {
        this.bosses.onBossSpawn(def, at, Date.now());
        this.broadcast(this.scheduleMessage());
      },
      onDailyReset: at => {
        this.daily.onServerReset(at);
        for (const p of this.sessions.values()) {
          delete p.record.bossRewards;
          this.persist(p);
        }
      },
    }, opts.environment.tz, now);
    if (this.scheduleEnabled) {
      this.monsters.spawnZones([...SPAWN_ZONES, ...NEW_ZONES.filter((z) => opts.newBeasts?.includes(z.monsterId))]);
      this.bosses.restoreAfterRestart(now);
    }
  }

  private scheduleMessage(): ServerMessage {
    return { t: 'bossSchedule', serverMs: Date.now(), tz: this.clock.tz, entries: this.clock.schedule() };
  }

  // ======================= Truy vấn cho chiến đấu / AI =======================

  getUnit(id: number): Unit | undefined {
    if (isSummonId(id)) return this.summons.units.get(id);
    return isMonsterId(id) ? this.monsters.monsters.get(id) : this.sessions.get(id);
  }

  *players(): Iterable<PlayerSession> {
    yield* this.sessions.values();
  }

  *unitsNear(p: Vec3, radius: number): Iterable<Unit> {
    for (const s of this.sessions.values()) if (dist2(s.state, p) <= radius) yield s;
    yield* this.monsters.near(p, radius);
    yield* this.summons.near(p, radius);
  }

  notice(p: PlayerSession, text: string): void {
    send(p.ws, { t: 'notice', text, kind: 'fail' });
  }

  // ----- GameServices (cho hệ vật phẩm / nhiệm vụ) -----
  send(p: PlayerSession, msg: ServerMessage): void {
    send(p.ws, msg);
  }
  notify(p: PlayerSession, text: string, kind: 'fail' | 'loot' | 'quest'): void {
    send(p.ws, { t: 'notice', text, kind });
  }
  persist(p: PlayerSession): void {
    this.store.put(p.record);
  }
  sys(p: PlayerSession, text: string): void {
    send(p.ws, { t: 'sys', text });
  }
  /** Hình trang bị hiện tại của `p` (Yêu cầu 2.3, 3.1). */
  visOf(p: PlayerSession): GearVis {
    return { ...visOf(p.record.eq, p.record.enh, p.record.sectId), dao: p.record.dao ?? null };
  }
  /** Gửi `pvis` của `p` cho mọi phiên trong AOI 200 m (kể cả chính `p`), ghi nhận vào `seenVis`. */
  broadcastVis(p: PlayerSession): void {
    const data = JSON.stringify({ t: 'pvis', id: p.id, v: this.visOf(p) } satisfies ServerMessage);
    for (const o of this.sessions.values()) {
      if (o !== p && dist2(o.state, p.state) > AOI_RADIUS) continue;
      o.seenVis.add(p.id);
      if (o.ws.readyState === o.ws.OPEN) o.ws.send(data);
    }
  }
  sendInv(p: PlayerSession): void {
    this.items.sendInv(p);
  }
  broadcastInfo(p: PlayerSession): void {
    this.broadcast({ t: 'pinfo', player: p.info() });
  }
  findPlayer(name: string): PlayerSession | undefined {
    const key = name.normalize('NFC').trim().toLowerCase();
    for (const s of this.sessions.values()) if (s.name.toLowerCase() === key) return s;
    return undefined;
  }

  onKill(killer: Unit | null, victim: Unit): void {
    if (victim instanceof Summon) {
      this.summons.units.delete(victim.id);
      return;
    }
    if (killer instanceof Summon) killer = killer.owner;
    if (victim instanceof Monster && victim.expedition) {
      if (!this.escort.killed(victim)) this.expeditions.killed(victim);
      return;
    }
    if (victim instanceof Monster && victim.trialOwner !== undefined) {
      const p = this.sessions.get(victim.trialOwner);
      if (p && (this.cultivation.killed(p, victim) || this.kin.killed(p, victim))) return;
      if (p && p.alive && killer?.id === p.id) this.quests.journey.killed(p,victim);
      else this.monsters.removeTemporary(victim);
      return;
    }
    if (victim instanceof PlayerSession) {
      this.quests.journey.death(victim,killer?.id);
      this.cultivation.death(victim);
      this.kin.death(victim);
      this.path.death(victim);
      this.combat.deployables.removeAllOf(victim.id);
      this.summons.removeAllOf(victim.id);
    }
    if (victim instanceof Monster && victim.packOwner !== undefined) {
      this.monsters.onKilled(victim);
      return;
    }
    if (victim instanceof Monster && victim.def.worldBoss) {
      this.stateStore.transaction(() => {
        this.bosses.onBossKilled(victim, Date.now());
        this.store.flush();
      });
      return;
    }
    if (victim instanceof Monster) {
      // Mọi người chơi có tham gia đánh (trong bảng thù hận, ở gần) đều nhận kinh nghiệm.
      const base = monsterExp(victim.def, victim.level);
      const ids = new Set<number>();
      for (const id of victim.threat.keys()) ids.add(this.summons.units.get(id)?.ownerId ?? id);
      if (killer?.kind === 'player') ids.add(killer.id);
      const earners: PlayerSession[] = [];
      const add = (p: PlayerSession | undefined, radius: number) => {
        if (p && p.alive && !earners.includes(p) && dist2(p.state, victim) < radius) earners.push(p);
      };
      for (const id of ids) {
        const p = this.sessions.get(id);
        add(p, 100);
        // Đồng đội ở gần cũng được tính, dù chưa đánh trúng con quái này.
        if (p) for (const m of this.party.members(p)) add(m, PARTY_SHARE_RADIUS);
      }
      // Kinh nghiệm: mỗi tổ đội chia theo số thành viên có mặt (có thưởng đi đông); người đi lẻ nhận đủ.
      const groupSize = new Map<number | null, number>();
      for (const p of earners) if (p.party !== null) groupSize.set(p.party, (groupSize.get(p.party) ?? 0) + 1);
      for (const p of earners) {
        const n = p.party === null ? 1 : groupSize.get(p.party)!;
        this.grantExp(p, Math.round(expForKill(partyExpShare(base, n), p.level, victim.level) * this.path.mod(p, 'exp')));
        this.path.onKill(p, victim);
        this.quests.onKill(p, victim.def.id);
        this.achievements.check(p,'kills');
        this.daily.onKill(p,victim.def.id);
        if (victim.def.boss) this.cultivation.addMind(p, MIND.boss);
      }
      // Chủ chiến lợi phẩm: người ra đòn kết liễu, nếu không thì người gây thù nhiều nhất.
      let owner = killer instanceof PlayerSession && earners.includes(killer) ? killer : null;
      if (!owner) {
        let best = -1;
        for (const p of earners) {
          const t = victim.threat.get(p.id) ?? 0;
          if (t > best) [best, owner] = [t, p];
        }
      }
      const before = new Map(earners.map((p) => [p, this.quests.completedSet(p)]));
      this.items.dropLoot(victim.def.id, owner, earners);
      for (const p of earners) this.quests.checkCollect(p, before.get(p)!);
      this.monsters.onKilled(victim);
    } else if (victim instanceof PlayerSession) {
      if (killer instanceof PlayerSession) this.daily.onPvpWin(killer, victim, this.tick);
      this.guilds.wars.onKill(killer, victim);
      const move = killer instanceof Monster ? killer.lastMove : '';
      const by = killer ? `${killer.name}${move ? ` (${move})` : ''}` : 'không rõ';
      this.log.info(`${victim.name} trọng thương bởi ${by}`);
      // Nói rõ gục vì đòn nào và lần sau làm gì, thay vì chỉ báo trọng thương.
      if (COUNTERS[move]) this.notify(victim, `Gục vì ${move} của ${killer!.name}. ${COUNTERS[move]}`, 'fail');
      if (killer instanceof PlayerSession) this.broadcast({ t: 'sys', text: `${killer.name} đã đánh trọng thương ${victim.name}!` });
    }
  }

  grantItem(p: PlayerSession, id: string, n: number) {
    const left = addItem(p.record.bag,id,n);
    if (left > 0) {
      this.loot.privateDrop(p,{id,n:left},p.state,this.tick);
      this.notify(p,'Túi đầy. Nhặt thưởng tại chỗ trong 120 giây.','fail');
    }
  }

  grantExp(p: PlayerSession, amount: number): void {
    this.pets.grantExp(p,amount);
    if (p.level >= MAX_LEVEL) return;
    const wasReady = isReady(p.level, p.record.exp);
    p.record.exp += amount;
    send(p.ws, { t: 'notice', text: `Nhận ${amount} kinh nghiệm.`, kind: 'exp' });
    this.applyLevels(p, false);
    // Ở bình cảnh tu vi vẫn tích lại, không mất: phần dư tăng tỉ lệ đột phá và được dùng ngay sau khi độ kiếp.
    if (!wasReady && isReady(p.level, p.record.exp)) this.notify(p, 'Tu vi viên mãn! Nhấn P để chuẩn bị đột phá.', 'quest');
  }

  /** Độ kiếp thành công: qua bình cảnh rồi dùng tiếp tu vi đã tích. */
  ascend(p: PlayerSession): void {
    this.applyLevels(p, true);
    this.path.onAscend(p);
  }

  /** Đang ở trong một thử thách riêng (ngoại truyện hoặc thiên kiếp). */
  inTrial(p: PlayerSession): boolean {
    return !!this.quests.journey.view(p)?.trial || this.cultivation.active(p) || this.expeditions.busy(p) || this.escort.busy(p) || this.kin.fighting(p);
  }

  private applyLevels(p: PlayerSession, breakCap: boolean): void {
    let leveled = false;
    const before = p.level;
    while (p.level < MAX_LEVEL && (breakCap || !isCapped(p.level)) && p.record.exp >= expToNext(p.level)) {
      breakCap = false;
      p.record.exp -= expToNext(p.level);
      p.level = p.level + 1;
      this.skills.grantPointOnLevel(p);
      leveled = true;
    }
    if (p.level >= MAX_LEVEL) p.record.exp = 0;
    if (leveled) {
      p.refreshStats(true);
      send(p.ws, { t: 'notice', text: `Chúc mừng! Đạt cấp ${p.level} (${realmForLevel(p.level).name}).`, kind: 'level' });
      this.log.info(`${p.name} lên cấp ${p.level}`);
      if (before < ROOT_LEVEL && p.level >= ROOT_LEVEL && !p.record.root) this.notify(p, 'Linh căn sắp thức tỉnh! Nhấn P để chọn hệ ngũ hành của bạn.', 'quest');
      const party = this.party.get(p);
      if (party) this.party.broadcast(party);
      this.guilds.onLevel(p);
      this.daily.ensureForPlayer(p);
      this.achievements.check(p,'level',p.level);
    }
    this.store.put(p.record);
    this.broadcast({ t: 'pinfo', player: p.info() });
  }

  // ======================= Kết nối =======================

  /** Gắn một kết nối mới. Kết nối phải gửi `hello` trước khi vào thế giới. */
  attach(ws: WebSocket, remote: string): void {
    let session: PlayerSession | null = null;
    const log = this.log.child(remote);
    log.debug('Kết nối mới');
    const ip = remote.slice(0, remote.lastIndexOf(':')) || remote;
    // Trước khi vào game, mọi tin nhắn do sảnh xử lý (đăng nhập, chọn nhân vật).
    const lobby = this.lobby.connection(ws, ip, (record, account) => {
      try {
        session = this.enterGame(ws, record, account);
      } catch (e) {
        log.error('Lỗi khi vào game', e);
        send(ws, { t: 'error', code: 'server', message: 'Lỗi máy chủ khi vào game. Xem logs/server.log.' });
        ws.close();
      }
    });

    ws.on('message', (raw, isBinary) => {
      if (isBinary) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        log.warn('Tin nhắn không phải JSON, bỏ qua');
        return;
      }
      if (typeof msg !== 'object' || msg === null) return;
      // Đổi mật khẩu dùng được cả trong game: tài khoản vẫn gắn với kết nối ở sảnh.
      if (session && msg.t === 'change_pass') {
        lobby.changePass(msg.old, msg.pass).catch((e) => log.error('Lỗi đổi mật khẩu', e));
        return;
      }
      // Về màn hình chọn nhân vật: lưu và rút khỏi thế giới, kết nối quay lại sảnh.
      if (session && msg.t === 'leave') {
        if (this.inCombat(session)) {
          send(ws, { t: 'leave_denied', message: `Đang giao chiến, hãy đợi ${LEAVE_COMBAT_SEC} giây sau trận rồi thử lại.` });
          return;
        }
        this.removeSession(session);
        session = null;
        lobby.returned();
        return;
      }
      if (!session) {
        lobby.handle(msg).catch((e) => {
          log.error('Lỗi ở sảnh', e);
          send(ws, { t: 'lobby_error', code: 'server', message: 'Lỗi máy chủ. Xem logs/server.log.' });
        });
        return;
      }
      try {
        this.handleMessage(session, msg);
      } catch (e) {
        log.error('Lỗi xử lý tin nhắn', e);
      }
    });

    ws.on('close', () => {
      if (session) this.disconnected(session);
      log.debug('Đóng kết nối');
    });
    ws.on('error', (e) => log.warn('Lỗi socket', e));
  }

  /** Đưa nhân vật đã chọn ở sảnh vào thế giới. */
  private enterGame(ws: WebSocket, record: CharacterRecord, account: Account): PlayerSession {
    // Vào lại khi nhân vật cũ còn đứng trong trận: lưu và thay phiên cũ.
    for (const old of [...this.sessions.values()]) if (old.record.id === record.id) this.removeSession(old);
    const isNew = !record.lastLoginAt;
    record.journey ??= { stage:'alarm', paused:true };
    record.lastLoginAt = new Date().toISOString();
    this.store.put(record);

    const state = spawnState(this.hf, record.x, record.z);
    // Thoát game trên nền công trình thì vào lại vẫn đứng trên nền, không lọt xuống dưới.
    if (Number.isFinite(record.y)) state.y = surfaceHeight(this.hf, state.x, state.z, record.y);
    const session = new PlayerSession(this.nextId++, ws, record, state, this.hf);
    const left = this.leftCombat.get(record.id);
    if (left) {
      this.leftCombat.delete(record.id);
      session.cooldowns = left.cooldowns;
      session.lastCombatTick = left.lastCombatTick;
      session.pk = left.pk && this.inCombat(session);
    }
    this.skills.restore(session);
    this.combat.resources.restore(session, Date.now());
    session.accountId = account.id;
    session.admin = account.admin || !!this.adminAll;
    const roster = [...this.sessions.values()].map((s) => s.info());
    this.sessions.set(session.id, session);
    this.guilds.bind(session);

    send(ws, {
      t: 'welcome',
      skillTexts: this.skillTexts(session),
      selfId: session.id,
      tick: this.tick,
      dev: this.dev && session.admin,
      isNew,
      character: session.info(),
      state: session.state,
      roster,
      env: this.environment.snapshot(Date.now()),
      npcs: this.npcLife.view(),
    });
    send(ws, this.scheduleMessage());
    this.daily.ensureForPlayer(session);
    this.achievements.reconcileOnLoad(session);
    this.items.sendInv(session);
    this.quests.sendLog(session);
    this.kin.send(session);
    this.sketch.send(session);
    this.path.send(session);
    this.broadcast({ t: 'pjoin', player: session.info() }, session.id);
    this.guilds.onLogin(session);
    this.log.info(`Vào game: ${record.name}${isNew ? ' (lần đầu)' : ''}`, {
      id: session.id,
      charId: record.id,
      account: account.username,
      sect: record.sectId,
      level: record.level,
    });
    return session;
  }

  /** Điểm ngẫu nhiên trên quảng trường, để người chơi không chồng lên nhau. */
  isOnline(charId: number): boolean {
    for (const s of this.sessions.values()) if (s.record.id === charId) return true;
    return false;
  }
  canResume(charId: number): boolean {
    for (const id of this.lingering.keys()) if (this.sessions.get(id)?.record.id === charId) return true;
    return false;
  }
  accountInGame(accountId: number): boolean {
    for (const s of this.sessions.values()) if (s.accountId === accountId) return true;
    return false;
  }
  beforeDeleteChar(charId: number, name: string): string | null {
    return this.guilds.beforeDelete(charId, name);
  }

  plazaSpawn() {
    const a = Math.random() * Math.PI * 2;
    const r = 4 + Math.random() * 8;
    return spawnState(this.hf, Math.cos(a) * r, Math.sin(a) * r);
  }

  private skillTexts(s: PlayerSession): Record<string, string> {
    return Object.fromEntries(sectSkills(s.sect.id, s.record.dao).map(sk =>
      [sk.id, skillText(sk, s.record.skillLevels?.[sk.id] ?? 1)]));
  }

  private handleMessage(s: PlayerSession, msg: Record<string, unknown>): void {
    switch (msg.t) {
      case 'travel':
        return this.expeditions.action(s,msg.action);
      case 'field':
        return this.field.action(s, msg.id, msg.pick);
      case 'journey':
        return this.quests.journey.action(s,msg.stage,msg.action);
      case 'meditate':
        return this.cultivation.meditate(s, msg.on === true);
      case 'ascend':
        return this.cultivation.start(s, msg.pill === true);
      case 'ascend_cancel':
        return this.cultivation.cancel(s);
      case 'root':
        return this.cultivation.awaken(s, msg.id);
      case 'input': {
        const inp = sanitizeInput(msg);
        if (!inp || inp.seq <= s.lastSeq) return;
        s.lastSeq = inp.seq;
        s.inputs.push(inp);
        // Client gửi dồn quá nhiều thì bỏ bớt input cũ.
        if (s.inputs.length > 30) s.inputs.splice(0, s.inputs.length - 30);
        return;
      }
      case 'dismount':
        return this.mounts.dismount(s);
      case 'mount':
      case 'pet': {
        const gate = msg.t === 'mount' ? 'mountRequestAt' : 'petRequestAt';
        if (this.tick < s[gate]) return;
        s[gate] = this.tick + Math.ceil(SIM_HZ/4);
        if (typeof msg.id !== 'string' && !(msg.t === 'pet' && msg.id === null)) return;
        const error = msg.t === 'mount' ? this.mounts.requestMount(s,msg.id as string) : this.pets.select(s,msg.id);
        if (error) this.notice(s,error);
        return;
      }
      case 'title':
        if (msg.id === null || typeof msg.id === 'string') this.achievements.setTitle(s,msg.id);
        return;
      case 'pickup': {
        if (typeof msg.id !== 'number' || !Number.isSafeInteger(msg.id)) return;
        const item = this.loot.drops.get(msg.id)?.item;
        const error = this.loot.tryPickup(s, msg.id, this.tick);
        if (error) this.notice(s, error);
        else if (item && 'id' in item) this.daily.onCollect(s,item.id,item.n);
        return;
      }
      case 'dao':
      case 'skillup':
      case 'daoswitch':
      case 'skillreset': {
        if (this.tick < s.nextSkillChangeTick) return this.notice(s, 'Thao tác quá nhanh.');
        s.nextSkillChangeTick = this.tick + secToTicks(0.2);
        if (s.tradeWith !== null) return this.notice(s, 'Hãy kết thúc giao dịch trước.');
        const id = msg.t === 'skillreset' ? '' : msg.id;
        if (typeof id !== 'string' || id.length > 64) return this.notice(s, 'Mã không hợp lệ.');
        const err = msg.t === 'dao' ? this.skills.chooseDao(s, id)
          : msg.t === 'skillup' ? this.skills.upgrade(s, id)
          : msg.t === 'daoswitch' ? this.skills.switchDao(s, id)
          : this.skills.resetPoints(s);
        if (err) return this.notice(s, err);
        this.store.put(s.record);
        this.items.sendInv(s);
        if (msg.t === 'dao' || msg.t === 'daoswitch') this.broadcastVis(s);
        send(s.ws, { t: 'skillbook', texts: this.skillTexts(s) });
        return;
      }
      case 'skill': {
        if (typeof msg.sk !== 'string') return;
        const target = typeof msg.d === 'number' && Number.isInteger(msg.d) ? msg.d : null;
        const err = this.combat.useSkill(s, msg.sk, target);
        if (err) this.notice(s, err);
        return;
      }
      case 'auto': {
        const target = typeof msg.d === 'number' && Number.isInteger(msg.d) ? msg.d : null;
        const err = this.combat.setAuto(s, target);
        if (err) this.notice(s, err);
        return;
      }
      case 'dharma':
        return msg.form === undefined ? this.path.manifest(s) : this.path.choose(s, msg.form);
      case 'vow':
        return msg.id === null ? this.path.drop(s) : this.path.take(s, msg.id);
      case 'respawn':
        this.respawn(s);
        return;
      case 'npc_hold':
        return this.npcLife.hold(s, msg.npc);
      case 'talk':
        return this.quests.talk(s, msg.npc);
      case 'qaccept':
        return this.quests.accept(s, msg.q);
      case 'qturnin':
        if (s.tradeWith !== null) return this.notify(s, 'Đang giao dịch, không thể dùng túi đồ.', 'fail');
        return this.quests.turnIn(s, msg.q);
      case 'kin_talk':
        return this.kin.talk(s, msg.topic, msg.choice);
      case 'sketch':
        return this.sketch.tell(s, msg.beast);
      case 'kin_pick':
        return this.kin.pick(s, msg.npc);
      case 'qabandon':
        return this.quests.abandon(s, msg.q);
      case 'chat':
        return this.chat.handle(s, msg.ch, msg.text, msg.to);
      case 'party_invite':
        return this.party.invite(s, msg.name);
      case 'guild_create':
        return this.guilds.create(s, msg.npc, msg.name);
      case 'guild_invite':
        return this.guilds.invite(s, msg.name);
      case 'guild_answer':
        return this.guilds.answer(s, msg.from, msg.accept);
      case 'guild_leave':
        return this.guilds.leave(s);
      case 'guild_kick':
        return this.guilds.kick(s, msg.name);
      case 'guild_rank':
        return this.guilds.setRank(s, msg.name, msg.rank);
      case 'guild_lead':
        return this.guilds.transfer(s, msg.name);
      case 'guild_disband':
        return this.guilds.disband(s);
      case 'guild_notice':
        return this.guilds.setNotice(s, msg.text);
      case 'war_declare':
        return this.guilds.wars.declare(s, msg.guild);
      case 'war_answer':
        return this.guilds.wars.answer(s, msg.from, msg.accept);
      case 'war_surrender':
        return this.guilds.wars.surrender(s, msg.enemy);
      case 'party_answer':
        return this.party.answer(s, msg.from, msg.accept);
      case 'party_leave':
        return this.party.leave(s);
      case 'party_kick':
        return this.party.kick(s, msg.id);
      case 'party_lead':
        return this.party.promote(s, msg.id);
      case 'pk':
        return this.setPk(s, msg.on === true);
      case 'trade_req':
        return this.trade.request(s, msg.id);
      case 'trade_answer':
        return this.trade.answer(s, msg.from, msg.accept);
      case 'trade_offer':
        return this.trade.offer(s, msg.slots, msg.gold);
      case 'trade_lock':
        return this.trade.lock(s);
      case 'trade_confirm':
        return this.trade.confirm(s);
      case 'trade_cancel':
        return this.trade.cancel(s, `${s.name} đã hủy giao dịch.`);
    }
    // Đang giao dịch thì khóa mọi thao tác làm thay đổi túi đồ (tránh đổi đồ sau khi đã đặt lên bàn).
    if (s.tradeWith !== null && ['buy', 'sell', 'equip', 'unequip', 'use', 'move', 'destroy', 'enhance', 'craft', 'kin_gift', 'fate'].includes(msg.t as string)) {
      return this.notify(s, 'Đang giao dịch, không thể dùng túi đồ.', 'fail');
    }
    switch (msg.t) {
      case 'enhance':
        return this.forge.enhance(s, msg.npc, msg.src, msg.charm);
      case 'kin_gift':
        return this.kin.gift(s, msg.npc, msg.slot);
      case 'fate':
        return this.kin.choose(s, msg.choice);
      case 'craft':
        return this.forge.craft(s, msg.npc, msg.recipe, msg.n);
      case 'buy':
        return this.items.buy(s, msg.npc, msg.item, msg.n);
      case 'sell':
        return this.items.sell(s, msg.npc, msg.slot, msg.n);
      case 'equip':
        return this.items.equip(s, msg.slot);
      case 'unequip':
        return this.items.unequip(s, msg.eq);
      case 'use':
        return this.items.use(s, msg.slot);
      case 'move':
        return this.items.move(s, msg.from, msg.to);
      case 'destroy':
        return this.items.destroy(s, msg.slot);
      case 'ping':
        if (typeof msg.c === 'number') send(s.ws, { t: 'pong', c: msg.c, tick: this.tick, ms: Date.now() });
        return;
      case 'dev':
        if (typeof msg.cmd === 'string') this.handleDev(s, msg.cmd);
        return;
    }
  }

  private setPk(s: PlayerSession, on: boolean): void {
    if (s.faction !== 'trung_lap') return this.notify(s, 'Chỉ đệ tử phe Trung lập mới bật được chế độ PK.', 'fail');
    if (on === s.pk) return;
    if (!on && this.tick - s.lastCombatTick < secToTicks(PK_OFF_DELAY_SEC)) {
      return this.notify(s, `Vừa giao tranh, đợi ${PK_OFF_DELAY_SEC} giây sau trận mới tắt được PK.`, 'fail');
    }
    s.pk = on;
    if (!on) {
      // Tắt PK: người khác không còn được đánh người này nữa.
      for (const o of this.sessions.values()) if (o.auto === s.id) o.auto = null;
    }
    this.sys(s, on ? 'Đã bật chế độ PK: bạn đánh được mọi người ngoài vùng an toàn, và ai cũng đánh được bạn.' : 'Đã tắt chế độ PK.');
    this.log.info(`${s.name} ${on ? 'bật' : 'tắt'} PK`);
  }

  private respawn(s: PlayerSession): void {
    if (s.alive) return;
    if (this.tick < s.diedTick + RESPAWN_DELAY_TICKS) {
      this.notice(s, 'Chưa thể hồi sinh.');
      return;
    }
    s.alive = true;
    s.statuses = [];
    s.refreshStats(true);
    const local = this.cultivation.revive(s) || this.quests.journey.revive(s);
    if (!local) s.state = this.plazaSpawn();
    s.inputs.length = 0;
    s.lastCombatTick = -100000;
    send(s.ws, { t: 'sys', text: local ? 'Đã hồi sinh tại thử thách.' : 'Đã hồi sinh tại quảng trường.' });
  }

  /** Lệnh dành cho lúc phát triển, chỉ chạy khi server bật --dev. */
  private handleDev(s: PlayerSession, cmd: string): void {
    const reply = (text: string) => send(s.ws, { t: 'sys', text });
    if (!this.dev) return reply('Server không bật chế độ phát triển.');
    if (!s.admin) return reply('Lệnh dev chỉ dành cho tài khoản quản trị.');
    const [name, ...args] = cmd.trim().split(/\s+/);
    this.log.info(`Lệnh dev từ ${s.name}: ${cmd}`);
    switch (name) {
      case 'level': {
        const lv = Math.round(Number(args[0]));
        if (!Number.isFinite(lv) || lv < 1 || lv > MAX_LEVEL) return reply(`Cấp phải từ 1 đến ${MAX_LEVEL}.`);
        s.level = lv;
        this.daily.ensureForPlayer(s);
        this.achievements.check(s,'level',lv);
        this.skills.restore(s);
        send(s.ws, { t: 'skillbook', texts: this.skillTexts(s) });
        s.record.exp = 0;
        s.refreshStats(true);
        this.store.put(s.record);
        this.broadcast({ t: 'pinfo', player: s.info() });
        return reply(`Đã đặt cấp ${lv} (${realmForLevel(lv).name}).`);
      }
      case 'cult': {
        // Đặt nhanh trạng thái tu luyện để thử đột phá.
        const c = this.cultivation.data(s);
        if (args[0] === 'ready') {
          if (!isCapped(s.level)) return reply('Chỉ dùng ở cấp 15, 30, 45, 60. Gõ level <n> trước.');
          s.record.exp = Math.max(s.record.exp, expToNext(s.level));
          this.broadcast({ t: 'pinfo', player: s.info() });
        } else if (args[0] === 'mind' && Number(args[1]) >= 0) c.mind = Math.min(MIND.max, Number(args[1]));
        else if (args[0] === 'heal') c.hurtUntil = Math.min(c.hurtUntil, 1);
        else return reply('Cú pháp: cult <ready|mind <0..100>|heal>');
        this.persist(s);
        return reply(`Tâm cảnh ${c.mind}, tu vi ${s.record.exp}/${expToNext(s.level)}.`);
      }
      case 'path':
        return reply(this.path.dev(s, args));
      case 'kin':
        return reply(this.kin.dev(s, args));
      case 'npc': {
        // `npc mua` giả trời mưa cho NPC trong một phút; không đổi thời tiết của người chơi.
        if (args[0] === 'mua') {
          this.npcLife.pretendRain(Date.now() + 60_000);
          return reply('NPC trú mưa trong một phút.');
        }
        this.npcLife.skip();
        return reply('NPC tuần tra rời chốt ngay.');
      }
      case 'tp': {
        const x = Number(args[0]);
        const z = Number(args[1]);
        if (!Number.isFinite(x) || !Number.isFinite(z)) return reply('Cú pháp: tp <x> <z>');
        s.state = spawnState(this.hf, x, z);
        s.inputs.length = 0;
        return reply(`Đã dịch chuyển tới (${x}, ${z}).`);
      }
      case 'spawn': {
        const def = getMonster(args[0] ?? '');
        if (!def) return reply('Cú pháp: spawn <da_tru|thanh_lang|moc_linh|thach_khoi|hac_lang|hac_phong_vuong> [cấp]');
        const lv = Math.max(1, Math.min(MAX_LEVEL, Math.round(Number(args[1] ?? 1)) || 1));
        const fx = Math.sin(s.state.yaw) * 5;
        const fz = Math.cos(s.state.yaw) * 5;
        if (def.worldBoss) return reply(`Boss thế giới chỉ xuất hiện theo lịch. Mở ngoài lịch: boss ${def.id}`);
        const m = this.monsters.spawnAt(def.id, lv, s.state.x + fx, s.state.z + fz);
        return reply(`Đã sinh ${def.name} cấp ${lv} (id ${m!.id}).`);
      }
      case 'unlock':
        return reply(this.unlockForTesting(s));
      case 'journey': {
        const mode = args[0];
        if (mode !== 'done' && mode !== 'reset') return reply('Cú pháp: journey <done|reset>');
        this.quests.journey.devSet(s, mode);
        return reply(mode === 'done' ? 'Đã xong ngoại truyện: mở cả ba pháp bảo và lôi đài độ kiếp.' : 'Ngoại truyện bắt đầu lại từ đầu.');
      }
      case 'boss': {
        // Không ghi id thì chọn boss mạnh nhất không quá cấp người gọi.
        const def = args[0]
          ? BOSS_SCHEDULE.find((b) => b.id === args[0])
          : BOSS_SCHEDULE.filter((b) => b.level <= s.level).pop() ?? BOSS_SCHEDULE[0];
        if (!def) return reply(`Cú pháp: boss [${BOSS_SCHEDULE.map((b) => b.id).join('|')}]`);
        const now = Date.now();
        const opened = !this.bosses.active.has(def.id);
        if (opened) this.bosses.onBossSpawn(def, now);
        return reply(`${def.name} cấp ${def.level} ${opened ? 'đã mở ngoài lịch, ở lại 30 phút' : 'đang có mặt'}. Tới gần: tp ${def.spawn.x + 25} ${def.spawn.z}`);
      }
      case 'heal':
        if (!s.alive) return reply('Đang trọng thương, hãy hồi sinh.');
        s.hp = s.maxHp;
        s.mp = s.maxMp;
        return reply('Đã hồi đầy HP/MP.');
      case 'hp': {
        const v = Math.round(Number(args[0]));
        if (!s.alive || !Number.isFinite(v) || v < 1) return reply('Cú pháp: hp <số> (khi còn sống)');
        s.hp = Math.min(s.maxHp, v);
        return reply(`HP = ${s.hp}.`);
      }
      case 'exp': {
        const v = Math.round(Number(args[0]));
        if (!Number.isFinite(v) || v < 1) return reply('Cú pháp: exp <số>');
        this.grantExp(s, v);
        return;
      }
      case 'item': {
        const def = getItem(args[0] ?? '');
        const n = Math.max(1, Math.round(Number(args[1] ?? 1)) || 1);
        if (!def) return reply('Cú pháp: item <id vật phẩm> [số lượng]');
        const left = addItem(s.record.bag, def.id, n);
        this.persist(s);
        this.items.sendInv(s);
        return reply(`Đã thêm ${def.name} ×${n - left}${left ? ` (túi đầy, thiếu ${left})` : ''}.`);
      }
      case 'war_time': {
        // Đặt thời gian còn lại của mọi trận bang chiến (để thử kết thúc trận).
        const sec = Number(args[0]);
        if (!(sec >= 0)) return reply('Cú pháp: war_time <giây>');
        const n = this.guilds.wars.devSetRemaining(sec);
        return reply(`Đã đặt ${n} trận bang chiến còn ${sec} giây.`);
      }
      case 'luck': {
        // Ép kết quả cường hóa: luck 0 = luôn thành công, luck 1 = luôn thất bại, luck off = ngẫu nhiên.
        const v = args[0] === 'off' ? null : Number(args[0]);
        if (v !== null && !(v >= 0 && v <= 1)) return reply('Cú pháp: luck <0..1|off>');
        this.forge.forcedRoll = v;
        return reply(v === null ? 'Cường hóa: ngẫu nhiên.' : `Cường hóa: xúc xắc cố định = ${v}.`);
      }
      case 'enh': {
        const slot = args[0] as EquipSlot;
        const v = Math.round(Number(args[1]));
        if (!EQUIP_SLOTS.includes(slot) || !s.record.eq[slot] || !(v >= 0 && v <= MAX_ENHANCE)) {
          return reply('Cú pháp: enh <weapon|head|body|feet|ring> <0..10> (ô phải đang mặc đồ)');
        }
        if (v) s.record.enh[slot] = v;
        else delete s.record.enh[slot];
        s.refreshStats(false);
        this.persist(s);
        this.items.sendInv(s);
        if (slot === 'weapon') this.broadcastVis(s);
        return reply(`${slot} = +${v}.`);
      }
      case 'gold': {
        const v = Math.round(Number(args[0]));
        if (!Number.isFinite(v)) return reply('Cú pháp: gold <số>');
        s.record.gold = Math.max(0, v);
        this.persist(s);
        this.items.sendInv(s);
        return reply(`Vàng = ${s.record.gold}.`);
      }
      case 'quest': {
        const mode = args[1] === 'done' ? 'done' : args[1] === 'reset' ? 'reset' : null;
        if (!args[0] || !mode) return reply('Cú pháp: quest <id|all> <done|reset>');
        return reply(this.quests.devSet(s, args[0], mode));
      }
      default:
        return reply(
          `Không có lệnh "${name}". Lệnh: level <n>, tp <x> <z>, spawn <quái> [cấp], boss [id], unlock, journey <done|reset>, cult <ready|mind n|heal>, kin <bond|fate|later|gift|reset>, path <gauge|spirit n|vow|day|reset>, heal, hp <n>, exp <n>, item <id> [n], gold <n>, quest <id|all> <done|reset>, luck <0..1|off>, enh <ô> <cấp>`,
        );
    }
  }

  /**
   * Lệnh dev `unlock`: mở những gì phải cày mới có, để thử tính năng. Chỉ thêm, không lấy đi hay thay thế thứ đang có;
   * gọi lại không nhân đôi đồ.
   */
  private unlockForTesting(s: PlayerSession): string {
    if (s.level < MAX_LEVEL) this.handleDev(s, `level ${MAX_LEVEL}`);
    for (const m of MOUNTS) this.mounts.unlock(s, m.id);
    for (const def of SPIRIT_PETS) if (!s.record.pets?.some((p) => getPet(p.id) === def)) this.pets.unlock(s, def.id);
    for (const p of s.record.pets ?? []) if (p.level < s.level) Object.assign(p, { level: s.level, exp: 0 });
    s.record.activePet ??= s.record.pets?.[0]?.id ?? null;
    // Danh hiệu mở thẳng, không phát thưởng kèm theo.
    this.achievements.view(s).earned = ACHIEVEMENTS.map((a) => a.id);
    s.record.gold = Math.max(s.record.gold, 10_000_000);

    const gear = [weaponFor(s.sect.id, ITEM_TIERS), ...EQUIP_SLOTS.filter((x) => x !== 'weapon').map((x) => `${x}_${ITEM_TIERS}`)];
    const kit: [string, number][] = [
      ...gear.map((id): [string, number] => [id, 1]),
      ['pot_hp_3', 20], ['pot_mp_3', 20], ['tay_tuy_dan', 20], ['mat_luyen_thach', 50], ['mat_ho_phu', 20],
    ];
    const missing: string[] = [];
    for (const [id, n] of kit) {
      if (Object.values(s.record.eq).includes(id)) continue;
      const need = n - countItem(s.record.bag, id);
      if (need > 0 && addItem(s.record.bag, id, need) > 0) missing.push(getItem(id)!.name);
    }
    s.refreshStats(false);
    this.persist(s);
    this.items.sendInv(s);
    return 'Đã mở mọi thú cưỡi, linh thú, danh hiệu; thêm vàng và trang bị bậc cao nhất vào túi. Nhấn M để cưỡi thú.'
      + (missing.length ? ` Túi đầy, còn thiếu: ${missing.join(', ')}. Dọn túi rồi gọi lại.` : '');
  }

  private inCombat(s: PlayerSession): boolean {
    return this.tick - s.lastCombatTick < secToTicks(LEAVE_COMBAT_SEC);
  }

  /** Mất kết nối. Đang giao chiến thì nhân vật đứng lại (vẫn bị đánh) tới khi hết trận, để không trốn trận bằng cách tắt game. */
  private disconnected(s: PlayerSession): void {
    if (!this.sessions.has(s.id)) return;
    if (!s.alive || !this.inCombat(s)) return this.removeSession(s);
    s.auto = null;
    this.combat.interrupt(s);
    s.inputs.length = 0;
    this.trade.onDisconnect(s);
    this.lingering.set(s.id, this.tick + secToTicks(MAX_LINGER_SEC));
    this.log.info(`${s.name} mất kết nối giữa trận, giữ nhân vật lại tới khi hết giao chiến`, { id: s.id });
  }

  private updateLingering(): void {
    for (const [id, deadline] of [...this.lingering]) {
      const s = this.sessions.get(id);
      if (!s) this.lingering.delete(id);
      else if (!s.alive || !this.inCombat(s) || this.tick >= deadline) this.removeSession(s);
    }
  }

  /** Nhớ hồi chiêu và trạng thái giao chiến, để thoát ra vào lại không xóa được chúng. */
  private rememberCombat(s: PlayerSession): void {
    for (const [id, left] of this.leftCombat) {
      if ([...left.cooldowns.values()].every((t) => t <= this.tick) && this.tick - left.lastCombatTick >= secToTicks(LEAVE_COMBAT_SEC)) {
        this.leftCombat.delete(id);
      }
    }
    const cooldowns = new Map([...s.cooldowns].filter(([, t]) => t > this.tick));
    const fighting = s.alive && this.inCombat(s);
    if (cooldowns.size === 0 && !fighting) return;
    this.leftCombat.set(s.record.id, { cooldowns, lastCombatTick: fighting ? s.lastCombatTick : -100000, pk: s.pk });
  }

  private removeSession(s: PlayerSession): void {
    this.combat.deployables.removeAllOf(s.id);
    this.summons.removeAllOf(s.id);
    this.lingering.delete(s.id);
    this.npcLife.leave(s.id);
    if (!this.sessions.delete(s.id)) return;
    this.rememberCombat(s);
    this.quests.journey.disconnect(s);
    this.cultivation.disconnect(s);
    this.kin.disconnect(s);
    this.path.disconnect(s);
    // Quái quên người đã thoát, người khác ngừng đánh thường vào người này.
    for (const m of this.monsters.monsters.values()) m.threat.delete(s.id);
    for (const o of this.sessions.values()) if (o.auto === s.id) o.auto = null;
    this.trade.onDisconnect(s);
    this.party.onDisconnect(s);
    this.guilds.onLogout(s);
    this.saveSession(s);
    this.flushSafe();
    this.store.evict(s.record.id);
    this.broadcast({ t: 'pleave', id: s.id, name: s.name });
    this.log.info(`Rời game: ${s.name}`, { id: s.id });
  }

  private saveSession(s: PlayerSession): void {
    s.record.sectResAt = Date.now();
    // Đã trọng thương thì lưu như đã hồi sinh ở quảng trường: vào lại không được sống dậy tại chỗ chết.
    const saved = !s.alive ? this.plazaSpawn() : this.quests.journey.flyingLesson(s) ? spawnState(this.hf,0,-14) : s.state;
    s.record.x = saved.x;
    s.record.y = saved.y;
    s.record.z = saved.z;
    s.record.hp = s.alive ? Math.ceil(s.hp) : null;
    s.record.mp = s.alive ? Math.floor(s.mp) : null;
    this.store.put(s.record);
  }

  // ======================= Mô phỏng =======================

  /**
   * Chạy một phần của tick; lỗi ở phần này được ghi log và không chặn các phần còn lại.
   * Lỗi lặp lại mỗi tick chỉ ghi log vài giây một lần kèm số lần đã bỏ qua.
   */
  private part(name: string, run: () => void): void {
    try {
      run();
    } catch (e) {
      const seen = this.stepErrors.get(name);
      if (seen && this.tick - seen.loggedAt < secToTicks(STEP_ERROR_LOG_SEC)) {
        seen.skipped++;
        return;
      }
      this.log.error(`Lỗi trong tick ${this.tick}, phần "${name}"${seen?.skipped ? ` (lặp lại ${seen.skipped} lần)` : ''}`, e);
      this.stepErrors.set(name, { loggedAt: this.tick, skipped: 0 });
    }
  }

  /** Một bước mô phỏng của toàn thế giới: di chuyển → chiến đấu → AI quái → snapshot. */
  step(): void {
    this.tick++;
    const now = Date.now();
    for (const s of this.sessions.values()) {
      this.part('di chuyển', () => {
        this.mounts.update(s);
        this.stepPlayerMovement(s,now);
        this.quests.journey.update(s);
        this.cultivation.update(s);
        if (this.kin.due(s)) this.kin.update(s);
        this.sketch.update(s);
        this.path.update(s);
      });
    }
    this.part('boss', () => this.bosses.update(now));
    this.part('lịch', () => {
      if (this.scheduleEnabled) this.clock.tick(now);
      else if (now >= this.daily.resetAt) this.daily.onServerReset(now);
    });
    this.part('đồ rơi', () => this.loot.update(this.tick));
    this.part('triệu hồi hết hạn', () => this.summons.expire(this.tick));
    this.part('chiến đấu', () => this.combat.update(this.allUnits(), this.sessions.values()));
    this.part('triệu hồi', () => this.summons.update(this.tick, id => this.getUnit(id)));
    this.part('thực địa', () => this.field.update());
    this.part('hộ tống', () => this.escort.update());
    this.part('du ký trước trận', () => this.expeditions.beforeCombat());
    this.part('quái', () => this.monsters.update());
    this.part('tài nguyên phái', () => this.combat.resources.update(1 / SIM_HZ, this.sessions.values(), this.tick));
    this.part('vùng kỹ năng', () => this.combat.updateZones());
    for (const s of this.sessions.values()) this.part('linh thú', () => this.pets.update(s,now));
    if (this.tick % SIM_HZ === 0) {
      this.part('môi trường', () => this.environment.update(now));
      this.part('sinh hoạt NPC', () => this.npcLife.update(now));
      this.part('du ký', () => this.expeditions.update());
      this.part('giao dịch', () => this.trade.update());
      this.part('bang chiến', () => this.guilds.wars.update());
    }
    this.part('mất kết nối', () => this.updateLingering());
    if (this.tick % SNAPSHOT_EVERY_TICKS === 0) this.part('snapshot', () => this.sendSnapshots());
  }

  private *allUnits(): Iterable<Unit> {
    yield* this.sessions.values();
    yield* this.monsters.monsters.values();
    yield* this.summons.units.values();
  }

  private stepPlayerMovement(s: PlayerSession, now: number): void {
    const mods = moveModifiers(s.statuses, !s.alive);
    const params = {
      tick: this.tick, mountSpeed: mountSpeed(s.mount), runSpeed: s.sect.moveSpeed * mods.speedMul,
      canFly: canFly(s.level) || this.quests.journey.flyingLesson(s), rooted: mods.rooted, bound: hasStatus(s, 'bind'),
    };
    s.tokens = Math.min(INPUT_TOKENS_MAX, s.tokens + 1);
    let processed = 0;
    while (s.tokens > 0 && s.inputs.length > 0) {
      const inp = s.inputs.shift()!;
      s.state = stepMovement(s.state, inp, params, this.hf);
      this.mounts.update(s);
      params.mountSpeed = mountSpeed(s.mount);
      s.ackSeq = inp.seq;
      s.tokens--;
      processed++;
      s.lastInputAt = now;
    }
    const dashing = s.state.dodge && this.tick < s.state.dodge.start + DODGE_TICKS;
    if (processed === 0 && (now - s.lastInputAt > IDLE_STEP_AFTER_MS || dashing)) {
      // Client im lặng (mất focus, giật mạng): vẫn áp trọng lực, giữ nguyên trạng thái bay.
      s.state = stepMovement(
        s.state,
        { seq: s.ackSeq, shift: s.state.shiftHeld, mx: 0, mz: 0, camYaw: 0, jump: false, up: false, down: false, fly: s.state.flying },
        params,
        this.hf,
      );
      this.mounts.update(s);
    }
  }

  private sendSnapshots(): void {
    const events = this.combat.drainEvents();
    const tuples = new Map<number, PlayerTuple>();
    for (const s of this.sessions.values()) {
      const st = s.state;
      const flags =
        (st.flying ? FLAG_FLYING : 0) |
        (st.grounded ? FLAG_GROUNDED : 0) |
        (s.alive ? 0 : FLAG_DEAD) |
        (hasStatus(s, 'stealth') ? FLAG_STEALTH : 0) |
        (s.cast ? FLAG_CASTING : 0) |
        (s.pk ? FLAG_PK : 0) |
        (this.cultivation.meditating(s) ? FLAG_MEDITATE : 0) |
        (this.path.shown(s) << FORM_SHIFT);
      tuples.set(s.id, [s.id, r2(st.x), r2(st.y), r2(st.z), r2(st.yaw), flags, Math.ceil((s.hp / s.maxHp) * 100)]);
    }
    for (const s of this.sessions.values()) {
      const ps: PlayerTuple[] = [];
      const companions: Record<number,{mount?:string;pet?:string}> = {};
      const titles: Record<number,string> = {};
      const inAoi = new Set<number>();
      for (const o of this.sessions.values()) {
        if (o !== s && dist2(o.state, s.state) > AOI_RADIUS) continue;
        ps.push(tuples.get(o.id)!);
        if (o.mount || o.pet) companions[o.id] = {mount:o.mount ?? undefined,pet:o.pet?.id};
        if (o.record.achievements?.title) titles[o.id] = o.record.achievements.title;
        inAoi.add(o.id);
        // Player mới vào AOI (hoặc chính mình lúc mới vào game): gửi hình trang bị trước snapshot.
        if (!s.seenVis.has(o.id)) send(s.ws, { t: 'pvis', id: o.id, v: this.visOf(o) });
      }
      s.seenVis = inAoi;
      const encounters: Extract<ServerMessage, { t: 'snap' }>['encounters'] = {};
      const ms = [...this.monsters.near(s.state, AOI_RADIUS)].filter(m =>
        (!m.expedition || m.expedition.members.has(s.id)) && (!m.trialOwner || m.trialOwner === s.id)).map(m => {
        const info = m.encounter(s, this.tick);
        if (m.alive && info && (m.state === 'chase' || info.combo)) encounters[m.id] = info;
        return m.tuple();
      });
      const ev: CombatEvent[] = [];
      for (const e of events) {
        if (e.trialOwner !== undefined && e.trialOwner !== s.id) continue;
        if (e.audience && !e.audience.has(s.id)) continue;
        const removed = e.ev.k === 'vanish' || (e.ev.k === 'die' && isSummonId(e.ev.d));
        if (Math.hypot(e.x - s.state.x, e.z - s.state.z) <= (removed ? AOI_RADIUS : EVENT_RADIUS)) ev.push(e.ev);
      }
      // Vị trí của chính mình gửi đủ độ chính xác để client đối chiếu dự đoán không bị lệch.
      const members = this.party.members(s);
      const pt: PartyTuple[] | undefined = members.length
        ? members.map((m) => [m.id, Math.ceil((m.hp / m.maxHp) * 100), Math.floor((m.mp / m.maxMp) * 100), r2(m.state.x), r2(m.state.z), m.alive ? 0 : 1, m.level])
        : undefined;
      for (const summon of this.summons.near(s.state, AOI_RADIUS)) ms.push(summon.tuple(s));
      const dp = this.combat.deployables.snapshot(s.state, AOI_RADIUS, this.tick);
      send(s.ws, { t: 'snap', encounters, companions, titles, boss: this.bosses.snapshot(s), gd: this.loot.near(s), dp, tick: this.tick, ack: s.ackSeq, you: s.state, me: this.selfCombat(s), ps, ms, ev, pt });
    }
  }

  private selfCombat(s: PlayerSession): SelfCombat {
    const cds: Record<string, number> = {};
    for (const [k, t] of s.cooldowns) {
      if (t > this.tick) cds[k] = t;
      else s.cooldowns.delete(k);
    }
    return {
      journey: this.quests.journey.view(s),
      cult: this.cultivation.view(s),
      dh: this.path.gauge(s),
      mounts:s.record.mounts, mounting:s.mounting, remountAt:s.remountAt,
      pets:s.record.pets, activePet:s.pet?.id, petReadyAt:s.record.petReadyAt,
      daily:s.record.daily, dailyResetAt:this.daily.resetAt, achievements:s.record.achievements,
      skillPoints: s.record.skillPoints, skillLevels: s.record.skillLevels,
      dao: s.record.dao, skillResets: s.record.skillResets,
      resource: { name: s.sect.resource.name, value: s.record.sectRes ?? 0, max: s.sect.resource.max },
      hp: Math.max(0, Math.ceil(s.hp)),
      mp: Math.floor(s.mp),
      maxHp: s.maxHp,
      maxMp: s.maxMp,
      dead: !s.alive,
      respawnTick: s.diedTick + RESPAWN_DELAY_TICKS,
      cast: s.cast ? { sk: s.cast.skillId, start: s.cast.start, end: s.cast.end } : null,
      cds,
      gcd: s.gcdUntil,
      auto: s.auto,
      st: statusViews(s),
      combat: this.tick - s.lastCombatTick < secToTicks(6),
      pk: s.pk,
    };
  }

  broadcast(msg: ServerMessage, exceptId?: number): void {
    const data = JSON.stringify(msg);
    for (const s of this.sessions.values()) if (s.id !== exceptId && s.ws.readyState === s.ws.OPEN) s.ws.send(data);
  }

  saveAll(): void {
    for (const s of this.sessions.values()) this.saveSession(s);
    this.flushSafe();
  }

  /** Lưu toàn bộ rồi tách mọi phiên, để sự kiện đóng socket sau đó không ghi file nữa. */
  shutdown(): void {
    this.cultivation.shutdown();
    this.saveAll();
    this.sessions.clear();
  }

  private flushSafe(): void {
    try {
      this.store.flush();
    } catch (e) {
      this.log.error('Không lưu được dữ liệu nhân vật', e);
    }
  }
}

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

const r2 = (v: number) => Math.round(v * 100) / 100;
