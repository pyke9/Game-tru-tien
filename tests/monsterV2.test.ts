import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MONSTER_MODELS, STAND_IN, type MonsterModelAsset } from '../client/src/assets';
import { monsterV2 as chosen } from '../client/src/entities/jadeMode';
import { GltfMonster, modelProblems } from '../client/src/entities/gltfMonster';
import * as lib from '../client/src/entities/modelLibrary';
import { twoPhase } from '../shared/data/bossFights';
import { getMonster } from '../shared/data/monsters';
import { NEW_BEASTS } from '../shared/data/newBeasts';
import { monsterV2 as served } from '../tools/monsterV2';
import { loadGlb } from './helpers/glb';
import { base, fromDisk, loadModels } from './helpers/models';

const url = '/jade-local/quai/thanh_lang.glb';
const v2 = { thanh_lang: { url, height: 3 } };
const list = { thanh_lang: MONSTER_MODELS.thanh_lang };
afterEach(() => vi.restoreAllMocks());

describe('Quái V2 (chỉ ở máy chủ dev và LAN)', () => {
  it('công tắc riêng, không dính tới công tắc nhân vật', () => {
    expect(chosen()).toEqual({}); // bản phát hành không khai danh sách
    expect(Object.keys(chosen(v2, ''))).toEqual(['thanh_lang']);
    expect(Object.keys(chosen(v2, '?jade=0'))).toEqual(['thanh_lang']);
    expect(chosen(v2, '?quai=0')).toEqual({});
    expect(Object.keys(chosen(v2, '?quai=da_tru,thanh_lang'))).toEqual(['thanh_lang']);
  });

  const height = async (load: Parameters<typeof lib.startModels>[1]) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const asked: string[] = [];
    const q = lib.startModels(list, async (u, s) => (asked.push(u), load!(u, s)), v2);
    const hold = lib.holdModel('quai:thanh_lang');
    await vi.waitFor(() => expect(q.active).toBe(false), { timeout: 10_000 });
    hold.drop();
    return { asked, state: lib.modelState('quai:thanh_lang'), height: lib.monsterFromFile(getMonster('thanh_lang')!)?.height };
  };
  it('có bản V2 thì chỉ tải bản V2', async () => {
    const r = await height((u) => fromDisk(u === url ? '/models/hac_lang.glb' : u));
    expect(r).toEqual({ asked: [url], state: null, height: 3 });
  });
  it.each([
    ['thiếu file', async () => { throw new Error('404'); }],
    ['thiếu clip', async () => ({ ...(await fromDisk('/models/hac_lang.glb')), animations: [] })],
    ['thiếu ảnh', async () => ({ ...(await fromDisk('/models/hac_lang.glb')), missing: ['a.png'] })],
  ])('%s thì dùng ngay mẫu cũ, không báo lỗi tải', async (_, bad) => {
    const r = await height((u) => (u === url ? bad() : fromDisk(u)));
    expect(r.asked.map(base)).toEqual(['thanh_lang', 'thanh_lang']);
    expect(r.state).toBeNull();
    expect(r.height).toBeCloseTo(MONSTER_MODELS.thanh_lang.height * getMonster('thanh_lang')!.scale, 4);
  });
  it('không có danh sách thì tải như trước', async () => {
    await loadModels(lib, ['quai:thanh_lang'], list);
    expect(lib.monsterFromFile(getMonster('thanh_lang')!)?.height).toBeCloseTo(MONSTER_MODELS.thanh_lang.height, 4);
  });

  it('máy chủ chỉ phục vụ file đã duyệt và có thật', () => {
    const dir = mkdtempSync(join(tmpdir(), 'quai-'));
    try {
      expect(served(dir).list).toEqual({});
      writeFileSync(join(dir, 'a-v2.glb'), '');
      writeFileSync(join(dir, 'khac.glb'), '');
      writeFileSync(join(dir, 'chosen.json'), JSON.stringify({
        hac_lang: { file: 'a-v2', asset: { height: 1.5 } }, da_tru: { file: 'mat', asset: {} }, moc_linh: { file: '../a', asset: {} },
      }));
      const r = served(dir);
      expect(r.list).toEqual({ hac_lang: { height: 1.5, url: '/jade-local/quai/hac_lang.glb' } });
      expect([...r.files.keys()]).toEqual(['/jade-local/quai/hac_lang.glb']);
      writeFileSync(join(dir, 'chosen.json'), '{hỏng');
      expect(served(dir).list).toEqual({});
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Dữ liệu nằm ngoài Git: máy không có thư mục reference thì bỏ qua phần này.
const real = served();
describe.skipIf(!real.files.size)('Các file quái V2 đã duyệt trên máy này', () => {
  it.each(Object.entries(real.list) as [string, MonsterModelAsset][])('%s đủ động tác, trúng đúng nhịp, chết không quá lâu', async (id, asset) => {
    expect(getMonster(id), id).toBeTruthy();
    const { scene, animations } = await loadGlb(real.files.get(asset.url)!);
    expect(modelProblems({ scene, animations }, ['Idle', 'Walk', 'Run', 'Attack', 'Charge', 'Hit', 'Death'])).toEqual([]);
    const clip = (n: string) => animations.find((a) => a.name === n)!;
    expect(clip('Death').duration).toBeLessThanOrEqual(1.85);
    const old = MONSTER_MODELS[id];
    if (old) {
      expect(asset.height / old.height, 'cỡ so với mẫu cũ').toBeGreaterThan(0.7);
      expect(asset.height / old.height, 'cỡ so với mẫu cũ').toBeLessThan(1.4);
    } else expect(MONSTER_MODELS[STAND_IN[id]], 'mẫu cho mượn').toBeTruthy();
    // Chiêu nào có tư thế riêng thì file phải có đúng clip đó, nếu không báo đòn trông như đứng yên.
    const fight = twoPhase(id), moves = fight ? [fight.shift, ...fight.moves.flat()] : [getMonster(id)!.special];
    if (!old) for (const m of moves) if (m?.pose) expect(clip(m.pose), m.name).toBeTruthy();
    const mixer = new THREE.AnimationMixer(scene), a = clip('Attack');
    mixer.clipAction(a).play();
    const bones: THREE.Object3D[] = [];
    scene.traverse((o) => void (o instanceof THREE.Bone && bones.push(o)));
    const at = (t: number) => {
      mixer.setTime(a.duration * t);
      scene.updateWorldMatrix(true, true);
      return bones.map((b) => b.getWorldPosition(new THREE.Vector3()));
    };
    // Trước khung trúng (50%) phải có một cú vung nhanh, lấy tốc độ lớn nhất của mọi xương.
    let best = { t: 0, v: 0 }, last = at(0.2);
    for (let i = 21; i < 58; i++) {
      const now = at(i / 100), v = Math.max(...now.map((p, k) => p.distanceTo(last[k])));
      if (v > best.v) best = { t: i / 100, v };
      last = now;
    }
    expect(best.t, 'khung nhanh nhất').toBeGreaterThan(0.25);
  });

  // X18: tư thế báo đòn phải tới đúng giữa clip lúc server nổ đòn, máy 30 hay 60 khung hình đều vậy.
  const posed = NEW_BEASTS.filter((d) => real.list[d.id]).flatMap((d) => [30, 60].map((fps) => [d.id, fps] as const));
  it.each(posed)('%s báo đòn, ra đòn, thu đòn đúng nhịp ở %i FPS', async (id, fps) => {
    const asset = real.list[id] as MonsterModelAsset, def = getMonster(id)!, fight = twoPhase(id);
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
    try {
      for (const mv of fight ? [fight.shift, ...fight.moves.flat()] : [def.special!]) {
        if (!mv.pose) continue;
        const m = new GltfMonster(def, asset, await loadGlb(real.files.get(asset.url)!));
        const now = () => (m as unknown as { current: THREE.AnimationAction }).current;
        const run = (sec: number) => { for (let i = 0; i < Math.round(sec * fps); i++) m.update(1 / fps, 0, false); };
        run(0.5);
        m.charge(mv.windup!, mv.pose);
        run(mv.windup!);
        expect(now().getClip().name, mv.name).toBe(mv.pose);
        expect(Math.abs(now().time / now().getClip().duration - 0.5), mv.name).toBeLessThan(0.06);
        m.playAttack();
        run(1.3);
        expect(now().getClip().name, mv.name).toBe('Idle');
      }
    } finally { vi.unstubAllGlobals(); }
  });
});
