import { MountPetUi } from './ui/mountPetUi';
import { mountSpeed } from '../../shared/data/mounts';
import { DailyUi } from './ui/dailyUi';
import { AchievementUi } from './ui/achievementUi';
import { TITLES } from '../../shared/data/achievements';
import { BossUi } from './ui/bossUi';
import { SkillWindow } from './ui/skillUi';
import { scaledSkill } from '../../shared/skillScaling';
import { skillText } from '../../shared/skillText';
import { SummonView } from './entities/summonView';
import type { PersonLook } from './entities/spectre';
import { DeployableView } from './fx/deployableView';
import * as THREE from 'three';
import { INTERP_DELAY_TICKS, SIM_DT, SIM_HZ } from '../../shared/constants';
import { moveModifiers, playersHostile } from '../../shared/combat';
import { getItem } from '../../shared/data/items';
import { MONSTERS, attacksOnSight } from '../../shared/data/monsters';
import { npcPlaces } from './npcPlaces';
import { alertAt, banterAt } from '../../shared/npcLife';
import { Residents } from './world/residents';
import { NpcBubble } from './ui/npcBubble';
import type { Guest } from './entities/motion/lookAt';
import { NPCS, NPC_INTERACT_RANGE, getNpc } from '../../shared/data/npcs';
import { FACTION_NAMES, getSect } from '../../shared/data/sects';
import { sectSkills, type SkillDef } from '../../shared/data/skills';
import { getSummon } from '../../shared/data/summons';
import { surfaceHeight, stepMovement, staminaAt, type MoveInput, type MoveParams, type MoveState } from '../../shared/movement';
import { FLIGHT_MIN_LEVEL, REALMS, canFly, realmForLevel } from '../../shared/progression';
import {
  FLAG_CASTING,
  FLAG_COMBAT,
  FLAG_DEAD,
  FLAG_FLYING,
  FLAG_GROUNDED,
  FLAG_PK,
  FLAG_MEDITATE,
  FORM_SHIFT,
  FLAG_STANCE,
  FLAG_FORAGE,
  FLAG_REST,
  FLAG_LEADER,
  FLAG_DECOY,
  FLAG_STEALTH,
  type CharacterInfo,
  type CombatEvent,
  type SelfCombat,
  type ServerMessage,
} from '../../shared/protocol';
import { lerp, lerpAngle } from '../../shared/rng';
import { getHeightfield, type Heightfield } from '../../shared/terrain';
import { AutoPilot } from './autoPilot';
import { JourneyUi } from './ui/journeyUi';
import { FateUi, KinWindow } from './ui/kinUi';
import { FORM_GLYPHS, PathWindow } from './ui/pathUi';
import { FORMS, getForm } from '../../shared/path';
import { ELEMENTS, type ElementId } from '../../shared/elements';
import { ElementFx } from './fx/elementFx';
import { CultivationWindow } from './ui/cultivationUi';
import { TribulationScene } from './entities/tribulationScene';
import { createDemonView } from './entities/demonView';
import { countItem } from '../../shared/inventory';
import { breakthroughAt, type TribView } from '../../shared/breakthrough';
import { TravelUi } from './ui/travel';
import { FieldUi } from './ui/fieldUi';
import { ALTAR, relics } from '../../shared/journey';
import { OrbitCamera, type Body } from './cameraController';
import { Avatar, MonsterView, type UnitView } from './entities/avatar';
import type { GearVis } from './entities/modelApi';
import { gearFallbackItems } from './entities/gear';
import { NpcView } from './entities/npcView';
import { LOD_INTERVAL, assignLod, assignMonsterLod } from './entities/lod';
import type { Lod } from './entities/lod';
import { buildQueue } from './entities/buildQueue';
import { holdModel } from './entities/modelLibrary';
import { SELF, type Hold } from './entities/modelQueue';
import { updateSceneWind } from './entities/windState';
import { setGlowQuality } from './entities/enhanceGlow';
import { impactDue, scheduleImpact, type ImpactTime } from './entities/attackTiming';
import { Rise } from './entities/motion/rise';
import { FxManager } from './fx/effects';
import { CALM_HIT_GAP, CALM_SKY, comfort } from './comfort';
import { DangerCue } from './ui/dangerCue';
import { audio } from './audio/audio';
import { SkillFxPlayer } from './fx/skillFxPlayer';
import { predictable } from './fx/skillFx/prediction';
import { Input } from './input';
import { createLogger } from './log';
import type { Connection } from './net';
import { CombatUi, type TargetInfo } from './ui/combatUi';
import type { DebugPanel } from './ui/debug';
import { estimateTextureMemory } from './ui/debugMetrics';
import { textureCache } from './entities/characterTextures';
import { FloatingText } from './ui/floatingText';
import { BagWindow, CharacterWindow, ShopWindow, initialUiState, type UiActions, type UiState } from './ui/inventoryUi';
import { MapWindow } from './ui/mapUi';
import { Nameplates, type Plate } from './entities/nameplates';
import { TAG_LIMITS, type Rect } from './entities/tagRules';
import { NpcDialog, QuestLogWindow, QuestTracker, npcMarker } from './ui/questUi';
import type { ChatChannel } from '../../shared/social';
import { ForgeWindow } from './ui/forgeUi';
import { GuildWindow } from './ui/guildUi';
import { canInvite } from '../../shared/guild';
import { CHAT_HELP, PartyFrame, RequestPrompts, TradeWindow, parseChat } from './ui/socialUi';
import { SettingsWindow, getOthersFx, isShakeOn } from './ui/settingsUi';
import { NO_DAMAGE, chargeLabel, reached, HitFeedback, planHitFeedback } from './fx/hitFeedback';
import { TelegraphRenderer } from './fx/telegraphRenderer';
import { GameWindow, hideTooltip } from './ui/window';
import type { Hud, MenuId } from './ui/hud';
import { Environment, type GfxQuality } from './world/environment';
import { WeatherRenderer } from './world/weather';
import { NearShadow, nearShadowSet } from './world/nearShadow';
import { GFX, GFX_ORDER, type GfxPreset } from './world/gfx';
import { PostFx, loadQuality, saveQuality } from './world/postfx';
import { gameHours, DEFAULT_DAY_MINUTES, DEFAULT_TZ } from '../../shared/gameClock';
import type { WeatherState } from '../../shared/gameClock';
import { skyState, stormSky } from './world/skyState';
import { WORLD_ZONE_ID, WORLD_ZONE_SEED, DEFAULT_WEATHER } from './entities/windState';
import { isSheltered, ROCK_COLLIDE_HEIGHT, decorativeRocks } from '../../shared/structures';
import { TRAILS } from '../../shared/world/trails';
import { isInWater } from '../../shared/movement';
import { WATERFALLS } from '../../shared/data/waterfalls';
import { waterfallGain } from './audio/spatial';

const log = createLogger('game');

type HitEvent = Extract<CombatEvent, { k: 'hit' }>;
type ChargeEvent = Extract<CombatEvent, { k: 'charge' }>;

type Welcome = Extract<ServerMessage, { t: 'welcome' }>;
type Snap = Extract<ServerMessage, { t: 'snap' }>;

interface Sample {
  tick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flags: number;
  hp: number;
}

/** Người chơi khác hoặc quái: hiển thị trễ và nội suy giữa các snapshot. */
interface Entity {
  view: Avatar | MonsterView;
  buffer: Sample[];
  lastPos: THREE.Vector3;
  speed: number;
  yaw: number;
  flags: number;
  /** Tick mẫu ngay trước một cú nhảy vị trí trên `SNAP_DIST`; hiển thị qua mốc này thì tư thế nhảy thẳng (4.2). */
  snapFrom: number | null;
  /** Người chơi: kéo hình lên kiếm từ từ khi cất cánh. */
  rise?: Rise;
}

const TAB_RANGE = 40;
/** Hai mẫu liên tiếp cách nhau hơn mức này coi là server dịch chuyển tức thời. */
const SNAP_DIST = 4;

/** Giữa quảng trường. */
const PLAZA = { x: 0, z: 0 };

/**
 * Vòng lặp game phía client.
 * - Nhân vật mình: dự đoán ngay bằng stepMovement, server xác nhận rồi đối chiếu.
 * - Người chơi khác và quái: hiển thị trễ ~130 ms, nội suy giữa hai snapshot.
 * - Chiến đấu: client chỉ gửi lệnh (dùng kỹ năng, bật đánh thường); mọi kết quả do server quyết định
 *   và gửi về dưới dạng sự kiện để vẽ hiệu ứng, số sát thương.
 */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private deployables = new DeployableView(this.scene);
  private camera: THREE.PerspectiveCamera;
  private orbit: OrbitCamera;
  private env: Environment;
  private post: PostFx;
  private nearShadow: NearShadow;
  private glLost = false;
  private preset: GfxPreset = 'high';
  /** Mức hai bậc suy từ `preset`, cho hạt, chi tiết nhân vật, đèn. */
  private quality: GfxQuality = 'high';
  /** Đếm ngược tới lần gán LOD kế tiếp (mỗi `LOD_INTERVAL` giây). */
  private lodTimer = 0;
  private readonly bubble: NpcBubble;
  private readonly residents: Residents;
  /** NPC đang được giữ chân, đã báo server. */
  private heldNpc: string | null = null;
  private input: Input;
  private hf: Heightfield;
  private fx: FxManager;
  private skillFx: SkillFxPlayer;
  private telegraphs: TelegraphRenderer;
  private floats: FloatingText;
  private combatUi: CombatUi;
  private raycaster = new THREE.Raycaster();
  private selectRing: THREE.Mesh;

  private selfId: number;
  private self: CharacterInfo;
  private selfAvatar: Avatar;
  private skills: SkillDef[];
  private mountUi: MountPetUi;
  private mountId?: string;
  private dailyUi: DailyUi;
  private achievementUi: AchievementUi;
  private bossUi: BossUi;
  private skillWin: SkillWindow;
  private skillTexts: Record<string, string>;
  private skillKey = '';
  private state: MoveState;
  private prevState: MoveState;
  private pending: MoveInput[] = [];
  private seq = 0;
  private wantFly = false;
  private selfYaw = 0;
  private faceYaw: number | null = null;
  private faceUntil = 0;
  private correction = new THREE.Vector3();
  private lastCorrection = 0;
  private me: SelfCombat | null = null;
  private dangerCue: DangerCue;
  private targetId: number | null = null;
  /** Bang của mình (để không coi người cùng bang là kẻ địch). */
  private guildIdSelf: number | null = null;
  /** Các cặp bang đang bang chiến (server gửi qua 'wars'). */
  private warPairs: [number, number][] = [];
  /** Id các thành viên tổ đội (kể cả mình), để không coi đồng đội là kẻ địch. */
  private partyIds = new Set<number>();

  // NPC, túi đồ, nhiệm vụ
  private ui: UiState;
  private npcs: NpcView[] = [];
  private bagWin: BagWindow;
  private charWin: CharacterWindow;
  private shopWin: ShopWindow;
  private forgeWin: ForgeWindow;
  private guildWin: GuildWindow;
  private dialog: NpcDialog;
  private questLog: QuestLogWindow;
  private tracker: QuestTracker;
  private mapWin: MapWindow;
  private readonly plates = new Nameplates();
  /** Ai vừa đánh trúng hoặc đang báo đòn vào mình: giữ tên họ trên màn hình tới lúc này (giây). */
  private readonly dangerUntil = new Map<number, number>();
  private autoPilot: AutoPilot;
  private journey: JourneyUi;
  private cultWin: CultivationWindow;
  private kinWin: KinWindow;
  private pathWin: PathWindow;
  private fate: FateUi;
  private elementFx: ElementFx;
  private trib: TribulationScene;
  private travel: TravelUi;
  private field: FieldUi;
  private interactHint: HTMLElement;

  // Xã hội
  private partyFrame: PartyFrame;
  private prompts: RequestPrompts;
  private tradeWin: TradeWindow;
  private lastWhisper: string | null = null;

  private entities = new Map<number, Entity>();
  private roster = new Map<number, CharacterInfo>();
  /** Hình trang bị (`pvis`) theo id người chơi; giữ cả khi Avatar chưa dựng để áp lúc dựng. */
  private gear = new Map<number, GearVis>();
  /** Id vật phẩm đã ghi cảnh báo thiếu hình (2.8), mỗi id một lần. */
  private gearWarned = new Set<string>();
  private serverTick: number;
  private serverTickAt = performance.now();

  private acc = 0;
  private lastFrame = performance.now();
  private time = 0;
  private ping = 0;
  private fps = 0;
  private frameMs = 0;
  private frameCount = 0;
  private fpsTimer = 0;
  private lodCounts: Record<Lod, number> = { full: 1, reduced: 0, proxy: 0, hidden: 0 };
  /** 'hit' chờ hiển thị tới khung trúng của đòn (`scheduleImpact`, tối đa 150 ms), mốc `performance.now()`. */
  private pendingImpacts: (ImpactTime & { ev: HitEvent | ChargeEvent; hit?: HitEvent['h'] })[] = [];
  /** Các sự kiện của gói tin đang xử lý. */
  private batch: readonly CombatEvent[] = [];
  /** Dừng hình, rung camera, đẩy thân trên khi trúng đòn (Yêu cầu 4.6 đến 4.10). */
  private hitFx = new HitFeedback();
  private lastBytes = { in: 0, out: 0, at: performance.now(), inRate: 0, outRate: 0 };
  private running = false;
  private pingTimer = 0;
  /** Gỡ handler mạng khi rời game (kết nối vẫn dùng tiếp ở sảnh). */
  private offs: (() => void)[] = [];
  private settingsWin: SettingsWindow;
  /** Gọi khi đã rời thế giới về sảnh (main.ts dọn game và hiện màn hình chọn nhân vật). */
  onLeave: ((chars: Extract<ServerMessage, { t: 'chars' }>) => void) | null = null;
  private weatherStates = new Map<string, WeatherState>();
  private weather: WeatherRenderer;
  /** Zone hiện tại dùng để chọn Weather State áp vào WeatherRenderer. */
  private currentZoneId = WORLD_ZONE_ID;
  private dayMinutes = DEFAULT_DAY_MINUTES;
  private tz = DEFAULT_TZ;
  /** Số liệu Trail_Network và đá trang trí cho Debug Panel. */
  private readonly trailsCount = TRAILS.length;
  private readonly rockCount: number;
  private readonly rockColliderCount: number;

  constructor(
    private conn: Connection,
    welcome: Welcome,
    private hud: Hud,
    private debug: DebugPanel,
    private uiRoot: HTMLElement,
  ) {
    this.hf = getHeightfield();
    const rocks = decorativeRocks(this.hf);
    this.rockCount = rocks.length;
    this.rockColliderCount = rocks.filter((r) => r.height > ROCK_COLLIDE_HEIGHT).length;
    const container = document.getElementById('game')!;
    // Khử răng cưa do PostFx lo (MSAA trên render target), canvas không cần antialias.
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    // Trình duyệt có thể thu hồi đồ họa 3D (máy ngủ, driver treo). Ngưng vẽ tới khi có lại, game vẫn giữ kết nối.
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      this.glLost = true;
      this.hud.message('Trình duyệt vừa ngắt đồ họa 3D, đang chờ khôi phục. Nếu hình không trở lại, hãy tải lại trang.', 'warn');
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.glLost = false;
      this.applyQuality(this.preset);
      this.hud.message('Đã khôi phục đồ họa 3D.', 'system');
    });

    this.renderer.toneMappingExposure = 1.05;
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 5000);
    this.orbit = new OrbitCamera(this.camera, this.hf);
    this.env = new Environment(this.scene, this.hf);
    this.post = new PostFx(this.renderer, this.scene, this.camera);
    this.nearShadow = new NearShadow(this.scene, this.renderer, this.env.sun);
    this.nearShadow.receive(this.env.terrain);
    npcPlaces.reset(() => this.conn.serverNow(), welcome.npcs);
    this.weather = new WeatherRenderer(this.scene, welcome.env.weather[0]);
    this.applyQuality(loadQuality());
    this.input = new Input(this.renderer.domElement);
    this.fx = new FxManager(this.scene);
    this.fx.setQuality(this.quality);
    this.skillFx = new SkillFxPlayer({
      localRank: id => this.me?.skillLevels?.[id] ?? 1,
      scene: this.scene,
      hf: this.hf,
      fx: this.fx,
      selfId: welcome.selfId,
      viewOf: (id) => this.viewOf(id),
      quality: () => this.quality,
      othersFx: () => getOthersFx(),
      partyHas: (id) => this.partyIds.has(id),
      hostile: (id) => {
        const v = this.viewOf(id);
        return !!v && id !== this.selfId && this.isHostile(v);
      },
      ear: () => ({ x: this.state.x, z: this.state.z, yaw: this.orbit.yaw }),
    });
    this.telegraphs = new TelegraphRenderer(
      this.scene,
      this.hf,
      () => this.conn.serverNow(),
      (id) => this.viewOf(id),
    );
    this.floats = new FloatingText(uiRoot);
    this.dangerCue = new DangerCue(uiRoot);

    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.85, depthWrite: false, fog: false }),
    );
    this.selectRing.visible = false;
    // Dấu mục tiêu vẽ sau hiệu ứng và báo đòn.
    this.selectRing.renderOrder = 8;
    this.scene.add(this.selectRing);

    this.selfId = welcome.selfId;
    this.self = welcome.character;
    this.state = welcome.state;
    this.prevState = welcome.state;
    this.serverTick = welcome.tick;
    this.selfAvatar = new Avatar(this.self);
    this.selfAvatar.model.near?.(SELF);
    this.selfAvatar.heightAt = (x, z) => surfaceHeight(this.hf, x, z, this.selfAvatar.root.position.y + 0.5);
    this.scene.add(this.selfAvatar.root);
    this.skillTexts = welcome.skillTexts ?? {};
    this.skills = sectSkills(this.self.sectId).map(sk => ({
      ...sk, description: welcome.skillTexts?.[sk.id] ?? sk.description,
    }));
    this.combatUi = new CombatUi(
      uiRoot,
      this.skills,
      (i) => this.useSlot(i),
      () => this.conn.send({ t: 'respawn' }),
    );
    this.combatUi.addPotionSlots((k) => this.usePotion(k));
    this.combatUi.addDharmaSlot(() => this.manifest());

    this.ui = initialUiState(this.selfAvatar.sect, this.self.level, this.self.exp);
    this.ui.root = this.self.root;
    const actions: UiActions = {
      send: (msg) => this.conn.send(msg),
      flash: (t) => this.combatUi.flashMessage(t),
      tradeToggle: (slot) => this.tradeWin.toggleSlot(slot),
      forgeSelect: (src) => this.forgeWin.select(src),
    };
    this.mountUi = new MountPetUi(uiRoot,m=>this.conn.send(m));
    this.dailyUi = new DailyUi(uiRoot);
    this.achievementUi = new AchievementUi(uiRoot,id => this.conn.send({t:'title',id}));
    this.bossUi = new BossUi(uiRoot, id => this.roster.get(id)?.name ?? '#' + id,
      id => this.conn.send({ t: 'pickup', id }));
    this.skillWin = new SkillWindow(uiRoot, this.ui, actions);
    this.bagWin = new BagWindow(uiRoot, this.ui, actions);
    this.charWin = new CharacterWindow(uiRoot, this.ui, actions, () => this.self.name);
    this.shopWin = new ShopWindow(uiRoot, this.ui, actions, () => {
      this.ui.shopNpc = null;
      this.bagWin.render();
    });
    this.bubble = new NpcBubble(uiRoot);
    this.residents = new Residents(this.scene, (x, z) => this.hf.heightAt(x, z));
    this.forgeWin = new ForgeWindow(uiRoot, this.ui, actions, () => this.refreshWindows());
    this.guildWin = new GuildWindow(uiRoot, this.ui, actions, () => this.self.name, (id) => this.setTarget(id));
    this.dialog = new NpcDialog(uiRoot, this.ui, actions, (id, kind) => {
      this.dialog.close();
      if (kind === 'guild') return this.guildWin.openCreate();
      this.bagWin.open();
      // Mở sau túi để nằm trên: Esc đóng cửa hàng / lò rèn trước
      if (kind === 'shop') this.shopWin.openFor(id);
      else this.forgeWin.openFor(id, kind === 'forge' ? 'enhance' : 'craft');
      this.bagWin.render();
    });
    this.questLog = new QuestLogWindow(uiRoot, this.ui, actions);
    const quests = document.createElement('aside');
    quests.className = 'quest-stack';
    uiRoot.appendChild(quests);
    this.travel = new TravelUi(this.scene,this.hf,uiRoot,action=>this.conn.send({t:'travel',action}));
    this.field = new FieldUi(this.scene, this.hf, uiRoot, (x, z, r, hit) => this.telegraphs.show({
      k: 'tg', s: 0, sk: 'mon_special', x, z, yaw: 0, sh: 'circle', r, at: this.conn.serverNow() + ((hit - this.nowTick) / SIM_HZ) * 1000,
    }));
    this.listen('field', (m) => {
      this.ui.field = m.view;
      this.field.draw(m.view);
    });
    this.input.onPress('KeyU',()=>this.travel.toggle());
    this.listen('travel',m=>this.travel.draw(m.view,this.state));
    this.journey = new JourneyUi(this.scene, this.hf, quests, action => {
      const j = this.me?.journey;
      if (!j) return;
      if (action === 'target') {
        if (j.enemy) this.setTarget(j.enemy);
        return;
      }
      this.autoPilot.stop();
      this.conn.send({ t:'journey', stage:j.stage, action });
    });
    this.cultWin = new CultivationWindow(uiRoot, quests, (action, pill) => {
      if (action === 'start') this.conn.send({ t: 'ascend', pill });
      else if (action === 'cancel') this.conn.send({ t: 'ascend_cancel' });
      else if (action === 'meditate') this.toggleMeditation();
      else if (action === 'guide') this.autoPilot.travelTo(ALTAR, 'Lôi đài');
      else if (this.me?.cult?.trib?.enemy) this.setTarget(this.me.cult.trib.enemy);
    }, (id) => this.conn.send({ t: 'root', id }));
    this.pathWin = new PathWindow(uiRoot, this.ui, {
      open: (id) => this.openMenu(id, false),
      vow: (id) => this.conn.send({ t: 'vow', id }),
      form: (form) => this.conn.send({ t: 'dharma', form }),
      exp: () => this.self.exp,
    });
    this.kinWin = new KinWindow(uiRoot, this.ui, (npc) => {
      const n = getNpc(npc)!;
      this.autoPilot.travelTo(() => npcPlaces.at(n.id), n.name);
    });
    this.fate = new FateUi(this.scene, this.hf, uiRoot, quests, this.ui, {
      choose: (choice) => {
        this.autoPilot.stop();
        this.conn.send({ t: 'fate', choice });
      },
      go: (at, label) => this.autoPilot.travelTo(at, label),
      target: (id) => this.setTarget(id),
    });
    this.elementFx = new ElementFx(this.scene);
    this.trib = new TribulationScene(this.scene, this.hf, {
      shake: (amp) => this.hitFx.apply({ stop: 0, shake: { amp, dur: 0.25 }, knock: null, roles: { attackerStop: false, victimStop: false, victimKnock: false } }, null, null, null, null),
      thunder: (vol, big) => audio.play(big ? 'thunderBig' : 'thunder', vol),
      shockwave: (x, z, r, color) => this.fx.shockwave(() => new THREE.Vector3(x, this.hf.heightAt(x, z) + 0.1, z), r, color),
    });
    this.tracker = new QuestTracker(quests, this.ui);
    this.mapWin = new MapWindow(uiRoot, this.ui, this.hf, () => ({
      x: this.state.x, z: this.state.z, yaw: this.selfAvatar.root.rotation.y,
      party: [...this.entities.values()].filter((e) => this.partyIds.has(e.view.id)).map((e) => ({ name: e.view.displayName, x: e.view.root.position.x, z: e.view.root.position.z })),
    }));
    this.partyFrame = new PartyFrame(uiRoot, () => this.selfId, actions, (id) => this.setTarget(id));
    this.prompts = new RequestPrompts(uiRoot);
    this.tradeWin = new TradeWindow(uiRoot, this.ui, actions);
    this.settingsWin = new SettingsWindow(uiRoot, {
      conn: () => this.conn,
      quality: () => this.preset,
      setQuality: (q) => {
        this.applyQuality(q);
        saveQuality(q);
      },
      leave: () => this.leave(),
    });
    this.autoPilot = new AutoPilot(
      {
        hf: this.hf,
        scene: this.scene,
        ui: this.ui,
        pos: () => ({ x: this.state.x, y: this.state.y, z: this.state.z, flying: this.state.flying }),
        level: () => this.self.level,
        sectId: () => this.self.sectId,
        me: () => this.me,
        nowTick: () => this.nowTick,
        monsters: () => {
          const out: { id: number; defId: string; x: number; z: number; level: number; boss: boolean }[] = [];
          for (const [id, e] of this.entities) {
            const v = e.view;
            if (v instanceof MonsterView && !(v instanceof SummonView) && !v.dead) out.push({ id, defId: v.def.id, x: v.root.position.x, z: v.root.position.z, level: v.level, boss: !!v.def.boss });
          }
          return out;
        },
        send: (msg) => this.conn.send(msg),
        setTarget: (id) => this.setTarget(id),
        hasPotion: (k) => this.potionCounts()[k] > 0,
        usePotion: (k) => this.usePotion(k),
        manualInput: () => this.manualMoveInput(),
        notify: (text) => this.hud.message(text, 'system'),
      },
      quests,
    );
    hud.onMenu = (id) => this.openMenu(id);
    hud.onChat = (text, ch) => this.onChatInput(text, ch);
    this.updatePkButton();
    this.interactHint = document.createElement('div');
    this.interactHint.className = 'interact-hint';
    uiRoot.appendChild(this.interactHint);
    for (const def of NPCS) {
      const v = new NpcView(def, this.hf.heightAt(def.x, def.z));
      this.npcs.push(v);
      v.onStrike = (power) => audio.play('anvil', 0.25 + 0.35 * power, { at: def, other: true });
      this.scene.add(v.root);
    }

    for (const p of welcome.roster) this.roster.set(p.id, p);
    this.roster.set(this.self.id, this.self);

    this.bindNetwork();
    // Tin welcome đã được sảnh nhận trước khi Game tồn tại: áp giờ, thời tiết của máy chủ ngay tại đây.
    this.onWelcome(welcome);
    this.bindKeys();
    window.addEventListener('resize', this.onResize);

    hud.setCharacter(this.self);
    hud.setOnline(this.roster.size);
    hud.message(
      welcome.isNew ? `Chào mừng ${this.self.name} gia nhập ${this.selfAvatar.sect.name}!` : `Chào mừng ${this.self.name} trở lại.`,
      'system',
    );
    if (welcome.isNew) hud.message('Quái gần nhất ở phía tây quảng trường, qua cổng sơn môn. Nhấn Tab để chọn quái, phím 1–6 để ra chiêu.', 'system');
    debug.setDev(welcome.dev, (cmd) => this.conn.send({ t: 'dev', cmd }));
    log.info('Vào game', { id: this.selfId, name: this.self.name, players: this.roster.size });
  }

  /** Ảnh chụp trạng thái để debug từ console và kiểm thử tự động. */
  debugState() {
    const ents = [...this.entities.entries()].map(([id, e]) => ({
      id,
      kind: e.view.kind,
      name: e.view.displayName,
      level: e.view.level,
      hp: e.view.hpPct,
      dead: e.view.dead,
      pos: e.view.root.position.toArray().map((v) => Math.round(v * 10) / 10),
    }));
    return {
      self: { ...this.self, state: this.state },
      me: this.me,
      target: this.targetId,
      remotes: ents.filter((e) => e.kind === 'player'),
      monsters: ents.filter((e) => e.kind === 'monster'),
      pending: this.pending.length,
      lastCorrection: this.lastCorrection,
      fx: this.fx.count,
      gold: this.ui.gold,
      bag: this.ui.bag.filter(Boolean),
      eq: this.ui.eq,
      enh: this.ui.enh,
      quests: this.ui.quests,
      party: this.partyFrame.view,
      guild: this.guildWin.guild,
      trade: this.ui.trade,
      windows: { trade: this.tradeWin.isOpen, bag: this.bagWin.isOpen, char: this.charWin.isOpen, shop: this.shopWin.isOpen, forge: this.forgeWin.isOpen ? this.forgeWin.npc : null, dialog: this.dialog.isOpen ? this.dialog.npc?.id : null, quests: this.questLog.isOpen },
    };
  }

  start(): void {
    this.running = true;
    this.lastFrame = performance.now();
    requestAnimationFrame(this.frame);
    this.conn.send({ t: 'ping', c: Date.now() });
    this.pingTimer = window.setInterval(() => this.conn.send({ t: 'ping', c: Date.now() }), 1000);
    audio.setMusic(true);
  }

  stop(): void {
    this.running = false;
    clearInterval(this.pingTimer);
    audio.setMusic(false);
  }

  /** Tick mà quái và người khác đang được vẽ, lùi sau server để nội suy. */
  private renderTickAt(now: number): number {
    return this.serverTick + ((now - this.serverTickAt) / 1000) * SIM_HZ - INTERP_DELAY_TICKS;
  }

  private get nowTick(): number {
    return this.serverTick + ((performance.now() - this.serverTickAt) / 1000) * SIM_HZ;
  }

  // ======================= Mạng =======================

  private bindNetwork(): void {
    this.listen('skillbook', m => { this.skillTexts = m.texts; this.skillKey = ''; });
    if (this.conn.schedule) this.bossUi.setSchedule(this.conn.schedule);
    this.listen('bossSchedule', m => this.bossUi.setSchedule(m));
    this.listen('snap', (m) => this.onSnap(m));
    this.listen('welcome', (m) => this.onWelcome(m));
    this.listen('npcs', (m) => (npcPlaces.view = m.v));
    this.listen('weather', (m) => this.onWeather(m));
    this.listen('pong', (m) => (this.ping = Date.now() - m.c));
    this.listen('pjoin', (m) => {
      this.roster.set(m.player.id, m.player);
      this.hud.setOnline(this.roster.size);
      this.hud.message(`${m.player.name} đã vào game.`, 'join');
    });
    this.listen('pvis', (m) => {
      this.gear.set(m.id, m.v);
      if (m.id === this.selfId) return this.selfAvatar.setGear(m.v);
      const v = this.entities.get(m.id)?.view;
      if (v instanceof Avatar) v.setGear(m.v);
    });
    this.listen('pleave', (m) => {
      this.roster.delete(m.id);
      this.gear.delete(m.id);
      this.removeEntity(m.id);
      this.hud.setOnline(this.roster.size);
      this.hud.message(`${m.name} đã rời game.`, 'leave');
    });
    this.listen('pinfo', (m) => {
      this.roster.set(m.player.id, m.player);
      if (m.player.id === this.selfId) {
        const leveled = m.player.level !== this.self.level;
        const couldFly = canFly(this.self.level);
        const newRoot = m.player.root && m.player.root !== this.self.root ? m.player.root : null;
        this.self = m.player;
        this.selfAvatar.setInfo(m.player);
        this.hud.setCharacter(m.player);
        this.ui.level = m.player.level;
        this.ui.exp = m.player.exp;
        this.ui.root = m.player.root;
        if (newRoot) {
          this.cultWin.close();
          this.cultWin.announceRoot(newRoot);
          this.fx.buff(() => this.selfAvatar.root.position, ELEMENTS[newRoot].color);
          for (let i = 0; i < 4; i++) this.elementFx.hit(newRoot, this.selfAvatar.root.position.clone().add(new THREE.Vector3(0, 0.5 + i * 0.4, 0)), 1.6);
          audio.play('levelup');
        }
        this.refreshWindows();
        if (leveled && !couldFly && canFly(m.player.level)) this.hud.message('Đã có thể ngự kiếm: nhấn F.', 'system');
        if (leveled) {
          const unlocked = this.skills.filter((s) => s.unlockLevel === m.player.level);
          for (const s of unlocked) this.hud.message(`Lĩnh ngộ kỹ năng mới: ${s.name}.`, 'system');
        }
      } else {
        const e = this.entities.get(m.player.id);
        if (e?.view instanceof Avatar) {
          e.view.setInfo(m.player);
          this.updateWarTags();
        }
      }
    });
    this.listen('achievement', m => this.hud.message('Đạt thành tựu và mở danh hiệu '+TITLES.get(m.id)+'!', 'system'));
    this.listen('sys', (m) => this.hud.message(m.text, 'system'));
    this.listen('inv', (m) => {
      this.ui.gold = m.gold;
      this.ui.bag = m.bag;
      this.ui.eq = m.eq;
      this.ui.enh = m.enh;
      // 2.8: món đang mặc không có hình trong Visual_Catalog (server đã gửi hình bậc gần nhất qua `pvis`).
      for (const id of gearFallbackItems(m.eq, this.self.sectId))
        if (!this.gearWarned.has(id)) {
          this.gearWarned.add(id);
          console.warn(`Equipment_Visual: vật phẩm "${id}" không có hình trong Visual_Catalog, dùng hình bậc gần nhất cùng ô`);
        }
      this.refreshWindows();
    });
    this.listen('forge', (m) => {
      // Lên mốc Enhance_Glow (3.8): cửa sổ lò rèn phát hiệu ứng và âm thanh; vũ khí đang mặc lóe trên model.
      const up = this.forgeWin.showResult(m.ok, m.text, m.item, m.from, m.to);
      if (up && this.ui.eq.weapon === m.item) this.selfAvatar.model.glowUp();
    });
    this.listen('guild', (m) => {
      this.ui.guild = m.g?.name ?? null;
      this.guildIdSelf = m.g?.id ?? null;
      this.guildWin.setGuild(m.g);
      this.updateWarTags();
    });
    this.listen('wars', (m) => {
      this.warPairs = m.pairs;
      this.updateWarTags();
    });
    this.listen('war_request', (m) => {
      audio.play('open');
      this.prompts.show(`Bang «${m.guild}» (${m.by}) tuyên chiến với bang bạn. Nhận lời?`, (accept) =>
        this.conn.send({ t: 'war_answer', from: m.fromGuild, accept }),
      );
    });
    this.listen('guild_invite', (m) =>
      this.prompts.show(`${m.from} mời bạn vào bang «${m.guild}».`, (accept) => this.conn.send({ t: 'guild_answer', from: m.fromId, accept })),
    );
    this.listen('chat', (m) => {
      if (m.ch === 'whisper' && !m.to) this.lastWhisper = m.from;
      this.hud.chat(m.ch, m.from, m.text, m.to, (name) => this.hud.focusChat(`/m ${name} `));
    });
    this.listen('party', (m) => {
      this.partyIds = new Set(m.p?.members.map((x) => x.id) ?? []);
      this.partyFrame.setParty(m.p);
    });
    this.listen('party_invite', (m) =>
      this.prompts.show(`${m.from} mời bạn vào tổ đội.`, (accept) => this.conn.send({ t: 'party_answer', from: m.fromId, accept })),
    );
    this.listen('trade_req', (m) =>
      this.prompts.show(`${m.from} muốn giao dịch với bạn.`, (accept) => this.conn.send({ t: 'trade_answer', from: m.fromId, accept })),
    );
    this.listen('trade', (m) => {
      const opening = !this.ui.trade && m.v;
      this.ui.trade = m.v;
      if (opening) {
        this.shopWin.close();
        this.forgeWin.close();
        this.bagWin.open();
        this.tradeWin.open();
      }
      if (!m.v) {
        this.tradeWin.close();
        if (m.reason) this.hud.message(m.reason, m.reason.includes('thành công') ? 'loot' : 'warn');
      }
      this.tradeWin.render();
      this.bagWin.render();
    });
    this.listen('kin', (m) => {
      const chase = m.view.fate?.enemies?.[0];
      if (chase && !this.ui.kin?.fate?.enemies) this.setTarget(chase);
      this.ui.kin = m.view;
      this.refreshWindows();
    });
    this.listen('sketch', (m) => {
      this.ui.sketch = m.view;
      this.refreshWindows();
    });
    this.listen('path', (m) => {
      this.ui.path = m.view;
      this.pathWin.render();
    });
    this.listen('kin_say', (m) => this.dialog.onSay(m.npc, m.text));
    this.listen('fate_end', (m) => this.fate.ended(m));
    this.listen('quests', (m) => {
      this.ui.quests = m.log;
      this.refreshWindows();
      this.dialog.onQuestsChanged();
    });
    this.listen('notice', (m) => {
      if (m.kind === 'fail') {
        this.combatUi.flashMessage(m.text);
        this.skillFx.rejectPrediction();
      }
      else if (m.kind === 'loot') {
        this.hud.message(m.text, 'loot');
        audio.play('loot');
      }
      else if (m.kind === 'quest') {
        this.hud.message(m.text, 'quest');
        this.combatUi.questToast(m.text);
        audio.play('quest');
      }
      else if (m.kind === 'exp') {
        this.hud.message(m.text, 'exp');
        const n = /\d+/.exec(m.text)?.[0];
        if (n) this.floats.show(() => this.headPos(this.selfId), `+${n} kinh nghiệm`, 'exp');
      } else {
        this.combatUi.levelBanner(m.text);
        audio.play('levelup');
        this.hud.message(m.text, 'system');
        this.fx.buff(() => this.selfAvatar.root.position, 0xffd86b);
      }
    });
    this.offs.push(
      this.conn.onClose((reason) => {
        this.stop();
        this.hud.disconnected(reason);
      }),
    );
  }

  private listen<T extends ServerMessage['t']>(type: T, fn: (m: Extract<ServerMessage, { t: T }>) => void): void {
    this.offs.push(this.conn.on(type, fn));
  }

  /** Xin server cho rời thế giới về sảnh. Trả lý do bị từ chối, hoặc null nếu đã rời. */
  async leave(): Promise<string | null> {
    try {
      const reply = this.conn.waitFor(['chars', 'leave_denied'], 8000);
      this.conn.send({ t: 'leave' });
      const m = await reply;
      if (m.t === 'leave_denied') return m.message;
      log.info('Rời thế giới về chọn nhân vật');
      this.dispose();
      this.onLeave?.(m);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  /** Dọn sạch game: vòng lặp, listener, handler mạng, WebGL. DOM giao diện do main.ts gỡ. */
  dispose(): void {
    this.stop();
    this.autoPilot.dispose();
    this.travel.dispose();
    this.field.dispose();
    this.journey.dispose();
    this.cultWin.dispose();
    this.fate.dispose();
    this.trib.dispose();
    this.elementFx.dispose();
    for (const off of this.offs) off();
    this.offs = [];
    this.input.dispose();
    this.pendingImpacts = [];
    this.hitFx.reset();
    this.skillFx.dispose();
    this.telegraphs.dispose();
    this.dangerCue.dispose();
    this.deployables.dispose();
    for (const npc of this.npcs) npc.dispose();
    this.residents.dispose();
    this.bubble.dispose();
    for (const h of this.owned.values()) h.drop();
    this.nearShadow.dispose();
    window.removeEventListener('resize', this.onResize);
    hideTooltip();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    // Trả lại chỗ trong hàng tải model.
    for (const e of this.entities.values()) e.view.dispose();
    this.entities.clear();
    this.selfAvatar.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private params(): MoveParams {
    const mods = moveModifiers(this.me?.st ?? [], this.me?.dead ?? false);
    return {
      mountSpeed: mountSpeed(this.mountId),
      runSpeed: (getSect(this.self.sectId)?.moveSpeed ?? 6) * mods.speedMul,
      tick: Math.floor(this.nowTick),
      canFly: canFly(this.self.level) || this.me?.journey?.trial === 'flight',
      rooted: mods.rooted,
      bound: this.me?.st.some(s => s.type === 'bind'),
    };
  }

  private onSnap(m: Snap): void {
    this.serverTick = m.tick;
    this.serverTickAt = performance.now();
    const before = this.me?.journey;
    const journey = m.me.journey;
    const tribBefore = this.me?.cult?.trib;
    if (before?.trial === 'flight' && journey?.trial !== 'flight') this.wantFly = false;
    this.me = m.me;
    this.ui.me = m.me;
    this.onTribulation(tribBefore, m.me.cult?.trib);
    if (before?.stage !== journey?.stage || before?.trial !== journey?.trial || before?.seal !== journey?.seal ||
        before?.paused !== journey?.paused) this.questLog.render();
    const riding = m.companions?.[this.selfId];
    this.mountId = riding?.mount;
    this.selfAvatar.companions(riding?.mount,riding?.pet,(m.me.remountAt ?? 0)>m.tick);
    this.mountUi.update(m.me,this.mountId,m.tick,this.conn.serverNow());
    this.dailyUi.update(m.me,this.self.level,this.conn.serverNow());
    this.achievementUi.update(m.me.achievements);
    this.selfAvatar.setTitle(TITLES.get(m.titles?.[this.selfId] ?? ''));
    this.bossUi.update(m.boss, m.gd, m.you);
    const skillKey = JSON.stringify([m.me.dao, m.me.skillLevels, m.me.skillResets, journey?.relic]);
    if (this.skillKey !== skillKey) {
      this.skillKey = skillKey;
      this.skills = sectSkills(this.self.sectId, m.me.dao).map(sk => {
        const lv = m.me.skillLevels?.[sk.id] ?? 1;
        const extra = sk.slot === 1 && journey?.relic ? ' · ' + relics[journey.relic][1] : '';
        return { ...scaledSkill(sk, lv), description: (this.skillTexts[sk.id] ?? skillText(sk, lv)) + extra };
      });
      this.combatUi.setSkills(this.skills);
      this.skillWin.render();
    }
    audio.setCombat(m.me.combat);
    if (m.me.pk !== this.selfAvatar.pk) {
      this.selfAvatar.setPk(m.me.pk);
      this.updatePkButton();
    }
    this.partyFrame.setTuples(m.pt);
    this.hud.setResource(m.me.resource);
    this.deployables.sync(m.dp ?? [], this.hf);
    this.hud.setVitals(m.me.hp, m.me.mp, m.me.maxHp, m.me.maxMp);
    this.hud.setStamina(staminaAt(m.you, m.tick), m.you.flying);
    const encounters = m.encounters ?? {};
    const focus = Object.values(encounters).find(e => e.covered !== undefined)
      ?? encounters[this.targetId ?? -1];
    const hints: string[] = [];
    if (focus) {
      const seconds = (tick: number) => Math.max(0, (tick - m.tick) / SIM_HZ).toFixed(1) + 's';
      if (focus.phase) hints.push(focus.label ?? ['', 'Gọi bầy', 'Cuồng hóa', 'Tử chiến'][focus.phase]);
      if (focus.action) hints.push(focus.action + (focus.until ? ' ' + seconds(focus.until) : ''));
      if (focus.covered !== undefined) hints.push(focus.covered ? 'Đã được đá che' : 'Phá thế hoặc núp sau đá phía đông / tây bãi');
      if (focus.action === 'Săn Mồi') hints.push('Né ngang, dụ vào đá hoặc đánh dồn');
      if (focus.open) hints.push((focus.mine ? 'Bạn đã mở sơ hở ' : 'Sơ hở! Đánh ngay ') + seconds(focus.open));
      if (focus.guard >= 0) hints.push(focus.resistant ? 'Kháng phá thế ' + seconds(focus.resistant) : 'Phá thế ' + focus.guard + '%');
      if (focus.combo) hints.push(focus.combo === 1 ? 'Kiếm Ấn → Lưu Vân Trảm' : 'Kiếm Ấn → Kiếm Khí Hoàn');
    }
    this.hud.encounter(hints.join(' · '), focus?.guard ?? -1);
    this.selfAvatar.dead = m.me.dead;
    this.selfAvatar.setHp((m.me.hp / m.me.maxHp) * 100);

    // Đối chiếu dự đoán: lấy trạng thái server, chạy lại các input server chưa xử lý.
    this.pending = this.pending.filter((p) => p.seq > m.ack);
    let s = m.you;
    const params = this.params();
    let replayTick = m.tick;
    for (const p of this.pending) s = stepMovement(s, p, { ...params, tick: ++replayTick }, this.hf);
    const dx = this.state.x - s.x;
    const dy = this.state.y - s.y;
    const dz = this.state.z - s.z;
    const err = Math.hypot(dx, dy, dz);
    if (err > 1e-4) {
      this.lastCorrection = err;
      if (err < 4) this.correction.add(new THREE.Vector3(dx, dy, dz)); // kéo về từ từ
      else {
        // lệch xa (dịch chuyển, lướt): nhảy thẳng tới, tư thế cũng nhảy thẳng (4.2)
        this.correction.set(0, 0, 0);
        this.selfAvatar.snapPose();
      }
      this.prevState = { ...this.prevState, x: this.prevState.x - dx, y: this.prevState.y - dy, z: this.prevState.z - dz };
      log.debug('Đối chiếu lệch', err.toFixed(3), 'm');
    }
    this.state = s;

    // Vừa dịch chuyển tới thì người đứng gần phải vào hàng tải cùng lúc với quái ở xa.
    this.nearNpcs();
    // Người chơi khác và quái trong tầm nhìn. Ai không còn trong snapshot thì gỡ khỏi cảnh.
    const seen = new Set<number>();
    for (const [id, x, y, z, yaw, flags, hp] of m.ps) {
      if (id === this.selfId) continue;
      const info = this.roster.get(id);
      if (!info) continue; // chưa nhận pjoin, đợi snapshot sau
      seen.add(id);
      this.pushSample(
        id,
        () => {
          const a = new Avatar(info);
          a.heightAt = (x, z) => surfaceHeight(this.hf, x, z, a.root.position.y + 0.5);
          const gv = this.gear.get(id);
          if (gv) a.setGear(gv);
          const g = info.guildId;
          if (g != null && this.warEnemies().includes(g)) a.setWarEnemy(true);
          return a;
        },
        { tick: m.tick, x, y, z, yaw, flags, hp },
      );
      const avatar = this.entities.get(id)?.view;
      const riding = m.companions?.[id];
      if (avatar instanceof Avatar) avatar.companions(riding?.mount,riding?.pet);
      if (avatar instanceof Avatar) avatar.setTitle(TITLES.get(m.titles?.[id] ?? ''));
    }
    for (const [id, x, y, z, yaw, flags, hp, typeIdx, level, summon] of m.ms) {
      const def = MONSTERS[typeIdx];
      if (!def) continue;
      seen.add(id);
      const trial = id === journey?.enemy ? journey?.trial : undefined;
      const appearance = trial === 'chief' ? { ...def, name:'Nanh Chúa', scale:1.55, color:0xa74a27 } : def;
      const demon = id === m.me.cult?.trib?.enemy;
      this.pushSample(id, () => summon ? new SummonView(id, level, summon, this.personOf(summon.ownerId)) :
        demon ? createDemonView(id, def, level, this.self.name, this.selfAvatar.sect, this.selfAvatar.appearance, this.selfAvatar.gear) : new MonsterView(id, appearance, level),
        { tick: m.tick, x, y, z, yaw, flags, hp });
      const e = this.entities.get(id);
      if (summon && e?.view instanceof SummonView) {
        e.view.info = summon;
        const owner = this.personOf(summon.ownerId);
        if (e.view.outdated(owner)) {
          const next = new SummonView(id, level, summon, owner);
          next.root.position.copy(e.view.root.position);
          next.root.rotation.y = e.yaw;
          next.setHp(hp);
          this.scene.remove(e.view.root);
          e.view.dispose();
          this.scene.add(next.root);
          e.view = next;
        }
      }
    }
    for (const id of [...this.entities.keys()]) if (!seen.has(id)) this.removeEntity(id);

    this.batch = m.ev;
    for (const ev of m.ev) this.onEvent(ev);
    this.batch = [];
  }

  /** Hình dáng, trang bị của một người đang hiện, để vẽ phân thân. */
  private personOf(id: number): PersonLook | undefined {
    const v = id === this.selfId ? this.selfAvatar : this.entities.get(id)?.view;
    return v instanceof Avatar ? { sect: v.sect, appearance: v.appearance, gear: v.gear } : undefined;
  }

  /** Khi vào thế giới: giữ múi giờ/độ dài ngày và bản sao Weather State Zone hiện tại. */
  private onWelcome(m: Welcome): void {
    this.currentZoneId = (m.currentZoneId ?? WORLD_ZONE_ID) as string;
    this.dayMinutes = m.env.dayMinutes;
    this.tz = m.env.tz;
    for (const w of m.env.weather) this.weatherStates.set(w.zoneId, w);
    this.weather.setTarget(this.weatherStates.get(this.currentZoneId) ?? DEFAULT_WEATHER);
    this.env.update(this.time, this.camera.position, this.selfAvatar.root.position, skyState(gameHours(m.env.serverMs, this.dayMinutes, this.tz), this.weather.state));
    updateSceneWind(m.env.serverMs, this.weather.state, WORLD_ZONE_SEED);
  }

  /** Thời tiết đổi ở Zone hiện tại thì chuyển mục tiêu WeatherRenderer. */
  private onWeather(m: ServerMessage): void {
    const ev = m as Extract<ServerMessage, { t: 'weather' }>;
    this.weatherStates.set(ev.w.zoneId, ev.w);
    if (ev.w.zoneId === this.currentZoneId) this.weather.setTarget(ev.w);
  }

  private pushSample(id: number, create: () => Avatar | MonsterView, s: Sample): void {
    let e = this.entities.get(id);
    if (!e) {
      const view = create();
      view.root.position.set(s.x, s.y, s.z);
      // Xếp hàng tải theo khoảng cách ngay từ đầu, không đợi lượt tính mức chi tiết.
      view.model.near?.(Math.hypot(s.x - this.state.x, s.z - this.state.z));
      view.setHp(s.hp);
      view.dead = (s.flags & FLAG_DEAD) !== 0;
      this.scene.add(view.root);
      e = { view, buffer: [], lastPos: new THREE.Vector3(s.x, s.y, s.z), speed: 0, yaw: s.yaw, flags: s.flags, snapFrom: null };
      this.entities.set(id, e);
    }
    const last = e.buffer[e.buffer.length - 1];
    if (last && Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z) > SNAP_DIST) e.snapFrom = last.tick;
    e.buffer.push(s);
    if (e.buffer.length > 40) e.buffer.shift();
  }

  private removeEntity(id: number): void {
    const e = this.entities.get(id);
    if (!e) return;
    this.scene.remove(e.view.root);
    e.view.dispose();
    this.entities.delete(id);
    this.telegraphs.end(id);
    this.skillFx.onDown(id, true);
    if (this.targetId === id) this.setTarget(null);
  }

  private viewOf(id: number): UnitView | undefined {
    return id === this.selfId ? this.selfAvatar : this.entities.get(id)?.view;
  }

  private headPos(id: number): THREE.Vector3 {
    const v = this.viewOf(id);
    if (!v) return new THREE.Vector3();
    return v.root.position.clone().add(new THREE.Vector3(0, v.height + 0.3, 0));
  }

  private readonly lastFlash = new WeakMap<UnitView, number>();

  /** Hiệu ứng trúng (chớp đỏ, âm trúng, Hit_Feedback) và số sát thương của một sự kiện 'hit'. */
  private showHit(ev: HitEvent): void {
    if (ev.d === this.selfId && ev.s !== this.selfId) this.dangerUntil.set(ev.s, this.time + 4);
    const dv = this.viewOf(ev.d);
    if (dv && ev.h === 'dmg' && !ev.p) {
      // Bớt chớp: đòn dồn dập không làm thân chớp đỏ liên hồi.
      const last = this.lastFlash.get(dv) ?? -Infinity;
      if (!comfort.reduceFlash || this.time - last >= CALM_HIT_GAP) {
        this.lastFlash.set(dv, this.time);
        dv.flashHit();
      }
    }
    if (dv && ev.h === 'dmg' && !ev.p) audio.play(ev.c ? 'crit' : 'hit', 1, { at: dv.root.position, other: ev.s !== this.selfId && ev.d !== this.selfId });
    const none = ev.h === 'miss' || ev.h === 'absorb' || ev.h === 'immune' ? NO_DAMAGE[ev.h] : null;
    if (none && dv && !ev.p && (ev.s === this.selfId || ev.d === this.selfId)) audio.play(none.sfx, 1, { at: dv.root.position });
    // Hit_Feedback (4.6, 4.7, 4.10): dừng hình, rung camera, đẩy thân trên tại khung trúng.
    const sv = this.viewOf(ev.s);
    const maxHp = this.me?.maxHp ?? 1;
    const plan = planHitFeedback(ev, this.selfId, maxHp, isShakeOn());
    const from = sv ? { x: sv.root.position.x, z: sv.root.position.z } : null;
    const to = dv ? { x: dv.root.position.x, z: dv.root.position.z } : null;
    this.hitFx.apply(plan, sv ?? null, dv ?? null, from, to, { self: this.selfId, src: ev.s, dst: ev.d });
    // Mục tiêu đã ra khỏi tầm nhìn thì không còn chỗ để vẽ cú trúng.
    if (dv) this.skillFx.onHit(ev);
    if (ev.h === 'dmg' && ev.el && dv && dv.root.position.distanceToSquared(this.camera.position) < 1600) {
      this.elementFx.hit(ev.el, dv.root.position.clone().add(new THREE.Vector3(0, dv.height * 0.6, 0)), (ev.p ? 0.4 : ev.x === 1 ? 1.7 : ev.x === -1 ? 0.6 : 1) * (this.quality === 'low' ? 0.5 : 1));
    }
    const mine = ev.s === this.selfId || ev.d === this.selfId;
    if (!mine || !dv) return;
    // Người trúng đòn có thể biến mất trước khi chữ bay hết: giữ chỗ cuối cùng.
    const head = this.headPos(ev.d);
    const at = () => (this.viewOf(ev.d) ? head.copy(this.headPos(ev.d)) : head).clone();
    if (ev.h === 'dmg') this.floats.show(at, ev.d === this.selfId ? `-${ev.a}` : `${ev.a}`, ev.d === this.selfId ? 'taken' : 'dealt', !!ev.c, {
      // Số mình gây ra mang màu hệ; số mình nhận giữ màu đỏ để không lẫn.
      ...(ev.el && ev.d !== this.selfId ? { color: ELEMENTS[ev.el].css } : {}),
      ...(ev.x && !ev.p ? (ev.d === this.selfId ? { note: ev.x > 0 ? 'Bị khắc' : '' } : { note: ev.x > 0 ? 'Khắc chế' : 'Bị kháng', weak: ev.x < 0 }) : {}),
    });
    else if (ev.h === 'heal') this.floats.show(at, `+${ev.a}`, 'heal', !!ev.c);
    else this.floats.show(at, NO_DAMAGE[ev.h].text, ev.h);
  }

  /** Kết quả cú lao: trúng, hụt, né hoàn hảo hay tự choáng. */
  private showCharge(ev: ChargeEvent, hit?: HitEvent['h']): void {
    if (ev.result === 'stun') this.telegraphs.end(ev.s);
    if (ev.result === 'perfect' ? ev.d === this.selfId : ev.d === null && this.telegraphs.escaped(ev.s, this.state)) this.showDodge();
    if (ev.d !== this.selfId && (ev.d !== null || (this.me?.auto !== ev.s && this.targetId !== ev.s))) return;
    const v = this.viewOf(ev.s);
    const label = chargeLabel(ev.result, v instanceof MonsterView && v.def.id === 'da_tru' ? 'Húc' : 'Vồ', hit);
    this.hud.chargeHint(label);
    this.hud.message(label, 'combat');
  }

  /** Mình vừa thoát một đòn đã báo trước. */
  private showDodge(): void {
    if (this.me?.dead) return;
    audio.play('whiff');
    this.floats.show(() => this.headPos(this.selfId), 'Né được', 'dodge');
  }

  /** Hiện các 'hit' đã tới hạn hẹn (`scheduleImpact`). */
  private flushImpacts(now: number): void {
    if (this.pendingImpacts.length === 0) return;
    const renderTick = this.renderTickAt(now);
    const due = this.pendingImpacts.filter((p) => impactDue(p, now, renderTick));
    if (due.length === 0) return;
    this.pendingImpacts = this.pendingImpacts.filter((p) => !impactDue(p, now, renderTick));
    for (const p of due) p.ev.k === 'hit' ? this.showHit(p.ev) : this.showCharge(p.ev, p.hit);
  }

  /** Vẽ hiệu ứng, số sát thương, thông báo theo sự kiện chiến đấu từ server. */
  private onEvent(ev: CombatEvent): void {
    switch (ev.k) {
      case 'bolt': {
        const mine = ev.s === this.selfId;
        const level = mine ? this.self.level : this.roster.get(ev.s)?.level ?? 0;
        const d = Math.hypot(ev.x - this.state.x, ev.z - this.state.z);
        return this.trib.strike(ev, breakthroughAt(level)?.realmId, Math.max(0, 1 - d / 70));
      }
      case 'ascend':
        return this.onAscend(ev);
      case 'use': {
        const v = this.viewOf(ev.s);
        if (!v) return;
        const tv = ev.d !== null ? this.viewOf(ev.d) : undefined;
        const kind = ev.sk === 'mon_special' ? this.telegraphs.release(ev.s, (INTERP_DELAY_TICKS / SIM_HZ) * 1000) : null;
        this.skillFx.onUse(ev, undefined, kind === 'zone' ? undefined : kind ?? undefined);
        if (kind === 'dash' && v instanceof MonsterView) v.dash();
        // Vùng nổ ngay khi ra đòn: gói này không có đòn nào trúng mình mà mình đã ra khỏi vùng thì là né được.
        if (kind === 'zone' && !reached(this.batch, ev, this.selfId) && this.telegraphs.escaped(ev.s, this.state)) this.showDodge();
        if (v instanceof Avatar && ev.s !== this.selfId) {
          if (ev.d === null || ev.d === ev.s) this.lastLook.delete(v);
          else this.lastLook.set(v, { id: ev.d, until: this.time + 6 });
        }
        if (ev.s === this.selfId && tv && ev.d !== this.selfId) this.faceTowards(tv.root.position);
        return;
      }
      case 'hit': {
        // Server tính sát thương ngay nên 'hit' tới cùng 'use': hẹn hiển thị tới khung trúng của đòn (≤ 0,15 s)
        // và tua phần đòn còn lại cho khớp (4.3, 4.4). Sát thương theo thời gian không gắn với đòn nào.
        const sv = ev.p ? undefined : this.viewOf(ev.s);
        if (sv instanceof MonsterView && sv.dashing) {
          // Quái được vẽ lùi lại vài tick: đợi tới lúc thân nó trên màn hình chạm tới nơi.
          this.pendingImpacts.push({ tick: this.serverTick, ev });
          return;
        }
        const atk = sv?.attackTiming();
        if (sv && atk) {
          const { delay, timeScale } = scheduleImpact(atk.elapsed, atk.phases);
          sv.setTimeScale(timeScale);
          if (delay > 0) {
            this.pendingImpacts.push({ at: performance.now() + delay * 1000, ev });
            return;
          }
        }
        this.showHit(ev);
        return;
      }
      case 'vanish':
        this.removeEntity(ev.d);
        return;
      case 'die': {
        const dv = this.viewOf(ev.d);
        this.telegraphs.cancel(ev.d);
        this.skillFx.onDown(ev.d);
        if (dv) dv.dead = true;
        if (ev.d === this.selfId) {
          audio.play('death');
          const by = ev.s !== null ? this.viewOf(ev.s)?.displayName : undefined;
          this.hud.message(`Bạn đã bị ${by ?? 'kẻ địch'} đánh trọng thương.`, 'warn');
        } else if (ev.s === this.selfId && dv) {
          this.hud.message(`Đã hạ ${dv.displayName}.`, 'combat');
        }
        return;
      }
      case 'int':
        this.skillFx.onInterrupt(ev.s);
        return; // thông báo lý do đến qua 'notice'
      case 'cast': {
        this.skillFx.onCast(ev);
        return;
      }
      case 'relic': {
        const v = this.viewOf(ev.s);
        if (v) this.fx.buff(() => v.root.position, { ember:0xff802a, jade:0x26f8b4, storm:0xae91ff }[ev.relic]);
        if (ev.s === this.selfId) this.hud.chargeHint(relics[ev.relic][0]);
        break;
      }
      case 'dharma': {
        const v = this.viewOf(ev.s);
        if (!v) break;
        this.fx.shockwave(() => v.root.position, 5, getForm(ev.f)!.color);
        audio.play('gather', 1, { at: v.root.position, other: ev.s !== this.selfId });
        break;
      }
      case 'open': {
        const v = this.viewOf(ev.d);
        if (!v) break;
        // Báo cho cả đội: vòng sáng dưới chân quái và một dòng chữ, đủ thấy khi đang nhìn mục tiêu khác.
        this.fx.shockwave(() => v.root.position, 3, 0xffd86b);
        audio.play('gather', 0.7, { at: v.root.position, other: ev.s !== this.selfId });
        if (ev.s === this.selfId) this.hud.chargeHint('Đã mở sơ hở · đồng đội đánh vào sẽ phá thế nhanh');
        else if (Math.hypot(v.root.position.x - this.state.x, v.root.position.z - this.state.z) < 30) this.hud.chargeHint('Sơ hở! Đánh ngay để phá thế');
        break;
      }
      case 'swordBurst':
        if (ev.s === this.selfId) this.hud.chargeHint('Kiếm Ấn bùng nổ!');
        break;
      case 'charge': {
        const hit = this.batch.find((e): e is HitEvent => e.k === 'hit' && e.s === ev.s && e.d === ev.d);
        this.pendingImpacts.push({ tick: this.serverTick, ev, ...(hit ? { hit: hit.h } : {}) });
        break;
      }
      case 'tg':
        this.telegraphs.show(ev);
        this.dangerUntil.set(ev.s, this.time + 4);
        if (ev.sh === 'line' && (this.targetId === ev.s || this.me?.auto === ev.s)) {
          this.hud.chargeHint('Né ngang · Shift + phím di chuyển');
        }
        return;
      case 'rise': {
        const v = this.viewOf(ev.s);
        if (!(v instanceof MonsterView)) return;
        v.rise(ev.t);
        audio.play('gather', 1, { at: v.root.position, other: true });
        return;
      }
      case 'howl': {
        const v = this.viewOf(ev.s);
        if (!v) return;
        audio.play('gather', 0.8, { at: v.root.position, other: true });
        if (Math.hypot(v.root.position.x - this.state.x, v.root.position.z - this.state.z) < 20) this.hud.chargeHint('Đầu đàn gọi bầy · hạ nó thì bầy tản');
        return;
      }
      case 'tgx':
        this.telegraphs.cancel(ev.s);
        return;
    }
  }

  // ======================= Mục tiêu & kỹ năng =======================

  /** Hệ của thân mục tiêu; vật triệu hồi và tâm ma không có hệ. */
  private elementOf(v: UnitView): ElementId | null {
    return v instanceof MonsterView ? v.element : v instanceof Avatar ? v.info.root ?? null : null;
  }

  private isHostile(v: UnitView): boolean {
    if (v.dead) return false;
    if (v instanceof SummonView) return v.info.hostile;
    if (v instanceof MonsterView) return true;
    if (v instanceof Avatar && v.id !== this.selfId) {
      const mine = this.partyIds.has(v.id) ? 1 : null;
      return playersHostile(
        { faction: this.selfAvatar.sect.faction, pk: this.me?.pk, party: mine, guild: this.guildIdSelf, wars: this.warEnemies(), x: this.state.x, z: this.state.z },
        { faction: v.sect.faction, pk: v.pk, party: mine, guild: v.info.guildId ?? null, x: v.root.position.x, z: v.root.position.z },
      );
    }
    return false;
  }

  /** Id các bang đang đánh nhau với bang mình. */
  private warEnemies(): number[] {
    const g = this.guildIdSelf;
    if (g === null) return [];
    return this.warPairs.flatMap(([a, b]) => (a === g ? [b] : b === g ? [a] : []));
  }

  /** Tô đỏ dòng bang trên bảng tên người thuộc bang địch. */
  private updateWarTags(): void {
    const enemies = this.warEnemies();
    for (const e of this.entities.values()) {
      if (e.view instanceof Avatar) e.view.setWarEnemy(e.view.info.guildId != null && enemies.includes(e.view.info.guildId));
    }
  }

  setTarget(id: number | null): void {
    this.targetId = id;
  }

  /**
   * Ứng viên Look_At cho avatar `a` (4.17):
   *   1. Mục tiêu đang chọn (của bản thân) nếu ≤ 15 m
   *   2. NPC đang hội thoại nếu avatar là chính mình
   *   3. Avatar gần nhất (không phải mình) ≤ 4 m
   */
  private readonly lastLook = new WeakMap<Avatar, { id: number; until: number }>();

  private lookCandsFor(a: Avatar): import('./entities/motion/lookAt').LookCandidates {
    const self = { x: a.root.position.x, y: a.root.position.y + a.height * 0.9, z: a.root.position.z };
    const isSelf = a === this.selfAvatar;
    let target: { x: number; y: number; z: number } | null = null;
    const last = this.lastLook.get(a);
    if (isSelf || (last && this.time <= last.until)) {
      const tv = isSelf ? this.targetView() : this.viewOf(last!.id);
      if (tv) target = { x: tv.root.position.x, y: tv.root.position.y + tv.height * 0.9, z: tv.root.position.z };
    }
    let npcDialog: { x: number; y: number; z: number } | null = null;
    if (isSelf && this.dialog.isOpen && this.dialog.npc) {
      const npc = this.npcs.find((n) => n.def.id === this.dialog.npc?.id);
      if (npc) npcDialog = { x: npc.root.position.x, y: npc.root.position.y + 1.6, z: npc.root.position.z };
    }
    let nearest: Avatar | null = null;
    let bestD = Infinity;
    for (const e of this.entities.values()) {
      if (!(e.view instanceof Avatar) || e.view === a) continue;
      const dx = e.view.root.position.x - a.root.position.x;
      const dz = e.view.root.position.z - a.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        nearest = e.view;
      }
    }
    if (!isSelf) {
      const dx = this.selfAvatar.root.position.x - a.root.position.x;
      const dz = this.selfAvatar.root.position.z - a.root.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        nearest = this.selfAvatar;
      }
    }
    const nearestAvatar =
      nearest && bestD <= 4
        ? { x: nearest.root.position.x, y: nearest.root.position.y + nearest.height * 0.9, z: nearest.root.position.z }
        : null;
    return { self, forwardYaw: a.root.rotation.y, target, npcDialog, nearestAvatar };
  }

  /** Chọn kẻ địch gần nhất ở phía trước camera; nhấn tiếp để chuyển sang con kế tiếp. */
  tabTarget(): void {
    const me = this.selfAvatar.root.position;
    const fwd = new THREE.Vector3(-Math.sin(this.orbit.yaw), 0, -Math.cos(this.orbit.yaw));
    const list: { id: number; score: number }[] = [];
    for (const [id, e] of this.entities) {
      if (!this.isHostile(e.view)) continue;
      const d = e.view.root.position.clone().sub(me);
      const dist = d.length();
      if (dist > TAB_RANGE) continue;
      const facing = dist > 0.1 ? d.setY(0).normalize().dot(fwd) : 1;
      list.push({ id, score: dist * (1.6 - facing * 0.6) });
    }
    if (list.length === 0) {
      this.combatUi.flashMessage('Không có kẻ địch ở gần.');
      return;
    }
    list.sort((a, b) => a.score - b.score);
    const i = list.findIndex((x) => x.id === this.targetId);
    this.setTarget(list[(i + 1) % list.length].id);
  }

  private onClick(x: number, y: number, button: number): void {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const proxies = [
      this.selfAvatar.hitProxy,
      ...[...this.entities.values()].map((e) => e.view.hitProxy),
      ...this.npcs.map((n) => n.hitProxy),
    ];
    // Bản thân thường đứng giữa camera và thứ muốn click: ưu tiên NPC / đơn vị khác, chỉ chọn mình khi không trúng gì khác.
    const hits = this.raycaster.intersectObjects(proxies, false);
    const hit = hits.find((h) => h.object !== this.selfAvatar.hitProxy) ?? hits[0];
    const npcId = hit?.object.userData.npc as string | undefined;
    if (npcId) return this.interact(npcId);
    const view = hit?.object.userData.unit as UnitView | undefined;
    if (!view) {
      if (button === 0) this.setTarget(null);
      return;
    }
    this.setTarget(view.id);
    // Click chuột phải vào kẻ địch: chọn và đánh luôn.
    if (button === 2 && this.isHostile(view)) this.conn.send({ t: 'auto', d: view.id });
  }

  private targetView(): UnitView | undefined {
    return this.targetId === null ? undefined : this.viewOf(this.targetId);
  }

  /** Dùng kỹ năng ở ô thứ i (phím 1–6). Kiểm tra sơ bộ ở client để phản hồi ngay; server mới quyết định. */
  useSlot(i: number): void {
    const sk = this.skills[i];
    if (!sk) return this.skillWin.open();
    if (this.me?.dead) return this.combatUi.flashMessage('Bạn đã trọng thương.');
    if (this.self.level < sk.unlockLevel) return this.combatUi.flashMessage(`${sk.name} cần đạt cấp ${sk.unlockLevel}.`);
    const needsEnemy = sk.target === 'enemy' || sk.target === 'enemy_area';
    if (needsEnemy) {
      const tv = this.targetView();
      if (!tv || !this.isHostile(tv)) this.tabTarget();
      const t2 = this.targetView();
      if (!t2 || !this.isHostile(t2)) return this.combatUi.flashMessage('Cần chọn kẻ địch làm mục tiêu.');
    }
    if (sk.slot === 0) {
      const on = this.me?.auto === this.targetId;
      this.conn.send({ t: 'auto', d: on ? null : this.targetId });
      return;
    }
    const now = this.nowTick;
    if (this.me && ((this.me.cds[sk.id] ?? 0) > now || this.me.gcd > now)) return this.combatUi.flashMessage(`${sk.name} chưa hồi chiêu.`);
    if (this.me && this.me.mp < sk.mpCost) return this.combatUi.flashMessage('Không đủ linh lực.');
    let d: number | null = null;
    if (needsEnemy) d = this.targetId;
    else if (sk.target === 'ally') {
      const tv = this.targetView();
      d = tv instanceof Avatar && !this.isHostile(tv) ? tv.id : null;
    }
    if (this.me && predictable(sk, { ...this.me, tick: now })) this.skillFx.predict(sk, d);
    this.conn.send({ t: 'skill', sk: sk.id, d });
  }

  // ======================= Xã hội =======================

  private onlineNames(): string[] {
    return [...this.roster.values()].map((p) => p.name);
  }

  private playerByName(name: string): CharacterInfo | undefined {
    const k = name.trim().toLowerCase();
    return [...this.roster.values()].find((p) => p.name.toLowerCase() === k);
  }

  private onChatInput(text: string, channel: ChatChannel): void {
    const a = parseChat(text, channel, this.onlineNames(), this.lastWhisper);
    switch (a.kind) {
      case 'send':
        if (a.ch === 'party' && this.partyIds.size === 0) return this.hud.message('Bạn chưa ở trong tổ đội.', 'warn');
        if (a.ch === 'guild' && !this.ui.guild) return this.hud.message('Bạn chưa có bang hội.', 'warn');
        return this.conn.send({ t: 'chat', ch: a.ch, text: a.text, to: a.to });
      case 'invite':
        return this.conn.send({ t: 'party_invite', name: a.name });
      case 'ginvite':
        return this.conn.send({ t: 'guild_invite', name: a.name });
      case 'leave':
        return this.conn.send({ t: 'party_leave' });
      case 'trade': {
        const p = this.playerByName(a.name);
        if (!p) return this.hud.message(`Không tìm thấy "${a.name}" đang trực tuyến.`, 'warn');
        return this.conn.send({ t: 'trade_req', id: p.id });
      }
      case 'pk':
        return this.togglePk();
      case 'help':
        for (const line of CHAT_HELP) this.hud.message(line, 'system');
        return;
      case 'error':
        return this.hud.message(a.text, 'warn');
    }
  }

  private togglePk(): void {
    if (this.selfAvatar.sect.faction !== 'trung_lap') return this.combatUi.flashMessage('Chỉ đệ tử phe Trung lập mới bật được chế độ PK.');
    this.conn.send({ t: 'pk', on: !this.me?.pk });
  }

  private updatePkButton(): void {
    this.hud.setPk(this.selfAvatar.sect.faction === 'trung_lap', !!this.me?.pk, () => this.togglePk());
  }

  /** Nút hành động khi chọn một người chơi khác làm mục tiêu. */
  private playerActions(a: Avatar) {
    const list = [
      { label: 'Giao dịch', run: () => this.conn.send({ t: 'trade_req', id: a.id }) },
      { label: 'Nói mật', run: () => this.hud.focusChat(`/m ${a.displayName} `) },
    ];
    if (!this.partyIds.has(a.id)) list.unshift({ label: 'Mời tổ đội', run: () => this.conn.send({ t: 'party_invite', name: a.displayName }) });
    const rank = this.guildWin.myRank;
    if (rank && canInvite(rank) && !a.info.guild) list.push({ label: 'Mời vào bang', run: () => this.conn.send({ t: 'guild_invite', name: a.displayName }) });
    return list;
  }

  // ======================= NPC & vật phẩm =======================

  private npcDistance(id: string): number {
    const n = npcPlaces.at(id);
    return Math.hypot(this.state.x - n.x, this.state.z - n.z);
  }

  /** NPC gần nhất trong tầm nói chuyện. */
  private nearestNpc(): string | null {
    let best: string | null = null;
    let bd = NPC_INTERACT_RANGE;
    for (const n of NPCS) {
      const d = this.npcDistance(n.id);
      if (d <= bd) [best, bd] = [n.id, d];
    }
    return best;
  }

  private interact(npcId: string): void {
    const n = getNpc(npcId)!;
    if (this.me?.dead) return this.combatUi.flashMessage('Bạn đã trọng thương.');
    if (this.npcDistance(npcId) > NPC_INTERACT_RANGE) return this.combatUi.flashMessage(`Hãy lại gần ${n.name}.`);
    this.shopWin.close();
    this.forgeWin.close();
    this.dialog.openFor(npcId);
  }

  private potionCounts(): { hp: number; mp: number } {
    let hp = 0;
    let mp = 0;
    for (const s of this.ui.bag) {
      const u = s && getItem(s.id)?.use;
      if (!u) continue;
      if (u.cooldownGroup === 'pot_hp') hp += s!.n;
      if (u.cooldownGroup === 'pot_mp') mp += s!.n;
    }
    return { hp, mp };
  }

  /** Phím H/J: dùng viên thuốc loại tương ứng (ưu tiên viên mạnh nhất). */
  private usePotion(kind: 'hp' | 'mp'): void {
    let best = -1;
    let power = 0;
    this.ui.bag.forEach((s, i) => {
      const u = s && getItem(s.id)?.use;
      const v = u && u.cooldownGroup === `pot_${kind}` ? (kind === 'hp' ? u.hp : u.mp) ?? 0 : 0;
      if (v > power) [best, power] = [i, v];
    });
    if (best < 0) return this.combatUi.flashMessage(kind === 'hp' ? 'Không còn đan hồi sinh lực.' : 'Không còn đan hồi linh lực.');
    this.conn.send({ t: 'use', slot: best });
  }

  private refreshWindows(): void {
    this.skillWin.render();
    this.bagWin.render();
    this.charWin.render();
    this.shopWin.render();
    this.forgeWin.render();
    this.questLog.render();
    this.kinWin.render();
    this.pathWin.render();
    if (this.dialog.isOpen) this.dialog.render();
    for (const n of this.npcs) n.setMarker(npcMarker(this.ui, n.def.id));
  }

  /** Esc: đóng cửa sổ trên cùng trước, hết cửa sổ mới bỏ mục tiêu. */
  private closeTopWindow(): boolean {
    if (this.fate.isOpen) {
      this.fate.dismiss();
      return true;
    }
    const open = [this.hud.help, this.pathWin, this.kinWin, this.cultWin,this.mountUi,this.dailyUi,this.achievementUi,this.bossUi, this.skillWin, this.settingsWin, this.dialog, this.shopWin, this.forgeWin, this.guildWin, this.tradeWin, this.bagWin, this.charWin, this.questLog, this.mapWin].filter((w) => w.isOpen) as GameWindow[];
    if (open.length === 0) return false;
    open.sort((a, b) => b.zIndex - a.zIndex)[0].close();
    hideTooltip();
    return true;
  }

  private faceTowards(p: THREE.Vector3): void {
    const me = this.selfAvatar.root.position;
    this.faceYaw = Math.atan2(p.x - me.x, p.z - me.z);
    this.faceUntil = this.time + 0.6;
  }

  // ======================= Điều khiển =======================

  private bindKeys(): void {
    this.input.onPress('KeyF', () => {
      if (!canFly(this.self.level) && this.me?.journey?.trial !== 'flight') {
        this.hud.message(`Cần đạt cấp ${FLIGHT_MIN_LEVEL} (Trúc Cơ) mới ngự kiếm được.`, 'warn');
        return;
      }
      this.wantFly = !this.wantFly;
    });
    this.input.onPress('F2', () => this.hud.help.toggle());
    this.input.onPress('F3', () => this.debug.toggle());
    this.input.onPress('F4', () => {
      const next = GFX_ORDER[(GFX_ORDER.indexOf(this.preset) + 1) % GFX_ORDER.length];
      this.applyQuality(next);
      saveQuality(next);
      this.hud.message(`Đồ họa: ${GFX[next].name} (F4 để đổi)`, 'system');
    });
    this.input.onPress('Tab', () => this.tabTarget());
    this.input.onPress('F1', () => this.setTarget(this.selfId));
    this.input.onPress('Escape', () => {
      if (this.closeTopWindow()) return;
      if (this.autoPilot.active) return this.autoPilot.stop('Đã tắt tự động.');
      if (this.me?.auto != null) this.conn.send({ t: 'auto', d: null });
      this.setTarget(null);
    });
    this.input.bindSkillSlots(i => this.useSlot(i));
    this.input.onPress('KeyV', () => this.toggleMeditation());
    this.input.onPress('KeyP', () => this.cultWin.toggle());
    this.input.onPress('KeyX', () => this.kinWin.toggle());
    this.input.onPress('KeyR', () => this.pathWin.toggle());
    this.input.onPress('KeyT', () => this.manifest());
    this.input.onPress('KeyM', () => this.mountUi.toggle());
    this.input.onPress('KeyI', () => this.dailyUi.toggle());
    this.input.onPress('KeyY', () => this.achievementUi.toggle());
    this.input.onPress('KeyN', () => this.bossUi.toggle());
    this.input.onPress('KeyK', () => this.skillWin.toggle());
    this.input.onPress('KeyH', () => this.usePotion('hp'));
    this.input.onPress('KeyJ', () => this.usePotion('mp'));
    this.input.onPress('Enter', () => this.hud.focusChat());
    this.input.onPress('Slash', () => this.hud.focusChat()); // ký tự / sẽ tự gõ vào ô chat
    this.input.onPress('KeyB', () => this.bagWin.toggle());
    this.input.onPress('KeyG', () => this.guildWin.toggle());
    this.input.onPress('KeyC', () => this.charWin.toggle());
    this.input.onPress('KeyL', () => this.questLog.toggle());
    this.input.onPress('Backquote', () => this.mapWin.toggle());
    this.input.onPress('KeyO', () => this.settingsWin.toggle());
    this.input.onPress('KeyQ', () => this.autoPilot.toggle('quest'));
    this.input.onPress('KeyZ', () => this.autoPilot.toggle('farm'));
    this.input.onPress('KeyE', () => {
      const id = this.nearestNpc();
      if (id) return this.interact(id);
      const f = this.field.prompt(this.state);
      if (f?.ready) this.conn.send({ t: 'field', id: f.id, ...(f.pick === undefined ? {} : { pick: f.pick }) });
    });
    this.input.onClick((x, y, b) => this.onClick(x, y, b));
  }

  /** Nút trên thanh công cụ làm đúng việc của phím tắt tương ứng. */
  private openMenu(id: MenuId, toggle = true): void {
    const windows: Partial<Record<MenuId, { toggle(): void; isOpen?: boolean; focus?(): void }>> = {
      bag: this.bagWin, char: this.charWin, skills: this.skillWin, cult: this.cultWin, kin: this.kinWin, path: this.pathWin, quests: this.questLog, map: this.mapWin, daily: this.dailyUi,
      travel: this.travel, mount: this.mountUi, boss: this.bossUi, achieve: this.achievementUi, guild: this.guildWin, settings: this.settingsWin, help: this.hud.help,
    };
    const w = windows[id];
    if (!toggle && w?.isOpen) w.focus?.();
    else w?.toggle();
  }

  /** T: hiện pháp tướng; chưa chọn thì mở Đạo đồ để chọn. */
  private manifest(): void {
    if (this.me?.dh && !this.ui.path?.form) return this.openMenu('path', false);
    this.conn.send({ t: 'dharma' });
  }

  private pathDrawn = 0;

  private toggleMeditation(): void {
    this.autoPilot.stop('Đã dừng tự động để thiền.');
    this.conn.send({ t: 'meditate', on: !this.me?.cult?.meditating });
  }

  /** Đổi pha thiên kiếp: âm thanh, góc máy, tự chọn tâm ma. */
  private onTribulation(before: TribView | undefined, now: TribView | undefined): void {
    if (now?.phase === before?.phase) return;
    if (now?.phase === 'gather') {
      audio.play('gather');
      this.orbit.cinematic(-0.12, 11, 2.6);
    } else if (now?.phase === 'lightning') {
      // Góc cao để thấy trọn vệt sét quanh chân; xoay chuột là lấy lại quyền ngay.
      this.orbit.cinematic(0.62, 15, 120);
    } else this.orbit.endCinematic();
    if (now?.phase === 'demon' && now.enemy) {
      audio.play('death');
      this.setTarget(now.enemy);
    }
  }

  private onAscend(ev: Extract<CombatEvent, { k: 'ascend' }>): void {
    const v = this.viewOf(ev.s);
    const mine = ev.s === this.selfId;
    if (mine) this.cultWin.announce(ev.realm, ev.ok);
    if (!ev.ok) return void (mine && audio.play('error'));
    if (!v) return;
    this.trib.ascend(v.root.position.clone(), REALMS[ev.realm].id);
    audio.play('ascend', 1, { at: v.root.position, other: !mine });
    if (mine) this.orbit.cinematic(0.02, 12, 5, 0.3);
  }

  /** Người chơi đang tự bấm phím / chuột để di chuyển (dùng để tự tắt chế độ tự động). */
  private manualMoveInput(): boolean {
    const i = this.input;
    return i.down('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight') || (i.mouseLeft && i.mouseRight);
  }

  private buildInput(): MoveInput {
    const i = this.input;
    let mz = (i.down('KeyW', 'ArrowUp') ? 1 : 0) - (i.down('KeyS', 'ArrowDown') ? 1 : 0);
    const mx = (i.down('KeyD', 'ArrowRight') ? 1 : 0) - (i.down('KeyA', 'ArrowLeft') ? 1 : 0);
    if (i.mouseLeft && i.mouseRight) mz = 1; // giữ cả hai chuột để chạy tới
    const space = i.down('Space');
    const flying = this.state.flying;
    // Chế độ tự động (phím Q) lái nhân vật bằng cùng loại input với người chơi; server kiểm tra như bình thường.
    const auto = this.autoPilot.cmd;
    if (auto) {
      return {
        seq: this.seq++,
        mx: 0,
        mz: auto.mz,
        camYaw: auto.camYaw,
        jump: auto.jump && !flying,
        up: false,
        down: auto.down && flying,
        fly: this.wantFly,
      };
    }
    return {
      seq: this.seq++,
      mx,
      mz,
      camYaw: this.orbit.yaw,
      jump: space && !flying,
      up: space && flying,
      shift: i.down('ShiftLeft', 'ShiftRight'),
      down: i.down('ShiftLeft', 'ShiftRight') && flying,
      fly: this.wantFly,
    };
  }

  private simulate(): void {
    const inp = this.buildInput();
    this.prevState = this.state;
    this.state = stepMovement(this.state, inp, this.params(), this.hf);
    // Hạ xuống chạm đất sẽ tự thu kiếm; đồng bộ lại ý muốn bay theo trạng thái thật.
    this.wantFly = this.state.flying;
    this.pending.push(inp);
    if (this.pending.length > 120) this.pending.shift();
    this.conn.send({ t: 'input', ...inp });
  }

  // ======================= Vòng lặp =======================

  private frame = (now: number) => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;

    const [dragX, dragY] = this.input.consumeDrag();
    if (dragX || dragY) this.orbit.rotate(dragX, dragY);
    const wheel = this.input.consumeWheel();
    if (wheel) this.orbit.zoom(wheel);

    // Hit_Feedback đồng hồ (4.6): dùng dt khung để `effectiveDt` trả 0 trong stop-frame.
    this.hitFx.tick(dt);
    if (isShakeOn()) this.orbit.setShake(this.hitFx.sample());
    else {
      this.hitFx.stopShake();
      this.orbit.setShake({ x: 0, y: 0, z: 0 });
    }

    this.autoPilot.update(dt);
    this.acc += dt;
    let steps = 0;
    while (this.acc >= SIM_DT && steps < 5) {
      this.simulate();
      this.acc -= SIM_DT;
      steps++;
    }
    if (steps === 5) this.acc = 0;

    this.renderSelf(dt);
    this.updateLod(dt);
    this.renderEntities(dt, now);
    this.renderTarget();
    this.flushImpacts(performance.now());
    audio.listen({ x: this.state.x, z: this.state.z, yaw: this.orbit.yaw });
    this.telegraphs.update(this.state);
    this.dangerCue.update(comfort.dangerCue && !this.me?.dead ? this.telegraphs.threat(this.state) : null, this.state, this.orbit.yaw);
    this.fx.soft = this.trib.calm = comfort.reduceFlash;
    this.skillFx.update();
    this.fx.update(dt);
    this.floats.update(dt, this.camera, window.innerWidth, window.innerHeight);
    const tick = this.nowTick;
    this.combatUi.updateSkills(this.me, this.self.level, tick);
    this.combatUi.updateCast(this.me, tick);
    this.combatUi.updateStatuses(this.me?.st ?? [], tick);
    this.combatUi.updateDeath(this.me, tick);
    this.combatUi.updatePotions(this.potionCounts(), this.me, tick);
    const form = getForm(this.ui.path?.form);
    this.combatUi.updateDharma(this.me, form ? { name: form.name, css: form.css, glyph: FORM_GLYPHS[form.id] } : null, tick);
    if (this.time > this.pathDrawn) {
      this.pathDrawn = this.time + 1;
      this.pathWin.render();
    }
    this.updateNpcs(dt);
    this.updatePlates(dt);
    this.updateEnvironment(dt);
    this.updateWater(dt);
    buildQueue.run();
    if (!this.glLost) {
      this.updateNearShadows();
      this.env.frame(this.camera, this.selfAvatar.root.position);
      this.post.adapt(dt);
      this.post.render();
    }
    this.updateStats(dt, now);
  };

  /** Gán mức chi tiết cho người chơi khác theo khoảng cách tới camera (Yêu cầu 15.5); nhân vật mình luôn `full`. */
  private readonly lodWas = new WeakMap<Avatar, Lod>();
  private updateLod(dt: number): void {
    this.lodTimer -= dt;
    if (this.lodTimer > 0) return;
    this.lodTimer = LOD_INTERVAL;
    for (const n of this.npcs) n.setDistance(n.root.position.distanceTo(this.camera.position));
    const avatars: Avatar[] = [];
    const dists: number[] = [];
    for (const e of this.entities.values()) {
      if (!(e.view instanceof Avatar)) continue;
      avatars.push(e.view);
      dists.push(e.view.root.position.distanceTo(this.camera.position));
    }
    const lv = assignLod(dists, this.quality, avatars.map((a) => this.lodWas.get(a)!));
    avatars.forEach((a, i) => this.lodWas.set(a, lv[i]));
    this.lodCounts = { full: 1, reduced: 0, proxy: 0, hidden: 0 };
    for (const lod of lv) this.lodCounts[lod]++;
    for (let i = 0; i < avatars.length; i++) avatars[i].setLod(lv[i]);
    avatars.forEach((a, i) => a.model.near?.(dists[i]));
    this.selfAvatar.setLod('full');
    this.selfAvatar.model.near?.(SELF);
    this.holdOwned();
    const beasts: MonsterView[] = [];
    for (const e of this.entities.values()) if (e.view instanceof MonsterView && e.view.root.visible) beasts.push(e.view);
    for (const e of this.entities.values()) if (e.view instanceof MonsterView) e.view.model.near?.(e.view.root.position.distanceTo(this.camera.position));
    const full = assignMonsterLod(
      beasts.map((b) => b.root.position.distanceTo(this.camera.position)),
      beasts.map((b) => b.fullDetail),
      beasts.map((b) => !!b.def.boss || b.id === this.targetId),
      this.quality,
    );
    beasts.forEach((b, i) => b.setFullDetail(full[i]));
  }

  /** Thú cưỡi, linh thú và vật triệu hồi của mình: tải sẵn sau khi mọi thứ quanh mình đã xong, để gọi ra là có. */
  private readonly owned = new Map<string, Hold>();
  private holdOwned(): void {
    const me = this.me;
    if (!me) return;
    const keys = [...(me.mounts ?? []), ...(me.pets ?? []).map((p) => p.id)].map((id) => `thu:${id}`);
    for (const k of sectSkills(this.selfAvatar.sect.id)) if (k.unlockLevel <= this.self.level) {
      for (const e of k.effects) if (e.type === 'summon') keys.push(`quai:${getSummon(e.summonId)!.model}`);
    }
    for (const k of keys) if (!this.owned.has(k)) this.owned.set(k, holdModel(k, 1000));
  }

  /** Bảng tên: mục tiêu, kẻ đe dọa và đồng đội trước, còn lại nhường chỗ khi đông. */
  private updatePlates(dt: number): void {
    const list: Plate[] = [];
    let people = 0;
    for (const [id, e] of this.entities) {
      const v = e.view;
      const beast = v instanceof MonsterView;
      if (!beast) people++;
      const foe = beast || v.pk || v.warEnemy;
      const role = id === this.targetId ? 'target'
        : (beast && v.def.boss) || (!beast && foe) || (this.dangerUntil.get(id) ?? 0) > this.time ? 'danger'
        : this.partyIds.has(id) ? 'party' : beast ? 'beast' : 'player';
      list.push({ id, role, tag: v.tag, bar: v.hpBar, hurt: v.hpPct < 100, shown: v.root.visible && !(beast && v.dead) });
    }
    const me = this.selfAvatar;
    list.push({ id: this.selfId, role: this.targetId === this.selfId ? 'target' : 'self', tag: me.tag, bar: me.hpBar, hurt: me.hpPct < 100, shown: me.root.visible });
    this.npcs.forEach((n, i) => list.push({ id: -1 - i, role: 'npc', tag: n.tag, hurt: false, shown: n.root.visible }));
    for (const e of this.entities.values()) if (e.view instanceof Avatar) e.view.hidePetTag(people >= TAG_LIMITS.crowd);
    this.plates.update(dt, this.camera, list, () => this.keepClear());
  }

  /** Chỗ bảng tên thứ yếu không được phủ: thân mục tiêu, thanh vận chiêu, gợi ý phá thế và vòng báo đòn. */
  private keepClear(): Rect[] {
    const out: Rect[] = [];
    for (const el of this.uiRoot.querySelectorAll<HTMLElement>('.target-frame, .cast-bar, .encounter, .danger-cue.on')) {
      const r = el.getBoundingClientRect();
      if (r.width) out.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    }
    const t = this.targetView();
    if (t && !t.dead && t !== this.selfAvatar) {
      const at = (y: number) => t.root.position.clone().setY(t.root.position.y + y).project(this.camera);
      const [feet, head] = [at(0), at(t.height)];
      if (feet.z < 1 && head.z < 1) {
        const x = (feet.x * 0.5 + 0.5) * window.innerWidth;
        const y = (v: THREE.Vector3) => (0.5 - v.y * 0.5) * window.innerHeight;
        const half = Math.max(16, (y(feet) - y(head)) * 0.32);
        out.push({ x0: x - half, x1: x + half, y0: y(head), y1: y(feet) });
      }
    }
    return out;
  }

  private updateNearShadows(): void {
    const avatars: Avatar[] = [];
    for (const e of this.entities.values()) {
      if (e.view instanceof Avatar && e.view.root.visible) avatars.push(e.view);
    }

    // Near_Shadow (1.20 đến 1.22): cập nhật blob shadow cho chế độ Thấp theo khoảng cách camera.
    // Avatar ở trong bán kính bóng chung quanh player (Environment.sun ortho 60 m, bám player) đã có
    // bóng → bỏ blob cho họ để tránh bóng kép.
    const feet: THREE.Vector3[] = [this.selfAvatar.root.position];
    const camDists = [this.camera.position.distanceTo(this.selfAvatar.root.position)];
    const playerPos = this.selfAvatar.root.position;
    const SUN_SHADOW_RADIUS = 60;
    // Mức không có bóng chung thì ai cũng cần đĩa bóng dưới chân, kể cả mình.
    const lit = GFX[this.preset].shadowSize > 0;
    const shaded: boolean[] = [lit];
    for (const a of avatars) {
      feet.push(a.root.position);
      camDists.push(this.camera.position.distanceTo(a.root.position));
      shaded.push(lit && a.root.position.distanceTo(playerPos) < SUN_SHADOW_RADIUS);
    }
    const near = nearShadowSet(camDists, this.quality);
    const casters: THREE.Object3D[] = [];
    if (near[0]) casters.push(this.selfAvatar.root);
    for (let i = 0; i < avatars.length; i++) if (near[i + 1]) casters.push(avatars[i].root);
    this.nearShadow.update(feet, shaded, casters);
  }

  /** Đồng bộ trời, gió và thời tiết theo đồng hồ server; cập nhật Debug Panel. */
  private updateEnvironment(dt: number): void {
    const serverMs = this.conn.serverNow();
    const envHours = gameHours(serverMs, this.dayMinutes, this.tz);
    const weather = this.weatherStates.get(this.currentZoneId) ?? DEFAULT_WEATHER;
    const sky = stormSky(skyState(envHours, weather), this.trib.storm, this.trib.flash * (comfort.reduceFlash ? CALM_SKY : 1));
    this.env.update(this.time, this.camera.position, this.selfAvatar.root.position, sky);
    const beasts: { x: number; z: number; r: number }[] = [];
    for (const { view: v } of this.entities.values()) if (v instanceof MonsterView) beasts.push({ x: v.root.position.x, z: v.root.position.z, r: 1.1 * v.def.scale });
    this.env.treadGrass(beasts, this.selfAvatar.root.position);
    updateSceneWind(serverMs, weather, WORLD_ZONE_SEED);
    const sheltered = isSheltered(this.hf, this.camera.position.x, this.camera.position.y, this.camera.position.z);
    this.weather.update(dt, this.camera.position, sheltered, this.quality);
  }

  private updateWater(dt: number): void {
    const pos = this.selfAvatar.root.position;
    const inWater = isInWater(this.hf, this.state);
    const moving = Math.hypot(this.state.x - this.prevState.x, this.state.z - this.prevState.z) > 0.002;
    this.env.water.update(dt, pos, inWater, moving);
    // Tiếng thác: nguồn gần nhất trong 60 m (7.7).
    let best = 0;
    for (const w of WATERFALLS) {
      const d = Math.hypot(pos.x - w.bottom.x, pos.z - w.bottom.z);
      const g = waterfallGain(d);
      if (g > best) best = g;
    }
    audio.setWaterfall(best);
  }

  private applyQuality(preset: GfxPreset): void {
    const g = GFX[preset];
    const q = g.base;
    this.preset = preset;
    this.quality = q;
    this.lodTimer = 0;
    this.env.setQuality(preset);
    this.post.setQuality(preset);
    setGlowQuality(q, preset !== 'low');
    this.renderer.shadowMap.enabled = g.shadowSize > 0;
    this.renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (this.nearShadow) this.nearShadow.setQuality(q);
    // fx có thể chưa tạo khi gọi lần đầu trong constructor
    if (this.fx) this.fx.setQuality(q);
  }

  private fieldHint(near: string | null): string {
    const f = near || this.me?.dead ? null : this.field.prompt(this.state);
    return f ? (f.ready ? '[E] ' : '') + f.text : '';
  }

  private nearNpcs(): void {
    for (const n of this.npcs) n.setNear(this.npcDistance(n.def.id));
  }

  private updateNpcs(dt: number): void {
    this.nearNpcs();
    const guests: Guest[] = [];
    const greet = (id: number, a: Avatar) => { if (a.root.visible) guests.push({ id, x: a.root.position.x, y: a.root.position.y + a.height * 0.9, z: a.root.position.z }); };
    if (!this.me?.dead) guests.push({ id: this.selfId, x: this.state.x, y: this.state.y + this.selfAvatar.height * 0.9, z: this.state.z });
    for (const [id, e] of this.entities) if (e.view instanceof Avatar && !e.view.dead) greet(id, e.view);
    // Người chơi bắt chuyện với một trong hai thì lời giữa họ dừng ngay, không đợi server trả lời.
    const now = npcPlaces.now(), chat = banterAt(npcPlaces.view, now);
    const banter = chat && this.heldNpc !== chat.who && this.heldNpc !== chat.other ? chat : null;
    const cry = alertAt(npcPlaces.view, now), alarm = cry && this.heldNpc !== cry.who ? cry : null;
    const say: Parameters<NpcBubble['update']>[4][number][] = [];
    for (const n of this.npcs) {
      n.setVisible(this.npcDistance(n.def.id) < GFX[this.preset].npcDist);
      const at = npcPlaces.at(n.def.id);
      const mine = this.dialog.isOpen && this.dialog.npc?.id === n.def.id;
      // Đang trò chuyện với NPC khác thì quay về phía người đó, tới lượt mới nói.
      const mate = !mine && banter && (banter.who === n.def.id ? banter.other : banter.other === n.def.id ? banter.who : null);
      // Hô báo động thì đứng quay vào quảng trường; còn đang chạy về chốt thì vừa chạy vừa hô.
      const calling = !mine && alarm?.who === n.def.id && !at.moving;
      const speech = mine ? this.dialog.speech(this.time) : calling ? 'speak' : mate && banter.who === n.def.id && banter.speaking ? 'speak' : 'listen';
      if(n.root.visible) n.update(dt,this.time,mate ? npcPlaces.at(mate) : calling ? PLAZA : this.state,mine || !!mate || calling, speech, { ...at, y: this.hf.heightAt(at.x, at.z), dark: this.env.night }, guests);
    }
    const talkTo = this.dialog.isOpen && this.dialog.npc ? npcPlaces.at(this.dialog.npc.id) : null;
    this.residents.update(dt, this.time, this.state, this.camera.position, GFX[this.preset].npcDist, this.env.night || this.weather.state.kind === 'rain', guests, talkTo);
    // Nhường chỗ cho hội thoại, cửa hàng và lúc giao chiến; đứng xa thì không hiện.
    const quiet = this.dialog.isOpen || this.shopWin.isOpen || this.forgeWin.isOpen || !!this.me?.combat;
    const speaker = banter?.speaking && !quiet && this.npcDistance(banter.who) < 18 ? this.npcs.find((n) => n.def.id === banter.who) : undefined;
    if (speaker?.root.visible) say.push({ id: speaker.def.id, name: speaker.def.name, text: banter!.text, at: speaker.bubbleAt });
    // Báo động nghe xa hơn chuyện trò, và chen được cả lúc giao chiến.
    const herald = alarm && !this.dialog.isOpen && !this.shopWin.isOpen && !this.forgeWin.isOpen && this.npcDistance(alarm.who) < 34 ? this.npcs.find((n) => n.def.id === alarm.who) : undefined;
    if (herald?.root.visible) say.push({ id: herald.def.id, name: herald.def.name, text: alarm!.text, at: herald.bubbleAt });
    this.bubble.update(dt, this.camera, innerWidth, innerHeight, say);
    const near = this.nearestNpc();
    const text = near && !this.dialog.isOpen && !this.shopWin.isOpen && !this.forgeWin.isOpen ? `[E] Nói chuyện với ${getNpc(near)!.name}` : this.fieldHint(near);
    if (this.interactHint.textContent !== text) {
      this.interactHint.textContent = text;
      this.interactHint.style.display = text ? 'block' : 'none';
    }
    // Đi xa NPC thì tự đóng hội thoại / cửa hàng.
    if (this.dialog.isOpen && this.dialog.npc && this.npcDistance(this.dialog.npc.id) > NPC_INTERACT_RANGE + 2) this.dialog.close();
    if (this.shopWin.isOpen && this.ui.shopNpc && this.npcDistance(this.ui.shopNpc) > NPC_INTERACT_RANGE + 2) this.shopWin.close();
    if (this.forgeWin.isOpen && this.forgeWin.npc && this.npcDistance(this.forgeWin.npc) > NPC_INTERACT_RANGE + 2) this.forgeWin.close();
    const held = (this.dialog.isOpen && this.dialog.npc?.id) || (this.shopWin.isOpen && this.ui.shopNpc) || (this.forgeWin.isOpen && this.forgeWin.npc) || null;
    if (held !== this.heldNpc) this.conn.send({ t: 'npc_hold', npc: (this.heldNpc = held) });
    this.tracker.update(this.state, this.orbit.yaw);
    this.mapWin.update(performance.now());
    this.travel.move(this.state);
    this.travel.live(this.state, dt, this.time);
    this.field.update(dt, this.time, this.nowTick, this.state, this.orbit.yaw);
    const cap = breakthroughAt(realmForLevel(this.self.level).maxLevel);
    this.cultWin.update({
      cult: this.me?.cult, level: this.self.level, exp: this.self.exp, now: this.conn.serverNow(), tick: this.nowTick,
      pills: cap ? countItem(this.ui.bag, cap.pill) : 0, distance: Math.hypot(this.state.x - ALTAR.x, this.state.z - ALTAR.z),
      sect: this.ui.sect, gold: this.ui.gold, root: this.self.root ?? null, dao: this.me?.dao ?? null,
    });
    this.elementFx.update(dt);
    const tv = this.targetView();
    this.combatUi.setElements(this.self.root ?? null, tv && !tv.dead && this.isHostile(tv) ? this.elementOf(tv) : null);
    this.fate.update(dt, this.time, this.nowTick, this.state, this.orbit.yaw, !!this.me?.cult?.trib || !!this.me?.dead);
    this.journey.update(this.me?.journey, this.state, this.orbit.yaw, this.nowTick, this.self.level, this.self.sectId);
  }

  private readonly selfRise = new Rise();
  private renderSelf(dt: number): void {
    const a = this.acc / SIM_DT;
    const p = this.prevState;
    const s = this.state;
    this.correction.multiplyScalar(Math.exp(-12 * dt));
    const pos = new THREE.Vector3(lerp(p.x, s.x, a), lerp(p.y, s.y, a), lerp(p.z, s.z, a)).add(this.correction);
    pos.y = this.selfRise.step(pos.y, s.flying, dt);
    this.selfAvatar.root.position.copy(pos);
    const speed = Math.hypot(s.x - p.x, s.z - p.z) / SIM_DT;
    // Vừa ra chiêu mà đứng yên thì quay mặt về mục tiêu.
    const wantYaw = this.faceYaw !== null && this.time < this.faceUntil && speed < 0.5 ? this.faceYaw : s.yaw;
    this.selfYaw = lerpAngle(this.selfYaw, wantYaw, 1 - Math.exp(-14 * dt));
    this.selfAvatar.root.rotation.y = this.selfYaw;
    const stealth = this.me?.st.some((x) => x.type === 'stealth') ?? false;
    // Dừng hình khi mình trúng/gây đòn: effectiveDt = 0 trong 50/80 ms (4.6).
    const selfDt = this.hitFx.effectiveDt(dt, true);
    // Look_At (4.17): mục tiêu đang chọn, NPC đang nói, avatar gần nhất.
    this.selfAvatar.setLookCandidates(this.lookCandsFor(this.selfAvatar));
    const meditating = !!this.me?.cult?.meditating && speed < 0.05;
    const until = this.me?.dh?.[1] ?? 0;
    this.selfAvatar.setForm(until > this.serverTick && !this.me!.dead ? FORMS.findIndex((f) => f.id === this.ui.path?.form) + 1 : 0);
    this.trib.update(dt, this.time, this.nowTick, this.me?.cult?.trib, pos, meditating, this.selfAvatar.sect.accent);
    this.selfAvatar.update(
      selfDt,
      {
        speed,
        flying: s.flying,
        grounded: s.grounded,
        vy: s.vy,
        meditation: meditating,
        casting: !!this.me?.cast,
        combat: !!this.me?.combat,
        stealth,
      },
      this.time,
    );
    this.orbit.bodies = this.bigBodies(pos);
    this.orbit.update(pos, dt, s.flying);
    // Camera sát lưng thì ẩn mình đi, tránh nhìn từ trong đầu nhân vật.
    this.selfAvatar.root.visible = this.orbit.reach > 1.3;
    this.env.follow(pos);
    this.hud.setFlying(s.flying);
  }

  private bigBodies(pos: THREE.Vector3): Body[] {
    const out: Body[] = [];
    for (const { view: v } of this.entities.values()) {
      if (!(v instanceof MonsterView) || v.dead || !v.root.visible || v.def.scale < 1.6) continue;
      const p = v.root.position;
      if (Math.abs(p.x - pos.x) < 40 && Math.abs(p.z - pos.z) < 40) out.push({ x: p.x, z: p.z, r: v.def.scale * 0.75, top: p.y + v.def.scale * 1.5 });
    }
    return out;
  }

  private renderEntities(dt: number, now: number): void {
    const renderTick = this.renderTickAt(now);
    for (const e of this.entities.values()) {
      const b = e.buffer;
      if (b.length === 0) continue;
      let sample: Sample;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].tick > renderTick) i--;
      if (i > 0 && b[i].tick > renderTick) {
        const p = b[i - 1];
        const n = b[i];
        const t = (renderTick - p.tick) / (n.tick - p.tick);
        sample = {
          tick: renderTick,
          x: lerp(p.x, n.x, t),
          y: lerp(p.y, n.y, t),
          z: lerp(p.z, n.z, t),
          yaw: lerpAngle(p.yaw, n.yaw, t),
          flags: n.flags,
          hp: n.hp,
        };
      } else {
        sample = renderTick < b[0].tick ? b[0] : b[b.length - 1];
      }
      const pos = new THREE.Vector3(sample.x, sample.y, sample.z);
      if (e.view instanceof Avatar) pos.y = (e.rise ??= new Rise()).step(pos.y, (sample.flags & FLAG_FLYING) !== 0, dt);
      const moved = Math.hypot(pos.x - e.lastPos.x, pos.z - e.lastPos.z);
      e.speed = lerp(e.speed, dt > 0 ? moved / dt : 0, 1 - Math.exp(-10 * dt));
      e.lastPos.copy(pos);
      e.yaw = lerpAngle(e.yaw, sample.yaw, 1 - Math.exp(-14 * dt));
      e.view.root.position.copy(pos);
      e.view.root.rotation.y = e.yaw;
      // Quái ngoài tầm vẽ cây chỉ còn là chấm nhỏ: khỏi vẽ, trừ con đang chọn và boss.
      if (e.view instanceof MonsterView) e.view.root.visible = !!e.view.def.boss || e.view.id === this.targetId || pos.distanceToSquared(this.selfAvatar.root.position) < GFX[this.preset].trees ** 2;
      e.view.dead = (sample.flags & FLAG_DEAD) !== 0;
      if (e.view instanceof Avatar) {
        e.view.setPk((sample.flags & FLAG_PK) !== 0);
        e.view.setForm((sample.flags >> FORM_SHIFT) & 3);
      } else if (e.view instanceof MonsterView) {
        e.view.setStance((sample.flags & FLAG_STANCE) !== 0);
        e.view.setHabit(sample.flags & FLAG_REST ? 'rest' : sample.flags & FLAG_FORAGE ? 'forage' : null);
        e.view.setLeader((sample.flags & FLAG_LEADER) !== 0);
        e.view.setDecoy((sample.flags & FLAG_DECOY) !== 0);
      }
      e.view.setHp(sample.hp);
      if (e.snapFrom !== null && renderTick > e.snapFrom) {
        e.snapFrom = null;
        if (e.view instanceof Avatar) e.view.snapPose();
      }
      // Dừng hình entity nếu chính nó là đối thủ trong đòn vừa tới (4.6).
      const edt = this.hitFx.isStoppedFor(e.view.id) ? 0 : dt;
      if (e.view instanceof Avatar) {
        e.view.setLookCandidates(this.lookCandsFor(e.view));
        e.view.update(
          edt,
          {
            speed: e.speed,
            flying: (sample.flags & FLAG_FLYING) !== 0,
            grounded: (sample.flags & FLAG_GROUNDED) !== 0,
            vy: 0,
            casting: (sample.flags & FLAG_CASTING) !== 0,
            combat: (sample.flags & FLAG_COMBAT) !== 0,
            stealth: (sample.flags & FLAG_STEALTH) !== 0,
            meditation: (sample.flags & FLAG_MEDITATE) !== 0,
          },
          this.time,
        );
      } else {
        e.view.update(edt, e.speed, this.time);
      }
    }
  }

  private renderTarget(): void {
    const v = this.targetView();
    if (!v) {
      this.selectRing.visible = false;
      this.combatUi.setTarget(null);
      return;
    }
    const hostile = this.isHostile(v);
    const ring = this.selectRing;
    ring.visible = true;
    ring.position.copy(v.root.position).add(new THREE.Vector3(0, 0.08, 0));
    const r = v instanceof MonsterView ? 0.9 * v.def.scale : 0.7;
    ring.scale.setScalar(r);
    (ring.material as THREE.MeshBasicMaterial).color.set(hostile ? 0xff4040 : v.dead ? 0x888888 : 0x5cff7a);

    let info: TargetInfo;
    if (v instanceof MonsterView) {
      info = {
        id: v.id,
        name: v.displayName,
        level: v.level,
        hpPct: v.hpPct,
        hostile,
        dead: v.dead,
        subtitle: v instanceof SummonView ? 'Đơn vị triệu hồi' :
          `${v.def.boss ? 'Thủ lĩnh' : 'Quái'} · ${attacksOnSight(v.def, v.level) ? 'Chủ động tấn công' : 'Không đánh trước'}`,
      };
    } else {
      const a = v as Avatar;
      const hp = a === this.selfAvatar && this.me ? Math.round((this.me.hp / this.me.maxHp) * 100) : a.hpPct;
      info = {
        id: a.id,
        name: a.displayName,
        level: a.level,
        hpPct: hp,
        hostile,
        dead: a.dead,
        subtitle: `${a.info.guild ? `«${a.info.guild}» · ` : ''}${a.sect.name} · ${FACTION_NAMES[a.sect.faction]}${a.pk ? ' · ⚔ PK' : ''}${this.partyIds.has(a.id) && a !== this.selfAvatar ? ' · Đồng đội' : ''}`,
        actions: a === this.selfAvatar ? undefined : this.playerActions(a),
      };
    }
    this.combatUi.setTarget({ ...info, element: this.elementOf(v) });
  }

  private updateStats(dt: number, now: number): void {
    this.frameMs = dt * 1000;
    this.frameCount++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = this.frameCount / this.fpsTimer;
      this.frameCount = 0;
      this.fpsTimer = 0;
    }
    const lb = this.lastBytes;
    if (now - lb.at >= 1000) {
      lb.inRate = ((this.conn.bytesIn - lb.in) * 1000) / (now - lb.at);
      lb.outRate = ((this.conn.bytesOut - lb.out) * 1000) / (now - lb.at);
      lb.in = this.conn.bytesIn;
      lb.out = this.conn.bytesOut;
      lb.at = now;
    }
    const s = this.state;
    this.hud.setCoords(s.x, s.y, s.z);
    if (!this.debug.visible) return;
    const info = this.renderer.info.render;
    const memory = this.renderer.info.memory;
    const textureEstimate = estimateTextureMemory(this.scene, memory.textures, textureCache.values());
    const textureMb = textureEstimate.bytes / (1024 * 1024);
    const weather = this.weatherStates.get(this.currentZoneId) ?? DEFAULT_WEATHER;
    const sky = skyState(gameHours(this.conn.serverNow(), this.dayMinutes, this.tz), weather);
    let monsters = 0;
    for (const e of this.entities.values()) if (e.view.kind === 'monster') monsters++;
    this.debug.update({
      'FPS': this.fps.toFixed(0),
      'Frame': `${this.frameMs.toFixed(2)} ms`,
      'Ping': `${this.ping.toFixed(0)} ms`,
      'Chất lượng': `${GFX[this.preset].name} · độ nét ${Math.round(this.post.scale * 100)}%`,
      'Tick server': String(this.serverTick),
      'Vị trí': `${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)}`,
      'Trạng thái': this.me?.dead ? 'Trọng thương' : s.flying ? 'Ngự kiếm' : s.grounded ? 'Trên mặt đất' : 'Trên không',
      'Input chờ xác nhận': String(this.pending.length),
      'Lệch đối chiếu gần nhất': `${this.lastCorrection.toFixed(3)} m`,
      'Người chơi / quái gần': `${this.roster.size} / ${monsters}`,
      'Mục tiêu': this.targetId === null ? '—' : String(this.targetId),
      'Hiệu ứng đang chạy': `${this.fx.count} (hạt: ${this.fx.particles})`,
      'Hạt kỹ năng': `${this.fx.particles} / ${this.quality === 'high' ? 6000 : 2500}`,
      'Đèn kỹ năng': `${this.fx.dynamicLights} / ${this.quality === 'high' ? 4 : 0}`,
      'Giọng kỹ năng': `${audio.voiceCount} / 24`,
      'LOD full/reduced': `${this.lodCounts.full} / ${this.lodCounts.reduced}`,
      'LOD proxy/hidden': `${this.lodCounts.proxy} / ${this.lodCounts.hidden}`,
      'Draw calls': String(info.calls),
      'Tam giác': info.triangles.toLocaleString('vi-VN'),
      'Geometry / Texture': `${memory.geometries} / ${memory.textures}`,
      'Texture ước tính': `${textureMb.toFixed(1)} MB (${textureEstimate.known}/${textureEstimate.total} biết cỡ)`,
      'Near Shadow GPU': this.nearShadow.gpuStatus,
      'Blob shadow': String(this.nearShadow.blobCount),
      'Thời tiết': `${weather.kind} (${Math.round(weather.intensity * 100)}%)`,
      'Địa hình / đá': `${this.trailsCount} đường / ${this.rockCount} đá (${this.rockColliderCount} có va chạm, ${this.quality === 'high' ? 'bóng Cao' : 'không bóng'})`,
      'Trời': sky.stars > 0.5 ? 'Đêm' : sky.sunIntensity > 0.5 ? 'Trưa' : 'Hạng/dao',
      'Băng thông': `↓ ${(lb.inRate / 1024).toFixed(1)} KB/s  ↑ ${(lb.outRate / 1024).toFixed(1)} KB/s`,
    });
  }

  private onResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.post.resize(window.innerWidth, window.innerHeight);
  };
}
