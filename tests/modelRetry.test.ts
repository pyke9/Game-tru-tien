import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Group, Mesh, type MeshStandardMaterial, type Object3D, type Texture } from 'three';
import { getMonster } from '../shared/data/monsters';
import { getNpc } from '../shared/data/npcs';
import { getSect } from '../shared/data/sects';
import { defaultAppearance } from '../shared/appearance';
import { MONSTER_MODELS } from '../client/src/assets';
import { base, fromDisk } from './helpers/models';

// I4: mất mạng, file hỏng, 404. Dùng bộ tải giả để điều khiển từng file.
const wolf = { thanh_lang: MONSTER_MODELS.thanh_lang };
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const ctx = new Proxy({}, { get: (_, k) => () => (k === 'measureText' ? { width: 10 } : { addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  // Hình tạm của người vẽ bằng canvas, Node không có: chỉ cần biết nó được dựng và được gỡ.
  vi.doMock('../client/src/entities/characterModel', async (original) => ({
    ...(await original<object>()),
    CharacterModel: class CharacterModel { root = new Group(); setGear() {} setBlinkSeed() {} setLod() {} dispose() {} },
  }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock('../client/src/entities/characterModel');
  vi.restoreAllMocks();
});

const setup = async () => ({
  lib: await import('../client/src/entities/modelLibrary'),
  api: await import('../client/src/entities/modelApi'),
  pet: await import('../client/src/entities/petView'),
  queue: await import('../client/src/entities/modelQueue'),
});
type Queue = { active: boolean };
const calm = (q: Queue) => vi.waitFor(() => expect(q.active).toBe(false), { timeout: 20_000 });
const inner = (v: object) => (v as { view: object | null }).view;
const name = (v: object) => inner(v)?.constructor.name;
const offline = async (): Promise<never> => { throw new Error('mất mạng'); };

describe('thử lại model lỗi', () => {
  it('file lỗi dùng hình tạm, có mạng lại thì đổi tại chỗ và giữ trạng thái', async () => {
    const { lib, api, pet } = await setup();
    let down = new Set(['thanh_lang', 'nam_lang_tieu', 'van_ma']);
    const q = lib.startModels(wolf, (url) => (down.has(base(url)) ? offline() : fromDisk(url)));
    const health: { missing: number; retrying: boolean }[] = [];
    lib.onModelHealth((h) => health.push(h));
    const ap = { ...defaultAppearance('lang_tieu'), gender: 'male' as const };
    const monster = api.proceduralFactory.monster(getMonster('thanh_lang')!);
    const man = api.proceduralFactory.character(getSect('lang_tieu')!, ap);
    const woman = api.proceduralFactory.character(getSect('lang_tieu')!, { ...ap, gender: 'female' });
    const horse = new pet.MountView('van_ma');
    man.setGear({ w: 'w_lang_tieu_t1' } as never);
    man.setLod('proxy');
    expect([inner(monster), inner(man), horse.root.children.length]).toEqual([null, null, 0]);
    await calm(q);
    horse.update(0.016, 0);
    const stand = horse.root.children[0];
    expect([name(monster), name(man), name(woman)]).toEqual(['MonsterModel', 'CharacterModel', 'GltfCharacter']);
    expect(health.at(-1)).toEqual({ missing: 3, retrying: true });
    // Nhân vật tạo sau khi đã lỗi hiện hình tạm ngay và cũng phải được đổi.
    const late = api.proceduralFactory.character(getSect('lang_tieu')!, ap);
    expect(name(late)).toBe('CharacterModel');
    const other = inner(woman);

    down = new Set();
    lib.retryModels();
    await calm(q);
    expect(health.at(-1)).toEqual({ missing: 0, retrying: false });
    expect([name(monster), name(man), name(late)]).toEqual(['GltfMonster', 'GltfCharacter', 'GltfCharacter']);
    expect(inner(woman)).toBe(other);
    for (const v of [monster, man, late]) expect(v.root.children).toHaveLength(1);
    expect((inner(man) as { lod: string }).lod).toBe('proxy');
    horse.update(0.016, 0);
    expect(horse.root.children).not.toContain(stand);
    expect(horse.root.children).toHaveLength(1);
    // Đã đủ thì tạo thẳng, không qua lớp chờ.
    expect(api.proceduralFactory.monster(getMonster('thanh_lang')!).constructor.name).toBe('GltfMonster');
    for (const v of [monster, man, woman, late]) v.dispose();
    horse.dispose();
  }, 60_000);

  // R1: trước đây nhận Tố Lam bằng màu áo, nên đổi màu là mất trâm và ai mặc trùng màu cũng thành Tố Lam.
  it('Tố Lam và Ngọc Thảo giữ đúng nét riêng khi đảo màu áo và khi tải lại model', async () => {
    const { lib } = await setup();
    const { NpcView } = await import('../client/src/entities/npcView');
    let down = true;
    const q = lib.startModels({}, async (url) => (base(url) === 'ngoc_thao' && down ? offline() : fromDisk(url)));
    const lam = getNpc('to_lam')!, smith = getNpc('han_thiet')!;
    // Ngọc Thảo mượn hồ sơ của người khác như trong `ui/travel.ts`.
    const views = [
      new NpcView(lam, 0),
      new NpcView({ ...lam, robe: 0x5a4636, trim: 0xffffff }, 0),
      new NpcView({ ...smith, name: 'Thương nhân Ngọc Thảo', robe: lam.robe, trim: lam.trim }, 0, undefined, 'trader'),
    ];
    const parts = (v: { root: Object3D }) => { const r: string[] = []; v.root.traverse((o) => void (/^(Crest|Mantle)_/.test(o.name) && r.push(o.name))); return r.sort(); };
    const LAM = ['Crest_to_lam', 'Mantle_to_lam'], right = [LAM, LAM, ['Mantle_ngoc_thao']];
    for (const v of views) v.setNear(5);
    await calm(q);
    expect(views.map(parts)).toEqual([[], [], []]);
    down = false;
    lib.retryModels();
    await calm(q);
    expect(views.map(parts)).toEqual(right);
    // Đi xa rồi quay lại, và người tạo mới khi file đã sẵn: vẫn đúng.
    for (const v of views) { v.setDistance(1000); v.setDistance(3); }
    const again = [new NpcView({ ...lam, robe: 1 }, 0), new NpcView({ ...smith, robe: lam.robe }, 0, undefined, 'trader')];
    expect([...views, ...again].map(parts)).toEqual([...right, LAM, ['Mantle_ngoc_thao']]);
    for (const v of [...views, ...again]) v.dispose();
  }, 60_000);

  it('hỏng file kiếm chung không làm mất model người', async () => {
    const { lib, api } = await setup();
    const q = lib.startModels({}, (url) => (/kiem/.test(base(url)) ? offline() : fromDisk(url)));
    const c = api.proceduralFactory.character(getSect('lang_tieu')!, defaultAppearance('lang_tieu'));
    await calm(q);
    expect(name(c)).toBe('GltfCharacter');
  }, 60_000);

  it('tự thử có giới hạn, sau đó dừng cho tới khi được gọi lại', async () => {
    const { lib, queue: { RETRY_ROUNDS } } = await setup();
    let calls = 0;
    const health: { missing: number; retrying: boolean }[] = [];
    lib.startModels(wolf, () => (calls++, offline()));
    lib.onModelHealth((h) => health.push(h));
    const hold = lib.holdModel('quai:thanh_lang');
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(calls).toBe(1 + RETRY_ROUNDS.length);
    // Dòng báo giữ nguyên suốt các đợt, chỉ đổi khi hết lượt.
    expect(health).toEqual([{ missing: 0, retrying: false }, { missing: 1, retrying: true }, { missing: 1, retrying: false }]);
    lib.retryModels();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(2 + RETRY_ROUNDS.length);
    // Không còn ai cần thì thôi báo và thôi thử.
    hold.drop();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(calls).toBe(2 + RETRY_ROUNDS.length);
    expect(health.at(-1)).toEqual({ missing: 0, retrying: false });
  });

  it('thiếu ảnh vẫn hiện model, đủ ảnh thì đọc lại một lần', async () => {
    const { lib, api } = await setup();
    let calls = 0;
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => (urls.push(u), new Response(readFileSync('client/public' + u))));
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
    const q = lib.startModels(wolf, async (url) => ({ ...(await fromDisk(url)), missing: calls++ ? [] : ['/models/anh/d0611b816cb1.webp'] }));
    const m = api.proceduralFactory.monster(getMonster('thanh_lang')!);
    await calm(q);
    expect(name(m)).toBe('GltfMonster');
    const first = inner(m);
    lib.retryModels();
    await calm(q);
    expect(inner(m)).not.toBe(first);
    expect([calls, urls]).toEqual([2, ['/models/anh/d0611b816cb1.webp']]);
    m.dispose();
  }, 60_000);
});

describe('tải theo nhu cầu (I2)', () => {
  /** Hàng tải với từng file mở bằng tay. */
  const manual = async () => {
    const { queue: { ModelQueue, SELF } } = await setup();
    const q = new ModelQueue(), begun: string[] = [], cut: string[] = [], open = new Map<string, () => void>();
    const file = (n: string) => q.add(n, { run: (signal) => new Promise((ok, no) => {
      begun.push(n);
      open.set(n, () => ok('full'));
      signal.addEventListener('abort', () => (cut.push(n), no(new Error('ngắt'))));
    }) });
    const tick = () => vi.advanceTimersByTimeAsync(0);
    return { q, SELF, begun, cut, open, file, tick };
  };

  it('chỉ tải thứ có người cần; nhân vật mình xong mới tới người khác, gần trước xa sau', async () => {
    const { q, SELF, begun, open, file, tick } = await manual();
    for (const n of ['chung', 'mình', ...Array.from({ length: 9 }, (_, i) => `q${i}`), 'xa']) file(n);
    q.need('mình', ['chung', 'mình']);
    for (let i = 0; i < 9; i++) q.need(`q${i}`, [`q${i}`]);
    q.need('xa', ['xa']);
    await tick();
    expect(begun).toEqual([]);
    for (let i = 0; i < 9; i++) q.hold(`q${i}`, 90 - i * 10);
    q.hold('xa', Infinity);
    q.hold('mình', SELF);
    await tick();
    expect(begun).toEqual(['chung', 'mình']);
    open.get('chung')!();
    open.get('mình')!();
    await tick();
    expect(begun.slice(2)).toEqual(['q8', 'q7', 'q6', 'q5', 'q4', 'q3']);
    expect(q.state('mình')).toBe(null);
    open.get('q8')!();
    await tick();
    expect(begun.at(-1)).toBe('q2');
    expect(begun).not.toContain('xa');
  });

  it('dịch chuyển đi thì ngắt việc dở, không báo thiếu; quay lại thì tải tiếp', async () => {
    const { q, begun, cut, open, file, tick } = await manual();
    file('sói'); file('gấu'); file('chung');
    q.need('sói', ['chung', 'sói']);
    q.need('gấu', ['chung', 'gấu']);
    const seen = vi.fn(), health = vi.fn();
    q.onHealth(health);
    const wolfHold = q.hold('sói', 10, seen), bear = q.hold('gấu', 20);
    await tick();
    wolfHold.drop();
    await tick();
    // File chung vẫn có con gấu cần nên không bị ngắt.
    expect(cut).toEqual(['sói']);
    expect(health).toHaveBeenCalledTimes(1);
    open.get('chung')!();
    bear.near(Infinity);
    await tick();
    expect(cut).toEqual(['sói', 'gấu']);
    const back = vi.fn();
    q.hold('sói', 5, back);
    await tick();
    expect(begun.filter((n) => n === 'sói')).toHaveLength(2);
    expect(begun.filter((n) => n === 'chung')).toHaveLength(1);
    open.get('sói')!();
    await tick();
    expect([seen.mock.calls.length, back.mock.calls.length]).toEqual([0, 1]);
  });

  it('mỗi phái chỉ cần vũ khí của mình, người trong làng không kéo vũ khí về', async () => {
    const { lib } = await setup();
    const got: string[] = [];
    const q = lib.startModels({}, async (url) => (got.push(base(url)), fromDisk(url)));
    lib.holdModel('nguoi:nu_bich_thuy');
    await calm(q);
    expect(got.sort()).toEqual(['dong_tac_nguoi', 'nu_bich_thuy', 'quat']);
    got.length = 0;
    lib.holdModel('nguoi:ba_to');
    await calm(q);
    expect(got).toEqual(['ba_to']);
  }, 60_000);
});

describe('ảnh dùng chung (I3)', () => {
  /** GLB nhỏ nhất có một vật liệu trỏ tới ảnh ngoài. */
  const glbWith = (uri: string) => {
    const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], images: [{ uri }], textures: [{ source: 0 }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] }, { bufferView: 0, componentType: 5126, count: 3, type: 'VEC2' }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }] }));
    const pad = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
    const b = Buffer.alloc(28 + pad.length + 36);
    b.write('glTF'); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(pad.length, 12); b.write('JSON', 16); pad.copy(b, 20); b.writeUInt32LE(36, 20 + pad.length); b.write('BIN\0', 24 + pad.length);
    return b;
  };
  const mapOf = (m: { scene: Object3D }) => { let t: Texture | null = null; m.scene.traverse((o) => { if (o instanceof Mesh) t = (o.material as MeshStandardMaterial).map; }); return t! as Texture; };

  it('hai nhân vật cùng ảnh: tải và giải mã một lần, bỏ người đầu thì người sau còn nguyên', async () => {
    const { loadModel, images } = await import('../client/src/entities/modelFetch');
    const asked: string[] = [], close = vi.fn();
    let decoded = 0;
    const webp = readFileSync('client/public/models/anh/d0611b816cb1.webp');
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => (decoded++, { width: 8, height: 8, close }));
    vi.stubGlobal('fetch', async (u: string) => (asked.push(u), new Response(new Uint8Array(u.endsWith('.glb') ? glbWith('anh/d0611b816cb1.webp') : webp))));
    const [a, b] = await Promise.all([loadModel('/models/a.glb'), loadModel('/models/b.glb')]);
    const c = await loadModel('/models/c.glb');
    expect(asked.filter((u) => u.includes('anh/'))).toHaveLength(1);
    expect([decoded, images.made]).toEqual([1, 1]);
    const [ta, tb, tc] = [a, b, c].map(mapOf);
    expect(ta).not.toBe(tb);
    expect([tb.source, tc.source]).toEqual([ta.source, ta.source]);
    expect(tb.colorSpace).toBe('srgb');
    ta.dispose();
    expect(close).not.toHaveBeenCalled();
    expect((tb.image as { width: number }).width).toBe(8);
  });

  it('ảnh 404 thì báo thiếu và dùng ô màu, lần sau có ảnh thì tải lại', async () => {
    const { loadModel } = await import('../client/src/entities/modelFetch');
    let up = false;
    const kinds: string[] = [];
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async (b: Blob) => (kinds.push(b.type), { width: 1, height: 1 }));
    vi.stubGlobal('fetch', async (u: string) => (u.endsWith('.glb') ? new Response(new Uint8Array(glbWith('anh/d0611b816cb1.webp'))) : up ? new Response(new Uint8Array(readFileSync('client/public' + u))) : new Response('', { status: 404 })));
    const bad = await loadModel('/models/a.glb');
    expect(bad.missing).toEqual(['/models/anh/d0611b816cb1.webp']);
    expect(mapOf(bad).image).toBeTruthy();
    up = true;
    expect((await loadModel('/models/a.glb')).missing).toEqual([]);
    expect(kinds).toEqual(['image/bmp', 'image/webp']);
  });
});

describe('đọc file qua mạng', () => {
  const glb = readFileSync('client/public/models/thanh_lang.glb');
  it('nhận ra file cắt cụt và trang HTML trả thay 404', async () => {
    const { glbJson, isImage } = await import('../client/src/entities/modelFetch');
    expect(glbJson(new Uint8Array(glb))).toHaveProperty('images');
    expect(() => glbJson(new Uint8Array(glb.subarray(0, 5000)))).toThrow('cắt');
    const html = new Uint8Array(Buffer.from('<!doctype html><html></html>'));
    expect(() => glbJson(html)).toThrow('GLB');
    expect(isImage(html)).toBe(false);
  });
  it('đứt giữa chừng thì thử thêm một lần, bỏ qua cache; 404 thì không thử ngay', async () => {
    const { loadModel } = await import('../client/src/entities/modelFetch');
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => (seen.push(o.cache!), new Response(glb.subarray(0, 9000))));
    const p = loadModel('/models/thanh_lang.glb').catch(String);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toContain('cắt');
    expect(seen).toEqual(['default', 'reload']);
    let n = 0;
    vi.stubGlobal('fetch', async () => (n++, new Response('', { status: 404 })));
    expect(await loadModel('/models/x.glb').catch(String)).toContain('404');
    expect(n).toBe(1);
  });
  it('kết nối treo thì tự ngắt và nhả chỗ cho file khác', async () => {
    const { fetchBytes } = await import('../client/src/entities/modelFetch');
    vi.stubGlobal('fetch', (u: string, o: RequestInit) => (u === 'ok' ? Promise.resolve(new Response('xong')) : new Promise((_, no) => o.signal!.addEventListener('abort', () => no(new Error('ngắt'))))));
    const stuck = Array.from({ length: 6 }, () => fetchBytes('treo').catch(String));
    const ok = fetchBytes('ok');
    await vi.advanceTimersByTimeAsync(10_500);
    expect((await Promise.all(stuck)).every((s) => String(s).includes('ngắt'))).toBe(true);
    expect((await ok).length).toBe(4);
  });
});
