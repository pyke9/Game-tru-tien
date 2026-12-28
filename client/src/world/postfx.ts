import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GfxQuality } from './environment';

const QUALITY_KEY = 'vtl.gfx';


export function loadQuality(): GfxQuality {
  return localStorage.getItem(QUALITY_KEY) === 'high' ? 'high' : 'low';
}
export function saveQuality(q: GfxQuality): void {
  localStorage.setItem(QUALITY_KEY, q);
}

/** Chỉnh màu + vignette (chạy trước OutputPass, trong không gian tuyến tính HDR). */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.12 }, uWarm: { value: 0.03 }, uVig: { value: 0.32 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSat; uniform float uWarm; uniform float uVig; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb *= vec3(1.0 + uWarm, 1.0, 1.0 - uWarm);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = c;
    }`,
};

/**
 * Chuỗi hậu kỳ: render (MSAA 4x, HDR half-float) → bloom (chỉ vùng rất sáng: đèn lồng, hiệu ứng, linh quang)
 * → chỉnh màu + vignette → OutputPass (tone mapping ACES + sRGB).
 * Chất lượng thấp: bỏ bloom / MSAA, pixel ratio 1.
 */
export class PostFx {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private quality: GfxQuality = 'high';

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.55, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
  }

  setQuality(q: GfxQuality): void {
    this.quality = q;
    this.bloom.enabled = q === 'high';
    this.renderer.setPixelRatio(q === 'high' ? Math.min(window.devicePixelRatio, 1.75) : 1);
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(w: number, h: number): void {
    // Đặt samples trước khi resize để render target được cấp lại đúng MSAA ngay cả khi DPR không đổi.
    this.composer.renderTarget1.samples = this.quality === 'high' ? 4 : 0;
    this.composer.renderTarget2.samples = this.quality === 'high' ? 4 : 0;
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  render(): void {
    // Gom thống kê của toàn chuỗi EffectComposer vào một frame thay vì chỉ pass cuối.
    this.renderer.info.reset();
    if (this.quality==='low') this.renderer.render(this.scene,this.camera);
    else this.composer.render();
  }
}
