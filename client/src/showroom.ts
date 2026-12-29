import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { encodeAppearance, randomAppearance, defaultAppearance, type Appearance } from '../../shared/appearance';
import { BUILD_RANGE, EYE_COLORS, FACES, GENDERS, HAIRS, HAIR_COLORS, HEIGHT_RANGE, SKIN_COLORS } from '../../shared/data/appearance';
import { MONSTERS } from '../../shared/data/monsters';
import { NPCS } from '../../shared/data/npcs';
import { SECTS, getSect } from '../../shared/data/sects';
import { SKILLS, type SkillDef } from '../../shared/data/skills';
import { isGlowUp } from '../../shared/glow';
import { mulberry32 } from '../../shared/rng';
import { buildQueue } from './entities/buildQueue';
import { CharacterModel } from './entities/characterModel';
import type { AnimState } from './entities/animBlender';
import { EXPRESSIONS, type Expression } from './entities/faceLayout';
import { type LookCandidates } from './entities/motion/lookAt';
import { createNameTag } from './entities/nameTag';
import { proceduralFactory, type AnimInput, type CharacterView, type GearVis, type Lod, type ModelFactory, type MonsterView, type NpcStyle } from './entities/modelApi';
import { setGlowQuality } from './entities/enhanceGlow';
import { setSceneWind } from './entities/windState';
import { audio } from './audio/audio';
import { buildFx } from './fx/builders';
import { FxManager } from './fx/effects';
import { createGroundDecal, type GroundDecalHandle } from './fx/groundDecalView';
import { getSkillFx } from './fx/skillFx/defs';
import { planTimeline } from './fx/skillFx/timeline';
import { fxScale } from './fx/fxBudget';
import { levelTier, phaseLayers } from './fx/skillFx/variants';
import { PHASE_ORDER, type FxCtx, type FxPhase, type ImpactKind } from './fx/skillFx/types';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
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
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8068, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

const NPC_STYLE: Record<string, NpcStyle> = { van_hac: 'elder', han_thiet: 'smith', ba_to: 'granny', ly_tuan_son: 'guard', thanh_y: 'healer' };
const factory: ModelFactory = proceduralFactory;
const chars: CharacterView[] = [];
const monsters: MonsterView[] = [];
const players: { m: CharacterView; sectId: string }[] = [];

function label(obj: THREE.Object3D, name: string, sub: string, y: number): void {
  const tag = createNameTag(name, sub, '#ffe9b0');
  tag.position.y = y;
  tag.scale.multiplyScalar(0.45);
  obj.add(tag);
}

SECTS.forEach((sect, i) => {
  const m = factory.character(sect);
  m.root.position.set((i - (SECTS.length - 1) / 2) * 1.8, 0, 0);
  label(m.root, sect.name, sect.weapon, 2.5);
  scene.add(m.root);
  chars.push(m);
  players.push({ m, sectId: sect.id });
});
NPCS.forEach((npc, i) => {
  const base = getSect('lang_tieu')!;
  const m = factory.character({ ...base, color: npc.robe, accent: npc.trim }, undefined, NPC_STYLE[npc.id] ?? 'elder');
  m.root.position.set((i - (NPCS.length - 1) / 2) * 1.8, 0, -4);
  label(m.root, npc.name, npc.title, 2.5);
  scene.add(m.root);
  chars.push(m);
});
const looks: Appearance[] = [];
for (const gender of GENDERS) HAIRS[gender].forEach((_hair, hair) => {
  const k = looks.length;
  looks.push({ gender, face: k % FACES[gender].length, hair, hairColor: (k * 5) % HAIR_COLORS.length, skin: (k * 3) % SKIN_COLORS.length, eye: (k * 7) % EYE_COLORS.length, height: k % 3 === 0 ? HEIGHT_RANGE.min : k % 3 === 1 ? 100 : HEIGHT_RANGE.max, build: k % 4 === 0 ? BUILD_RANGE.min : k % 4 === 2 ? BUILD_RANGE.max : 100 });
});
looks.forEach((ap, i) => {
  const sect = SECTS[i % SECTS.length];
  const m = factory.character(sect, ap);
  m.root.position.set((i - (looks.length - 1) / 2) * 1.1, 0, 3);
  label(m.root, HAIRS[ap.gender][ap.hair].id, FACES[ap.gender][ap.face].id, 2.5);
  scene.add(m.root);
  chars.push(m);
  players.push({ m, sectId: sect.id });
});
MONSTERS.forEach((def, i) => {
  const m = factory.monster(def);
  m.root.position.set((i - (MONSTERS.length - 1) / 2) * 3.2 + (def.boss ? 1.5 : 0), 0, -9.5 - (def.boss ? 2 : 0));
  m.root.rotation.y = 0.5;
  label(m.root, def.name, def.shape, m.height + 0.4);
  scene.add(m.root);
  monsters.push(m);
});

const fx = new FxManager(scene);
const dummy = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 1.8, 12).translate(0, 0.9, 0), new THREE.MeshStandardMaterial({ color: 0x9a7b55 }));
dummy.position.set(0, 0, 6);
dummy.castShadow = true;
scene.add(dummy);

type Mode = 'walk' | 'talk' | 'idle' | 'run' | 'jump' | 'fall' | 'fly' | 'cast' | 'dead';
let mode: Mode = 'idle';
let playback = 1;
let windStrength = 0.16;
let lod: Lod = 'full';
let quality: 'high' | 'low' = 'high';
let appearance = defaultAppearance(SECTS[0].id);
let focusPlayer = players[0];
let gearSet = 'empty';
let enhance = 0;
let slotGear: GearVis = { w: null, h: null, b: null, f: null, ring: 0, e: 0, dao: null };
let lookEnabled = false;
let combatStance = false;
const lookTarget = new THREE.Vector3(0, 1.7, 4);
const benchmarkModels: CharacterView[] = [];
const skillTimers = new Set<number>();
let previewDecal: GroundDecalHandle | null = null;

const tabs = document.getElementById('tabs')!;
const panels = document.getElementById('panels')!;
const sidebar = document.getElementById('sidebar')!;
document.getElementById('sidebar-toggle')!.onclick = () => sidebar.classList.toggle('closed');
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
function addPanel(id: string, title: string): HTMLElement {
  const button = el('button');
  button.textContent = title;
  const panel = el('section', 'panel');
  panel.id = `panel-${id}`;
  button.onclick = () => {
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === button));
    panels.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', p === panel));
  };
  tabs.append(button);
  panels.append(panel);
  if (tabs.children.length === 1) button.click();
  return panel;
}
function field(parent: HTMLElement, label: string, control: HTMLElement, value?: HTMLElement): void {
  const row = el('label', 'field');
  const caption = el('span');
  caption.textContent = label;
  row.append(caption, control);
  if (value) row.append(value);
  parent.append(row);
}
function select<T extends string>(items: readonly (readonly [T, string])[], value: T, change: (v: T) => void): HTMLSelectElement {
  const s = el('select');
  for (const [v, text] of items) s.add(new Option(text, v));
  s.value = value;
  s.onchange = () => change(s.value as T);
  return s;
}
function range(min: number, max: number, step: number, value: number, change: (v: number) => void): [HTMLInputElement, HTMLElement] {
  const input = el('input');
  input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(value);
  const out = el('span', 'value'); out.textContent = String(value);
  input.oninput = () => { const v = Number(input.value); out.textContent = input.value; change(v); };
  return [input, out];
}
function button(text: string, action: () => void): HTMLButtonElement {
  const b = el('button'); b.textContent = text; b.onclick = action; return b;
}
function group(parent: HTMLElement, title: string): HTMLFieldSetElement {
  const f = el('fieldset'); const legend = el('legend'); legend.textContent = title; f.append(legend); parent.append(f); return f;
}
function options<T extends string>(values: readonly T[]): readonly (readonly [T, string])[] { return values.map((v) => [v, v]); }

function applyAppearance(): void {
  const old = focusPlayer.m;
  if (focusPlayer.sectId === 'lang_tieu' && old instanceof CharacterModel && old.look.gender !== appearance.gender) {
    const sect = getSect(focusPlayer.sectId)!;
    const model = factory.character(sect, appearance);
    model.root.position.copy(old.root.position);
    label(model.root, sect.name, sect.weapon, 2.5);
    scene.remove(old.root);
    chars[chars.indexOf(old)] = focusPlayer.m = model;
    old.dispose();
    scene.add(model.root);
    applyGear();
  } else old.setAppearance(appearance);
  appearanceCode.value = encodeAppearance(appearance);
}
function rebuildAppearanceChoices(): void {
  faceSelect.replaceChildren(...FACES[appearance.gender].map((x, i) => new Option(x.id, String(i))));
  hairSelect.replaceChildren(...HAIRS[appearance.gender].map((x, i) => new Option(x.id, String(i))));
  appearance.face = Math.min(appearance.face, FACES[appearance.gender].length - 1);
  appearance.hair = Math.min(appearance.hair, HAIRS[appearance.gender].length - 1);
  faceSelect.value = String(appearance.face); hairSelect.value = String(appearance.hair);
}

const modelPanel = addPanel('model', 'Model');
const appearanceGroup = group(modelPanel, 'Appearance Focus');
field(appearanceGroup, 'Sect / focus', select(SECTS.map((s) => [s.id, s.name] as const), SECTS[0].id, (id) => {
  focusPlayer = players[SECTS.findIndex((s) => s.id === id)];
  appearance = defaultAppearance(id);
  genderSelect.value = appearance.gender; rebuildAppearanceChoices(); syncAppearanceControls(); applyAppearance();
  controls.target.copy(focusPlayer.m.root.position).add(new THREE.Vector3(0, 1.2, 0));
}));
const genderSelect = select(options(GENDERS), appearance.gender, (gender) => { appearance.gender = gender; appearance.face = 0; appearance.hair = 0; rebuildAppearanceChoices(); applyAppearance(); });
field(appearanceGroup, 'Gender', genderSelect);
const faceSelect = el('select'); faceSelect.onchange = () => { appearance.face = Number(faceSelect.value); applyAppearance(); }; field(appearanceGroup, 'Face', faceSelect);
const hairSelect = el('select'); hairSelect.onchange = () => { appearance.hair = Number(hairSelect.value); applyAppearance(); }; field(appearanceGroup, 'Hair', hairSelect);
const catalogSelect = (items: readonly number[], key: 'hairColor' | 'skin' | 'eye') => select(items.map((c, i) => [String(i), `#${c.toString(16).padStart(6, '0')}`] as const), String(appearance[key]), (v) => { appearance[key] = Number(v); applyAppearance(); });
const hairColorSelect = catalogSelect(HAIR_COLORS, 'hairColor'); field(appearanceGroup, 'Hair color', hairColorSelect);
const skinSelect = catalogSelect(SKIN_COLORS, 'skin'); field(appearanceGroup, 'Skin color', skinSelect);
const eyeSelect = catalogSelect(EYE_COLORS, 'eye'); field(appearanceGroup, 'Eye color', eyeSelect);
const [heightInput, heightValue] = range(HEIGHT_RANGE.min, HEIGHT_RANGE.max, 1, appearance.height, (v) => { appearance.height = v; applyAppearance(); }); field(appearanceGroup, 'Height', heightInput, heightValue);
const [buildInput, buildValue] = range(BUILD_RANGE.min, BUILD_RANGE.max, 1, appearance.build, (v) => { appearance.build = v; applyAppearance(); }); field(appearanceGroup, 'Build', buildInput, buildValue);
const appearanceCode = el('input'); appearanceCode.type = 'text'; appearanceCode.readOnly = true; field(appearanceGroup, 'Encoded', appearanceCode);
appearanceGroup.append(button('Random appearance', () => { appearance = randomAppearance(Math.random); genderSelect.value = appearance.gender; rebuildAppearanceChoices(); syncAppearanceControls(); applyAppearance(); }));
function syncAppearanceControls(): void {
  hairColorSelect.value = String(appearance.hairColor); skinSelect.value = String(appearance.skin); eyeSelect.value = String(appearance.eye);
  heightInput.value = String(appearance.height); heightValue.textContent = String(appearance.height); buildInput.value = String(appearance.build); buildValue.textContent = String(appearance.build);
}
rebuildAppearanceChoices(); applyAppearance();

const gearGroup = group(modelPanel, 'Gear & Enhance');
const GEAR_SETS: Record<string, (sectId: string, e: number) => GearVis> = {
  empty: (_sectId, e) => ({ w: null, h: null, b: null, f: null, ring: 0, e, dao: null }),
  tier1: (s, e) => ({ w: `w_${s}_t1`, h: 'h_t1', b: 'b_t1', f: 'f_t1', ring: 0, e, dao: null }),
  tier2: (s, e) => ({ w: `w_${s}_t2`, h: 'h_t2', b: 'b_t2', f: 'f_t2', ring: 0, e, dao: null }),
  tier3: (s, e) => ({ w: `w_${s}_t3`, h: 'h_t3', b: 'b_t3', f: 'f_t3', ring: 1, e, dao: null }),
  named: (s, e) => ({ w: `w_${s}_t3`, h: 'h_moc_linh', b: 'b_thach_tam', f: 'f_phong_lang', ring: 1, e, dao: null }),
};
function applyGear(previous = enhance): void {
  for (const p of players) { p.m.setGear(GEAR_SETS[gearSet](p.sectId, enhance)); p.m.setGlow(enhance); if (isGlowUp(previous, enhance)) p.m.glowUp(); }
  slotGear = { ...GEAR_SETS[gearSet](focusPlayer.sectId, enhance) };
  syncSlotGear();
}
field(gearGroup, 'Set', select([['empty', 'Empty'], ['tier1', 'Tier 1'], ['tier2', 'Tier 2'], ['tier3', 'Tier 3'], ['named', 'Named']] as const, gearSet, (v) => { gearSet = v; applyGear(); }));
const [enhanceInput, enhanceValue] = range(0, 10, 1, enhance, (v) => { const previous = enhance; enhance = v; applyGear(previous); }); field(gearGroup, 'Enhance', enhanceInput, enhanceValue);
type SlotChoice = '' | '1' | '2' | '3' | 'named';
const slotOptions = (named: boolean): readonly (readonly [SlotChoice, string])[] => [
  ['', 'Empty'], ['1', 'Tier 1'], ['2', 'Tier 2'], ['3', 'Tier 3'], ...(named ? ([['named', 'Named']] as const) : []),
];
const weaponSlot = select(slotOptions(false), '', (v) => {
  slotGear = { ...slotGear, w: v ? `w_${focusPlayer.sectId}_t${v}` : null };
  applySlotGear();
});
const headSlot = select(slotOptions(true), '', (v) => {
  slotGear = { ...slotGear, h: v ? (v === 'named' ? 'h_moc_linh' : `h_t${v}`) : null };
  applySlotGear();
});
const bodySlot = select(slotOptions(true), '', (v) => {
  slotGear = { ...slotGear, b: v ? (v === 'named' ? 'b_thach_tam' : `b_t${v}`) : null };
  applySlotGear();
});
const feetSlot = select(slotOptions(true), '', (v) => {
  slotGear = { ...slotGear, f: v ? (v === 'named' ? 'f_phong_lang' : `f_t${v}`) : null };
  applySlotGear();
});
const ringSlot = select([['0', 'Empty'], ['1', 'Epic']] as const, '0', (v) => {
  slotGear = { ...slotGear, ring: Number(v) as 0 | 1 };
  applySlotGear();
});
field(gearGroup, 'Weapon', weaponSlot); field(gearGroup, 'Head', headSlot); field(gearGroup, 'Body', bodySlot); field(gearGroup, 'Feet', feetSlot); field(gearGroup, 'Ring', ringSlot);
function applySlotGear(): void {
  slotGear = { ...slotGear, e: enhance };
  focusPlayer.m.setGear(slotGear);
  focusPlayer.m.setGlow(enhance);
}
function syncSlotGear(): void {
  const tier = (id: string | null, named: string): string => !id ? '' : id === named ? 'named' : /_t([123])$/.exec(id)?.[1] ?? '';
  weaponSlot.value = tier(slotGear.w, '');
  headSlot.value = tier(slotGear.h, 'h_moc_linh'); bodySlot.value = tier(slotGear.b, 'b_thach_tam'); feetSlot.value = tier(slotGear.f, 'f_phong_lang'); ringSlot.value = String(slotGear.ring);
}

const motionPanel = addPanel('motion', 'Motion');
const motionGroup = group(motionPanel, 'Animation & Feedback');
const wolfIndex = MONSTERS.findIndex(m => m.id === 'tich_lang');
const focusActions = el('div','actions');
function frameActor(actor: CharacterView | MonsterView, wolf=false) {
  const p=actor.root.position;
  controls.target.set(p.x,wolf ? .78 : 1.05,p.z);
  camera.position.copy(controls.target).add(wolf ? new THREE.Vector3(3.6,.55,.24) : new THREE.Vector3(.8,.3,3.7));
  controls.update();
}
focusActions.append(button('Nh?n v?t',()=>frameActor(focusPlayer.m)),
  button('NPC',()=>frameActor(chars[SECTS.length])),
  button('T?ch Lang',()=>frameActor(monsters[wolfIndex],true)));
motionGroup.append(focusActions);
const ALL_ANIM_STATES: readonly (AnimState | 'walk' | 'talk' | 'attack_1' | 'attack_2' | 'bite' | 'death')[] = ['idle','walk','talk','attack_1','attack_2','bite','death', 'run', 'jump', 'fall', 'fly', 'ride', 'cast', 'attack', 'hit', 'dead', 'npcWork', 'npcSit', 'npcSleep'];
let visualLevel=1;
field(motionGroup, 'Cảnh giới', select([['1','Luyện Khí'],['16','Trúc Cơ'],['31','Kim Đan'],['46','Nguyên Anh']] as const,'1',v=>{visualLevel=Number(v);}));
field(motionGroup, 'AnimState', select(options(ALL_ANIM_STATES), 'idle', (state) => {
  if (state === 'death') { mode = 'dead'; return; }
  if (state === 'attack_1' || state === 'attack_2') {
    mode='idle';
    players.forEach(p=>p.m.playAttack(state === 'attack_1' ? 1 : 2));
    return;
  }
  if (state === 'bite') {
    mode='idle';
    monsters.forEach((m,i)=>{if(MONSTERS[i].shape==='wolf') m.playAttack()});
    return;
  }
  if (state === 'attack' || state === 'hit') mode='idle';
  if (state === 'attack') { chars.forEach((c) => c.playAttack()); monsters.forEach((m) => m.playAttack()); return; }
  if (state === 'hit') { chars.forEach((c) => c.flashHit()); monsters.forEach((m) => m.flashHit()); return; }
  // Các state NPC/ride dùng tư thế idle/fly gần nhất mà model runtime hiện hỗ trợ.
  mode = state === 'ride' ? 'fly' : state === 'npcWork' || state === 'npcSit' || state === 'npcSleep' ? 'idle' : state;
}));
const feedback = el('div', 'actions');
feedback.append(button('Attack', () => { chars.forEach((c) => c.playAttack()); monsters.forEach((m) => m.playAttack()); }), button('Hit / flash', () => { chars.forEach((c) => c.flashHit()); monsters.forEach((m) => m.flashHit()); }), button('Knock', () => { chars.forEach((c) => c.knock(0.7, 0.7)); monsters.forEach((m) => m.knock(0.7, 0.7)); }), button('Glow flash', () => players.forEach((p) => p.m.flashGlow())));
motionGroup.append(feedback);
field(motionGroup, 'Expression', select(EXPRESSIONS.map((x) => [x, x] as const), EXPRESSIONS[0], (v) => { for (const c of chars) if (c instanceof CharacterModel) c.setExpression(v as Expression); }));
field(motionGroup, 'Playback', select([['1', '1x'], ['0.25', '0.25x'], ['0', 'Pause']] as const, '1', (v) => { playback = Number(v); }));
const stanceButton = button('Combat stance: off', () => {
  combatStance = !combatStance;
  stanceButton.textContent = `Combat stance: ${combatStance ? 'on' : 'off'}`;
  stanceButton.classList.toggle('on', combatStance);
});
motionGroup.append(stanceButton, button('Trigger fidget', () => {
  for (const c of chars) c.triggerFidget();
}));
const lookGroup = group(motionPanel, 'Look_At & Environment');
const lookButton = button('Look_At: off', () => { lookEnabled = !lookEnabled; lookButton.textContent = `Look_At: ${lookEnabled ? 'on' : 'off'}`; lookButton.classList.toggle('on', lookEnabled); if (!lookEnabled) chars.forEach((c) => c.setLookCandidates(null)); });
lookGroup.append(lookButton);
const lookHandle = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0xffd060, depthTest: false }),
);
lookHandle.position.copy(lookTarget);
lookHandle.renderOrder = 10;
scene.add(lookHandle);
const lookRay = new THREE.Raycaster();
const lookPointer = new THREE.Vector2();
const lookPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -lookTarget.y);
let draggingLook = false;
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (!lookEnabled) return;
  lookPointer.set((event.clientX / renderer.domElement.clientWidth) * 2 - 1, -(event.clientY / renderer.domElement.clientHeight) * 2 + 1);
  lookRay.setFromCamera(lookPointer, camera);
  draggingLook = lookRay.intersectObject(lookHandle).length > 0;
  if (draggingLook) renderer.domElement.setPointerCapture(event.pointerId);
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!draggingLook) return;
  lookPointer.set((event.clientX / renderer.domElement.clientWidth) * 2 - 1, -(event.clientY / renderer.domElement.clientHeight) * 2 + 1);
  lookRay.setFromCamera(lookPointer, camera);
  const hit = new THREE.Vector3();
  if (lookRay.ray.intersectPlane(lookPlane, hit)) {
    lookTarget.copy(hit);
    lookHandle.position.copy(hit);
  }
});
renderer.domElement.addEventListener('pointerup', () => { draggingLook = false; });
for (const [axis, min, max] of [['x', -10, 10], ['y', 0, 5], ['z', -10, 10]] as const) { const [input, value] = range(min, max, 0.1, lookTarget[axis], (v) => { lookTarget[axis] = v; }); field(lookGroup, `Target ${axis.toUpperCase()}`, input, value); }
field(lookGroup, 'LOD', select(options<Lod>(['full', 'reduced', 'proxy']), lod, (v) => { lod = v; [...chars, ...benchmarkModels].forEach((c) => c.setLod(lod)); }));
const [windInput, windValue] = range(0, 1, 0.05, windStrength, (v) => { windStrength = v; }); field(lookGroup, 'Wind', windInput, windValue);
const stairs = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12 + i * 0.16, 0.8), new THREE.MeshStandardMaterial({ color: 0x756954 }));
  step.position.set(7, (0.12 + i * 0.16) * 0.5, 2 + i * 0.75);
  step.receiveShadow = true;
  stairs.add(step);
}
scene.add(stairs);
function stairHeight(x: number, z: number): number {
  let height = 0;
  for (let i = 0; i < 4; i++) {
    const centerZ = 2 + i * 0.75;
    if (Math.abs(x - 7) <= 0.65 && Math.abs(z - centerZ) <= 0.4) height = Math.max(height, 0.12 + i * 0.16);
  }
  return height;
}
lookGroup.append(button('Foot IK stairs focus', () => {
  for (const c of chars) c.setGroundHeight(null);
  focusPlayer.m.setGroundHeight(stairHeight);
  focusPlayer.m.root.position.set(7, stairHeight(7, 2.38), 2.38);
  focusPlayer.m.root.rotation.y = Math.PI / 2;
  controls.target.set(7, 1, 3.2);
  camera.position.set(10, 3, 8);
}));

const skillPanel = addPanel('skills', 'Skills');
const skillGroup = group(skillPanel, 'Phased Skill FX');
let skillSect = SECTS[0].id;
let currentSkills = SKILLS.filter((s) => s.sectId === skillSect);
let selectedSkill: SkillDef = currentSkills[0];
let selectedPhase: FxPhase | 'all' = 'all';
let skillSpeed = 1;
let skillLevel = 1;
let impact: ImpactKind = 'normal';
const skillSelect = el('select');
function refreshSkills(): void { currentSkills = SKILLS.filter((s) => s.sectId === skillSect && getSkillFx(s.id)); selectedSkill = currentSkills[0]; skillSelect.replaceChildren(...currentSkills.map((s) => new Option(s.name, s.id))); }
field(skillGroup, 'Sect', select(SECTS.map((s) => [s.id, s.name] as const), skillSect, (v) => { skillSect = v; refreshSkills(); }));
skillSelect.onchange = () => { selectedSkill = currentSkills.find((s) => s.id === skillSelect.value) ?? currentSkills[0]; }; field(skillGroup, 'Skill', skillSelect); refreshSkills();
field(skillGroup, 'Phase', select([['all', 'All phases'], ...PHASE_ORDER.map((p) => [p, p] as const)] as readonly (readonly [FxPhase | 'all', string])[], selectedPhase, (v) => { selectedPhase = v; }));
field(skillGroup, 'Speed', select([['1', '1x'], ['0.25', '0.25x'], ['0.1', '0.1x']] as const, '1', (v) => { skillSpeed = Number(v); }));
const [levelInput, levelValue] = range(1, 10, 1, skillLevel, (v) => { skillLevel = v; }); field(skillGroup, 'Level', levelInput, levelValue);
field(skillGroup, 'ImpactKind', select(options<ImpactKind>(['normal', 'crit', 'absorb', 'miss', 'immune', 'heal']), impact, (v) => { impact = v; }));
const particleStatus = el('div', 'status'); particleStatus.textContent = 'fx.particles: 0';
function fxContext(skill: SkillDef, phase: FxPhase, source: THREE.Vector3, target = dummy.position): FxCtx {
  const def = getSkillFx(skill.id)!;
  if (skill.target.startsWith('self') || skill.target === 'ally_area') target = source;
  return { sourceId: 1, targetId: 2, skillId: skill.id, sectId: skill.sectId, source: () => source, target: () => target, phase, startedAt: performance.now() / 1000, duration: (def.phases[phase]?.dur ?? 0.35) / skillSpeed, color: getSect(skill.sectId)?.color ?? 0xffffff, yaw: Math.atan2(target.x - source.x, target.z - source.z), radius: skill.radius ?? 3, impact };
}
function playPhase(
  skill: SkillDef,
  phase: FxPhase,
  source = players[SECTS.findIndex((s) => s.id === skill.sectId)].m.root.position,
  model?: CharacterView,
): void {
  const ctx = fxContext(skill, phase, source);
  const def = getSkillFx(skill.id)!;
  const layers = phaseLayers(def, phase, skillLevel, skill.daoId ?? null, phase === 'impact' ? impact : undefined);
  const scale = fxScale(levelTier(skillLevel), quality, 1);
  layers.forEach(layer => buildFx(fx, ctx, layer, scale));
  const phaseDef = getSkillFx(skill.id)?.phases[phase];
  if (phaseDef?.sound) audio.cue(phaseDef.sound, { vol: 0.75, pan: 0, priority: 3 });
  const actor = model ?? players[SECTS.findIndex((s) => s.id === skill.sectId)]?.m;
  if (phaseDef?.body) {
    if (phase === 'windup') actor?.pushExpression('focus', Math.max(0.15, ctx.duration));
    if (phase === 'release' || phase === 'impact') actor?.playAttack();
    if (phase === 'release') actor?.clearExpression('focus');
  }
}
function playSelected(): void {
  if (selectedPhase !== 'all') return playPhase(selectedSkill, selectedPhase);
  playSequence(selectedSkill);
}
function playSequence(skill: SkillDef, source?: THREE.Vector3, model?: CharacterView): void {
  const def = getSkillFx(skill.id)!;
  const start = performance.now() / 1000;
  const timeline = planTimeline({ def, castTime: skill.castTime, cast: skill.castTime > 0, castAt: start, predictedAt: start, useAt: start + skill.castTime, hitAt: start + skill.castTime + 0.12, distance: source?.distanceTo(dummy.position) ?? 6 });
  const phaseAt: Partial<Record<FxPhase, number>> = {
    windup: timeline.windup?.[0], release: timeline.release[0], travel: timeline.travel?.[0], impact: timeline.impact, linger: timeline.impact,
  };
  for (const phase of PHASE_ORDER) {
    if (!def.phases[phase] && phase !== 'impact') continue;
    const capturedPhase = phase;
    const delay = Math.max(0, ((phaseAt[phase] ?? start) - start) / skillSpeed);
    const timer = window.setTimeout(() => { skillTimers.delete(timer); playPhase(skill, capturedPhase, source, model); }, delay * 1000);
    skillTimers.add(timer);
  }
}
const skillActions = el('div', 'actions');
skillActions.append(button('Play phase(s)', playSelected), button('20-caster burst', () => { for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; playPhase(selectedSkill, selectedPhase === 'all' ? 'impact' : selectedPhase, new THREE.Vector3(Math.cos(a) * 5, 0, 6 + Math.sin(a) * 5)); } particleStatus.textContent = `fx.particles: ${fx.particles}`; }));
skillGroup.append(skillActions, particleStatus);
const telegraphGroup = group(skillPanel, 'Telegraph Preview');
let telegraphShape: 'circle' | 'cone' | 'line' = 'circle';
field(telegraphGroup, 'Shape', select(options(['circle', 'cone', 'line'] as const), telegraphShape, (v) => { telegraphShape = v; }));
telegraphGroup.append(button('Preview telegraph', previewTelegraph));
function previewTelegraph(): void {
  previewDecal?.dispose();
  const radius = selectedSkill.radius ?? 4;
  const shape = telegraphShape === 'circle'
    ? { kind: 'circle' as const, r: radius }
    : telegraphShape === 'cone'
      ? { kind: 'cone' as const, r: radius, angle: Math.PI / 2 }
      : { kind: 'line' as const, len: radius, width: 2 };
  const start = performance.now();
  previewDecal = createGroundDecal(scene, { heightAt: () => 0 } as never, shape, { x: dummy.position.x, z: dummy.position.z }, 0, 0xff6338, start, start + 1000);
  const handle = previewDecal;
  const timer = window.setTimeout(() => {
    skillTimers.delete(timer);
    handle.dispose();
    if (previewDecal === handle) previewDecal = null;
  }, 1250);
  skillTimers.add(timer);
}

const benchPanel = addPanel('bench', 'Benchmark');
const qualityGroup = group(benchPanel, 'Quality');
field(qualityGroup, 'Preset', select([['high', 'High'], ['low', 'Low']] as const, quality, applyQuality));
function applyQuality(q: 'high' | 'low'): void {
  quality = q;
  renderer.setPixelRatio(q === 'high' ? Math.min(2, window.devicePixelRatio) : 1);
  renderer.shadowMap.type = q === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const shadowSize = q === 'high' ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== shadowSize) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.needsUpdate = true; }
  setGlowQuality(q); fx.setQuality(q);
  const qualityLod: Lod = q === 'high' ? 'full' : 'reduced';
  lod = qualityLod; [...chars, ...benchmarkModels].forEach((c) => c.setLod(qualityLod));
}
applyQuality('high');
const benchmarkGroup = group(benchPanel, 'Benchmark v1');
const durationInput = el('input'); durationInput.type = 'number'; durationInput.min = '1'; durationInput.max = '300'; durationInput.value = '60'; field(benchmarkGroup, 'Duration (s)', durationInput);
const benchmarkStatus = el('div', 'status'); benchmarkStatus.textContent = 'Ready. Official duration: 60s.';
const benchmarkActions = el('div', 'actions');
benchmarkActions.append(button('Run benchmark', startBenchmark), button('Cancel / reset', () => stopBenchmark(false)));
benchmarkGroup.append(benchmarkActions, benchmarkStatus);
interface BenchmarkState { duration: number; elapsed: number; burstAt: number; frames: number[]; maxCalls: number; maxTriangles: number; }
let benchmark: BenchmarkState | null = null;
function startBenchmark(): void {
  stopBenchmark(false);
  const duration = Math.max(1, Math.min(300, Number(durationInput.value) || 60));
  const rng = mulberry32(1);
  for (let i = 0; i < 50; i++) {
    const sect = SECTS[i % SECTS.length];
    const model = factory.character(sect, randomAppearance(rng));
    const angle = rng() * Math.PI * 2; const radius = 8 + rng() * 12;
    model.root.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    model.setGear(GEAR_SETS.tier3(sect.id, 10)); model.setGlow(10); model.setLod(quality === 'high' ? 'full' : 'reduced');
    scene.add(model.root); benchmarkModels.push(model);
  }
  setGalleryVisible(false);
  benchmark = { duration, elapsed: 0, burstAt: 0, frames: [], maxCalls: 0, maxTriangles: 0 };
  benchmarkStatus.textContent = `Running ${duration}s${duration === 60 ? ' (official)' : ' (demo)'}\n50 characters, 20 AoE bursts / 1.5s`;
}
function benchmarkBurst(): void {
  const aoe = SKILLS.find((s) => s.radius && getSkillFx(s.id)) ?? SKILLS[0];
  for (let i = 0; i < 20; i++) {
    benchmarkModels[i].playAttack();
    playSequence(aoe, benchmarkModels[i].root.position, benchmarkModels[i]);
  }
}
function stopBenchmark(completed: boolean): void {
  const result = benchmark;
  benchmark = null;
  for (const timer of skillTimers) window.clearTimeout(timer);
  skillTimers.clear();
  previewDecal?.dispose();
  previewDecal = null;
  fx.clear();
  for (const model of benchmarkModels.splice(0)) { scene.remove(model.root); model.dispose(); }
  setGalleryVisible(true);
  if (!result) { benchmarkStatus.textContent = 'Ready. Official duration: 60s.'; return; }
  if (!completed || result.frames.length === 0) { benchmarkStatus.textContent = 'Cancelled and reset.'; return; }
  const avgMs = result.frames.reduce((a, b) => a + b, 0) / result.frames.length;
  const slow = [...result.frames].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(result.frames.length * 0.01)));
  const low = 1000 / (slow.reduce((a, b) => a + b, 0) / slow.length);
  const official = result.duration === 60;
  const row = { kind: official ? 'official-60s' : 'demo', duration: result.duration, frames: result.frames.length, averageFps: +(1000 / avgMs).toFixed(1), onePercentLowFps: +low.toFixed(1), maxDrawCalls: result.maxCalls, maxTriangles: result.maxTriangles };
  benchmarkStatus.textContent = `${official ? 'OFFICIAL 60s' : 'DEMO (không dùng để chấm ngưỡng)'}\nAverage: ${row.averageFps} FPS\n1% low: ${row.onePercentLowFps} FPS\nMax calls: ${row.maxDrawCalls}\nMax triangles: ${row.maxTriangles}`;
  console.table([row]);
}

function setGalleryVisible(visible: boolean): void {
  for (const model of chars) model.root.visible = visible;
  for (const monster of monsters) monster.root.visible = visible;
  dummy.visible = visible;
}

const params = new URLSearchParams(location.search);
const focus = params.get('focus');
if (focus !== null && chars[Number(focus)]) {
  const c = chars[Number(focus)]; const p = c.root.position; const dist = Number(params.get('dist') ?? 0.9);
  camera.position.set(p.x + dist * 0.35, 1.8, p.z + dist); controls.target.set(p.x, 1.72, p.z);
  const expression = EXPRESSIONS[Number(params.get('expr') ?? 0)];
  if (expression) for (const m of chars) if (m instanceof CharacterModel) m.setExpression(expression);
}

const clock = new THREE.Clock();
let time = 0;
function animInput(): AnimInput {
  return { level:visualLevel, talking: mode === 'talk', speed: mode === 'walk' ? 1.8 : mode === 'run' ? 6 : mode === 'fly' ? 14 : 0, flying: mode === 'fly', grounded: mode !== 'jump' && mode !== 'fall' && mode !== 'fly', vy: mode === 'jump' ? 6 : mode === 'fall' ? -6 : 0, casting: mode === 'cast', combat: combatStance, dead: mode === 'dead' };
}
function loop(): void {
  const rawDt = clock.getDelta();
  const dt = Math.min(0.05, rawDt) * playback; time += dt;
  const a = animInput(); const wa = time * 0.15;
  setSceneWind({ dirX: Math.cos(wa), dirZ: Math.sin(wa), strength: windStrength });
  for (const c of chars) {
    if (lookEnabled) { const candidates: LookCandidates = { self: c.root.position, forwardYaw: c.root.rotation.y, target: lookTarget, npcDialog: null, nearestAvatar: null }; c.setLookCandidates(candidates); }
    c.update(dt, a, time);
  }
  for (const c of benchmarkModels) c.update(dt, a, time);
  for (const m of monsters) m.update(dt, mode === 'walk' ? 1.6 : mode === 'run' ? 5 : 0, mode === 'dead', time);
  previewDecal?.update(performance.now());
  fx.update(dt); buildQueue.run(); controls.update(); renderer.info.reset(); renderer.render(scene, camera);
  particleStatus.textContent = `fx.particles: ${fx.particles}`;
  if (benchmark) {
    benchmark.elapsed += rawDt; benchmark.frames.push(rawDt * 1000);
    benchmark.maxCalls = Math.max(benchmark.maxCalls, renderer.info.render.calls); benchmark.maxTriangles = Math.max(benchmark.maxTriangles, renderer.info.render.triangles);
    if (benchmark.elapsed >= benchmark.burstAt) { benchmarkBurst(); benchmark.burstAt += 1.5; }
    benchmarkStatus.textContent = `Running ${benchmark.elapsed.toFixed(1)} / ${benchmark.duration.toFixed(0)}s\nParticles: ${fx.particles}\nCalls: ${renderer.info.render.calls}, triangles: ${renderer.info.render.triangles}`;
    if (benchmark.elapsed >= benchmark.duration) stopBenchmark(true);
  }
  requestAnimationFrame(loop);
}
(window as unknown as { __showroom: unknown }).__showroom = { chars, monsters, camera, controls, fx, startBenchmark, stopBenchmark, setMode: (m: Mode) => { mode = m; } };
loop();
window.addEventListener('resize', () => { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); });
