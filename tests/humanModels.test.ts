import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { HUMAN_CLIPS_URL, HUMAN_MODELS, SWORD_URL, humanModelId } from '../client/src/entities/humanModels';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { faceShape, hairParts, outfitOf } from '../client/src/entities/humanOutfit';
import { FACES, HAIRS } from '../shared/data/appearance';
import { VISUALS } from '../shared/data/visuals';
import { defaultAppearance } from '../shared/appearance';
import { getNpc } from '../shared/data/npcs';
import { SECTS, getSect } from '../shared/data/sects';

const lang = getSect('lang_tieu')!;
/** Phần JSON của file GLB. */
const json = (url: string) => {
  const b = readFileSync(`client/public${url}`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { asset: { copyright?: string }; nodes: { name?: string }[]; animations?: { name: string }[] };
};
const CLIPS = ['Idle', 'Breathing Idle', 'Look Around', 'Walk', 'Jog', 'Run', 'Sprint', 'Fall Loop', 'Jump In Place', 'Sitting Idle', 'Kneeling Idle', 'Talking 1', 'Talking 2', 'Nod', 'Sword Idle', 'Sword Slash', 'Sword Thrust', 'Fight Idle', 'Punch', 'Hit Front', 'Death Backward'];

function person(id: 'nam_lang_tieu' | 'van_hac' = 'nam_lang_tieu') {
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
  bone('LeftUpLeg', hips, -0.1);
  scene.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'Skin' })));
  const clips = CLIPS.map((n, i) => new THREE.AnimationClip(n, 1, ['Hips', 'Spine', 'LeftUpLeg'].map((b) => new THREE.VectorKeyframeTrack(`${b}.position`, [0, 1], [0, i / 100, 0, 0, i / 100, 0]))));
  const sword = new THREE.Group();
  for (const n of ['Sword', 'Scabbard']) {
    const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0.1, 0], 3)), new THREE.MeshStandardMaterial());
    m.name = n;
    sword.add(m);
  }
  return new GltfCharacter(lang, id, { scene, clips, sword }, defaultAppearance('lang_tieu'));
}
// Quầng sáng vũ khí vẽ texture bằng canvas; kiểm thử chạy trong Node nên dùng canvas giả.
beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

const still = { speed: 0, flying: false, grounded: true, vy: 0 };

describe('Model người từ file GLB', () => {
  it('chỉ nhân vật nam Lăng Tiêu và Vân Hạc dùng file; người khác giữ model cũ', () => {
    const ap = defaultAppearance('lang_tieu');
    expect(humanModelId(lang, ap)).toBe('nam_lang_tieu');
    expect(humanModelId(lang, { ...ap, gender: 'female' })).toBeNull();
    for (const s of SECTS) if (s.id !== 'lang_tieu') expect(humanModelId(s, defaultAppearance(s.id)), s.id).toBeNull();
    const vh = getNpc('van_hac')!;
    expect(humanModelId({ ...lang, color: vh.robe }, undefined, 'elder')).toBe('van_hac');
    expect(humanModelId({ ...lang, color: 0x123456 }, undefined, 'elder')).toBeNull();
    expect(humanModelId(lang, undefined, 'healer')).toBeNull();
  });
  it('file có thật, ghi tác giả, đủ động tác và được liệt kê trong CREDITS.md', () => {
    const credits = readFileSync('CREDITS.md', 'utf8');
    for (const url of [HUMAN_CLIPS_URL, SWORD_URL, ...Object.values(HUMAN_MODELS).map((m) => m.url), ...Object.values(MONSTER_MODELS).map((m) => m.url)]) {
      expect(existsSync(`client/public${url}`), url).toBe(true);
      expect(json(url).asset.copyright, url).toContain('CC BY 4.0');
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
  it('màu tóc, chiều cao đổi theo ngoại hình đã lưu', () => {
    const c = person();
    const body = c.root.children.find((o) => o.type === 'Group' && o.getObjectByName('Hips'))!;
    const before = body.scale.y;
    c.setAppearance({ ...defaultAppearance('lang_tieu'), height: 110 });
    expect(body.scale.y / before).toBeCloseTo(1.1, 3);
    c.dispose();
  });
});
