import * as THREE from 'three';
import { npcYaw, type NpcDef } from '../../../shared/data/npcs';
import { getSect } from '../../../shared/data/sects';
import { proceduralFactory, type HitReceiver, type CharacterView, type ModelFactory, type NpcStyle } from './modelApi';
import { npcLod, type Lod } from './lod';
import { createNameTag } from './nameTag';
import { seedFromId } from './motion/expression';

/** Ngoại hình từng NPC (kiểu tóc, dáng đứng, đạo cụ). */
export const NPC_STYLE: Record<string, NpcStyle> = {
  van_hac: 'elder',
  han_thiet: 'smith',
  ba_to: 'granny',
  ly_tuan_son: 'guard',
  thanh_y: 'healer',
  to_lam: 'trader',
};

export type NpcMarker = 'available' | 'ready' | 'pending' | null;

/** NPC đứng yên ở quảng trường: dùng lại model nhân vật với màu áo riêng, có dấu ! / ? trên đầu. */
/** Bắt đầu tải người trong làng khi còn cách chừng này mét, xa hơn tầm hiện xa nhất (85 m) một đoạn đường bay. */
const NPC_FETCH = 150;

export class NpcView implements HitReceiver {
  flashHit(): void { this.model.flashHit(); }
  knock(x: number, z: number): void { this.model.knock(x, z); }
  setTimeScale(scale: number): void { this.model.setTimeScale(scale); }

  readonly root = new THREE.Group();
  readonly hitProxy: THREE.Mesh;
  private model: CharacterView;
  private marker: THREE.Sprite;
  readonly tag: THREE.Sprite;
  private markerState: NpcMarker = null;
  private textures = new Map<string, THREE.CanvasTexture>();

  constructor(
    readonly def: NpcDef,
    groundY: number,
    factory: ModelFactory = proceduralFactory,
    style: NpcStyle = NPC_STYLE[def.id] ?? 'elder',
  ) {
    const base = getSect('lang_tieu')!;
    this.model = factory.character({ ...base, color: def.robe, accent: def.trim }, undefined, style);
    // Mọi người trong thế giới được tạo sẵn; lại gần mới tải file của họ.
    this.model.near?.(Infinity);
    this.model.setBlinkSeed(seedFromId(def.id));
    this.root.add(this.model.root);
    this.tag = createNameTag(def.name, `‹ ${def.title} ›`, '#9fe8a8');
    this.tag.position.y = 2.75;
    this.root.add(this.tag);
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true }));
    this.marker.scale.set(0.9, 0.9, 1);
    this.marker.position.y = 3.55;
    this.marker.visible = false;
    this.root.add(this.marker);
    this.hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 2.2, 8).translate(0, 1.1, 0),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitProxy.userData.npc = def.id;
    this.root.add(this.hitProxy);
    this.root.position.set(def.x, groundY, def.z);
    this.root.rotation.y = npcYaw(def);
  }

  private turning = false;
  private heard = 0;
  /** Búa vừa chạm đe, để phát tiếng. */
  onStrike: ((power: number) => void) | null = null;
  setVisible(on: boolean): void {
    this.root.visible = on;
    const s = this.model.work?.station;
    if (s) s.visible = on;
  }
  private lod: Lod = 'full';
  /** Khoảng cách tới người chơi, để xếp thứ tự tải; làm tròn cho khỏi xếp lại hàng ở mỗi bước chân. */
  setNear(dist: number): void {
    this.model.near?.(dist < NPC_FETCH ? Math.round(dist / 5) * 5 : Infinity);
  }
  /** Chọn mức chi tiết theo khoảng cách tới camera. */
  setDistance(dist: number): void {
    const l = npcLod(dist, this.lod);
    if (l === this.lod) return;
    this.lod = l;
    this.model.root.visible = l !== 'hidden';
    if (l !== 'hidden') this.model.setLod(l);
  }

  setMarker(m: NpcMarker): void {
    if (m === this.markerState) return;
    this.markerState = m;
    this.marker.visible = m !== null;
    if (!m) return;
    const key = m;
    let tex = this.textures.get(key);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.font = 'bold 54px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#2a1a00';
      const ch = m === 'available' ? '!' : '?';
      ctx.strokeText(ch, 32, 34);
      ctx.fillStyle = m === 'pending' ? '#b8b8b8' : '#ffd23f';
      ctx.fillText(ch, 32, 34);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(key, tex);
    }
    this.marker.material.map = tex;
    this.marker.material.needsUpdate = true;
  }

  update(dt: number, time: number, player?: {x:number,z:number}, talking=false): void {
    const dx=(player?.x ?? Infinity)-this.def.x, dz=(player?.z ?? Infinity)-this.def.z;
    const work=this.model.work;
    // Đang gõ đe thì khách lại gần vẫn làm tiếp; bắt chuyện mới dừng, hạ búa xong mới quay ra.
    const close=talking || (!work && Math.hypot(dx,dz)<4);
    const guard=this.def.id==='ly_tuan_son';
    const old=this.root.position.x;
    const offset=guard && !close ? .48*Math.sin(time*1.6) : 0;
    this.root.position.x=THREE.MathUtils.damp(old,this.def.x+offset,5,dt);
    const velocity=dt>0 ? (this.root.position.x-old)/dt : 0;
    const target=close && (work?.weight ?? 0)<.35 ? Math.atan2(dx,dz) : Math.abs(velocity)>.12 ? Math.sign(velocity)*Math.PI/2 : npcYaw(this.def);
    const delta=target-this.root.rotation.y;
    const off=Math.atan2(Math.sin(delta),Math.cos(delta));
    this.root.rotation.y+=off*(1-Math.exp(-5*dt));
    // Bắt đầu bước khi còn lệch nhiều, thôi bước khi gần thẳng: hai ngưỡng khác nhau để chân không bật tắt.
    this.turning=Math.abs(off)>(this.turning ? .12 : .45);
    const meditation=!close && this.def.id==='van_hac' && Math.sin(time*.24)>.46;
    if (this.lod !== 'hidden') this.model.update(dt, { speed: Math.abs(velocity), flying:false, grounded:true, vy:0, meditation, talking, turning:this.turning, working:!!work && !talking && Math.abs(off)<.06 },time);
    if (work && this.root.parent) {
      // Đe đứng yên trong cảnh, không quay theo người.
      if (work.station.parent!==this.root.parent) {
        this.root.parent.add(work.station);
        work.station.position.set(this.def.x,this.root.position.y,this.def.z);
        work.station.rotation.y=npcYaw(this.def);
      }
      if (work.strikes!==this.heard) { this.heard=work.strikes; if (this.lod==='full') this.onStrike?.(work.power); }
    }
    this.marker.position.y = 3.55 + Math.sin(time * 3) * 0.08;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.model.root.removeFromParent();
    this.model.dispose();
    this.hitProxy.geometry.dispose();
    if (!Array.isArray(this.hitProxy.material)) this.hitProxy.material.dispose();
    for (const tex of this.textures.values()) tex.dispose();
    this.root.traverse(o=>{
      if(o instanceof THREE.Sprite) {
        if(o!==this.marker) o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }
}
