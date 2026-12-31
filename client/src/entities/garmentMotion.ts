import * as T from 'three';
import type { WeaponKind } from '../../../shared/data/visuals';
import { SHELTER_WIND, type Wind } from '../../../shared/wind';
import { sceneWind } from './windState';

export type Vec = [number, number, number];
export const grip: Vec = [-0.09, -0.028, 0.012];

// Save the unanimated hand basis before applying the avatar build or playing a clip.
export function bindFrame(bone: T.Object3D) {
  return { inverse: bone.getWorldQuaternion(new T.Quaternion()).invert(),
    unit: 1 / Math.max(1e-6, bone.getWorldScale(new T.Vector3()).x) };
}
export function attachInRestPose(item: T.Object3D, bone: T.Object3D, rest: ReturnType<typeof bindFrame>,
    at: Vec, blade: Vec, edge: Vec, scale = 1) {
  const x = new T.Vector3(...blade).normalize();
  const y = new T.Vector3(...edge).cross(x).normalize();
  const z = new T.Vector3().crossVectors(x, y);
  item.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)).premultiply(rest.inverse);
  item.position.set(...at).applyQuaternion(rest.inverse).multiplyScalar(rest.unit);
  item.scale.multiplyScalar(scale * rest.unit);
  bone.add(item);
}

// Small corrections to the animated guard, in arm-local radians.
const poses: Record<WeaponKind, [Vec, Vec]> = {
  sword: [[0,0,0], [0,0,0]],
  staff: [[-.32,.16,-.22], [.25,0,.32]],
  talisman: [[-.25,.38,-.4], [-.5,.24,-.33]],
  fan: [[-.46,.25,.21], [.25,.2,.5]],
  banner: [[-.42,.24,-.42], [.4,0,.2]],
  daggers: [[.28,.13,-.42], [-.36,-.25,-.65]],
};
export class GuardPose {
  private weight = 0;
  private saved = false;
  private arms: { bone:T.Object3D; base:T.Quaternion; delta:T.Quaternion }[] = [];
  private tmp = new T.Quaternion();
  constructor(kind: WeaponKind | null, bones: ReadonlyMap<string,T.Object3D>) {
    if (!kind || kind === 'sword') return;
    ['RightArm','LeftArm'].forEach((name,i)=>{
      const bone=bones.get(name);
      if (bone) this.arms.push({bone,base:new T.Quaternion(),delta:new T.Quaternion().setFromEuler(new T.Euler(...poses[kind][i]))});
    });
  }
  restore() {
    if (this.saved) for (const a of this.arms) a.bone.quaternion.copy(a.base);
    this.saved=false;
  }
  apply(dt:number, active:boolean, interrupt:boolean) {
    this.weight=interrupt ? 0 : T.MathUtils.damp(this.weight,active?1:0,14,dt);
    if (this.weight<.001 || !this.arms.length) return;
    for (const a of this.arms) {
      a.base.copy(a.bone.quaternion);
      a.bone.quaternion.multiply(this.tmp.identity().slerp(a.delta,this.weight));
    }
    this.saved=true;
  }
}

/** Bốn thứ đung đưa: tóc nặng vừa, tà áo chậm và mau lắng, dây đeo và dải lụa nhẹ, nảy lâu hơn. */
export type Cloth = 'hair' | 'ribbon' | 'hem' | 'cord';
interface ClothRule {
  layer: 'hair' | 'hem' | 'cord';
  /** Phần lay theo chiều cao (0 là đất, 1 là đỉnh đầu): hết cỡ dưới `low`, đứng yên trên `high`. */
  low: number;
  high: number;
  gain: number;
  /** Phần lay được giữ khi vải bị đẩy về phía trục thân, để không lún vào chân, lưng. */
  inward: number;
  /** Va chạm với đùi và ống chân. */
  legs?: boolean;
}
export const CLOTH: Readonly<Record<Cloth, ClothRule>> = {
  hair: { layer: 'hair', low: 0.62, high: 0.91, gain: 0.72, inward: 0.3 },
  ribbon: { layer: 'cord', low: 0.62, high: 0.96, gain: 0.8, inward: 0.3 },
  hem: { layer: 'hem', low: 0.1, high: 0.48, gain: 1, inward: 0.35, legs: true },
  cord: { layer: 'cord', low: 0.36, high: 0.585, gain: 1, inward: 0.08, legs: true },
};
/** Vải bắt đầu bị thân chặn khi hướng lay ngược hướng ra ngoài quá mức này (cos góc). */
const FACING = [-0.4, 0.3] as const;
/** Độ lệch của một đỉnh, cùng công thức với `swayGlsl`, để kiểm thử xuyên thân. `out`: từ trục thân ra đỉnh. */
export function swayAt(cloth: Cloth, relY: number, outX: number, outZ: number, x: number, z: number): [number, number] {
  const c = CLOTH[cloth], turn = (outX * x + outZ * z) / Math.max(1e-6, Math.hypot(outX, outZ) * Math.hypot(x, z));
  const k = c.gain * (1 - T.MathUtils.smoothstep(relY, c.low, c.high)) * T.MathUtils.lerp(c.inward, 1, T.MathUtils.smoothstep(turn, ...FACING));
  return [x * k, z * k];
}
/** Hai chân, mỗi chân hông, gối, cổ chân (mét, tọa độ thế giới); `w` là bán kính khúc bắt đầu từ khớp đó. */
export type Legs = readonly T.Vector4[];
export const LEG_BONES = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'] as const;
const LEG_RADIUS = [0.075, 0.055, 0];
const [legA, legB] = [new T.Vector3(), new T.Vector3()];
/** Từ trục khúc chân tới `p`, ghi vào `out`; trả khoảng cách tới mặt chân (âm là nằm trong). */
export function legGap(p: T.Vector3, a: T.Vector4, b: T.Vector4, out: T.Vector3): number {
  legB.set(b.x - a.x, b.y - a.y, b.z - a.z);
  legA.set(p.x - a.x, p.y - a.y, p.z - a.z);
  out.copy(legA).addScaledVector(legB, -T.MathUtils.clamp(legA.dot(legB) / Math.max(1e-6, legB.lengthSq()), 0, 1));
  return out.length() - a.w;
}
/** Bản JS của phần va chạm trong shader: `p` là đỉnh đã lay, `from` là đỉnh trước khi lay. */
export function keepOff(p: T.Vector3, from: T.Vector3, legs: Legs): void {
  const out = new T.Vector3();
  for (const i of [0, 1, 3, 4]) {
    const need = Math.min(0, legGap(from, legs[i], legs[i + 1], out)), now = legGap(p, legs[i], legs[i + 1], out);
    if (now < need) p.addScaledVector(out.normalize(), need - now);
  }
}
/** Vải vốn đã ép sát chân trong động tác thì giữ nguyên, chỉ bỏ phần lún thêm do lay. */
const LEG_GLSL = `
vec4 legGap(vec3 p, vec4 a, vec4 b) {
  vec3 ab = b.xyz - a.xyz, d = p - a.xyz;
  d -= ab * clamp(dot(d, ab) / max(1e-6, dot(ab, ab)), 0.0, 1.0);
  return vec4(d, length(d) - a.w);
}
vec3 keepOff(vec3 p, vec3 from) {
  for (int k = 0; k < 4; k++) {
    int i = k < 2 ? k : k + 1;
    float need = min(0.0, legGap(from, uLegs[i], uLegs[i + 1]).w);
    vec4 now = legGap(p, uLegs[i], uLegs[i + 1]);
    if (now.w < need) p += normalize(now.xyz + 1e-5) * (need - now.w);
  }
  return p;
}
`;
export const swayHead = (cloth: Cloth): string => 'uniform vec4 uGarmentMotion;\nuniform vec2 uGarmentRoot;\n' + (CLOTH[cloth].legs ? `uniform vec4 uLegs[6];${LEG_GLSL}` : '');
/** Đẩy đỉnh trong shader sau khi áp xương. `uGarmentMotion`: lệch x, đất, lệch z, 1/chiều cao. */
export function swayGlsl(cloth: Cloth): string {
  const c = CLOTH[cloth], n = (x: number) => x.toFixed(3);
  return `
        #include <project_vertex>
        vec4 clothAt = modelMatrix * vec4(transformed, 1.0);
        float relY = (clothAt.y - uGarmentMotion.y) * uGarmentMotion.w;
        vec2 clothOut = clothAt.xz - uGarmentRoot;
        float facing = dot(clothOut, uGarmentMotion.xz) / max(1e-6, length(clothOut) * length(uGarmentMotion.xz));
        vec2 swayXZ = uGarmentMotion.xz * ${n(c.gain)} * (1.0 - smoothstep(${n(c.low)}, ${n(c.high)}, relY))
          * mix(${n(c.inward)}, 1.0, smoothstep(${n(FACING[0])}, ${n(FACING[1])}, facing));
        vec3 swept = clothAt.xyz + vec3(swayXZ.x, 0.0, swayXZ.y);
        ${c.legs ? 'if (relY < 0.62) swept = keepOff(swept, clothAt.xyz);' : ''}
        gl_Position += projectionMatrix * viewMatrix * vec4(swept - clothAt.xyz, 0.0);
      `;
}

/** Nhịp riêng của từng lớp: tần số góc (rad/s), độ tắt (dưới 1 là còn nảy qua lại), mức ăn theo đà chạy, gió và cú đáp. */
const SPRING = {
  hair: { omega: 9, damp: 0.42, drag: 1, wind: 1, kick: 1 },
  hem: { omega: 7.5, damp: 0.6, drag: 0.9, wind: 0.9, kick: 1.1 },
  cord: { omega: 12.5, damp: 0.3, drag: 1.15, wind: 1.1, kick: 1.6 },
} as const;
type LayerName = keyof typeof SPRING;
const LAYERS = Object.keys(SPRING) as LayerName[];
/** Lệch xa nhất (mét) với người chơi. */
export const SWAY_MAX = 0.105;

export class GarmentWind {
  readonly layers: Readonly<Record<LayerName, T.Vector4>> = { hair: new T.Vector4(0,0,0,1), hem: new T.Vector4(0,0,0,1), cord: new T.Vector4(0,0,0,1) };
  /** Trục thân trên mặt đất, để biết phía nào là ra ngoài. */
  readonly root = new T.Vector2();
  readonly legs: Legs = LEG_BONES.map(() => new T.Vector4(0, -100, 0, 0));
  private readonly joint = new T.Vector3();
  /** Ghi vị trí hai chân ở khung này; gọi sau khi động tác đã chốt. */
  trackLegs(bones: ReadonlyMap<string, T.Object3D>, scale: number): void {
    LEG_BONES.forEach((n, i) => {
      const b = bones.get(n);
      if (!b) return;
      b.getWorldPosition(this.joint);
      this.legs[i].set(this.joint.x, this.joint.y, this.joint.z, LEG_RADIUS[i % 3] * scale);
    });
  }
  /** Lớp tà áo. */
  readonly offset = this.layers.hem;
  own: Wind | null = null;
  sheltered = false;
  private readonly speed: Record<LayerName, T.Vector2> = { hair: new T.Vector2(), hem: new T.Vector2(), cord: new T.Vector2() };
  private yaw = 0;
  private last = new T.Vector3();
  private ready = false;
  private air = false;
  private kick = 0;
  reset() {
    this.ready=false; this.kick=0;
    for (const n of LAYERS) { this.layers[n].set(0,0,0,1); this.speed[n].set(0,0); }
  }
  step(p:T.Vector3,yaw:number,height:number,speed:number,air:boolean,dt:number,time:number,response=1) {
    if(!this.ready || this.last.distanceToSquared(p)>16 || dt>.2) {
      this.reset(); this.ready=true;
      this.air=air; this.yaw=yaw;
    }
    const turn=T.MathUtils.clamp(Math.sin(yaw-this.yaw)/Math.max(dt,.001),-4,4);
    this.last.copy(p); this.yaw=yaw;
    this.root.set(p.x,p.z);
    this.kick=this.air && !air ? .027 : this.kick*Math.exp(-10*dt);
    this.air=air;
    const w=this.own??sceneWind;
    const wind=T.MathUtils.clamp(w.strength,0,1)*(this.sheltered?SHELTER_WIND:1)*(.055+.018*Math.sin(time*3));
    const run=Math.min(.066,Math.max(0,speed)*.006), side=turn*.009, max=SWAY_MAX*response;
    for (const n of LAYERS) {
      const s=SPRING[n], v=this.layers[n], u=this.speed[n];
      const drag=run*s.drag+this.kick*s.kick;
      const dx=w.dirX*wind*s.wind-Math.sin(yaw)*drag+Math.cos(yaw)*side;
      const dz=w.dirZ*wind*s.wind-Math.cos(yaw)*drag-Math.sin(yaw)*side;
      const limit=response*SWAY_MAX/Math.max(SWAY_MAX,Math.hypot(dx,dz));
      [v.x,u.x]=swing(v.x,u.x,dx*limit,s.omega,s.damp,dt);
      [v.z,u.y]=swing(v.z,u.y,dz*limit,s.omega,s.damp,dt);
      // Nảy quá tầm thì dừng ở mép và bỏ phần đà hướng ra ngoài.
      const far=Math.hypot(v.x,v.z);
      if(far>max) {
        const nx=v.x/far, nz=v.z/far, away=Math.max(0,u.x*nx+u.y*nz);
        v.x=nx*max; v.z=nz*max; u.x-=nx*away; u.y-=nz*away;
      }
      v.y=p.y; v.w=1/height;
    }
  }
}
/** Lò xo tắt dần, nghiệm đúng trong một khung nên 30 hay 120 FPS cho cùng nhịp. Trả vị trí, vận tốc. */
function swing(x:number,v:number,goal:number,omega:number,damp:number,dt:number):[number,number] {
  const a=x-goal, k=omega*damp, w=omega*Math.sqrt(1-damp*damp), b=(v+k*a)/w;
  const e=Math.exp(-k*dt), c=Math.cos(w*dt), s=Math.sin(w*dt);
  return [goal+e*(a*c+b*s), e*((b*w-k*a)*c-(a*w+k*b)*s)];
}
