// Chạy trong Chrome: dựng một yêu thú từ GLB rồi vẽ lại bằng nét mực và mảng loãng trên giấy. Gọi bởi `beast-sketch.mjs`.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const { clip, at, yaw, pitch, near = 1, shift = [0, 0], tint, gain = 1, hide = [] } = window.POSE, W = 1280, H = 840;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
document.body.style.margin = 0;
document.body.append(r.domElement);
await MeshoptDecoder.ready;
const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(atob(window.GLB), (c) => c.charCodeAt(0)).buffer, '');
const s = new THREE.Scene(), mixer = new THREE.AnimationMixer(g.scene), box = new THREE.Box3(), meshes = [];
s.add(g.scene, new THREE.HemisphereLight(0xffffff, 0x777777, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 3.2);
sun.position.set(-3, 6, 4);
s.add(sun);
const c = g.animations.find((a) => a.name === clip), a = mixer.clipAction(c);
a.play();
mixer.setTime(c.duration * at);
g.scene.traverse((o) => {
  if (o.name.endsWith('_LOD1')) return void (o.visible = false);
  if (!o.isMesh) return;
  if (hide.includes(o.material.name)) return void (o.visible = false);
  o.frustumCulled = false;
  meshes.push(o);
});
g.scene.updateMatrixWorld(true);
for (const m of meshes) { if (!m.isSkinnedMesh) continue; let p = m, far = false; while (p) { far ||= p.name.endsWith('_LOD1'); p = p.parent; } if (far) continue; m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length(), d = (size * 1.62) / near;
const cam = new THREE.PerspectiveCamera(30, W / H, d - size, d + size);
cam.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * d, mid.y + Math.sin(pitch) * d, mid.z + Math.cos(yaw) * Math.cos(pitch) * d);
cam.lookAt(mid);
cam.setViewOffset(W, H, shift[0], shift[1], W, H);
const shot = () => { const t = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType }); t.depthTexture = new THREE.DepthTexture(W, H); r.setRenderTarget(t); r.setClearColor(0x000000, 0); r.clear(); r.render(s, cam); r.setRenderTarget(null); return t; };
const lit = shot();
s.overrideMaterial = new THREE.MeshNormalMaterial();
const nor = shot();
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { L: { value: lit.texture }, N: { value: nor.texture }, D: { value: nor.depthTexture }, gain: { value: gain }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, tint: { value: new THREE.Color(tint) } },
  vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D L, N, D; uniform vec2 px; uniform vec3 tint; uniform float gain;
    float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
    float edge(vec2 p, float w) {
      vec2 o = px * w; vec4 a = texture2D(N, p + vec2(o.x, o.y)), b = texture2D(N, p - vec2(o.x, o.y)), c = texture2D(N, p + vec2(-o.x, o.y)), d = texture2D(N, p + vec2(o.x, -o.y));
      float za = texture2D(D, p + o).r, zb = texture2D(D, p - o).r, zc = texture2D(D, p + vec2(-o.x, o.y)).r, zd = texture2D(D, p + vec2(o.x, -o.y)).r;
      float inner = length(a.rgb - b.rgb) + length(c.rgb - d.rgb), rim = abs(a.a - b.a) + abs(c.a - d.a), deep = abs(za - zb) + abs(zc - zd);
      return smoothstep(0.55, 1.25, inner) * 0.55 + smoothstep(0.02, 0.07, deep) * 0.8 + rim * 1.2;
    }
    float hatch(vec2 p, float ang, float gap) { vec2 d = vec2(cos(ang), sin(ang)); float w = dot(p, d) + 5.0 * n(p * 0.02); return smoothstep(0.34, 0.12, abs(fract(w / gap) - 0.5)) * smoothstep(0.15, 0.55, n(p * 0.09 + ang)); }
    void main() {
      vec2 q = u / px, wob = (vec2(n(q * 0.03), n(q * 0.03 + 71.0)) - 0.5) * px * 5.0;
      // Giấy: sợi thô, ố nhẹ ở góc.
      vec3 paper = vec3(0.925, 0.885, 0.79) * (0.965 + 0.05 * n(q * 0.35) + 0.03 * n(q * vec2(0.012, 0.3)));
      paper *= 1.0 - 0.16 * smoothstep(0.45, 0.85, length(u - 0.5)) - 0.05 * n(q * 0.008);
      vec4 lit = texture2D(L, u + wob * 0.6); float body = lit.a, lum = pow(clamp(gain * dot(lit.rgb, vec3(0.3, 0.59, 0.11)) / max(body, 0.01), 0.0, 1.0), 0.45);
      float dry = 0.72 + 0.5 * n(q * vec2(0.05, 0.16)), press = 0.55 + 0.9 * n(q * 0.012 + 9.0);
      float ink = edge(u + wob, 0.9 + 1.1 * press) * dry;
      float dark = 1.0 - lum;
      float strokes = smoothstep(0.38, 0.6, dark) * hatch(q, 0.75, 9.0) * 0.55 + smoothstep(0.55, 0.78, dark) * hatch(q, -0.5, 8.0) * 0.6;
      vec3 wash = mix(vec3(1.0), mix(vec3(0.42), tint, 0.62), body * (0.18 + 0.62 * smoothstep(0.1, 0.8, dark)) * (0.75 + 0.35 * n(q * 0.02 + 3.0)));
      vec3 col = paper * wash;
      col = mix(col, vec3(0.13, 0.115, 0.1), clamp(ink + strokes * body, 0.0, 0.93));
      gl_FragColor = vec4(col, 1.0);
    }`,
}));
s.overrideMaterial = null;
r.render(new THREE.Scene().add(quad), new THREE.Camera());
