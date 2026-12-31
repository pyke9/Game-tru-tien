import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { getSect } from '../shared/data/sects';
import { defaultAppearance } from '../shared/appearance';
import { base, fromDisk } from './helpers/models';

// Bộ tháo rời V2 (phần W). Dữ liệu thật không nằm trong Git nên dùng mảnh giả, bộ xương thu gọn.
const BONES = [['000', ''], ['Bip01', '000'], ['Bip01_Spine', 'Bip01'], ['Bip01_Spine1', 'Bip01_Spine'], ['Bip01_Head', 'Bip01_Spine1'], ['grip', 'Bip01_Spine1'], ['back', 'Bip01_Spine1'], ['offhand', 'Bip01_Spine1'], ['back2', 'Bip01_Spine1'], ['wingAt', 'Bip01_Spine1'], ['rideAt', '000']];
const CLIPS = ['Idle', 'Fidget', 'Walk', 'Run', 'CombatIdle', 'CombatRun', 'Attack1', 'Attack2', 'Attack3', 'Hurt', 'Death', 'Ride', 'RideRun', 'Hover', 'Fly', 'Jump', 'Fall', 'Land', 'Glide', 'Cast1', 'Meditate', 'Greet', 'Revive'];
/** Bên trái của người nằm ở x âm vì nhóm trong bị lật gương. */
const FOLK: [string, string, number, number][] = [['Bip01', '', 0, 0.8], ['Bip01_Pelvis', 'Bip01', 0, 0], ['Bip01_Spine', 'Bip01_Pelvis', 0, 0.12], ['Bip01_Spine1', 'Bip01_Spine', 0, 0.2], ['Bip01_Neck', 'Bip01_Spine1', 0, 0.22], ['Bip01_Head', 'Bip01_Neck', 0, 0.1],
  ...([['L', -1], ['R', 1]] as const).flatMap(([k, d]): [string, string, number, number][] => [[`Bip01_${k}_Clavicle`, 'Bip01_Spine1', d * 0.04, 0.18], [`Bip01_${k}_UpperArm`, `Bip01_${k}_Clavicle`, d * 0.14, 0], [`Bip01_${k}_ForeArm`, `Bip01_${k}_UpperArm`, d * 0.17, -0.17], [`Bip01_${k}_Hand`, `Bip01_${k}_ForeArm`, d * 0.16, -0.16],
    [`Bip01_${k}_Thigh`, 'Bip01_Pelvis', d * 0.09, 0], [`Bip01_${k}_Calf`, `Bip01_${k}_Thigh`, 0, -0.38], [`Bip01_${k}_Foot`, `Bip01_${k}_Calf`, 0, -0.35]])];
const PARTS = [
  'npc-han_thiet',
  ...['nam', 'nu'].flatMap((b) => [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `${b}-face-${i}`).concat([...Array(14)].map((_, i) => `${b}-hair-${i + 1}`))),
  ...['male', 'female'].flatMap((s) => ['base', 'head-t1', 'head-t4', 'head-u', 'body-t0', 'body-t1', 'body-t3', 'body-t5', 'body-x', 'feet-t0', 'feet-t2', 'weapon-t0', 'weapon-t2'].map((p) => `${s}-lang_tieu-${p}`)),
];

function fake(name: string): { scene: THREE.Group; animations: THREE.AnimationClip[] } {
  const scene = new THREE.Group(), mirror = new THREE.Group();
  mirror.name = 'mirror';
  mirror.scale.x = -1;
  scene.add(mirror);
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0, 1], 3));
  if (/weapon|phikiem/.test(name)) {
    mirror.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
    return { scene, animations: [] };
  }
  if (name.startsWith('canh')) {
    const wing = new THREE.Bone();
    wing.name = 'wing';
    mirror.add(wing);
    return { scene, animations: ['Hover', 'Fly'].map((c) => new THREE.AnimationClip(c, 1, [new THREE.VectorKeyframeTrack('wing.position', [0, 1], [0, 0, 0, 0, 1, 0])])) };
  }
  if (name.startsWith('npc-')) {
    // Thân dân làng: tay buông xiên, chân ngắn hơn bộ xương của game. Xương gốc không kéo lưới nên trong file chỉ là điểm thường.
    const bones = new Map<string, THREE.Object3D>();
    for (const [n, up, x, y] of FOLK) {
      const b = n === 'Bip01' ? new THREE.Group() : new THREE.Bone();
      b.name = n;
      b.position.set(x, y, 0);
      (bones.get(up) ?? mirror).add(b);
      bones.set(n, b);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)).setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
    mesh.bind(new THREE.Skeleton([bones.get('Bip01_Spine1') as THREE.Bone]));
    mirror.add(mesh);
    return { scene, animations: [] };
  }
  const all = new Map<string, THREE.Bone>();
  for (const [n, up] of BONES) {
    const b = new THREE.Bone();
    b.name = name.endsWith('-x') && n === 'Bip01_Spine1' ? 'lạ' : n;
    b.position.y = 0.2;
    (all.get(up) ?? mirror).add(b);
    all.set(n, b);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)).setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  mesh.name = `lưới ${name}`;
  mesh.bind(new THREE.Skeleton([all.get('Bip01_Spine1')!]));
  mirror.add(mesh);
  const spin = [0, 0, 0, 1, 0, Math.SQRT1_2, 0, Math.SQRT1_2];
  return { scene, animations: name.endsWith('base') ? CLIPS.map((c) => new THREE.AnimationClip(c, 1, ['Bip01', 'Bip01_Spine1'].map((b) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, [0, 1], spin)))) : [] };
}

let wait: Map<string, { ok: () => void; fail: () => void }>;
let hold: (name: string) => boolean;
const load = (url: string, signal?: AbortSignal) => {
  const n = base(url);
  if (!url.startsWith('/jade-local/')) return fromDisk(url, signal);
  const got = { ...fake(n), missing: [] };
  return hold(n) ? new Promise<typeof got>((ok, no) => wait.set(n, { ok: () => ok(got), fail: () => no(new Error('mất mạng')) })) : Promise.resolve(got);
};

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('__JADE_V2__', PARTS);
  vi.stubGlobal('location', { search: '' });
  wait = new Map();
  hold = () => false;
  const ctx = new Proxy({}, { get: (_, k) => () => (k === 'measureText' ? { width: 10 } : { addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Inside = { v2: import('../client/src/entities/wardrobeLocal').Wardrobe | null; v2On: boolean; body: THREE.Object3D; mixer: THREE.AnimationMixer; mats: unknown[]; root: THREE.Object3D };
async function game() {
  const lib = await import('../client/src/entities/modelLibrary');
  const { proceduralFactory } = await import('../client/src/entities/modelApi');
  const q = lib.startModels({}, load);
  const make = (gender: 'male' | 'female') => proceduralFactory.character(getSect('lang_tieu')!, { ...defaultAppearance('lang_tieu'), gender });
  const inside = (c: object) => ((c as { view?: object }).view ?? c) as Inside;
  const until = (f: () => boolean) => vi.waitFor(() => expect(f()).toBe(true), { timeout: 20_000 });
  const holders = () => [...(q as unknown as { holds: Map<string, Set<unknown>> }).holds].filter(([k, s]) => k.startsWith('do:') && s.size).map(([k, s]) => [k, s.size]);
  return { lib, q, make, inside, until, holders };
}
const still = { speed: 0, flying: false, grounded: true, vy: 0 };
const pick = { face: 'nam-face-1', head: 'nam-hair-5', body: 'male-lang_tieu-body-t0', feet: 'male-lang_tieu-feet-t0', weapon: 'male-lang_tieu-weapon-t0' };
const bare = { w: null, h: null, b: null, f: null, ring: 0, dao: null, e: 0 } as const;

describe('Bộ tháo rời V2', () => {
  it('đủ mảnh thì thay hình của game và chỉ còn một bộ xương chạy', async () => {
    const g = await game();
    const c = g.make('male');
    await g.until(() => g.inside(c).v2On);
    const v = g.inside(c), old = v.mixer.time;
    c.update(0.1, still, 0);
    c.playAttack(1);
    for (let i = 0; i < 10; i++) c.update(1 / 60, still, 1);
    expect(v.body.visible).toBe(false);
    expect(v.v2!.group.visible).toBe(true);
    expect(v.mixer.time).toBe(old);
    expect(v.v2!.worn).toEqual(pick);
    // Đang chém thì kiếm ở tay, đứng yên thì đeo lưng, bay thì nằm dưới chân.
    expect(v.v2!.weapon.parent!.name).toBe('grip');
    for (let i = 0; i < 400; i++) c.update(1 / 30, still, 2);
    expect(v.v2!.weapon.parent!.name).toBe('back');
    c.update(0.1, { ...still, flying: true, grounded: false }, 3);
    expect(v.v2!.weapon.parent!.parent).toBe(v.v2!.group);
    c.dispose();
    expect(g.holders()).toEqual([]);
  }, 30_000);

  it('khung chạm của clip rơi đúng lúc máy chủ tính trúng; hồi sinh thì đứng dậy, bước đi là bỏ', async () => {
    const { Wardrobe } = await import('../client/src/entities/wardrobeLocal');
    const g = await game();
    const c = g.make('male');
    await g.until(() => g.inside(c).v2On);
    const w = g.inside(c).v2 as InstanceType<typeof Wardrobe>;
    type Layer = { current: string; actions?: unknown };
    const low = () => (w as unknown as { low: Layer }).low.current;
    const facts = (w as unknown as { facts: { contact: Record<string, number> } });
    facts.facts = { ...facts.facts, contact: { Attack1: 0.3, Attack2: 0.4, Attack3: 0.7 } };
    const seen: [string, number][] = [];
    const up = (w as unknown as { up: { update(dt: number, fade: number, speed: number, at: number | null): void } }).up, real = up.update.bind(up);
    let at: number | null = null;
    up.update = (dt, fade, speed, t) => { at = t; real(dt, fade, speed, t); };
    const pose = { a: still, combo: 0, again: false, hurt: 0, drawn: true, dash: false, dead: 0, snap: false, yaw: 0, pitch: 0 };
    for (const combo of [0, 0, 1]) {
      w.update(0.01, { ...pose, combo, attack: 0, again: true });
      w.update(0.01, { ...pose, combo, attack: 1 });
      seen.push([low(), at!]);
    }
    expect(seen).toEqual(expect.arrayContaining([['Attack1', 0.3], ['Attack3', 0.7], ['Attack2', 0.4]]));
    up.update = real;

    const calm = { ...pose, drawn: false, attack: null };
    w.update(0.1, { ...calm, a: { ...still, dead: true }, dead: 1 });
    expect(low()).toBe('Death');
    w.update(0.1, calm);
    expect(low()).toBe('Revive');
    for (let i = 0; i < 20; i++) w.update(0.1, calm);
    expect(low()).toBe('Idle');
    w.update(0.1, { ...calm, a: { ...still, dead: true }, dead: 1 });
    w.update(0.1, { ...calm, a: { ...still, speed: 5 } });
    w.update(0.1, calm);
    expect(low()).toBe('Idle');
    c.dispose();
  }, 30_000);

  it('thiếu một mảnh thì giữ hình của game, mảnh về sau thì đổi tại chỗ', async () => {
    hold = (n) => n === 'male-lang_tieu-feet-t0';
    const g = await game();
    const c = g.make('male');
    await g.until(() => wait.has('male-lang_tieu-feet-t0') && !!g.inside(c).v2?.worn.body);
    c.update(0.1, still, 0);
    expect([g.inside(c).v2On, g.inside(c).body.visible]).toEqual([false, true]);
    wait.get('male-lang_tieu-feet-t0')!.fail();
    await g.until(() => g.q.state('do:male-lang_tieu-feet-t0') === 'poor');
    c.update(0.1, still, 0);
    expect(g.inside(c).body.visible).toBe(true);
    hold = () => false;
    g.lib.retryModels();
    await g.until(() => g.inside(c).v2On);
    c.dispose();
  }, 30_000);

  it('đổi giới liên tục không để sót mảnh, vật liệu hay người giữ hàng tải', async () => {
    const g = await game();
    let c = g.make('male');
    for (let i = 0; i < 12; i++) {
      c.dispose();
      c = g.make(i % 2 ? 'male' : 'female');
      if (i % 3 === 0) await new Promise((r) => setImmediate(r));
    }
    await g.until(() => g.inside(c).v2On);
    expect(Object.values(g.inside(c).v2!.worn).filter((n) => /^(female|nu)-/.test(n))).toEqual([]);
    expect(g.holders().every(([, n]) => n === 1)).toBe(true);
    expect(g.holders()).toHaveLength(6);
    c.dispose();
    expect(g.holders()).toEqual([]);
  }, 30_000);

  it('kết nối lại dựng nhân vật mới từ bộ nhớ, không tải lần hai', async () => {
    const g = await game();
    const c = g.make('female');
    await g.until(() => g.inside(c).v2On);
    c.dispose();
    hold = () => true;
    const again = g.make('female');
    expect(g.inside(again).v2On).toBe(true);
    expect(wait.size).toBe(0);
    again.dispose();
  }, 30_000);

  it('áo về chậm không ghi đè lựa chọn mới; áo sai xương thì giữ áo đang mặc', async () => {
    const g = await game();
    const c = g.make('male');
    await g.until(() => g.inside(c).v2On);
    const v = g.inside(c).v2!, mats = g.inside(c).mats.length;
    hold = (n) => /body-t[35]/.test(n);
    v.wear({ ...pick, body: 'male-lang_tieu-body-t3' });
    await g.until(() => wait.has('male-lang_tieu-body-t3'));
    v.wear({ ...pick, body: 'male-lang_tieu-body-t5' });
    await g.until(() => wait.has('male-lang_tieu-body-t5'));
    expect(v.worn.body).toBe(pick.body);
    wait.get('male-lang_tieu-body-t5')!.ok();
    await g.until(() => v.worn.body === 'male-lang_tieu-body-t5');
    wait.get('male-lang_tieu-body-t3')!.ok();
    await new Promise((r) => setTimeout(r, 20));
    expect(v.worn).toEqual({ ...pick, body: 'male-lang_tieu-body-t5' });
    // Đổi đi đổi lại rồi về áo cũ: chỉ một lưới áo, số vật liệu không tăng.
    v.wear({ ...pick, body: 'male-lang_tieu-body-x' });
    await new Promise((r) => setTimeout(r, 20));
    expect(v.worn.body).toBe('male-lang_tieu-body-t5');
    v.wear(pick);
    await g.until(() => v.worn.body === pick.body);
    const names: string[] = [];
    v.group.traverse((o) => void (o instanceof THREE.SkinnedMesh && names.push(o.name)));
    expect(names.filter((n) => !n.endsWith('base')).sort()).toEqual(Object.values(pick).filter((n) => !n.includes('weapon')).map((s) => `lưới ${s}`).sort());
    expect(g.inside(c).mats).toHaveLength(mats);
    c.dispose();
  }, 30_000);

  it('trang bị trong game chỉ thay đúng ô của nó; tháo ra thì về đồ gốc', async () => {
    const g = await game();
    const c = g.make('male');
    await g.until(() => g.inside(c).v2On);
    const v = g.inside(c).v2!, holders = g.holders().length;
    c.setGear({ ...bare, b: 'b_t3' });
    await g.until(() => v.worn.body === 'male-lang_tieu-body-t3');
    expect(v.worn).toEqual({ ...pick, body: 'male-lang_tieu-body-t3' });
    // Bậc 4 không có mẫu áo thì lấy bậc 3; mũ thay cả tóc; món có tên riêng có mẫu riêng.
    c.setGear({ ...bare, w: 'w_lang_tieu_t2', h: 'h_t4', b: 'b_t4', f: 'f_t2', e: 0 });
    await g.until(() => v.worn.head === 'male-lang_tieu-head-t4');
    expect(v.worn).toEqual({ face: pick.face, head: 'male-lang_tieu-head-t4', body: 'male-lang_tieu-body-t3', feet: 'male-lang_tieu-feet-t2', weapon: 'male-lang_tieu-weapon-t2' });
    c.setGear({ ...bare, h: 'h_moc_linh' });
    await g.until(() => v.worn.head === 'male-lang_tieu-head-u');
    // Đổi mặt, tóc trên người đang hiện: đội mũ thì tóc chờ, bỏ mũ ra mới thấy.
    const ap = { ...defaultAppearance('lang_tieu'), gender: 'male' as const };
    c.setAppearance({ ...ap, face: 4, hair: 6 });
    await g.until(() => v.worn.face === 'nam-face-5');
    expect(v.worn.head).toBe('male-lang_tieu-head-u');
    c.setGear(bare);
    await g.until(() => v.worn.head === 'nam-hair-4');
    c.setAppearance(ap);
    await g.until(() => v.worn.head === pick.head);
    // Mặc, tháo liên tục rồi dừng ở không mặc gì.
    for (let i = 0; i < 20; i++) c.setGear(i % 2 ? bare : { ...bare, b: 'b_t5', h: 'h_t1' });
    await g.until(() => v.worn.head === pick.head);
    await new Promise((r) => setTimeout(r, 30));
    expect(v.worn).toEqual(pick);
    expect(g.holders()).toHaveLength(holders);
    c.dispose();
    expect(g.holders()).toEqual([]);
  }, 30_000);

  it('đồ ngắm thử phủ lên đồ đang mặc, không đụng trang bị; cánh và phi kiếm chỉ hiện khi bay', async () => {
    const more = ['nam-mac-han-body', 'nam-mac-han-head', 'nam-matna-1', 'canh-1', 'phikiem-1'];
    vi.stubGlobal('__JADE_V2__', [...PARTS, ...more]);
    vi.stubGlobal('location', { search: '?mac=han&matna=1&canh=1&kiem=1' });
    const g = await game();
    const c = g.make('male');
    await g.until(() => g.inside(c).v2On && Object.keys(g.inside(c).v2!.worn).length === 8);
    const v = g.inside(c).v2!, node = (n: string) => (v as unknown as { shown: Map<string, { nodes: THREE.Object3D[] }> }).shown.get(n)!.nodes[0];
    // Bộ thử thiếu giày thì chân giữ giày thường.
    expect(v.worn).toEqual({ ...pick, body: 'nam-mac-han-body', head: 'nam-mac-han-head', mask: 'nam-matna-1', wing: 'canh-1', ride: 'phikiem-1' });
    c.update(0.1, still, 0);
    expect([node('wing').visible, node('ride').visible, v.weapon.parent!.name]).toEqual([false, false, 'back']);
    c.update(0.1, { ...still, flying: true, grounded: false, speed: 9 }, 1);
    expect([node('wing').visible, node('ride').visible, v.weapon.parent!.name]).toEqual([true, true, 'back']);
    expect(node('wing').parent!.name).toBe('wingAt');
    c.update(0.1, still, 2);
    expect([node('wing').visible, node('ride').visible]).toEqual([false, false]);
    v.wear(pick);
    expect(v.worn).not.toHaveProperty('wing');
    expect(g.holders().some(([k]) => /canh|phikiem|matna/.test(String(k)))).toBe(false);
    c.dispose();
    expect(g.holders()).toEqual([]);
  }, 30_000);

  it('mặt, tóc theo lựa chọn đã lưu ở cả sáu phái; phần chưa hợp được báo rõ', async () => {
    const { wardrobeSet, wardrobeGaps } = await import('../client/src/entities/wardrobeLocal');
    const { SECTS } = await import('../shared/data/sects');
    const { HAIRS } = await import('../shared/data/appearance');
    for (const s of SECTS) for (const gender of ['male', 'female'] as const) {
      const code = (gender === 'male' ? 'nam' : 'nu') + ({ bich_thuy: '-lon', huyet_anh: '-nho' }[s.id] ?? '');
      const have = [...PARTS, ...['base', 'body-t0', 'feet-t0', 'weapon-t0'].map((p) => `${gender}-${s.id}-${p}`), ...[...Array(14)].flatMap((_, i) => [`${code}-hair-${i + 1}`, `${code}-face-${i + 1}`])];
      const heads = HAIRS[gender].map((_, hair) => wardrobeSet(s.id, { ...defaultAppearance(s.id), gender, hair }, null, have)!.pick.head);
      expect(new Set(heads).size).toBe(HAIRS[gender].length);
      const ap = Object.freeze({ ...defaultAppearance(s.id), gender, hair: 1 });
      expect(wardrobeGaps(s.id, ap, have)).toMatch(/màu da.*mẫu gần nhất.*vẫn được lưu/);
      expect(wardrobeGaps(s.id, ap, [])).toBeNull();
    }
  });

  it.each(['?jade=1', '?jade=2', ''])('%s dùng V2 kể cả khi mở liên kết cũ', async (search) => {
    vi.stubGlobal('location', { search });
    const { wardrobeParts } = await import('../client/src/entities/jadeMode');
    expect(wardrobeParts()).toEqual(PARTS);
  });

  it('không có dữ liệu V2 thì dùng hình gốc', async () => {
    vi.stubGlobal('__JADE_V2__', []);
    const { jadeMode } = await import('../client/src/entities/jadeMode');
    expect(jadeMode()).toBe(0);
  });

  it('?jade=0 giữ hình cũ, không tải mảnh V2', async () => {
    const search = '?jade=0';
    vi.stubGlobal('location', { search });
    const g = await game();
    expect(g.q.keys.filter((k) => k.startsWith('do:'))).toEqual([]);
    const c = g.make('male');
    await g.until(() => !!g.inside(c).body);
    expect(g.inside(c).v2).toBeNull();
    c.dispose();
  }, 30_000);
});

describe('Dân làng V2', () => {
  type Folk = Inside & { skin: import('../client/src/entities/npcSkin').NpcSkin | null; meshes: { full: THREE.Mesh[]; far: THREE.Mesh[] }; bones: Map<string, THREE.Object3D>; work: { strikes: number } | null };
  const smith = async (g: Awaited<ReturnType<typeof game>>) => {
    const { proceduralFactory } = await import('../client/src/entities/modelApi');
    const { getNpc } = await import('../shared/data/npcs');
    const d = getNpc('han_thiet')!;
    const c = proceduralFactory.character({ ...getSect('lang_tieu')!, color: d.robe, accent: d.trim }, undefined, 'smith', 'han_thiet');
    await g.until(() => !!(g.inside(c) as Folk).bones);
    return { c, f: () => g.inside(c) as Folk };
  };
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

  it('đứng, đi, rèn, thiền đều giữ thân mới; búa nằm trong tay đang thấy, chân chạm đất', async () => {
    const g = await game(), { c, f } = await smith(g);
    await g.until(() => !!f().skin?.ready);
    const own = new Map<string, THREE.Object3D>();
    f().skin!.group.traverse((o) => void own.set(o.name, o));
    for (const a of [still, { ...still, working: true }, { ...still, speed: 1.4 }, { ...still, meditation: true }, { ...still, talking: true, speech: 'speak' as const }]) {
      for (let i = 0; i < 60; i++) c.update(1 / 30, a, i / 30);
      c.root.updateMatrixWorld(true);
      expect(f().skin!.group.visible && f().body.visible).toBe(true);
      expect([...f().meshes.full, ...f().meshes.far].some((m) => m.visible)).toBe(false);
      for (const [k, side] of [['L', 'Left'], ['R', 'Right']]) {
        expect(at(own.get(`Bip01_${k}_Hand`)!).distanceTo(at(f().bones.get(`${side}Hand`)!))).toBeLessThan(1e-3);
        // Trái vẫn là trái: hai chân của hai bộ xương cùng bên.
        expect(Math.abs(at(own.get(`Bip01_${k}_Thigh`)!).x - at(f().bones.get(`${side}UpLeg`)!).x)).toBeLessThan(0.08);
      }
      const low = Math.min(...['L', 'R'].flatMap((k) => ['Calf', 'Foot'].map((n) => at(own.get(`Bip01_${k}_${n}`)!).y)));
      expect(low).toBeGreaterThan(-0.02);
      expect(low).toBeLessThan(0.3);
    }
    expect(f().work).not.toBeNull();
    c.dispose();
    expect(g.holders()).toEqual([]);
  }, 30_000);

  it('đổi mức chi tiết không lôi hình cũ ra lại; thiếu file thì giữ người cũ', async () => {
    hold = (n) => n === 'npc-han_thiet';
    const g = await game(), { c, f } = await smith(g);
    c.update(0.1, still, 0);
    expect(f().skin!.ready).toBe(false);
    expect(f().meshes.full.some((m) => m.visible)).toBe(true);
    await g.until(() => wait.has('npc-han_thiet'));
    wait.get('npc-han_thiet')!.ok();
    await g.until(() => f().skin!.ready);
    for (const l of ['reduced', 'proxy', 'full'] as const) {
      c.setLod(l);
      c.update(0.1, still, 1);
      expect([...f().meshes.full, ...f().meshes.far].some((m) => m.visible)).toBe(false);
    }
    c.dispose();
  }, 30_000);
});
