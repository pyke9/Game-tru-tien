// Lưới ảnh từng khung của một GLB nghiên cứu cục bộ. Mỗi ô: { c: tên clip, f: khung, y: góc quay, p: góc cao, m: 'anh' | 'luoi' | 'xuong' | 'bong' }.
// Thay `f` bằng `u` (0–1) để lấy theo phần của clip; 'bong' tô đen cả thân để so bóng dáng.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const bytes = Uint8Array.from(atob(window.GLB), (c) => c.charCodeAt(0));
const cells = JSON.parse(window.CELLS), cols = window.COLS, rows = Math.ceil(cells.length / cols);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(1800, Math.round(1800 / cols * .75) * rows);
r.setScissorTest(true);
document.body.style.margin = 0;
document.body.append(r.domElement);
await MeshoptDecoder.ready;
const black = new THREE.MeshBasicMaterial({ color: 0 });
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(bytes.buffer, '', (g) => {
  const s = new THREE.Scene(), mixer = new THREE.AnimationMixer(g.scene);
  s.background = new THREE.Color(0x87938c);
  s.add(new THREE.HemisphereLight(0xffffff, 0x556655, 2.4), new THREE.GridHelper(20, 20, 0x445, 0x667), g.scene);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 8, 5);
  s.add(sun);
  const bones = new THREE.SkeletonHelper(g.scene), box = new THREE.Box3();
  bones.material.depthTest = false;
  s.add(bones);
  const skins = [], rest = [];
  g.scene.traverse((o) => rest.push([o, o.position.clone(), o.quaternion.clone()]));
  g.scene.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; skins.push(o); } });
  g.scene.updateMatrixWorld(true);
  for (const m of skins) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
  const mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, size / 100, size * 20), w = 1800 / cols, h = Math.round(w * .75);
  cells.forEach((q, i) => {
    mixer.stopAllAction();
    const clip = g.animations.find((a) => a.name === q.c);
    if (clip) { const a = mixer.clipAction(clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); mixer.setTime(Math.min(clip.duration, q.u !== undefined ? clip.duration * q.u : q.f / (q.fps ?? 15))); }
    else for (const [o, v, k] of rest) { o.position.copy(v); o.quaternion.copy(k); }
    const d = size * (q.d ?? 1.7), y = q.y ?? .9, p = q.p ?? .25;
    cam.position.set(mid.x + Math.sin(y) * Math.cos(p) * d, mid.y + Math.sin(p) * d, mid.z + Math.cos(y) * Math.cos(p) * d);
    cam.lookAt(mid);
    bones.visible = q.m === 'xuong';
    for (const m of skins) { m.material.wireframe = q.m === 'luoi'; m.material.transparent = q.m === 'xuong'; m.material.opacity = q.m === 'xuong' ? .3 : 1; m.material.needsUpdate = true; }
    const x = (i % cols) * w, yy = (rows - 1 - Math.floor(i / cols)) * h;
    r.setViewport(x, yy, w, h);
    r.setScissor(x, yy, w, h);
    s.overrideMaterial = q.m === 'bong' ? black : null;
    r.render(s, cam);
    const t = document.createElement('div');
    t.textContent = q.t ?? `${q.c ?? 'gốc'} ${q.f ?? ''}`;
    t.style.cssText = `position:absolute;left:${x + 6}px;top:${Math.floor(i / cols) * h + 4}px;font:16px Segoe UI;color:#fff;text-shadow:0 0 3px #000`;
    document.body.append(t);
  });
}, (e) => (document.body.textContent = String(e)));
