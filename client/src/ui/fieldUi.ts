import * as THREE from 'three';
import { SIM_HZ } from '../../../shared/constants';
import { getNpc } from '../../../shared/data/npcs';
import { getSect } from '../../../shared/data/sects';
import { ESCORT, ILLUSION, LEAD, SENSE, type CartView, type FieldRunView, type FieldView, type FlowerView, type NodeView } from '../../../shared/field';
import type { Heightfield } from '../../../shared/terrain';
import { proceduralFactory, type CharacterView } from '../entities/modelApi';
import { NpcView } from '../entities/npcView';
import { mergeStatic } from '../world/mergeStatic';

type Pos = { x: number; y: number; z: number };
export interface FieldPrompt { id: string; pick?: number; text: string; ready: boolean }

interface Prop {
  root: THREE.Group;
  /** Phần sáng, đổi theo trạng thái. */
  glow: THREE.MeshStandardMaterial;
  motes?: THREE.Points;
  npc?: NpcView;
  kind: NodeView['kind'];
}

const GOLD = 0xffcf6a, JADE = 0x59f0bd, BLUE = 0x8fc4ff, PINK = 0xff9fcf;
const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

/** Vẽ vật ngoài thực địa, gợi ý phím E và bảng nhỏ của việc đang làm. Kết quả luôn do máy chủ quyết định. */
export class FieldUi {
  private root = new THREE.Group();
  private props = new Map<string, Prop>();
  private card = document.createElement('section');
  private cardText = '';
  private flowers = new THREE.Group();
  private flowerKey = '';
  private petals: { head: THREE.Object3D; still: boolean; seed: number }[] = [];
  private ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private aim: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  private cart = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private driver?: CharacterView;
  private lamps: { root: THREE.Group; glow: THREE.MeshStandardMaterial }[] = [];
  private boltHit = 0;
  view: FieldView | null = null;

  constructor(
    scene: THREE.Scene,
    private hf: Heightfield,
    ui: HTMLElement,
    private danger: (x: number, z: number, r: number, hit: number) => void,
  ) {
    const line = (r: number) => new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: JADE, transparent: true, depthWrite: false }));
    this.ring = line(1);
    this.aim = line(0.55);
    this.ring.visible = this.aim.visible = this.cart.visible = false;
    this.root.add(this.flowers, this.ring, this.aim, this.cart);
    scene.add(this.root);
    this.buildCart();
    this.card.className = 'panel field-card';
    this.card.hidden = true;
    ui.append(this.card);
  }

  // ---------- Dựng vật ----------

  private ground(o: THREE.Object3D, [x, z]: readonly [number, number], lift = 0): void {
    o.position.set(x, this.hf.heightAt(x, z) + lift, z);
  }

  private motes(color: number, n: number, radius: number, height: number): THREE.Points {
    const at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = radius * Math.sqrt((i + 0.5) / n);
      at.set([Math.cos(a) * r, (i / n) * height, Math.sin(a) * r], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.13, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  }

  private make(n: NodeView): Prop {
    const root = new THREE.Group();
    const body = new THREE.Group();
    const glow = std(0xffffff, { emissive: GOLD, emissiveIntensity: 0, roughness: 0.4 });
    const prop: Prop = { root, glow, kind: n.kind };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, to: THREE.Object3D = body) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
      return mesh;
    };
    const stone = std(0x7d8088, { flatShading: true, roughness: 0.95 });
    if (n.kind === 'rod') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = add(new THREE.DodecahedronGeometry(0.42), stone, Math.cos(a) * 0.62, 0.16, Math.sin(a) * 0.62);
        r.rotation.set(i, i * 1.7, 0);
      }
      add(new THREE.CylinderGeometry(0.06, 0.13, 5.2, 10), std(0x3d4048, { metalness: 0.8, roughness: 0.45 }), 0, 2.6);
      for (const y of [1.5, 2.7, 3.9]) add(new THREE.TorusGeometry(0.3 - y * 0.03, 0.035, 6, 20).rotateX(Math.PI / 2), std(0xb8733a, { metalness: 0.85, roughness: 0.35 }), 0, y);
      add(new THREE.OctahedronGeometry(0.2), glow, 0, 5.35, 0, root);
    } else if (n.kind === 'lamp') {
      const bronze = std(0x7a5a34, { metalness: 0.7, roughness: 0.5 });
      add(new THREE.CylinderGeometry(0.5, 0.62, 0.3, 8), stone, 0, 0.15);
      const bowl = [[0.12, 0], [0.42, 0.1], [0.5, 0.34], [0.4, 0.5], [0.46, 0.56]].map(([x, y]) => new THREE.Vector2(x, y));
      add(new THREE.LatheGeometry(bowl, 20), bronze, 0, 0.62);
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.05, 0.03, 0.4, 6), bronze, Math.cos(i * 2.09) * 0.28, 0.48, Math.sin(i * 2.09) * 0.28);
      add(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 16), glow, 0, 1.12, 0, root);
      prop.motes = this.motes(PINK, 26, 0.35, 2.4);
      prop.motes.position.y = 1.2;
    } else if (n.kind === 'vein') {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = add(new THREE.DodecahedronGeometry(0.5), stone, Math.cos(a) * 1.9, 0.2, Math.sin(a) * 1.9);
        r.scale.set(0.7, 1.1 + 0.5 * Math.sin(i * 2.1), 0.7);
        r.rotation.y = i;
      }
      // Vết nứt lộ linh khí, tỏa từ tâm.
      for (let i = 0; i < 5; i++) {
        const c = add(new THREE.BoxGeometry(0.12, 0.05, 1.1 + (i % 2) * 0.4), glow, 0, 0.05, 0, root);
        c.rotation.y = (i / 5) * Math.PI * 2 + 0.3;
        c.translateZ(0.75);
      }
      glow.emissive.setHex(JADE);
      prop.motes = this.motes(JADE, 34, 1.5, 3.2);
    } else if (n.kind === 'herb') {
      const leaf = new THREE.ConeGeometry(0.09, 0.75, 4).scale(1, 1, 0.3).translate(0, 0.37, 0);
      for (let i = 0; i < 9; i++) {
        const l = add(leaf, std(0x4f9a6c), 0, 0, 0);
        l.rotation.set(0.35 + (i % 3) * 0.22, i * 0.7, 0, 'YXZ');
      }
      for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.065, 8, 6), glow, Math.cos(i * 1.26) * 0.28, 0.55 + (i % 2) * 0.16, Math.sin(i * 1.26) * 0.28, root);
      glow.emissive.setHex(BLUE);
      root.scale.setScalar(1.35);
      prop.motes = this.motes(BLUE, 30, 0.9, 3.4);
    } else if (n.kind === 'friend') {
      const guard = n.who === 'gate';
      const def = getNpc(guard ? 'ly_tuan_son' : 'thanh_y')!;
      prop.npc = new NpcView({ ...def, name: guard ? 'Đội giữ cổng' : 'Người dân được cứu', title: guard ? 'Phục sẵn trên triền núi' : 'Mang thuốc trả ơn', x: n.at[0], z: n.at[1] }, 0, undefined, guard ? 'guard' : 'wounded');
      prop.npc.root.position.set(0, 0, 0);
    }
    if (body.children.length) mergeStatic(body);
    root.add(body);
    if (prop.motes) root.add(prop.motes);
    if (prop.npc) this.root.add(prop.npc.root);
    this.ground(root, n.at);
    if (prop.npc) this.ground(prop.npc.root, n.at);
    this.root.add(root);
    return prop;
  }

  private buildCart(): void {
    const wood = std(0x8a6040), dark = std(0x55392a), sack = std(0xb9a878), herb = std(0x5c9a5e, { flatShading: true });
    const body = new THREE.Group();
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      body.add(mesh);
      return mesh;
    };
    for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.24, 0.07, 2.5), wood, -0.65 + i * 0.26, 0.88, 0);
    for (const x of [-0.8, 0.8]) {
      for (const y of [1.1, 1.36]) add(new THREE.BoxGeometry(0.06, 0.14, 2.5), wood, x, y, 0);
      for (const z of [-1.2, 0, 1.2]) add(new THREE.BoxGeometry(0.09, 0.72, 0.09), dark, x, 1.16, z);
      const shaft = add(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 7), dark, x * 0.62, 0.92, 2.2);
      shaft.rotation.x = Math.PI / 2;
    }
    const axle = add(new THREE.CylinderGeometry(0.06, 0.06, 2, 8), dark, 0, 0.66, 0);
    axle.rotation.z = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      const s = add(new THREE.IcosahedronGeometry(0.42, 1), sack, (i % 2 ? 0.34 : -0.34), 1.16, -0.8 + Math.floor(i / 2) * 0.72);
      s.scale.set(0.95, 0.72, 0.9);
      add(new THREE.ConeGeometry(0.2, 0.4, 6), herb, s.position.x, 1.56, s.position.z).rotation.z = i % 2 ? 0.3 : -0.3;
    }
    mergeStatic(body);
    this.cart.add(body);
    for (const x of [-0.98, 0.98]) {
      const w = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.06, 7, 28).rotateY(Math.PI / 2), dark);
      w.add(rim);
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.16, 0.06), wood);
        spoke.rotation.x = (i / 4) * Math.PI;
        w.add(spoke);
      }
      w.position.set(x, 0.66, 0);
      this.cart.add(w);
      this.wheels.push(w);
    }
  }

  private lamp(i: number) {
    if (this.lamps[i]) return this.lamps[i];
    const root = new THREE.Group();
    const body = new THREE.Group();
    const wood = std(0x5b3d2b);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), wood);
    post.position.y = 1.3;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), wood);
    arm.position.set(0.3, 2.5, 0);
    body.add(post, arm);
    mergeStatic(body);
    const glow = std(0xe8b35c, { emissive: 0xff9a3d, emissiveIntensity: 0 });
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 9).scale(1, 1.2, 1), glow);
    lantern.position.set(0.6, 2.1, 0);
    root.add(body, lantern);
    const [x, z] = ESCORT.route[i];
    this.ground(root, [x + 2, z + 1.4]);
    this.root.add(root);
    return (this.lamps[i] = { root, glow });
  }

  private bloom(list: readonly FlowerView[]): void {
    this.clearFlowers();
    const petal = new THREE.Shape();
    petal.moveTo(0, 0);
    petal.bezierCurveTo(0.24, 0.14, 0.2, 0.46, 0, 0.56);
    petal.bezierCurveTo(-0.2, 0.46, -0.24, 0.14, 0, 0);
    const shape = new THREE.ShapeGeometry(petal, 8);
    const pink = new THREE.MeshStandardMaterial({ color: 0xffb1d6, emissive: 0x7a2050, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.6 });
    const stem = std(0x4d8a57), heart = std(0xffdf74, { emissive: 0xffb030, emissiveIntensity: 0.6 });
    const shade = new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.62, depthWrite: false });
    list.forEach((f, i) => {
      const g = new THREE.Group();
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.25, 6).translate(0, 0.62, 0), stem);
      const head = new THREE.Group();
      head.position.y = 1.35;
      for (let k = 0; k < f.petals; k++) {
        const p = new THREE.Mesh(shape, pink);
        p.rotation.z = (k / f.petals) * Math.PI * 2;
        // Cánh hẹp lại khi nhiều cánh để luôn có khe hở, đếm được từ xa.
        p.scale.set(Math.min(1, 4.6 / f.petals), 1, 1);
        head.add(p);
      }
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), heart);
      h.position.z = 0.04;
      head.add(h);
      g.add(s, head);
      if (f.shade) {
        const d = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28).rotateX(-Math.PI / 2), shade);
        d.position.y = 0.09;
        g.add(d);
      }
      this.ground(g, f.at);
      this.flowers.add(g);
      this.petals.push({ head, still: f.still, seed: i * 1.9 });
    });
  }

  private clearFlowers(): void {
    this.petals = [];
    this.flowers.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.flowers.clear();
  }

  // ---------- Dữ liệu từ máy chủ ----------

  draw(v: FieldView): void {
    this.view = v;
    const seen = new Set<string>();
    for (const n of v.nodes) {
      if (n.kind === 'beacon' || n.kind === 'cart') continue;
      const key = n.id + (n.who ?? '');
      seen.add(key);
      const p = this.props.get(key) ?? this.make(n);
      this.props.set(key, p);
      p.root.visible = true;
      if (p.npc) p.npc.root.visible = true;
      const on = n.state !== 'locked';
      if (p.kind === 'rod') p.glow.emissiveIntensity = n.state === 'done' ? 2.2 : 0.35;
      if (p.kind === 'lamp') p.glow.emissiveIntensity = n.state === 'done' ? 1.8 : n.state === 'idle' ? 0.3 : 0;
      if (p.kind === 'vein') p.glow.emissiveIntensity = n.state === 'done' ? 2 : on ? 0.9 : 0.25;
      if (p.kind === 'herb') p.glow.emissiveIntensity = n.state === 'idle' ? 1.6 : 0;
      if (p.motes) p.motes.visible = p.kind === 'vein' ? on : p.kind === 'herb' ? n.state === 'idle' : n.state === 'done' || v.run?.id === n.id;
    }
    for (const [key, p] of this.props) if (!seen.has(key)) {
      p.root.visible = false;
      if (p.npc) p.npc.root.visible = false;
    }
    const r = v.run;
    const key = r?.flowers ? JSON.stringify(r.flowers) : '';
    if (key !== this.flowerKey) {
      this.flowerKey = key;
      if (r?.flowers) this.bloom(r.flowers);
      else this.clearFlowers();
    }
    if (r?.bolt && r.bolt.hit !== this.boltHit) {
      this.boltHit = r.bolt.hit;
      this.danger(r.bolt.at[0], r.bolt.at[1], LEAD.radius, r.bolt.hit);
    }
    this.drawEscort(v);
  }

  private drawEscort(v: FieldView): void {
    const c = v.cart;
    const start = v.nodes.find((n) => n.id === 'escort_start');
    this.cart.visible = !!c || !!start;
    for (let i = 1; i < ESCORT.route.length; i++) {
      if (!c && !this.lamps[i]) continue;
      const l = this.lamp(i);
      l.root.visible = !!c;
      if (c) l.glow.emissiveIntensity = c.lamps[i] ? 2 : i === c.next ? 0.4 : 0;
    }
    if (!c && start) {
      this.ground(this.cart, start.at);
      this.cart.rotation.set(0, -Math.PI / 2, 0);
    }
    if (this.cart.visible && !this.driver) {
      this.driver = proceduralFactory.character(getSect('lang_tieu')!, undefined, 'trader');
      this.driver.root.position.set(0, 0, 2.5);
      this.cart.add(this.driver.root);
    }
  }

  // ---------- Mỗi khung hình ----------

  /** Việc gần nhất bấm E được; `ready` sai thì chỉ là lời giải thích. */
  prompt(p: Pos): FieldPrompt | null {
    const v = this.view;
    if (!v) return null;
    const f = v.run?.flowers;
    if (f) {
      let best = -1, bd = ILLUSION.touch as number;
      f.forEach((x, i) => {
        const d = Math.hypot(x.at[0] - p.x, x.at[1] - p.z);
        if (d <= bd) [best, bd] = [i, d];
      });
      if (best >= 0) return { id: v.run!.id, pick: best, text: 'Chạm vào bông hoa này', ready: true };
    }
    let near: NodeView | null = null;
    let nd = Infinity;
    for (const n of v.nodes) {
      const d = Math.hypot(n.at[0] - p.x, n.at[1] - p.z);
      if (n.prompt && d <= n.reach && d < nd) [near, nd] = [n, d];
    }
    if (!near) return null;
    const ready = near.state === 'idle' || (near.kind === 'vein' && near.state === 'done' && near.prompt.startsWith('Độn'));
    return { id: near.id, text: near.prompt, ready };
  }

  update(dt: number, time: number, tick: number, p: Pos, camYaw: number): void {
    const v = this.view;
    if (!v) return;
    for (const prop of this.props.values()) {
      if (!prop.root.visible) continue;
      prop.npc?.update(dt, time, p);
      if (prop.motes?.visible) {
        const at = prop.motes.geometry.attributes.position as THREE.BufferAttribute;
        const top = prop.kind === 'lamp' ? 2.4 : 3.3;
        for (let i = 0; i < at.count; i++) at.setY(i, (at.getY(i) + dt * (0.35 + (i % 4) * 0.08)) % top);
        at.needsUpdate = true;
      }
    }
    for (const f of this.petals) {
      f.head.rotation.set(-0.25, camYaw, f.still ? 0 : Math.sin(time * 2.6 + f.seed) * 0.42, 'YXZ');
      f.head.position.x = f.still ? 0 : Math.sin(time * 2.6 + f.seed) * 0.14;
    }
    this.updatePulse(v.run, tick);
    this.updateCart(v.cart, dt, time);
    this.updateCard(v, tick);
  }

  private updatePulse(r: FieldRunView | undefined, tick: number): void {
    const on = r?.pulse !== undefined;
    this.ring.visible = this.aim.visible = on;
    if (!on) return;
    const node = this.view!.nodes.find((n) => n.id === r!.id);
    if (!node) return;
    this.ground(this.ring, node.at, 0.35);
    this.ground(this.aim, node.at, 0.35);
    const left = Math.max(0, (r!.step + 1) * SENSE.period - (tick - r!.pulse!) / SIM_HZ);
    const k = Math.min(1, left / SENSE.period);
    this.ring.scale.setScalar(0.55 + 2.4 * k);
    // Vào khung bấm thì vòng đổi sang vàng và dày hẳn lên: phân biệt bằng cả hình lẫn màu.
    const now = left <= SENSE.window;
    this.ring.material.color.setHex(now ? GOLD : JADE);
    this.aim.material.color.setHex(now ? GOLD : 0xffffff);
    this.aim.scale.setScalar(now ? 1.25 : 1);
  }

  private updateCart(c: CartView | undefined, dt: number, time: number): void {
    if (!this.cart.visible) return;
    if (c) {
      const [x, z] = c.at;
      const jump = Math.hypot(this.cart.position.x - x, this.cart.position.z - z) > 6;
      const k = jump ? 1 : 1 - Math.exp(-6 * dt);
      const px = THREE.MathUtils.lerp(this.cart.position.x, x, k), pz = THREE.MathUtils.lerp(this.cart.position.z, z, k);
      this.cart.position.set(px, this.hf.heightAt(px, pz), pz);
      const turn = c.yaw - this.cart.rotation.y;
      this.cart.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      this.cart.rotation.z = c.broken ? 0.16 : 0;
      if (c.moving) for (const w of this.wheels) w.rotation.x += (ESCORT.speed / 0.6) * dt;
    }
    this.driver?.update(dt, { speed: c?.moving ? ESCORT.speed : 0, flying: false, grounded: true, vy: 0 }, time);
  }

  private updateCard(v: FieldView, tick: number): void {
    const sec = (t: number) => Math.max(0, Math.ceil((t - tick) / SIM_HZ));
    let text = '';
    const c = v.cart;
    if (v.run) {
      const { run } = v;
      const name = { rod: 'Dẫn sét', lamp: 'Giải mộng', vein: 'Dò linh mạch' }[run.kind];
      text = `${name} ${run.step}/${run.of}${run.kind === 'vein' ? '' : ` · ${sec(run.until)} giây`}\n${run.hint}`;
    } else if (c) {
      const now = c.wolves ? `Còn ${c.wolves} con sói, chặn chúng để xe đi tiếp` : c.broken ? 'Trục gãy: đến cạnh xe bấm E' : !c.lamps[c.next] ? 'Chạy trước tới cột đèn kế, bấm E để thắp' : c.moving ? 'Xe đang lăn bánh, đi sát xe' : 'Đứng gần xe thì xe mới đi';
      text = `Hộ tống dược xa · Xe ${c.hp}% · ${c.seconds} giây\n${now}\n` +
        c.crew.map((m) => `${m.name}${m.here ? '' : ' (mất kết nối)'}: dẫn đường ${m.scout}, phòng thủ ${m.guard}, cứu viện ${m.rescue}`).join('\n');
    }
    if (text === this.cardText) return;
    this.cardText = text;
    this.card.hidden = !text;
    this.card.textContent = text;
  }

  dispose(): void {
    this.card.remove();
    this.root.removeFromParent();
    this.driver?.dispose();
    for (const p of this.props.values()) p.npc?.dispose();
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      }
    });
  }
}
