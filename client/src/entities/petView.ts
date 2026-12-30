import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMount } from '../../../shared/data/mounts';
import { getPet } from '../../../shared/data/spiritPets';
import type { BeastModelAsset } from '../assets';
import type { GltfMonster } from './gltfMonster';
import type { Lod } from './modelApi';
import { beastFromFile, holdModel, modelState } from './modelLibrary';
import type { Hold } from './modelQueue';
import { createNameTag } from './nameTag';

// Bake colored parts together. Moving joints stay separate.
class Parts {
  private shapes: THREE.BufferGeometry[] = [];
  oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0,roll=0) {
    const g = new THREE.SphereGeometry(1,10,7);
    g.scale(w,h,d).rotateX(tilt).rotateZ(roll).translate(x,y,z);
    const c = new THREE.Color(color);
    const rgb = new Float32Array(g.attributes.position.count*3);
    for (let i=0;i<rgb.length;i+=3) c.toArray(rgb,i);
    g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    this.shapes.push(g);
  }
  mesh() {
    const merged = mergeGeometries(this.shapes)!;
    this.shapes.forEach(g=>g.dispose());
    return new THREE.Mesh(merged,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.72}));
  }
}
const ink = 0x291c27, gold = 0xf3c467, ivory = 0xffeed0;
abstract class Companion {
  root = new THREE.Group();
  /** Model từ file GLB; chưa có thì null. */
  protected live: { view: GltfMonster; asset: BeastModelAsset } | null = null;
  /** Các mảnh của hình tạm, gỡ ra khi file GLB về sau. */
  private stand: THREE.Object3D[] | null = null;
  private hold: Hold | null = null;
  private gone = false;
  private detail: Lod = 'full';
  constructor(readonly id:string) {}
  /** Dựng tạm bằng code khi không có file. */
  protected abstract build(): void;
  /** Gắn model khi file đã tải xong. */
  protected fit(species:string) {
    if (this.live || this.gone) return;
    this.hold ??= holdModel(`thu:${species}`, 5);
    this.live = beastFromFile(species);
    if (this.live) {
      // Thiếu ảnh thì vẫn giữ để ảnh được tải lại cho con tạo sau.
      if (!modelState(`thu:${species}`)) this.hold.drop();
      for (const o of this.stand ?? []) this.drop(o);
      this.stand = null;
      this.live.view.setLod(this.detail);
      this.root.add(this.live.view.root);
    } else if (!this.stand && modelState(`thu:${species}`) !== 'loading') {
      const before = new Set(this.root.children);
      this.build();
      this.stand = this.root.children.filter((o) => !before.has(o));
    }
  }
  private drop(root: THREE.Object3D) {
    root.removeFromParent();
    root.traverse(o=>{
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); }
      if (o instanceof THREE.Sprite) { o.material.map?.dispose(); o.material.dispose(); }
    });
  }
  setLod(l:Lod) {
    this.detail = l;
    this.live?.view.setLod(l);
  }
  dispose() {
    // Hình khối của file GLB dùng chung giữa các con, chỉ hủy phần riêng.
    this.live?.view.dispose();
    this.live = null;
    this.gone = true;
    this.hold?.drop();
    this.drop(this.root);
  }
}

/** Độ nâng người cưỡi của model dựng bằng code. */
const SEAT = 0.49;

export class MountView extends Companion {
  private legs: THREE.Mesh[] = [];
  private phase = 0;
  private back?: THREE.Object3D;
  private rest = 0;
  private bob = 0;
  private pitch = 0;
  constructor(id:string) {
    super(id);
    this.fit(id);
  }
  protected build() {
    const id = this.id;
    const def = getMount(id)!;
    const c = def.color, b = new Parts();
    b.oval(c,0,1.03,0,0.35,0.39,0.89);
    b.oval(c,0,1.42,0.65,0.23,0.59,0.28,0.46);
    b.oval(ink,0,1.52,0.47,0.18,0.56,0.16,0.44);
    b.oval(c,0,1.91,0.94,0.23,0.24,0.39,0.28);
    b.oval(ink,0,1.79,1.23,0.18,0.15,0.18);
    b.oval(ink,0,0.8,-0.96,0.13,0.54,0.16,0.46);
    b.oval(gold,0,1.29,-0.05,0.37,0.15,0.44);
    b.oval(0x672835,0,1.34,-0.05,0.36,0.13,0.42);
    for (const s of [-1,1]) {
      b.oval(c,s*0.14,2.14,0.81,0.07,0.18,0.07,-0.3,-s*0.33);
      b.oval(ink,s*0.207,1.98,1.01,0.035,0.05,0.05);
      b.oval(gold,s*0.224,1.95,0.93,0.022,0.22,0.035,0.25);
      if (def.model !== 'horse') {
        b.oval(gold,s*0.23,2.34,0.91,0.045,0.33,0.05,-0.45,-s*0.35);
        if (def.model==='deer') b.oval(ivory,s*0.32,2.42,1,0.035,0.16,0.04,0.6,-s*0.42);
        else for (let i=0;i<5;i++) b.oval(gold,s*0.3,1.08,0.55-i*0.28,0.055,0.09,0.13,0.5);
      }
      for (const z of [-0.55,0.55]) {
        const leg = new Parts();
        leg.oval(c,0,-0.19,0,0.142,0.32,0.16);
        leg.oval(c,0,-0.6,0,0.082,0.31,0.09);
        leg.oval(gold,0,-0.76,0,0.096,0.053,0.105);
        leg.oval(ink,0,-0.89,0.025,0.097,0.08,0.13);
        const mesh = leg.mesh();
        mesh.position.set(s*0.2,0.97,z);
        this.legs.push(mesh);
        this.root.add(mesh);
      }
    }
    this.root.add(b.mesh());
  }
  /**
   * Trả độ nâng người cưỡi (mét). `slope`: độ dốc (tang) theo hướng đi, thú chúc hoặc ngửa theo để bốn chân
   * bám đất; quay quanh gốc ngay dưới yên nên chỗ ngồi không xê dịch.
   */
  update(dt:number,speed:number,slope=0) {
    this.fit(this.id);
    if (this.live) {
      const { view, asset } = this.live;
      const height = () => this.root.worldToLocal(this.back!.getWorldPosition(new THREE.Vector3())).y;
      if (!this.back) {
        // Mốc là lưng lúc thú đứng yên; đo ngay từ đầu để lên yên khi đang chạy không bị lệch chỗ ngồi.
        this.back = view.root.getObjectByName('Spine');
        view.update(0.001,0,false);
        if (this.back) this.rest = height();
      }
      view.update(dt,speed,false);
      this.pitch = THREE.MathUtils.damp(this.pitch,-Math.atan(THREE.MathUtils.clamp(slope,-0.6,0.6)),10,dt);
      this.root.rotation.x = this.pitch;
      // Lưng nhấp nhô theo clip; khi thú đang hiện ra hay tan đi (cỡ gần 0) thì không đo được.
      if (this.back && this.root.scale.y > 0.3) this.bob = THREE.MathUtils.clamp(height()-this.rest,-0.3,0.3);
      return (asset.seat ?? SEAT)+this.bob;
    }
    this.phase += dt*speed*1.6;
    const swing = Math.min(1,speed/4)*Math.sin(this.phase)*0.55;
    this.legs.forEach((leg,i)=>leg.rotation.x = i===0 || i===3 ? swing : -swing);
    return SEAT+Math.abs(swing)*0.09;
  }
}

/** Chỗ của chủ và mặt đất quanh đó, để linh thú tự chạy theo. */
export interface PetGround { x:number; y:number; z:number; yaw:number; heightAt?:(x:number,z:number)=>number }

export class PetView extends Companion {
  readonly tag: THREE.Sprite;
  private at?: THREE.Vector3;
  private yaw = 0;
  private lift = 0;
  private still = 0;
  constructor(id:string,owner:string) {
    super(id);
    const def = getPet(id)!;
    this.tag = createNameTag(def.name,'Linh thú · '+owner,'#ffdc89');
    this.tag.scale.multiplyScalar(0.7);
    this.tag.position.y = 1.05;
    this.root.add(this.tag);
    this.fit(def.id);
  }
  protected build() {
    const def = getPet(this.id)!;
    const c = def.color, b = new Parts();
    b.oval(c,0,0,0,0.235,0.24,0.3);
    b.oval(ivory,0,-0.04,0.16,0.19,0.21,0.16);
    b.oval(c,0,0.23,0.13,0.26,0.22,0.235);
    b.oval(def.model==='bird'?gold:ink,0,0.19,0.36,0.044,0.037,0.055);
    b.oval(gold,0,0.02,0.3,0.05,0.06,0.05);
    for (const s of [-1,1]) {
      b.oval(ink,s*0.123,0.26,0.333,0.035,0.052,0.032);
      b.oval(ivory,s*0.12,0.28,0.36,0.012,0.014,0.01);
      if (def.model==='bird') b.oval(c,s*0.29,0.08,-0.04,0.22,0.07,0.14,0,s*0.46);
      else b.oval(c,s*0.15,0.48,0.09,0.068,def.model==='rabbit'?0.235:0.13,0.064,-0.3,-s*0.3);
      b.oval(ivory,s*0.11,-0.19,0.12,0.075,0.07,0.12);
    }
    b.oval(ivory,0,0.05,-0.31,0.11,def.model==='fox'?0.27:0.11,0.12,-0.52);
    this.root.add(b.mesh());
  }
  /** Đứng tại chỗ, không theo ai (yêu hồ trong kỳ ngộ). */
  idle(time:number,dt:number) {
    this.fit(getPet(this.id)!.id);
    if (this.live) {
      this.tag.position.y = this.live.view.height+0.3;
      this.live.view.update(dt,0,false);
    } else this.root.position.y = 0.45+Math.sin(time*3)*0.08;
  }
  /** `owner`: vị trí thật của chủ, là nút cha của `root`. */
  update(time:number,dt:number,owner:PetGround) {
    this.fit(getPet(this.id)!.id);
    if (!this.live) {
      this.root.position.set(1.03,0.74+Math.sin(time*3)*0.09,-0.88);
      this.root.rotation.z = Math.sin(time*2)*0.06;
      return;
    }
    const { view, asset } = this.live;
    this.tag.position.y = view.height+0.3;
    const sin = Math.sin(owner.yaw), cos = Math.cos(owner.yaw), side = 1.35, behind = -0.75;
    const goal = { x:owner.x+side*cos+behind*sin, z:owner.z-side*sin+behind*cos };
    // Tụt quá xa (chủ dịch chuyển) thì hiện ngay cạnh chủ.
    if (!this.at || Math.hypot(goal.x-this.at.x,goal.z-this.at.z) > 9) {
      this.at = new THREE.Vector3(goal.x,owner.y,goal.z);
      this.yaw = owner.yaw;
    }
    const k = 1-Math.exp(-dt*4), mx = (goal.x-this.at.x)*k, mz = (goal.z-this.at.z)*k, speed = dt > 0 ? Math.hypot(mx,mz)/dt : 0;
    this.at.x += mx;
    this.at.z += mz;
    this.still = speed > 0.5 ? 0 : this.still+dt;
    const face = speed > 0.5 ? Math.atan2(mx,mz) : owner.yaw;
    this.yaw += Math.atan2(Math.sin(face-this.yaw),Math.cos(face-this.yaw))*(1-Math.exp(-dt*8));
    // Bám mặt đất cạnh chủ; chủ đang bay hoặc đứng trên lầu thì lơ lửng cạnh chủ.
    const ground = owner.heightAt?.(this.at.x,this.at.z) ?? owner.y, aloft = Math.abs(ground-owner.y) > 1.5;
    const land = !aloft && this.still > 1.2, want = asset.flies ? (land ? 0 : 1.35) : aloft ? 0.25 : 0;
    this.lift += (want-this.lift)*(1-Math.exp(-dt*3));
    const floor = aloft ? owner.y : ground;
    this.at.y += (floor-this.at.y)*(1-Math.exp(-dt*14));
    const y = this.at.y+this.lift+(this.lift > 0.1 ? Math.sin(time*3)*0.05 : 0);
    const dx = this.at.x-owner.x, dz = this.at.z-owner.z;
    this.root.position.set(dx*cos-dz*sin,y-owner.y,dx*sin+dz*cos);
    this.root.rotation.y = this.yaw-owner.yaw;
    view.update(dt,asset.flies ? (this.lift > 0.06 ? 9 : 0) : aloft ? Math.max(speed,3) : speed,false);
  }
}
