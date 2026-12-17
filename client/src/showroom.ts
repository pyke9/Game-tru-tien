import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MONSTERS } from '../../shared/data/monsters';
import { SKILLS } from '../../shared/data/skills';
import { FxManager } from './fx/effects';
import { NPCS } from '../../shared/data/npcs';
import { SECTS, getSect } from '../../shared/data/sects';
import {
  proceduralFactory,
  type AnimInput,
  type CharacterView,
  type GearVis,
  type ModelFactory,
  type MonsterView,
  type NpcStyle,
} from './entities/modelApi';
import { createNameTag } from './entities/nameTag';
import { CharacterModel } from './entities/characterModel';
import { EXPRESSIONS } from './entities/faceLayout';
import { setSceneWind } from './entities/windState';
import { setGlowQuality } from './entities/enhanceGlow';
import { isGlowUp } from '../../shared/glow';
import { buildQueue } from './entities/buildQueue';
import type { Appearance } from '../../shared/appearance';
import {
  BUILD_RANGE,
  EYE_COLORS,
  FACES,
  GENDERS,
  HAIRS,
  HAIR_COLORS,
  HEIGHT_RANGE,
  SKIN_COLORS,
} from '../../shared/data/appearance';

/**
 * Phòng trưng bày (công cụ debug): xếp toàn bộ nhân vật 6 phái, NPC và quái để soi model và hoạt cảnh.
 * Mở http://localhost:5173/showroom.html khi chạy `npm run dev`.
 */

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fc4d8);
scene.fog = new THREE.Fog(0x9fc4d8, 30, 70);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, 3.5, 13);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.1, 0);
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xdfefff, 0x5a4a32, 1.4));
const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
sun.position.set(6, 12, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8068, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

const NPC_STYLE: Record<string, NpcStyle> = { van_hac: 'elder', han_thiet: 'smith', ba_to: 'granny', ly_tuan_son: 'guard', thanh_y: 'healer' };
const factory: ModelFactory = proceduralFactory;
const chars: CharacterView[] = [];
const monsters: MonsterView[] = [];

function label(obj: THREE.Object3D, name: string, sub: string, y: number): void {
  const t = createNameTag(name, sub, '#ffe9b0');
  t.position.y = y;
  t.scale.multiplyScalar(0.45);
  obj.add(t);
}

/** Nhân vật người chơi (không phải NPC) kèm phái, để thử mặc trang bị. */
const players: { m: CharacterView; sectId: string }[] = [];
SECTS.forEach((s, i) => {
  const m = factory.character(s);
  m.root.position.set((i - (SECTS.length - 1) / 2) * 1.8, 0, 0);
  label(m.root, s.name, s.weapon, 2.5);
  scene.add(m.root);
  chars.push(m);
  players.push({ m, sectId: s.id });
});
NPCS.forEach((n, i) => {
  const base = getSect('lang_tieu')!;
  const m = factory.character({ ...base, color: n.robe, accent: n.trim }, undefined, NPC_STYLE[n.id] ?? 'elder');
  m.root.position.set((i - (NPCS.length - 1) / 2) * 1.8, 0, -4);
  label(m.root, n.name, n.title, 2.5);
  scene.add(m.root);
  chars.push(m);
});
// Hàng ngoại hình: mỗi kiểu tóc của cả hai giới tính, khuôn mặt và màu lần lượt, chiều cao/vóc dáng hai đầu khoảng.
const looks: Appearance[] = [];
for (const gender of GENDERS)
  HAIRS[gender].forEach((_h, hair) => {
    const k = looks.length;
    looks.push({
      gender,
      face: k % FACES[gender].length,
      hair,
      hairColor: (k * 5) % HAIR_COLORS.length,
      skin: (k * 3) % SKIN_COLORS.length,
      eye: (k * 7) % EYE_COLORS.length,
      height: k % 3 === 0 ? HEIGHT_RANGE.min : k % 3 === 1 ? 100 : HEIGHT_RANGE.max,
      build: k % 4 === 0 ? BUILD_RANGE.min : k % 4 === 2 ? BUILD_RANGE.max : 100,
    });
  });
looks.forEach((ap, i) => {
  const s = SECTS[i % SECTS.length];
  const m = factory.character(s, ap);
  m.root.position.set((i - (looks.length - 1) / 2) * 1.1, 0, 3);
  label(m.root, HAIRS[ap.gender][ap.hair].id, FACES[ap.gender][ap.face].id, 2.5);
  scene.add(m.root);
  chars.push(m);
  players.push({ m, sectId: s.id });
});
MONSTERS.forEach((d, i) => {
  const m = factory.monster(d);
  const gap = 3.2;
  m.root.position.set((i - (MONSTERS.length - 1) / 2) * gap + (d.boss ? 1.5 : 0), 0, -9.5 - (d.boss ? 2 : 0));
  m.root.rotation.y = 0.5;
  label(m.root, d.name, d.shape, m.height + 0.4);
  scene.add(m.root);
  monsters.push(m);
});

type Mode = 'idle' | 'run' | 'jump' | 'fly' | 'cast' | 'stealth' | 'dead';
let mode: Mode = 'idle';
const bar = document.getElementById('bar')!;
const buttons: HTMLButtonElement[] = [];
const MODES: [Mode, string][] = [['idle', 'Đứng'], ['run', 'Chạy'], ['jump', 'Nhảy'], ['fly', 'Ngự kiếm'], ['cast', 'Vận công'], ['stealth', 'Ẩn thân'], ['dead', 'Trọng thương']];
for (const [id, text] of MODES) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => {
    mode = id;
    buttons.forEach((x) => x.classList.toggle('on', x === b));
  };
  if (id === 'idle') b.classList.add('on');
  bar.appendChild(b);
  buttons.push(b);
}
const atk = document.createElement('button');
atk.textContent = 'Tấn công';
atk.onclick = () => {
  chars.forEach((c) => c.playAttack());
  monsters.forEach((m) => m.playAttack());
};
const hit = document.createElement('button');
hit.textContent = 'Trúng đòn';
hit.onclick = () => {
  chars.forEach((c) => c.flashHit());
  monsters.forEach((m) => m.flashHit());
};
bar.append(atk, hit);
// Nét mặt (1.18) và con ngươi (1.19): đổi lần lượt 6 Expression; mắt liếc trái/phải theo thời gian.
let exprI = 0;
const exprBtn = document.createElement('button');
exprBtn.textContent = `Nét mặt: ${EXPRESSIONS[0]}`;
exprBtn.onclick = () => {
  exprI = (exprI + 1) % EXPRESSIONS.length;
  exprBtn.textContent = `Nét mặt: ${EXPRESSIONS[exprI]}`;
  for (const c of chars) if (c instanceof CharacterModel) c.setExpression(EXPRESSIONS[exprI]);
};
let glance = false;
const eyeBtn = document.createElement('button');
eyeBtn.textContent = 'Liếc mắt';
eyeBtn.onclick = () => {
  glance = !glance;
  eyeBtn.classList.toggle('on', glance);
  if (!glance) for (const c of chars) if (c instanceof CharacterModel) c.setEyeLook(0, 0);
};
let hat = false;
const hatBtn = document.createElement('button');
hatBtn.textContent = 'Đội mũ (tóc thu gọn)';
hatBtn.onclick = () => {
  hat = !hat;
  hatBtn.classList.toggle('on', hat);
  for (const c of chars) if (c instanceof CharacterModel) c.setHatWorn(hat);
};
bar.append(exprBtn, eyeBtn, hatBtn);

// Gió (2.11): đổi lần lượt sức gió; hướng gió quay chậm để xem vải, tóc, phụ kiện lay mọi phía.
const WINDS: [number, string][] = [[0.16, 'quang'], [0.4, 'mây'], [0.7, 'mưa'], [1, 'bão'], [0, 'lặng']];
let windI = 0;
const windBtn = document.createElement('button');
windBtn.textContent = `Gió: ${WINDS[0][1]}`;
windBtn.onclick = () => {
  windI = (windI + 1) % WINDS.length;
  windBtn.textContent = `Gió: ${WINDS[windI][1]}`;
};
// Mức giản lược (2.15, 15.6): lay bằng dao động sin, không mô phỏng.
let reduced = false;
const lodBtn = document.createElement('button');
lodBtn.textContent = 'Giản lược';
lodBtn.onclick = () => {
  reduced = !reduced;
  lodBtn.classList.toggle('on', reduced);
  for (const c of chars) c.setLod(reduced ? 'reduced' : 'full');
};
bar.append(windBtn, lodBtn);

// Equipment_Visual (2.4 đến 2.7): mặc lần lượt từng bậc trang bị cho mọi nhân vật người chơi.
// "Đồ có tên": vương miện lá, giáp đá, giày lông sói, vũ khí bậc 3, nhẫn epic.
const GEAR_SETS: [string, (sectId: string) => GearVis][] = [
  ['Ô trống', () => ({ w: null, h: null, b: null, f: null, ring: 0, e: 0, dao: null })],
  ...[1, 2, 3].map((t): [string, (sectId: string) => GearVis] => [
    `Bậc ${t}`,
    (sectId) => ({ w: `w_${sectId}_t${t}`, h: `h_t${t}`, b: `b_t${t}`, f: `f_t${t}`, ring: t === 3 ? 1 : 0, e: 0, dao: null }),
  ]),
  ['Đồ có tên', (sectId) => ({ w: `w_${sectId}_t3`, h: 'h_moc_linh', b: 'b_thach_tam', f: 'f_phong_lang', ring: 1, e: 0, dao: null })],
];
let gearI = -1;
const gearBtn = document.createElement('button');
gearBtn.textContent = 'Trang bị: chưa nhận pvis';
gearBtn.onclick = () => {
  gearI = (gearI + 1) % GEAR_SETS.length;
  gearBtn.textContent = `Trang bị: ${GEAR_SETS[gearI][0]}`;
  for (const p of players) p.m.setGear({ ...GEAR_SETS[gearI][1](p.sectId), e: GLOW_LEVELS[glowI] });
};
// Enhance_Glow (Yêu cầu 3): đổi cấp cường hóa vũ khí qua các mốc; lên mốc cao hơn thì phát hiệu ứng lên mốc.
const GLOW_LEVELS = [0, 4, 7, 10];
let glowI = 0;
const glowBtn = document.createElement('button');
glowBtn.textContent = 'Cường hóa: +0';
glowBtn.onclick = () => {
  const prev = GLOW_LEVELS[glowI];
  glowI = (glowI + 1) % GLOW_LEVELS.length;
  const e = GLOW_LEVELS[glowI];
  glowBtn.textContent = `Cường hóa: +${e}`;
  // Chưa mặc gì thì mặc bộ bậc 3 để có vũ khí trang bị.
  if (gearI < 0) {
    gearI = 3;
    gearBtn.textContent = `Trang bị: ${GEAR_SETS[gearI][0]}`;
  }
  for (const p of players) {
    p.m.setGear({ ...GEAR_SETS[gearI][1](p.sectId), e });
    if (isGlowUp(prev, e)) p.m.glowUp();
  }
};
let glowLow = false;
const glowQBtn = document.createElement('button');
glowQBtn.textContent = 'Glow: Cao';
glowQBtn.onclick = () => {
  glowLow = !glowLow;
  glowQBtn.classList.toggle('on', glowLow);
  glowQBtn.textContent = `Glow: ${glowLow ? 'Thấp' : 'Cao'}`;
  setGlowQuality(glowLow ? 'low' : 'high');
};
bar.append(gearBtn, glowBtn, glowQBtn);

// Thử hiệu ứng kỹ năng: mỗi nút phát lần lượt mọi kỹ năng của một phái, từ nhân vật phái đó về phía hình nộm.
const fx = new FxManager(scene);
const dummy = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.8, 12).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x9a7b55 }));
dummy.position.set(0, 0, 6);
dummy.castShadow = true;
scene.add(dummy);
const fxBar = document.createElement('div');
fxBar.style.cssText = 'position:fixed;top:44px;left:8px;display:flex;gap:6px;flex-wrap:wrap;z-index:2';
document.body.appendChild(fxBar);
SECTS.forEach((sect, si) => {
  const b = document.createElement('button');
  b.textContent = `Hiệu ứng: ${sect.name}`;
  b.style.cssText = 'background:#1d2a33;color:#d6f0ff;border:1px solid #4a7a90;padding:4px 8px;border-radius:4px;cursor:pointer';
  b.onclick = () => {
    const ch = chars[si];
    const from = () => ch.root.position;
    const to = () => dummy.position;
    ch.root.rotation.y = Math.atan2(dummy.position.x - ch.root.position.x, dummy.position.z - ch.root.position.z);
    SKILLS.filter((k) => k.sectId === sect.id).forEach((k, i) => {
      setTimeout(() => {
        ch.playAttack();
        fx.playSkill(k.id, k.sectId, k.fx, sect.color, from, to, ch.root.rotation.y, k.radius ?? 3);
        if (k.castTime > 0) fx.castCircle(from, k.sectId, k.castTime);
      }, i * 1100);
    });
  };
  fxBar.appendChild(b);
});

// Soi cận mặt: ?focus=<chỉ số nhân vật>&expr=<0..5>&dist=<m> (ví dụ showroom.html?focus=11&expr=3).
const params = new URLSearchParams(location.search);
const focus = params.get('focus');
if (focus !== null && chars[Number(focus)]) {
  const c = chars[Number(focus)];
  const p = c.root.position;
  const dist = Number(params.get('dist') ?? 0.9);
  camera.position.set(p.x + dist * 0.35, 1.8, p.z + dist);
  controls.target.set(p.x, 1.72, p.z);
  const e = EXPRESSIONS[Number(params.get('expr') ?? 0)];
  if (e) for (const m of chars) if (m instanceof CharacterModel) m.setExpression(e);
}

const clock = new THREE.Clock();
let time = 0;
(window as unknown as { __showroom: unknown }).__showroom = { chars, monsters, camera, controls, get fx() { return fx; }, setMode: (m: Mode) => (mode = m) };
function loop(): void {
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;
  const a: AnimInput = {
    speed: mode === 'run' ? 6 : mode === 'fly' ? 14 : 0,
    flying: mode === 'fly',
    grounded: mode !== 'jump' && mode !== 'fly',
    vy: mode === 'jump' ? Math.sin(time * 2) * 8 : 0,
    casting: mode === 'cast',
    stealth: mode === 'stealth',
    dead: mode === 'dead',
  };
  const wa = time * 0.15;
  setSceneWind({ dirX: Math.cos(wa), dirZ: Math.sin(wa), strength: WINDS[windI][0] });
  for (const c of chars) c.update(dt, a, time);
  if (glance) for (const c of chars) if (c instanceof CharacterModel) c.setEyeLook(Math.sin(time * 1.3) * 0.26, Math.sin(time * 0.7) * 0.12);
  for (const m of monsters) m.update(dt, mode === 'run' ? 5 : 0, mode === 'dead', time);
  fx.update(dt);
  buildQueue.run();
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
