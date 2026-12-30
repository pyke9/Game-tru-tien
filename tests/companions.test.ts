import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MONSTER_MODELS } from '../client/src/assets';
import { Avatar } from '../client/src/entities/avatar';
import { preloadModels } from '../client/src/entities/modelLibrary';
import { SummonView } from '../client/src/entities/summonView';
import { encodeAppearance, defaultAppearance } from '../shared/appearance';
import { MOUNTS } from '../shared/data/mounts';
import { getSect } from '../shared/data/sects';
import { SPIRIT_PETS } from '../shared/data/spiritPets';
import { SUMMONS } from '../shared/data/summons';
import { getMonster } from '../shared/data/monsters';
import type { CharacterInfo } from '../shared/protocol';
import { loadGlb } from './helpers/glb';

// D7: linh thú, thú cưỡi, vật triệu hồi, pháp tướng rời cảnh không để sót vật thể hay tài nguyên. Dùng file GLB thật.
beforeAll(async () => {
  const ctx = new Proxy({}, { get: (_, k) => () => (k === 'measureText' ? { width: 10 } : { addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation((url) => loadGlb((url as string).replace(/^.*\/|\.glb$/g, '')) as never);
  const need = new Set(['ngan_linh', ...SUMMONS.map((s) => s.model)]);
  await preloadModels(Object.fromEntries(Object.entries(MONSTER_MODELS).filter(([id]) => need.has(id))));
}, 60_000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const info = (id: number, sectId: string) => ({ id, name: `Người ${id}`, sectId, level: 50, ap: encodeAppearance(defaultAppearance(sectId)) }) as unknown as CharacterInfo;
const idle = { speed: 0, flying: false, grounded: true, vy: 0 };

/** Theo dõi mọi vật liệu, ảnh riêng của bảng tên và bộ xương từng hiện dưới `scene`. */
function watch(scene: THREE.Scene) {
  const alive = new Map<THREE.EventDispatcher<{ dispose: unknown }>, string>();
  const add = (r: unknown, name: string) => {
    const d = r as THREE.EventDispatcher<{ dispose: unknown }>;
    if (alive.has(d)) return;
    alive.set(d, name);
    d.addEventListener('dispose', () => alive.delete(d));
  };
  const bones = new Set<THREE.Skeleton>();
  return {
    alive, bones,
    look: () => scene.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) bones.add(o.skeleton);
      // Khối bấm chuột dùng chung một vật liệu ẩn, không có gì trên card hình.
      if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points) for (const m of [o.material].flat()) if (m.visible) add(m, `${o.name || o.type}/${m.name || m.type}`);
      if (o instanceof THREE.Sprite && o.material.map instanceof THREE.CanvasTexture) add(o.material.map, 'ảnh bảng tên');
    }),
  };
}

/** Chạy vài khung, rời cảnh, trả tên những thứ chưa được giải phóng. */
function leftovers(view: Avatar | SummonView, act: (step: number) => void = () => {}): string[] {
  const scene = new THREE.Scene();
  scene.add(view.root);
  const w = watch(scene);
  w.look();
  for (let i = 0; i < 90; i++) {
    act(i);
    view.root.position.x += 0.1;
    if (view instanceof Avatar) view.update(1 / 30, { ...idle, speed: 3 }, i / 30);
    else view.update(1 / 30, 3, i / 30);
    w.look();
  }
  view.dispose();
  scene.remove(view.root);
  expect(scene.children).toHaveLength(0);
  return [...w.alive.values()];
}

describe('Rời cảnh không để sót', () => {
  // Vật liệu dùng chung trong bộ nhớ đệm (hào quang cấp) còn sống là đúng; người không mang gì là mốc so.
  const plain = () => leftovers(new Avatar(info(1, 'lang_tieu'))).sort();

  it('linh thú và thú cưỡi: cả sáu loài, đổi con, thu về, chủ rời đi giữa chừng', () => {
    const base = plain();
    const ids = [...SPIRIT_PETS.map((p) => [undefined, p.id]), ...MOUNTS.map((m) => [m.id, undefined])] as [string?, string?][];
    for (const [mount, pet] of ids) {
      const a = new Avatar(info(1, 'lang_tieu'));
      expect(leftovers(a, (i) => i === 5 && a.companions(mount, pet)).sort(), `${mount ?? pet} theo chủ rời đi`).toEqual(base);
      const b = new Avatar(info(1, 'lang_tieu'));
      expect(leftovers(b, (i) => { if (i === 5) b.companions(mount, pet); if (i === 40) b.companions(); }).sort(), `${mount ?? pet} thu về`).toEqual(base);
      // Đổi liên tục, kể cả khi con cũ còn đang tan.
      const c = new Avatar(info(1, 'lang_tieu'));
      expect(leftovers(c, (i) => i % 7 === 0 && c.companions(...ids[(i / 7) % ids.length])).sort(), 'đổi liên tục').toEqual(base);
    }
  });

  it('thu linh thú, xuống thú thì trong người chủ không còn mảnh nào', () => {
    const a = new Avatar(info(1, 'lang_tieu'));
    const count = () => { let n = 0; a.root.traverse(() => void n++); return n; };
    for (let i = 0; i < 30; i++) a.update(1 / 30, idle, i / 30);
    const before = count();
    a.companions(MOUNTS[0].id, SPIRIT_PETS[0].id);
    for (let i = 0; i < 30; i++) a.update(1 / 30, idle, 1 + i / 30);
    expect(count()).toBeGreaterThan(before);
    a.companions();
    for (let i = 0; i < 30; i++) a.update(1 / 30, idle, 2 + i / 30);
    expect(count()).toBe(before);
    a.dispose();
  });

  it('vật triệu hồi: gục rồi biến mất, hoặc biến mất ngay', () => {
    const base = plain();
    for (const s of SUMMONS) for (const falls of [true, false]) {
      const v = new SummonView(1_000_001, 30, { ownerId: 1, summonId: s.id, name: s.name, hostile: false }, { sect: getSect('huyet_anh')!, appearance: defaultAppearance('huyet_anh'), gear: null });
      const left = leftovers(v, (i) => { if (i === 10) v.playAttack(); if (falls && i === 40) v.dead = true; });
      expect(left.filter((x) => !base.includes(x)), `${s.id} ${falls ? 'gục' : 'biến mất'}`).toEqual([]);
    }
  });

  it('pháp tướng: đổi pháp tướng, tan dần, hoặc chủ rời đi khi còn đang hiện', () => {
    const base = plain();
    for (const plan of [{ 5: 1, 30: 2, 50: 0 }, { 5: 1 }, { 5: 2, 80: 0 }] as Record<number, number>[]) {
      const a = new Avatar(info(1, 'lang_tieu'));
      const left = leftovers(a, (i) => i in plan && a.setForm(plan[i]));
      expect(left.filter((x) => !base.includes(x)), JSON.stringify(plan)).toEqual([]);
    }
  });
});

describe('Đổi chủ thể hiển thị', () => {
  it('phân thân phải dựng lại khi chủ hiện ra, đổi chủ hoặc đổi đồ; giữ hình khi chủ khuất', () => {
    const look = (sect: string, w: string | null = null) => ({ sect: getSect(sect)!, appearance: defaultAppearance(sect), gear: w ? ({ w, e: 0 } as never) : null });
    const make = (id: string, owner?: ReturnType<typeof look>) => new SummonView(1_000_001, 30, { ownerId: 1, summonId: id, name: 'x', hostile: false }, owner);
    const lost = make('phan_than');
    expect(lost.outdated()).toBe(false);
    expect(lost.outdated(look('huyet_anh'))).toBe(true);
    const own = make('phan_than', look('huyet_anh'));
    expect(own.outdated(look('huyet_anh'))).toBe(false);
    expect(own.outdated()).toBe(false);
    expect(own.outdated(look('huyet_anh', 'món mới'))).toBe(true);
    expect(own.outdated(look('lang_tieu'))).toBe(true);
    // Hồn ma không mang hình chủ nên không cần dựng lại.
    expect(make('hon_ma').outdated(look('u_minh'))).toBe(false);
    expect(getMonster('ngan_linh')).toBeTruthy();
  });
});
