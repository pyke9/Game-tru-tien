import * as THREE from 'three';
import { ProgramKeeper } from './programKeeper';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GFX, ResolutionGovernor, type GfxPreset } from './gfx';

const QUALITY_KEY = 'vtl.gfx';

export function loadQuality(): GfxPreset {
  const q = localStorage.getItem(QUALITY_KEY);
  return q === 'high' || q === 'low' ? q : 'medium';
}
export function saveQuality(q: GfxPreset): void {
  localStorage.setItem(QUALITY_KEY, q);
}

/**
 * Vẽ cảnh vào bộ đệm khử răng cưa riêng rồi chép sang chuỗi hậu kỳ. Chỉ lượt này cần nhiều mẫu:
 * để cả chuỗi dùng bộ đệm nhiều mẫu thì mỗi lượt sau đều phải gộp mẫu lại, tốn hơn 10 ms trên card tích hợp.
 */
class ScenePass extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  private copy = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null as THREE.Texture | null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private quad = new FullScreenQuad(this.copy);

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, w: number, h: number) {
    super();
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  }

  override setSize(w: number, h: number): void {
    this.target.setSize(w, h);
  }

  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.copy.uniforms.tDiffuse.value = this.target.texture;
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
  }
}

/** Chỉnh màu + vignette trong không gian tuyến tính HDR, rồi đổi sang màu màn hình ngay trong cùng lượt. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.02 }, uWarm: { value: 0.012 }, uVig: { value: 0.26 } },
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
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/**
 * Chuỗi hậu kỳ: render (MSAA 4x, HDR half-float) → bloom (chỉ vùng rất sáng: đèn lồng, hiệu ứng, linh quang)
 * → chỉnh màu + vignette + tone mapping ACES + sRGB.
 * Mức Vừa bỏ bloom và giảm khử răng cưa; mức Thấp vẽ thẳng ra màn hình (gfx.ts).
 */
export class PostFx {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scenePass: ScenePass;
  private preset: GfxPreset = 'high';
  private governor = new ResolutionGovernor(1);

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.Camera,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    this.composer = new EffectComposer(renderer, rt);
    this.scenePass = new ScenePass(scene, camera, size.x, size.y);
    this.composer.addPass(this.scenePass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.55, 0.92);
    // Quầng sáng vốn mờ nên tính ở nửa độ phân giải.
    const setBloomSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => setBloomSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GradeShader));
  }

  private readonly programs = new ProgramKeeper();

  setQuality(q: GfxPreset): void {
    this.preset = q;
    this.bloom.enabled = GFX[q].bloom;
    this.governor = new ResolutionGovernor(GFX[q].minScale);
    this.applyScale();
  }

  /** Tỉ lệ độ phân giải đang dùng so với trần của mức đồ họa. */
  get scale(): number {
    return this.governor.scale;
  }

  /** Gọi mỗi khung hình: hạ hoặc nâng độ phân giải theo tốc độ máy. */
  adapt(dt: number): void {
    if (this.governor.frame(dt)) this.applyScale();
  }

  private applyScale(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, GFX[this.preset].pixelRatio) * this.governor.scale);
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(w: number, h: number): void {
    // Đặt samples trước khi resize để render target được cấp lại đúng MSAA ngay cả khi DPR không đổi.
    const target = this.scenePass.target;
    if (target.samples !== GFX[this.preset].msaa) {
      target.samples = GFX[this.preset].msaa;
      target.dispose();
    }
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  render(): void {
    // Gom thống kê của toàn chuỗi EffectComposer vào một frame thay vì chỉ pass cuối.
    this.renderer.info.reset();
    if (!GFX[this.preset].post) this.renderer.render(this.scene,this.camera);
    else this.composer.render();
    this.programs.hold(this.renderer.info.programs);
  }
}
