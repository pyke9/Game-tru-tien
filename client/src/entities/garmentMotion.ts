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

export class GarmentWind {
  readonly offset = new T.Vector4(0,0,0,1);
  own: Wind | null = null;
  sheltered = false;
  private yaw = 0;
  private last = new T.Vector3();
  private ready = false;
  private air = false;
  private kick = 0;
  reset() {
    this.ready=false; this.kick=0;
    this.offset.set(0,0,0,1);
  }
  step(p:T.Vector3,yaw:number,height:number,speed:number,air:boolean,dt:number,time:number,response=1) {
    const v=this.offset;
    if(!this.ready || this.last.distanceToSquared(p)>16 || dt>.2) {
      this.reset(); this.ready=true;
      this.air=air; this.yaw=yaw;
    }
    const turn=T.MathUtils.clamp(Math.sin(yaw-this.yaw)/Math.max(dt,.001),-4,4);
    this.last.copy(p); this.yaw=yaw;
    this.kick=this.air && !air ? .027 : this.kick*Math.exp(-10*dt);
    this.air=air;
    const w=this.own??sceneWind;
    const wind=T.MathUtils.clamp(w.strength,0,1)*(this.sheltered?SHELTER_WIND:1)*(.055+.018*Math.sin(time*3));
    const drag=Math.min(.066,Math.max(0,speed)*.006)+this.kick;
    const side=turn*.009;
    const dx=w.dirX*wind-Math.sin(yaw)*drag+Math.cos(yaw)*side;
    const dz=w.dirZ*wind-Math.cos(yaw)*drag-Math.sin(yaw)*side;
    const limit=response*.105/Math.max(.105,Math.hypot(dx,dz));
    v.set(T.MathUtils.damp(v.x,dx*limit,12,dt),p.y,T.MathUtils.damp(v.z,dz*limit,12,dt),1/height);
  }
}
