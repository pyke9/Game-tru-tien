import * as THREE from 'three';
import { CALM_SKY } from '../comfort';
import { TRIB, type Strike, type TribView } from '../../../shared/breakthrough';
import { SIM_HZ } from '../../../shared/constants';
import { ALTAR } from '../../../shared/journey';
import type { CombatEvent } from '../../../shared/protocol';
import type { Heightfield } from '../../../shared/terrain';
import type { DecalShape } from '../fx/groundDecal';
import { createGroundDecal, type GroundDecalHandle } from '../fx/groundDecalView';

/** Mỗi cảnh giới một sắc riêng: Trúc Cơ ngọc bích, Kim Đan vàng kim, Nguyên Anh tử hồng. */
export const REALM_TINT: Record<string, { bolt: number; glow: number; css: string }> = {
  truc_co: { bolt: 0xa8a0ff, glow: 0x7dffcf, css: '#9dffdc' },
  kim_dan: { bolt: 0xffc46b, glow: 0xffd35c, css: '#ffdf80' },
  nguyen_anh: { bolt: 0xff7fb0, glow: 0xe0a4ff, css: '#f0c4ff' },
  hoa_than: { bolt: 0x6fd8ff, glow: 0xfff2c0, css: '#bff0ff' },
};
const DEFAULT_TINT = REALM_TINT.truc_co;

type BoltEvent = Extract<CombatEvent, { k: 'bolt' }>;
type Vec = THREE.Vector3;

const CLOUD_HEIGHT = 30;

/** Mây xoáy trên lôi đài: một mặt phẳng, một lần vẽ, mọi chuyển động nằm trong shader. */
function cloudVortex(): THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(70, 64).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uFlash: { value: 0 }, uTint: { value: new THREE.Color() } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xz/70.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime, uK, uFlash; uniform vec3 uTint; varying vec2 vP;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float r=length(vP);
          float a=2.6/(r+0.25)-uTime*0.22;
          mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));
          vec2 q=m*vP*5.0;
          float c=n(q)*0.55+n(q*2.3+uTime*0.1)*0.3+n(q*5.1)*0.15;
          float body=smoothstep(0.25,0.75,c);
          float eye=smoothstep(0.16,0.02,r);
          vec3 col=mix(vec3(0.035,0.03,0.07),vec3(0.24,0.21,0.34),body);
          col+=uTint*(eye*1.5+pow(body,3.0)*(0.18+uFlash*1.3)*(1.0-r));
          float alpha=(0.55+0.45*body)*smoothstep(1.0,0.55,r)*uK;
          gl_FragColor=vec4(col,alpha);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}

/** Linh khí xoáy vào người: vị trí từng hạt tính trong shader nên không tốn CPU. */
class MoteField {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private k = 0;

  constructor(count: number, radius: number, height: number, size: number) {
    const seed = new Float32Array(count * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uK: { value: 0 }, uOut: { value: 0 }, uTint: { value: new THREE.Color() },
        uR: { value: radius }, uH: { value: height }, uSize: { value: size },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `
        uniform float uTime,uK,uOut,uR,uH,uSize; varying float vA;
        void main(){
          float life=fract(position.x+uTime*(0.16+0.14*position.y));
          float inward=mix(1.0-life,life,uOut);
          float r=uR*(0.08+inward*(0.5+0.5*position.z));
          float a=position.y*6.2832+life*5.0+uTime*0.35;
          float y=mix(0.2+uH*position.z*(1.0-life)+0.9*life, uH*life, uOut);
          vec4 mv=modelViewMatrix*vec4(cos(a)*r,y,sin(a)*r,1.0);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(uSize*(0.5+position.z)*projectionMatrix[1][1]*480.0/-mv.z,1.0,48.0);
          vA=uK*smoothstep(0.0,0.18,life)*smoothstep(1.0,0.75,life);
        }`,
      fragmentShader: `
        uniform vec3 uTint; varying float vA;
        void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=pow(max(0.0,1.0-d),1.8)*vA;
          if(a<0.01) discard; gl_FragColor=vec4(mix(uTint,vec3(1.0),0.35)*1.4,a); }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 5;
  }

  update(dt: number, time: number, at: { x: number; y: number; z: number }, on: boolean, color: number, outward = false): void {
    this.k += ((on ? 1 : 0) - this.k) * (1 - Math.exp(-3 * dt));
    this.points.visible = this.k > 0.02;
    if (!this.points.visible) return;
    const u = this.points.material.uniforms;
    u.uTime.value = time;
    u.uK.value = this.k;
    u.uOut.value = outward ? 1 : 0;
    u.uTint.value.setHex(color);
    this.points.position.set(at.x, at.y, at.z);
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

/** Đường gấp khúc của một tia sét kèm vài nhánh. */
function boltPaths(to: Vec, height: number): Vec[][] {
  const from = to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, height, (Math.random() - 0.5) * 8));
  const n = 16;
  const main: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const p = from.clone().lerp(to, i / n);
    if (i && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2));
    main.push(p);
  }
  const out = [main];
  for (let b = 0; b < 3; b++) {
    let p = main[4 + Math.floor(Math.random() * 9)].clone();
    const dir = new THREE.Vector3((Math.random() - 0.5) * 2.4, -1.1, (Math.random() - 0.5) * 2.4);
    const branch = [p];
    for (let i = 0; i < 4; i++) {
      p = p.clone().add(dir).add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2));
      branch.push(p);
    }
    out.push(branch);
  }
  return out;
}

/** Gộp mọi đoạn thành một lưới lăng trụ tam giác: cả chùm sét chỉ một lần vẽ. */
function pathsGeometry(paths: Vec[][], radius: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const ring = [0, 1, 2].map((i) => new THREE.Vector3(Math.cos((i * Math.PI * 2) / 3), 0, Math.sin((i * Math.PI * 2) / 3)));
  paths.forEach((path, pi) => {
    for (let i = 0; i + 1 < path.length; i++) {
      const r = radius * (pi % 4 ? 0.45 : 1);
      for (let k = 0; k < 3; k++) {
        const a = path[i].clone().addScaledVector(ring[k], r);
        const b = path[i].clone().addScaledVector(ring[(k + 1) % 3], r);
        const c = path[i + 1].clone().addScaledVector(ring[k], r);
        const d = path[i + 1].clone().addScaledVector(ring[(k + 1) % 3], r);
        for (const v of [a, b, c, b, d, c]) pos.push(v.x, v.y, v.z);
      }
    }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

interface Timed {
  obj: THREE.Object3D;
  t: number;
  life: number;
  step(t: number): void;
}

/** Những gì cảnh thiên kiếp cần từ Game. */
export interface TribHost {
  shake(amount: number): void;
  thunder(volume: number, big: boolean): void;
  shockwave(x: number, z: number, radius: number, color: number): void;
}

/** Cảnh thiên kiếp, cảnh bước vào cảnh giới mới và linh khí khi thiền. */
export class TribulationScene {
  /** 0..1: trời tối đi bao nhiêu; Game dùng để pha bầu trời. */
  storm = 0;
  /** 0..1: chớp đang lóe. */
  flash = 0;
  /** Bớt chớp: tia sét không nhấp nháy, mây không lóe trắng. */
  calm = false;
  private clouds = cloudVortex();
  private motes = new MoteField(90, 2.4, 2.2, 0.085);
  private gather = new MoteField(420, 11, 5, 0.14);
  private wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private decals = new Map<string, GroundDecalHandle>();
  private timed: Timed[] = [];
  private ascendUntil = 0;
  private ascendTint = DEFAULT_TINT.glow;
  private time = 0;

  constructor(private scene: THREE.Scene, private hf: Heightfield, private host: TribHost) {
    this.wall = this.buildWall();
    this.clouds.position.set(ALTAR.x, hf.heightAt(ALTAR.x, ALTAR.z) + CLOUD_HEIGHT, ALTAR.z);
    scene.add(this.clouds, this.motes.points, this.gather.points, this.wall);
  }

  /** Màn sáng thấp quanh lôi đài, bám địa hình, cho thấy ranh giới không được bước ra. */
  private buildWall(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const n = 120;
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = ALTAR.x + Math.sin(a) * TRIB.radius;
      const z = ALTAR.z + Math.cos(a) * TRIB.radius;
      const y = this.hf.heightAt(x, z);
      pos.push(x, y - 0.1, z, x, y + 1.8, z);
      uv.push(i / n, 0, i / n, 1);
      if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uTint: { value: new THREE.Color() } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime,uK; uniform vec3 uTint; varying vec2 vUv;
        void main(){
          float dash=step(0.35,fract(vUv.x*48.0+uTime*0.25));
          float a=(pow(1.0-vUv.y,2.5)*0.75+dash*smoothstep(0.12,0.02,vUv.y))*uK;
          gl_FragColor=vec4(uTint,a);
        }`,
    }));
    mesh.visible = false;
    mesh.renderOrder = 3;
    return mesh;
  }

  /** Chùm sét giáng xuống theo hình của thế; gọi cho cả người khác đứng gần. */
  strike(ev: BoltEvent, realm: string | undefined, volume: number): void {
    const tint = REALM_TINT[realm ?? ''] ?? DEFAULT_TINT;
    const spots: [number, number][] = [];
    const s = Math.sin(ev.yaw);
    const c = Math.cos(ev.yaw);
    if (ev.sh === 'circle') spots.push([ev.x, ev.z]);
    else if (ev.sh === 'line') {
      for (let d = 2; d < ev.r; d += 5) {
        const x = ev.x + s * d;
        const z = ev.z + c * d;
        if (Math.hypot(x - ALTAR.x, z - ALTAR.z) <= TRIB.radius) spots.push([x, z]);
      }
    } else {
      const spread = ev.a ?? Math.PI / 2;
      const n = spread > 2 ? 10 : 6;
      for (let i = 0; i < n; i++) {
        const a = ev.yaw + ((i + 0.5) / n - 0.5) * spread;
        const d = ev.r * (0.35 + 0.6 * ((i * 0.618) % 1));
        spots.push([ev.x + Math.sin(a) * d, ev.z + Math.cos(a) * d]);
      }
    }
    const paths = spots.flatMap(([x, z]) => boltPaths(new THREE.Vector3(x, this.hf.heightAt(x, z), z), CLOUD_HEIGHT));
    const g = new THREE.Group();
    const mats: [THREE.MeshBasicMaterial, number][] = [];
    for (const [radius, color, opacity] of [[0.07, 0xffffff, 1], [0.3, tint.bolt, 0.42]] as const) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      mats.push([mat, opacity]);
      const mesh = new THREE.Mesh(pathsGeometry(paths, radius), mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      g.add(mesh);
    }
    this.play(g, 0.42, (t) => {
      const flicker = this.calm || t < 0.25 || Math.sin(t * 60) > -0.2 ? 1 : 0.25;
      for (const [mat, o] of mats) mat.opacity = o * (1 - t) * flicker;
    });
    const [x, z] = spots[0] ?? [ev.x, ev.z];
    this.host.shockwave(x, z, ev.sh === 'circle' ? ev.r : 4, tint.bolt);
    if (volume <= 0.05) return;
    this.flash = Math.max(this.flash, 0.75 * volume);
    this.host.shake(0.1 * volume);
    this.host.thunder(volume, ev.sh !== 'circle');
  }

  /** Cột sáng thông thiên và ba vòng khí khi bước vào cảnh giới mới. */
  ascend(at: Vec, realm: string): void {
    const tint = REALM_TINT[realm] ?? DEFAULT_TINT;
    this.ascendTint = tint.glow;
    this.ascendUntil = this.time + 6;
    this.flash = 1;
    this.host.shake(0.15);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 80, 40, 1, true).translate(0, 40, 0),
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Color(tint.glow) } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `
          uniform float uT,uTime; uniform vec3 uTint; varying vec2 vUv;
          void main(){
            float streak=0.6+0.4*sin(vUv.x*62.8+sin(vUv.y*18.0-uTime*9.0)*1.6);
            float a=streak*(1.0-vUv.y*0.75)*smoothstep(0.0,0.06,uT)*smoothstep(1.0,0.6,uT);
            gl_FragColor=vec4(mix(uTint,vec3(1.0),0.35),a*0.5);
          }`,
      }),
    );
    beam.position.copy(at);
    beam.frustumCulled = false;
    beam.renderOrder = 6;
    this.play(beam, 6, (t) => {
      const w = 0.5 + 2.1 * Math.min(1, t * 6) * (1 - Math.max(0, t - 0.7) * 2.6);
      beam.scale.set(w, 1, w);
      beam.material.uniforms.uT.value = t;
      beam.material.uniforms.uTime.value = this.time;
    });
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.93, 1, 96).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: tint.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      );
      ring.position.copy(at).setY(at.y + 0.6 + i * 1.1);
      this.play(ring, 2.4 + i * 0.6, (t) => {
        const k = Math.max(0.01, 1 - (1 - t) ** 3);
        ring.scale.setScalar(2 + k * (26 - i * 6));
        ring.material.opacity = 0.9 * (1 - t);
      });
    }
  }

  private play(obj: THREE.Object3D, life: number, step: (t: number) => void): void {
    step(0);
    this.scene.add(obj);
    this.timed.push({ obj, t: 0, life, step });
  }

  update(dt: number, time: number, tick: number, trib: TribView | undefined, self: Vec, meditating: boolean, tintColor: number): void {
    this.time = time;
    const tint = REALM_TINT[trib?.realm ?? ''] ?? DEFAULT_TINT;
    const want = trib ? (trib.phase === 'gather' ? 0.6 : 1) : 0;
    this.storm += (want - this.storm) * (1 - Math.exp(-(want > this.storm ? 1.4 : 0.8) * dt));
    this.flash *= Math.exp(-7 * dt);

    const cloud = this.clouds.material.uniforms;
    this.clouds.visible = this.storm > 0.02;
    if (this.clouds.visible) {
      cloud.uTime.value = time;
      cloud.uK.value = this.storm;
      cloud.uFlash.value = this.flash * (this.calm ? CALM_SKY : 1);
      if (trib) cloud.uTint.value.setHex(tint.bolt);
    }
    const wall = this.wall.material.uniforms;
    this.wall.visible = this.storm > 0.02;
    if (this.wall.visible) {
      wall.uTime.value = time;
      wall.uK.value = this.storm;
      if (trib) wall.uTint.value.setHex(tint.bolt);
    }

    const rising = time < this.ascendUntil;
    this.motes.update(dt, time, self, meditating, tintColor);
    this.gather.update(dt, time, self, rising || trib?.phase === 'gather', rising ? this.ascendTint : tint.glow, rising);
    this.syncDecals(trib?.strikes ?? [], tint.bolt, tick);

    this.timed = this.timed.filter((e) => {
      e.t += dt / e.life;
      if (e.t < 1) {
        e.step(e.t);
        return true;
      }
      this.drop(e.obj);
      return false;
    });
  }

  private syncDecals(strikes: readonly Strike[], color: number, tick: number): void {
    const keep = new Set<string>();
    for (const s of strikes) {
      const key = [s.sh, s.from, s.x.toFixed(2), s.z.toFixed(2), s.yaw.toFixed(2)].join('/');
      keep.add(key);
      if (this.decals.has(key)) continue;
      const shape: DecalShape = s.sh === 'circle' ? { kind: 'circle', r: s.r }
        : s.sh === 'cone' ? { kind: 'cone', r: s.r, angle: s.a ?? Math.PI / 2 } : { kind: 'line', len: s.r, width: s.w ?? 3 };
      this.decals.set(key, createGroundDecal(this.scene, this.hf, shape, s, s.yaw, color, (1000 * s.from) / SIM_HZ, (1000 * s.at) / SIM_HZ, { style: 'danger' }));
    }
    for (const [key, d] of this.decals) {
      if (keep.has(key)) d.update((1000 * tick) / SIM_HZ);
      else {
        d.dispose();
        this.decals.delete(key);
      }
    }
  }

  private drop(obj: THREE.Object3D): void {
    obj.removeFromParent();
    obj.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
  }

  dispose(): void {
    for (const d of this.decals.values()) d.dispose();
    this.decals.clear();
    for (const e of this.timed) this.drop(e.obj);
    this.timed = [];
    this.motes.dispose();
    this.gather.dispose();
    this.drop(this.clouds);
    this.drop(this.wall);
  }
}
