import * as THREE from 'three';
import type { FormDef } from '../../../shared/path';
import type { AnimInput, CharacterView, GearVis } from './modelApi';

/** Pháp tướng cao gấp chừng này người thật, đứng ngay sau lưng. */
const SCALE = 3;
const BACK = 2.2;
const FADE_SEC = 0.6;

const VERT = `
varying vec3 vN; varying vec3 vV; varying float vH;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vH = (modelMatrix * vec4(position, 1.0)).y;
  vN = normalMatrix * normal; vV = -p.xyz;
  gl_Position = projectionMatrix * p;
}`;
// Chỉ viền sáng rõ, giữa thân gần như trong suốt và phần chân tan dần: không che người chơi, mục tiêu hay vệt cảnh báo.
const FRAG = `
uniform vec3 uColor; uniform float uAlpha; uniform float uGround; uniform float uTime;
varying vec3 vN; varying vec3 vV; varying float vH;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
  float h = vH - uGround;
  float flow = 0.85 + 0.15 * sin(h * 5.0 - uTime * 3.0);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.45), (0.025 + 0.6 * rim) * smoothstep(0.7, 3.0, h) * flow * uAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Bóng sáng khổng lồ của chính nhân vật: cùng ngoại hình, trang bị và động tác, chỉ thay vật liệu. */
export class DharmaView {
  private uniforms: { uColor: { value: THREE.Color }; uAlpha: { value: number }; uGround: { value: number }; uTime: { value: number } };
  private mat: THREE.ShaderMaterial;
  private at = new THREE.Vector3();
  private leaving = false;

  constructor(readonly form: FormDef, private model: CharacterView, gear: GearVis | null) {
    this.uniforms = { uColor: { value: new THREE.Color(form.color) }, uAlpha: { value: 0 }, uGround: { value: 0 }, uTime: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, side: THREE.FrontSide,
    });
    if (gear) model.setGear(gear);
    model.root.scale.multiplyScalar(SCALE);
    model.root.position.z = -BACK;
  }

  get root(): THREE.Object3D {
    return this.model.root;
  }

  setGear(v: GearVis): void {
    this.model.setGear(v);
  }

  /** Thay vật liệu mọi lưới. Làm lại mỗi khung vì model dựng thêm và đổi bộ phận trong lúc cập nhật. */
  private dress(): void {
    this.model.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (Array.isArray(o.material)) {
          if (o.material[0] !== this.mat) o.material = o.material.map(() => this.mat);
        } else o.material = this.mat;
        o.castShadow = o.receiveShadow = false;
      } else if (o instanceof THREE.Sprite || o instanceof THREE.Points) o.layers.disableAll();
    });
  }

  playAttack(): void {
    this.model.playAttack();
  }

  leave(): void {
    this.leaving = true;
  }

  /** false khi đã tan hết, nơi gọi dọn đi. */
  update(dt: number, a: AnimInput, time: number): boolean {
    const u = this.uniforms;
    u.uAlpha.value = Math.max(0, Math.min(1, u.uAlpha.value + (this.leaving ? -dt : dt) / FADE_SEC));
    if (this.leaving && !u.uAlpha.value) return false;
    u.uTime.value = time;
    u.uGround.value = this.model.root.parent?.getWorldPosition(this.at).y ?? 0;
    this.model.update(dt, { ...a, seated: 0, dead: false }, time);
    this.dress();
    return true;
  }

  dispose(): void {
    this.model.root.removeFromParent();
    this.model.dispose();
    this.mat.dispose();
  }
}
