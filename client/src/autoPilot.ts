import * as THREE from 'three';
import { LOOT } from '../../shared/data/loot';
import { SPAWN_ZONES, getMonster } from '../../shared/data/monsters';
import { npcPlaces } from './npcPlaces';
import { NPC_INTERACT_RANGE, getNpc } from '../../shared/data/npcs';
import {
  QUESTS,
  getQuest,
  objectiveProgress,
  objectiveTarget,
  questAvailability,
  type QuestDef,
} from '../../shared/data/quests';
import { basicAttack, sectSkills } from '../../shared/data/skills';
import { isReady } from '../../shared/breakthrough';
import { countItem } from '../../shared/inventory';
import { findPath, lineWalkable, type Pt } from '../../shared/pathfinding';
import type { ClientMessage, SelfCombat } from '../../shared/protocol';
import type { Heightfield } from '../../shared/terrain';
import { bondLevelOf } from './ui/kinUi';
import type { UiState } from './ui/inventoryUi';
import { isComplete } from './ui/questUi';
import { esc } from './ui/window';

/** Quái đang thấy, đã lọc quái còn sống. */
export interface AutoMonster {
  id: number;
  defId: string;
  x: number;
  z: number;
  level: number;
  boss: boolean;
}

/** Những gì chế độ tự động cần từ Game. Giữ gọn để kiểm thử / thay thế dễ. */
export interface AutoHost {
  hf: Heightfield;
  scene: THREE.Scene;
  ui: UiState;
  pos(): { x: number; y: number; z: number; flying: boolean };
  level(): number;
  sectId(): string;
  me(): SelfCombat | null;
  nowTick(): number;
  monsters(): AutoMonster[];
  send(msg: ClientMessage): void;
  setTarget(id: number | null): void;
  hasPotion(kind: 'hp' | 'mp'): boolean;
  usePotion(kind: 'hp' | 'mp'): void;
  /** Người chơi đang tự bấm phím di chuyển. */
  manualInput(): boolean;
  notify(text: string): void;
}

/** Lệnh di chuyển Game đưa vào input mỗi bước mô phỏng. */
export interface AutoCommand {
  mz: number;
  camYaw: number;
  jump: boolean;
  down: boolean;
}

type Goal =
  | { kind: 'npc'; npc: string; act: 'talk' | 'accept' | 'turnin'; q: QuestDef; quest: string }
  | { kind: 'hunt'; monster: string; quest: string; grind: boolean }
  | { kind: 'done'; text: string };

const ARRIVE_NPC = Math.min(4.5, NPC_INTERACT_RANGE - 1);
/** Treo máy tại chỗ: đánh quái trong bán kính này quanh điểm bật. */
export const FARM_RADIUS = 25;
/** Đuổi quá xa điểm treo thì bỏ con đó, quay về. */
const FARM_LEASH = FARM_RADIUS + 10;

/** quest: tự làm nhiệm vụ (Q). farm: đứng một chỗ đánh quái quanh đó (Z). */
export type AutoMode = 'quest' | 'farm';

/** Mục tiêu đang cần cho nhiệm vụ: quái nào phải đánh (kể cả quái rơi vật phẩm thu thập). */
function huntMonster(q: QuestDef, st: UiState): string | null {
  const prog = objectiveProgress(q, st.quests.active[q.id] ?? [], (id) => countItem(st.bag, id));
  for (let i = 0; i < q.objectives.length; i++) {
    const o = q.objectives[i];
    if (prog[i] >= objectiveTarget(o) || o.type === 'talk' || o.type === 'field') continue;
    if (o.type === 'kill') return o.monster;
    const src = Object.entries(LOOT).find(([, t]) => t.drops.some((d) => d.item === o.item))?.[0];
    if (src) return src;
  }
  return null;
}

/** Vùng cày cấp phù hợp: vùng thường (không thủ lĩnh) có cấp thấp nhất không vượt quá cấp người chơi, cao nhất có thể. */
function grindMonster(level: number): string {
  let best = SPAWN_ZONES[0];
  for (const z of SPAWN_ZONES) {
    if (getMonster(z.monsterId)?.boss) continue;
    if (z.minLevel <= level + 1 && z.minLevel >= best.minLevel) best = z;
  }
  return best.monsterId;
}

/**
 * Chế độ tự động (phím Q): tự nhận nhiệm vụ, tự chạy tới NPC / vùng quái bằng đường đi bộ tránh vật cản,
 * tự chọn và đánh quái, tự về trả nhiệm vụ. Mọi hành động vẫn đi qua giao thức thường (input, skill, auto, talk, qaccept,
 * qturnin) nên server kiểm tra như với người chơi thật. Tự dừng khi người chơi tự bấm phím di chuyển, khi chết hoặc khi hết việc.
 */
export class AutoPilot {
  active = false;
  mode: AutoMode = 'quest';
  /** Điểm treo máy của chế độ farm. */
  private anchor: Pt = { x: 0, z: 0 };
  /** Chỉ đi tới một điểm rồi dừng (dẫn tới lôi đài). */
  private walk: { to: () => Pt; label: string } | null = null;
  private ring: THREE.Mesh;
  /** Lệnh di chuyển hiện tại; null nếu không cần di chuyển. */
  cmd: AutoCommand | null = null;

  private goal: Goal | null = null;
  private planT = 0;
  private path: Pt[] | null = null;
  private pathDest: Pt = { x: 0, z: 0 };
  private repathT = 0;
  private pathFails = 0;
  private target: AutoMonster | null = null;
  private skillT = 0;
  private autoSentT = 0;
  private potionT = 0;
  private actT = 0;
  private actTries = 0;
  private actKey = '';
  private stuckT = 0;
  private stuckFrom: Pt = { x: 0, z: 0 };
  private stuckCount = 0;
  private jumpT = 0;
  private line: THREE.Line;
  private panel: HTMLElement;
  private lastHtml = '';

  constructor(private host: AutoHost, root: HTMLElement) {
    this.panel = document.createElement('div');
    this.panel.className = 'auto-panel';
    this.panel.addEventListener('click', () => this.toggle());
    root.appendChild(this.panel);

    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 64), 3));
    geo.setDrawRange(0, 0);
    this.line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.line.renderOrder = 999;
    this.line.frustumCulled = false;
    this.line.visible = false;
    host.scene.add(this.line);

    // Vòng tròn đánh dấu vùng treo máy.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(FARM_RADIUS - 0.25, FARM_RADIUS, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x6ee07a, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.ring.visible = false;
    host.scene.add(this.ring);
    this.render('', '');
  }

  /** Bật / tắt một chế độ. Đang chạy chế độ kia thì chuyển sang chế độ này. */
  toggle(mode: AutoMode = this.mode): void {
    if (this.active && this.mode === mode) this.stop('Đã tắt tự động.');
    else this.start(mode);
  }

  /** Tự đi tới một điểm rồi dừng. */
  /** `dest` là hàm khi đích biết đi (NPC tuần tra). */
  travelTo(dest: Pt | (() => Pt), label: string): void {
    this.start('quest', `Tự đi tới ${label.toLowerCase()} (Q hoặc phím di chuyển để dừng).`);
    if (this.active) this.walk = { to: typeof dest === 'function' ? dest : () => dest, label };
  }

  start(mode: AutoMode = 'quest', note?: string): void {
    this.walk = null;
    if (this.host.me()?.dead) return this.host.notify('Bạn đã trọng thương, không bật tự động được.');
    this.active = true;
    this.mode = mode;
    const p = this.host.pos();
    this.anchor = { x: p.x, z: p.z };
    this.ring.visible = mode === 'farm';
    this.ring.position.set(p.x, this.host.hf.heightAt(p.x, p.z) + 0.15, p.z);
    this.goal = null;
    this.planT = 0;
    this.path = null;
    this.target = null;
    this.pathFails = 0;
    this.stuckCount = 0;
    this.actKey = '';
    this.line.visible = true;
    this.host.notify(
      note ? note : mode === 'farm'
        ? `Bật treo máy: tự đánh quái trong ${FARM_RADIUS} m quanh đây (Z hoặc phím di chuyển để dừng).`
        : 'Bật tự động làm nhiệm vụ (Q hoặc phím di chuyển để dừng).',
    );
  }

  stop(reason?: string): void {
    const was = this.active;
    this.active = false;
    this.cmd = null;
    this.goal = null;
    this.path = null;
    this.target = null;
    this.line.visible = false;
    this.ring.visible = false;
    this.render('', '');
    if (was && reason) this.host.notify(reason);
  }

  dispose(): void {
    this.host.scene.remove(this.line, this.ring);
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.line.geometry.dispose();
    (this.line.material as THREE.Material).dispose();
    this.panel.remove();
  }

  // ======================= Vòng lặp =======================

  update(dt: number): void {
    this.cmd = null;
    if (!this.active) return;
    const me = this.host.me();
    if (me?.dead) return this.stop('Bạn đã trọng thương, dừng tự động.');
    if (me?.journey?.trial || me?.cult?.trib) return this.stop('Đang trong thử thách. Tự điều khiển rồi bật lại sau.');
    if (this.host.manualInput()) return this.stop('Đã dừng tự động vì bạn tự di chuyển.');

    if (this.mode === 'farm') {
      this.guard(dt, me);
      if (!this.active) return;
      this.doFarm(dt, me);
      this.checkStuck(dt);
      this.updateLine();
      return;
    }

    if (this.walk) {
      const p = this.host.pos();
      const to = this.walk.to();
      const d = Math.hypot(to.x - p.x, to.z - p.z);
      if (d < 2 && !p.flying) return this.stop('Đã tới ' + this.walk.label.toLowerCase() + '.');
      if (!this.questFlight(to, 2, this.walk.label, this.walk.label)) {
        this.steer(to, dt);
        this.render(this.walk.label, `Đang đi · ${Math.round(d)} m`);
      }
      this.checkStuck(dt);
      this.updateLine();
      return;
    }

    this.planT -= dt;
    if (!this.goal || this.planT <= 0) {
      const g = this.plan();
      if (this.goalKey(g) !== this.goalKey(this.goal)) {
        this.path = null;
        this.target = null;
        this.actKey = '';
      }
      this.goal = g;
      this.planT = 0.4;
    }
    const goal = this.goal;
    if (!goal || goal.kind === 'done') return this.stop(goal?.kind === 'done' ? goal.text : 'Không có việc để làm.');

    this.guard(dt, me);
    if (!this.active) return;
    if (goal.kind === 'npc') this.doNpc(goal, dt);
    else this.doHunt(goal, dt, me);
    this.checkStuck(dt);
    this.updateLine();
  }

  private goalKey(g: Goal | null): string {
    if (!g) return '';
    if (g.kind === 'npc') return `npc:${g.npc}:${g.act}:${g.q.id}`;
    if (g.kind === 'hunt') return `hunt:${g.monster}`;
    return 'done';
  }

  // ======================= Chọn việc =======================

  private plan(): Goal {
    const st = this.host.ui;
    const active = Object.keys(st.quests.active)
      .map((id) => getQuest(id))
      .filter((q): q is QuestDef => !!q);
    // 1. Đã xong thì về trả.
    for (const q of active) if (isComplete(st, q)) return { kind: 'npc', npc: q.turnIn, act: 'turnin', q, quest: q.name };
    // 2. Mục tiêu "gặp NPC" chưa xong.
    for (const q of active) {
      const prog = st.quests.active[q.id] ?? [];
      const i = q.objectives.findIndex((o, k) => o.type === 'talk' && !prog[k]);
      const o = q.objectives[i];
      if (o && o.type === 'talk') return { kind: 'npc', npc: o.npc, act: 'talk', q, quest: q.name };
    }
    // 3. Đi săn quái cho nhiệm vụ đang làm.
    for (const q of active) {
      const m = huntMonster(q, st);
      if (m) return { kind: 'hunt', monster: m, quest: q.name, grind: false };
    }
    // Việc thực địa cần người chơi tự quan sát và phản ứng.
    const field = active.find((q) => q.objectives.some((o) => o.type === 'field'));
    if (field) return { kind: 'done', text: `«${field.name}» phải tự tay làm. ${field.hint} Mở bản đồ để xem đường.` };
    if (active.length > 0) return { kind: 'done', text: 'Không xác định được việc cần làm cho nhiệm vụ đang có, dừng tự động.' };
    // 4. Chưa có nhiệm vụ nào: nhận cái kế tiếp.
    const level = this.host.level();
    const next = QUESTS.find((q) => !questAvailability(q, st.quests, level, bondLevelOf(st)));
    if (next) return { kind: 'npc', npc: next.giver, act: 'accept', q: next, quest: next.name };
    // 5. Đã chạm bình cảnh: cày thêm không lên cấp, để người chơi tự độ kiếp.
    if (isReady(level, st.exp)) return { kind: 'done', text: 'Tu vi đã viên mãn. Nhấn P để chuẩn bị đột phá.' };
    // 6. Còn nhiệm vụ nhưng thiếu cấp: cày cấp.
    const locked = QUESTS.find((q) => !q.bond && !st.quests.done.includes(q.id) && (!q.requires || st.quests.done.includes(q.requires)));
    if (locked) return { kind: 'hunt', monster: grindMonster(level), quest: `Cày cấp ${locked.level} để nhận «${locked.name}»`, grind: true };
    return { kind: 'done', text: 'Đã hoàn thành hết nhiệm vụ hiện có. Dừng tự động.' };
  }

  // ======================= Đi tới NPC và làm việc =======================

  private doNpc(goal: Extract<Goal, { kind: 'npc' }>, dt: number): void {
    const npc = getNpc(goal.npc)!;
    const p = this.host.pos();
    const at = npcPlaces.at(npc.id);
    const d = Math.hypot(at.x - p.x, at.z - p.z);
    const verb = goal.act === 'accept' ? 'nhận' : goal.act === 'turnin' ? 'trả' : 'gặp';
    if (this.questFlight(at, ARRIVE_NPC, goal.quest, npc.name)) return;
    if (d > ARRIVE_NPC) {
      this.steer({ x: at.x, z: at.z }, dt);
      this.render(goal.quest, `Đi tới ${npc.name} để ${verb} nhiệm vụ · ${Math.round(d)} m`);
      return;
    }
    this.render(goal.quest, `Đang ${verb} nhiệm vụ ở ${npc.name}…`);
    const key = `${goal.act}:${goal.q.id}`;
    if (key !== this.actKey) {
      this.actKey = key;
      this.actTries = 0;
      this.actT = 0;
    }
    this.actT -= dt;
    if (this.actT > 0) return;
    if (this.actTries >= 5) return this.stop(`Không ${verb} được «${goal.q.name}» (túi đầy hoặc chưa đủ điều kiện?). Dừng tự động.`);
    this.actTries++;
    this.actT = 1.2;
    this.host.send({ t: 'talk', npc: npc.id });
    if (goal.act === 'accept') this.host.send({ t: 'qaccept', q: goal.q.id });
    if (goal.act === 'turnin') this.host.send({ t: 'qturnin', q: goal.q.id });
  }

  // ======================= Săn quái =======================

  private doHunt(goal: Extract<Goal, { kind: 'hunt' }>, dt: number, me: SelfCombat | null): void {
    const p = this.host.pos();
    const def = getMonster(goal.monster);
    const name = def?.name ?? goal.monster;
    const alive = this.host.monsters().filter((m) => m.defId === goal.monster);
    if (def?.boss) {
      const gate = alive[0] ?? SPAWN_ZONES.find(z => z.monsterId === goal.monster);
      if (!gate || Math.hypot(gate.x - p.x, gate.z - p.z) <= def.aggroRange + 8) {
        this.host.send({ t: 'auto', d: null });
        return this.stop('Thử thách ' + name + ' · Tự chọn mục tiêu và đánh. Nhấn Q sau khi thắng để trả nhiệm vụ.');
      }
      this.steer(gate, dt);
      this.render(goal.quest, 'Đến rìa vùng thử thách · ' + name);
      return;
    }

    // Giữ mục tiêu cũ nếu còn sống, không thì chọn con gần nhất.
    let t = this.target ? alive.find((m) => m.id === this.target!.id) ?? null : null;
    if (!t) {
      let bd = Infinity;
      for (const m of alive) {
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bd) [t, bd] = [m, d];
      }
      this.target = t;
      this.host.setTarget(t ? t.id : null);
      this.autoSentT = 0;
    } else {
      this.target = t;
    }

    if (!t) {
      // Chưa thấy con nào: tới giữa vùng quái gần nhất và chờ quái hồi sinh.
      let zone = null as (typeof SPAWN_ZONES)[number] | null;
      let bd = Infinity;
      for (const z of SPAWN_ZONES) {
        if (z.monsterId !== goal.monster) continue;
        const d = Math.hypot(z.x - p.x, z.z - p.z);
        if (d < bd) [zone, bd] = [z, d];
      }
      if (!zone) return this.stop(`Không biết ${name} ở đâu. Dừng tự động.`);
      if (this.questFlight(zone, zone.radius * 0.5, goal.quest, 'vùng ' + name)) return;
      if (bd > zone.radius * 0.5) {
        this.steer({ x: zone.x, z: zone.z }, dt);
        this.render(goal.quest, `Đi tới vùng ${name} · ${Math.round(bd)} m`);
      } else {
        this.render(goal.quest, `Chờ ${name} xuất hiện…`);
      }
      return;
    }

    this.fight(t, dt, me, goal.quest, `${name} Cấp ${t.level}${this.questProgressText(goal)}`);
  }

  // ======================= Treo máy tại chỗ =======================

  private doFarm(dt: number, me: SelfCombat | null): void {
    const p = this.host.pos();
    const a = this.anchor;
    const fromAnchor = (m: { x: number; z: number }) => Math.hypot(m.x - a.x, m.z - a.z);
    const alive = this.host.monsters().filter(m => !m.boss);

    let t = this.target ? alive.find((m) => m.id === this.target!.id) ?? null : null;
    if (t && fromAnchor(t) > FARM_LEASH) t = null; // chạy xa quá thì bỏ
    if (!t) {
      let bd = Infinity;
      for (const m of alive) {
        if (fromAnchor(m) > FARM_RADIUS) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bd) [t, bd] = [m, d];
      }
      if (t?.id !== this.target?.id) {
        this.host.setTarget(t ? t.id : null);
        this.autoSentT = 0;
      }
      if (!t && this.target) this.host.send({ t: 'auto', d: null });
    }
    this.target = t;

    if (!t) {
      const back = Math.hypot(p.x - a.x, p.z - a.z);
      if (back > 3) {
        this.steer(a, dt);
        this.render('Treo máy tại chỗ', `Quay về điểm treo · ${Math.round(back)} m`);
      } else {
        this.path = null;
        this.render('Treo máy tại chỗ', `Chờ quái trong ${FARM_RADIUS} m xuất hiện…`);
      }
      return;
    }
    this.fight(t, dt, me, 'Treo máy tại chỗ', `${getMonster(t.defId)?.name ?? ''} Cấp ${t.level}`);
  }

  /** Áp sát mục tiêu tới tầm đánh thường, bật đánh thường, ra kỹ năng. */
  private fight(t: AutoMonster, dt: number, me: SelfCombat | null, title: string, label: string): void {
    const p = this.host.pos();
    const basic = basicAttack(this.host.sectId());
    const stand = Math.max(1.5, Math.min(basic.range * 0.8, 14));
    if (this.questFlight(t, stand, title, label)) return;
    const dist = Math.hypot(t.x - p.x, t.z - p.z);
    this.render(title, `${dist > stand ? 'Tiến tới' : 'Đang đánh'} ${label} · ${Math.round(dist)} m`);

    // Bật đánh thường sớm: server tự đánh khi vào tầm.
    this.autoSentT -= dt;
    if (me && me.auto !== t.id && this.autoSentT <= 0) {
      this.host.send({ t: 'auto', d: t.id });
      this.autoSentT = 1;
    }
    // Dừng khi vào tầm; đi tiếp khi mục tiêu chạy xa.
    if (dist > stand) this.steer({ x: t.x, z: t.z }, dt);
    else this.path = null;
    if (dist <= basic.range + 8) this.useSkills(dt, me, t, dist);
  }

  private questProgressText(goal: Extract<Goal, { kind: 'hunt' }>): string {
    if (goal.grind) return '';
    const st = this.host.ui;
    const q = Object.keys(st.quests.active)
      .map((id) => getQuest(id))
      .find((x) => x && x.name === goal.quest);
    if (!q) return '';
    const prog = objectiveProgress(q, st.quests.active[q.id] ?? [], (id) => countItem(st.bag, id));
    const i = q.objectives.findIndex((o, k) => o.type !== 'talk' && prog[k] < objectiveTarget(o));
    return i < 0 ? '' : ` (${prog[i]}/${objectiveTarget(q.objectives[i])})`;
  }

  /** Ra chiêu theo hồi chiêu: duyệt kỹ năng tấn công, dùng cái đầu tiên sẵn sàng. */
  private useSkills(dt: number, me: SelfCombat | null, t: AutoMonster, dist: number): void {
    this.skillT -= dt;
    if (this.skillT > 0 || !me || me.cast) return;
    const now = this.host.nowTick();
    if (me.gcd > now) return;
    const level = this.host.level();
    for (const sk of sectSkills(this.host.sectId(), me.dao)) {
      if (sk.slot === 0 || level < sk.unlockLevel) continue;
      if (sk.effects.some(e => e.type === 'resource_cost' && e.amount > (me.resource?.value ?? 0))) continue;
      if ((me.cds[sk.id] ?? 0) > now || me.mp < sk.mpCost) continue;
      if (!sk.effects.some((e) => e.type === 'damage' || e.type === 'dot')) continue;
      let d: number | null = null;
      if (sk.target === 'enemy' || sk.target === 'enemy_area') {
        if (dist > sk.range - 0.5) continue;
        d = t.id;
      } else if (sk.target === 'self_area') {
        if (dist > (sk.radius ?? 0) + 0.5) continue;
      } else continue;
      this.host.send({ t: 'skill', sk: sk.id, d });
      this.skillT = 0.3;
      return;
    }
    this.skillT = 0.25;
  }

  /** Uống thuốc khi yếu; quá yếu mà hết thuốc thì dừng cho an toàn. */
  private guard(dt: number, me: SelfCombat | null): void {
    this.potionT -= dt;
    if (!me) return;
    const hp = me.hp / me.maxHp;
    if (hp < 0.45 && this.potionT <= 0 && this.host.hasPotion('hp')) {
      this.host.usePotion('hp');
      this.potionT = 3;
    } else if (me.maxMp > 0 && me.mp / me.maxMp < 0.15 && this.potionT <= 0 && this.host.hasPotion('mp')) {
      this.host.usePotion('mp');
      this.potionT = 3;
    }
    if (hp < 0.25 && !this.host.hasPotion('hp')) {
      this.host.send({ t: 'auto', d: null });
      this.stop('Máu quá thấp và hết đan hồi sinh lực, dừng tự động để tránh chết.');
    }
  }

  // ======================= Di chuyển =======================

  /** Q giữ ngự kiếm đến khi vào tầm, rồi chờ hạ cánh trước khi tương tác. */
  private questFlight(dest: Pt, range: number, title: string, label: string): boolean {
    const p = this.host.pos();
    if (this.mode !== 'quest' || !p.flying) return false;
    const dx = dest.x - p.x;
    const dz = dest.z - p.z;
    const distance = Math.hypot(dx, dz);
    const landing = distance <= range;
    this.path = landing ? null : [{ x: dest.x, z: dest.z }];
    this.repathT = 0;
    this.pathFails = 0;
    this.jumpT = 0;
    this.cmd = {
      mz: landing ? 0 : 1,
      camYaw: Math.atan2(-dx, -dz),
      jump: false,
      down: landing,
    };
    this.render(title, landing ? 'Đang hạ kiếm…' : `Ngự kiếm tới ${label} · ${Math.round(distance)} m`);
    return true;
  }

  /** Đi tới điểm đích theo đường đi bộ. Đặt `cmd`; Game đưa vào input. */
  private steer(dest: Pt, dt: number): void {
    const p = this.host.pos();
    if (p.flying) {
      this.cmd = { mz: 0, camYaw: 0, jump: false, down: true }; // hạ kiếm trước khi đi bộ
      return;
    }
    this.repathT -= dt;
    const near = Math.hypot(dest.x - p.x, dest.z - p.z) < 14 && lineWalkable(this.host.hf, p, dest);
    const need = !this.path || Math.hypot(dest.x - this.pathDest.x, dest.z - this.pathDest.z) > 3 || this.repathT <= 0;
    if (need) {
      this.pathDest = { x: dest.x, z: dest.z };
      this.repathT = 2.5;
      this.path = near ? [{ x: dest.x, z: dest.z }] : findPath(this.host.hf, p, dest);
      if (!this.path) {
        this.repathT = 1.5;
        if (++this.pathFails >= 3) {
          const fly = this.host.level() >= 20 ? ' Thử ngự kiếm (F) bay qua.' : '';
          return this.stop(`Không tìm được đường đi bộ tới đó (bị hồ hoặc vách núi chặn).${fly}`);
        }
        return;
      }
      this.pathFails = 0;
    }
    const path = this.path!;
    while (path.length > 1 && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 1.6) path.shift();
    const wp = path[0] ?? dest;
    const dx = wp.x - p.x;
    const dz = wp.z - p.z;
    // Theo quy ước movement.ts: hướng đi khi tiến = (-sin(camYaw), -cos(camYaw)).
    this.cmd = { mz: 1, camYaw: Math.atan2(-dx, -dz), jump: this.jumpT > 0, down: false };
    this.jumpT = Math.max(0, this.jumpT - dt);
  }

  /** Đang đi mà không nhúc nhích: nhảy, rồi tìm lại đường, rồi bỏ cuộc. */
  private checkStuck(dt: number): void {
    if (!this.cmd || this.cmd.down) {
      this.stuckT = 0;
      return;
    }
    this.stuckT += dt;
    if (this.stuckT < 1.2) return;
    const p = this.host.pos();
    const moved = Math.hypot(p.x - this.stuckFrom.x, p.z - this.stuckFrom.z);
    this.stuckFrom = { x: p.x, z: p.z };
    this.stuckT = 0;
    if (moved > 0.6) {
      this.stuckCount = 0;
      return;
    }
    this.stuckCount++;
    if (this.stuckCount === 1) this.jumpT = 0.6;
    else if (this.stuckCount < 5) this.path = null;
    else this.stop('Nhân vật bị kẹt, dừng tự động.');
  }

  private updateLine(): void {
    const attr = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const p = this.host.pos();
    const pts: Pt[] = [{ x: p.x, z: p.z }, ...(this.path ?? [])].slice(0, 63);
    pts.forEach((q, i) => {
      const y = this.host.hf.heightAt(q.x, q.z) + 1.2;
      attr.setXYZ(i, q.x, p.flying ? Math.max(p.y, y) : y, q.z);
    });
    attr.needsUpdate = true;
    this.line.geometry.setDrawRange(0, this.cmd ? pts.length : 0);
  }

  // ======================= Hiển thị =======================

  private render(quest: string, step: string): void {
    const idle = '<div class="auto-title off">⚡ <span>[Q]</span> Tự làm nhiệm vụ · <span>[Z]</span> Treo máy</div>';
    const key = this.mode === 'farm' ? 'Z' : 'Q';
    const name = this.mode === 'farm' ? 'TREO MÁY' : 'TỰ ĐỘNG';
    const html = this.active
      ? `<div class="auto-title">⚡ ${name} <span>[${key}] dừng</span></div>${quest ? `<div class="auto-quest">${esc(quest)}</div>` : ''}<div class="auto-step">${esc(step)}</div>`
      : idle;
    if (html !== this.lastHtml) {
      this.panel.innerHTML = html;
      this.panel.classList.toggle('on', this.active);
      this.lastHtml = html;
    }
  }
}
