import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { NPC_LOD, npcLod } from '../client/src/entities/lod';
import { registerWeaponModel } from '../client/src/entities/handWeapon';
import { HUMAN_CLIPS_URL, HUMAN_MODELS, SWORD_URL, WEAPON_MODELS, humanModelId, type HumanModelId } from '../client/src/entities/humanModels';
import { BEAST_MODELS, MONSTER_MODELS } from '../client/src/assets';
import { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { faceShape, hairParts, outfitOf, wearsHood } from '../client/src/entities/humanOutfit';
import { FACES, HAIRS } from '../shared/data/appearance';
import { VISUALS } from '../shared/data/visuals';
import { defaultAppearance } from '../shared/appearance';
import { getNpc } from '../shared/data/npcs';
import { SECTS, getSect } from '../shared/data/sects';

const lang = getSect('lang_tieu')!;
/** Phần JSON của file GLB. */
const json = (url: string) => {
  const b = readFileSync(`client/public${url}`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { asset: { copyright?: string }; nodes: { name?: string }[]; materials?: unknown[]; meshes?: unknown[]; animations?: { name: string }[] };
};
const CLIPS = ['Idle', 'Breathing Idle', 'Look Around', 'Walk', 'Jog', 'Run', 'Sprint', 'Fall Loop', 'Jump In Place', 'Sitting Idle', 'Kneeling Idle', 'Talking 1', 'Talking 2', 'Nod', 'Sword Idle', 'Sword Slash', 'Sword Thrust', 'Fight Idle', 'Punch', 'Hit Front', 'Death Backward'];

function person(id: HumanModelId = 'nam_lang_tieu', sect = lang) {
  const scene = new THREE.Group();
  const bone = (name: string, parent: THREE.Object3D, y: number) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.y = y;
    parent.add(b);
    return b;
  };
  const hips = bone('Hips', scene, 0.96);
  const spine = bone('Spine', hips, 0.2);
  bone('Head', spine, 0.4);
  bone('RightHand', spine, 0.2);
  bone('LeftHand', spine, 0.2);
  bone('Spine2', spine, 0.2);
  bone('LeftUpLeg', hips, -0.1);
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'Skin' })));
  const clips = CLIPS.map((n, i) => new THREE.AnimationClip(n, 1, ['Hips', 'Spine', 'LeftUpLeg'].map((b) => new THREE.VectorKeyframeTrack(`${b}.position`, [0, 1], [0, i / 100, 0, 0, i / 100, 0]))));
  const sword = new THREE.Group();
  for (const n of ['Sword', 'Scabbard']) {
    const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0.1, 0], 3)), new THREE.MeshStandardMaterial());
    m.name = n;
    sword.add(m);
  }
  return new GltfCharacter(sect, id, { scene, clips, sword }, defaultAppearance(sect.id));
}
// Quầng sáng vũ khí vẽ texture bằng canvas; kiểm thử chạy trong Node nên dùng canvas giả.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const still = { speed: 0, flying: false, grounded: true, vy: 0 };

describe('Model người từ file GLB', () => {
  it('ba phái Lăng Tiêu, Huyền Nham, Thiên Cơ và năm người trong làng dùng file; người khác giữ model cũ', () => {
    const ap = defaultAppearance('lang_tieu');
    expect(humanModelId(lang, ap)).toBe('nam_lang_tieu');
    for (const s of SECTS) for (const gender of ['male', 'female'] as const) {
      const id = `${gender === 'male' ? 'nam' : 'nu'}_${s.id}`;
      expect(humanModelId(s, { ...defaultAppearance(s.id), gender }), id).toBe(id);
    }
    const vh = getNpc('van_hac')!;
    expect(humanModelId({ ...lang, color: vh.robe }, undefined, 'elder')).toBe('van_hac');
    expect(humanModelId({ ...lang, color: 0x123456 }, undefined, 'elder')).toBeNull();
    expect(humanModelId(lang, undefined, 'healer')).toBeNull();
    for (const [id, style] of [['ly_tuan_son', 'guard'], ['han_thiet', 'smith'], ['ba_to', 'granny'], ['thanh_y', 'healer']] as const) {
      expect(humanModelId({ ...lang, color: getNpc(id)!.robe }, undefined, style), id).toBe(id);
      expect(humanModelId({ ...lang, color: 0x123456 }, undefined, style), id).toBeNull();
    }
  });
  it('khách qua đường có model riêng, không phụ thuộc màu áo', () => {
    for (const [style, id] of [['beggar', 'lao_an_xin'], ['merchant', 'ho_phuc'], ['wounded', 'dan_lang'], ['trader', 'ngoc_thao']] as const) {
      expect(humanModelId({ ...lang, color: 0x123456 }, undefined, style)).toBe(id);
      expect(humanModelId(lang, undefined, style)).toBe(id);
    }
  });
  it('dân làng nhẹ dần theo khoảng cách và không nhấp nháy ở ranh giới', () => {
    expect([3, 20, 100, 300].map((d) => npcLod(d, 'hidden'))).toEqual(['full', 'reduced', 'proxy', 'hidden']);
    expect(npcLod(NPC_LOD.full * 1.1, 'full')).toBe('full');
    expect(npcLod(NPC_LOD.full * 1.1, 'reduced')).toBe('reduced');
  });
  it('file có thật, ghi tác giả, đủ động tác và được liệt kê trong CREDITS.md', () => {
    const credits = readFileSync('CREDITS.md', 'utf8');
    for (const url of [HUMAN_CLIPS_URL, SWORD_URL, ...WEAPON_MODELS.map((m) => m.url), ...Object.values(HUMAN_MODELS).map((m) => m.url), ...Object.values({ ...MONSTER_MODELS, ...BEAST_MODELS }).map((m) => m.url)]) {
      expect(existsSync(`client/public${url}`), url).toBe(true);
      expect(json(url).asset.copyright, url).toMatch(/CC BY 4\.0|original work for this project/);
      expect(credits, url).toContain(url.split('/').pop());
    }
    const names = json(HUMAN_CLIPS_URL).animations!.map((a) => a.name);
    for (const c of CLIPS) expect(names, c).toContain(c);
    expect(json(MONSTER_MODELS.tich_lang.url).animations!.map((a) => a.name).sort()).toEqual(['Attack', 'Charge', 'Death', 'Idle', 'Run', 'Walk']);
  });
  it('mọi kiểu tóc đã lưu có mảnh trong file; mặt mặc định là mặt gốc, tám mặt khác nhau', () => {
    const names = new Set(json(HUMAN_MODELS.nam_lang_tieu.url).nodes.map((n) => n.name));
    const ap = defaultAppearance('lang_tieu');
    HAIRS.male.forEach((h, i) => {
      const parts = hairParts({ ...ap, hair: i });
      if (h.shape !== 'bald') expect(parts.length, h.id).toBeGreaterThan(0);
      for (const p of parts) expect(names.has(p), p).toBe(true);
    });
    expect(faceShape(ap)).toEqual({ jaw: 0, eye: 0, brow: 0, nose: 0 });
    expect(new Set(FACES.male.map((_, i) => JSON.stringify(faceShape({ ...ap, face: i })))).size).toBe(FACES.male.length);
  });
  it('người chơi mới: đủ mọi kiểu tóc, giáp, dáng mặt và màu nhuộm mặc định', () => {
    for (const [id, m] of Object.entries(HUMAN_MODELS)) {
      if ('npc' in m || id === 'nam_lang_tieu') continue;
      const f = json(m.url), names = new Set(f.nodes.map((n) => n.name)), gender = id.startsWith('nu_') ? 'female' : 'male';
      HAIRS[gender].forEach((h, i) => {
        const parts = hairParts({ ...defaultAppearance('lang_tieu'), gender, hair: i });
        expect(parts.length > 0, `${id} ${h.id}`).toBe(h.shape !== 'bald');
        for (const p of parts) expect(names.has(p), `${id} ${p}`).toBe(true);
      });
      for (const p of ['Hair_Cap', 'Crown', 'Headband', 'Armor_Chest', 'Armor_Shoulder', 'Armor_Shin', 'Head_LOD1']) expect(names.has(p), `${id} ${p}`).toBe(true);
      const mats = f.materials as unknown as { name: string; extras?: { dye?: { level: number; base: number; trim: number } } }[];
      expect(mats.find((x) => x.name === 'Outfit')?.extras?.dye?.level, id).toBeGreaterThan(0.01);
      const meshes = f.meshes as unknown as { name: string; extras?: { targetNames?: string[] } }[];
      expect(meshes.find((x) => x.name === 'Head')?.extras?.targetNames, id).toEqual(expect.arrayContaining(['blink', 'jaw', 'eye', 'brow', 'nose']));
    }
  });
  it('U Minh và Huyết Ảnh có mũ trùm riêng, kiểu tóc trùm mũ mới bật', () => {
    for (const s of ['u_minh', 'huyet_anh']) for (const g of ['nam', 'nu'] as const) {
      const names = json(HUMAN_MODELS[`${g}_${s}` as HumanModelId].url).nodes.map((n) => n.name);
      expect(names, `${g}_${s}`).toEqual(expect.arrayContaining(['Hood', 'Hood_LOD1', 'Mantle']));
      expect(names.some((n) => n === 'Hat')).toBe(false);
    }
    const ap = defaultAppearance('u_minh');
    expect(wearsHood(ap)).toBe(true);
    expect(wearsHood({ ...ap, hair: 0 })).toBe(false);
  });
  it('mỗi bậc trang bị cho hình khác nhau và chỉ dùng mảnh có trong file', () => {
    const names = new Set(json(HUMAN_MODELS.nam_lang_tieu.url).nodes.map((n) => n.name));
    const set = (t: number) => ({ w: `w_lang_tieu_t${t}`, h: `h_t${t}`, b: `b_t${t}`, f: `f_t${t}`, ring: 0 as const, e: 0, dao: null });
    const looks = [1, 2, 3, 4, 5, 6, 7].map((t) => outfitOf(set(t), 'lang_tieu'));
    expect(new Set(looks.map((o) => JSON.stringify(o))).size).toBe(7);
    for (const o of looks) for (const p of o.parts) expect(names.has(p), p).toBe(true);
    expect(looks[0].parts).toEqual(['Headband']);
    expect(looks[2].parts).toEqual(['Armor_Chest', 'Armor_Shoulder', 'Armor_Shin']);
    expect(outfitOf(null, 'lang_tieu')).toMatchObject({ parts: [], robe: null, boots: null, crown: null });
    for (const v of VISUALS.filter((x) => x.slot === 'body')) expect(outfitOf({ ...set(1), b: v.id }, 'lang_tieu').robe, v.id).not.toBeNull();
  });
  it('đòn đánh rút kiếm ra tay rồi tự hết, kiếm trở lại vỏ', () => {
    const c = person();
    const sword = c.root.getObjectByName('weapon')!;
    c.update(0.016, still, 0);
    expect(sword.visible).toBe(false);
    c.playAttack(2);
    c.update(0.016, still, 0);
    expect(sword.visible).toBe(true);
    expect(c.attackTiming()!.elapsed).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) c.update(0.016, still, 0);
    expect(c.attackTiming()).toBeNull();
    for (let i = 0; i < 220; i++) c.update(0.016, still, 0);
    expect(sword.visible).toBe(false);
    c.dispose();
  });
  it('vừa chạy vừa đánh: thân dưới vẫn chạy, thân trên đánh', () => {
    const c = person();
    const y = (n: string) => c.root.getObjectByName(n)!.position.y * 100;
    for (let i = 0; i < 90; i++) c.update(0.016, { ...still, speed: 6.5 }, 0);
    expect(y('LeftUpLeg')).toBeCloseTo(CLIPS.indexOf('Run'), 1);
    c.playAttack(2);
    for (let i = 0; i < 10; i++) c.update(0.016, { ...still, speed: 6.5 }, 0);
    expect(y('LeftUpLeg')).toBeCloseTo(CLIPS.indexOf('Run'), 1);
    expect(y('Spine')).toBeGreaterThan(CLIPS.indexOf('Sword Idle'));
    c.dispose();
  });
  it('đổi kiếm chỉnh độ dài ở nhóm bọc, giữ nguyên tỉ lệ giải nén của mảnh trong file', () => {
    const c = person();
    const blade = c.root.getObjectByName('weapon')!.getObjectByName('Sword')!;
    blade.scale.set(0.5, 0.5, 0.5);
    c.setGear({ w: 'w_lang_tieu_t3', h: null, b: 'b_t3', f: null, ring: 0, e: 0, dao: null });
    expect(blade.scale.toArray()).toEqual([0.5, 0.5, 0.5]);
    expect(blade.parent!.scale.x).toBeCloseTo(1.08);
    c.dispose();
  });
  it('vũ khí GLB: đủ mọi phái và bậc; song nhận: mảnh có trong file, mỗi tay một món, rút và cất cùng lúc, đổi bậc không để sót', () => {
    for (const m of WEAPON_MODELS) {
      const names = json(m.url).nodes.map((n) => n.name);
      for (const [shape, part] of Object.entries(m.parts)) {
        expect(names, part).toContain(part);
        const o = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0.1, 0], 3)), new THREE.MeshStandardMaterial({ name: 'Blade' }));
        o.name = part;
        const worn = m.worn?.[shape];
        if (worn) expect(names, worn).toContain(worn);
        const back = o.clone();
        back.name = worn ?? '';
        registerWeaponModel(shape, o, worn ? back : undefined);
      }
    }
    const c = person('nam_huyet_anh', getSect('huyet_anh')!);
    const hand = (x: GltfCharacter) => x.root.getObjectByName('RightHand')!.children.find((o) => o.name === 'weapon')!;
    // Mọi phái, mọi bậc đều cầm mảnh từ file; đàn vẫn đeo lưng khi quạt đã ở trên tay
    for (const v of VISUALS.filter((x) => x.weaponKind && x.weaponKind !== 'sword')) {
      const x = person(`nam_${v.sectId}` as HumanModelId, getSect(v.sectId!)!);
      x.setGear({ w: v.id, h: null, b: null, f: null, ring: 0, e: 0, dao: null });
      const file = WEAPON_MODELS.find((m) => (v.baseShape ?? v.shape) in m.parts)!;
      expect(hand(x).getObjectByName(file.parts[v.baseShape ?? v.shape]), v.id).toBeDefined();
      const qin = file.worn?.[v.baseShape ?? v.shape];
      x.playAttack(1);
      x.update(0.016, still, 0);
      expect(hand(x).visible, v.id).toBe(true);
      expect(x.root.getObjectByName('Spine2')!.children[0].visible, v.id).toBe(!!qin);
      x.dispose();
    }
    const held = () => ['LeftHand', 'RightHand'].map((b) => c.root.getObjectByName(b)!.children.filter((o) => o.name === 'weapon'));
    for (const [t, part] of [[1, 'Daggers_T1'], [2, 'Daggers_T2'], [3, 'Daggers_T3'], [5, 'Daggers_T3']] as const) {
      c.setGear({ w: `w_huyet_anh_t${t}`, h: null, b: null, f: null, ring: 0, e: 0, dao: null });
      for (const h of held()) {
        expect(h.length, part).toBe(1);
        expect(h[0].getObjectByName(part), part).toBeDefined();
      }
    }
    for (let i = 0; i < 260; i++) c.update(0.016, still, 0);
    expect(held().map((h) => h[0].visible)).toEqual([false, false]);
    c.playAttack(1);
    c.update(0.016, still, 0);
    expect(held().map((h) => h[0].visible)).toEqual([true, true]);
    c.dispose();
  });
  it('màu tóc, chiều cao đổi theo ngoại hình đã lưu', () => {
    const c = person();
    const body = c.root.children.find((o) => o.type === 'Group' && o.getObjectByName('Hips'))!;
    const before = body.scale.y;
    c.setAppearance({ ...defaultAppearance('lang_tieu'), height: 110 });
    expect(body.scale.y / before).toBeCloseTo(1.1, 3);
    c.dispose();
  });
});
