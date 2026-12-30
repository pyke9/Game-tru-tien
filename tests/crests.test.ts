import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { getMonster } from '../shared/data/monsters';
import { HAIRS } from '../shared/data/appearance';
import { defaultAppearance } from '../shared/appearance';
import { MONSTER_MODELS } from '../client/src/assets';
import { GltfMonster } from '../client/src/entities/gltfMonster';
import { CREST_RISE, wolfIdle } from '../client/src/entities/crests';
import { loadGlb } from './helpers/glb';
import { realClips, realPerson } from './helpers/person';
import { GltfCharacter } from '../client/src/entities/gltfCharacter';
import { getNpc } from '../shared/data/npcs';
import { getSect } from '../shared/data/sects';

it('trâm bám xương đầu và ẩn khi hạ chi tiết', async () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    for (const id of ['nam_lang_tieu','nu_lang_tieu','van_hac','thanh_y','nam_bich_thuy','nu_bich_thuy','nam_huyet_anh','nu_huyet_anh'] as const) {
      const c = await realPerson(id);
      const m = c.root.getObjectByName('Crest_' + id)!;
      expect(m.parent?.parent?.name).toBe('Head');
      expect(m.visible).toBe(true);
      const mantle = c.root.getObjectByName('Mantle_' + id) as THREE.Mesh;
      expect(mantle.parent?.name).toBe('Spine2');
      expect(mantle.visible).toBe(true);
      expect(mantle.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
      c.setLod('proxy');
      expect(mantle.visible).toBe(false);
      expect(m.visible).toBe(false);
      c.dispose();
    }
  } finally { vi.unstubAllGlobals(); }
});

it('Tố Lam dùng chung file với thương nhân nhưng có trâm, nẹp áo và màu riêng', async () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    const src = { scene: (await loadGlb('ngoc_thao')).scene, clips: await realClips(), sword: null, forge: null };
    const base = getSect('lang_tieu')!, npc = getNpc('to_lam')!;
    const names = (c: GltfCharacter) => { const r: string[] = []; c.root.traverse((o) => void (/^(Crest|Mantle)_/.test(o.name) && r.push(o.name))); return r.sort(); };
    const hair = (c: GltfCharacter) => { let h = -1; c.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.name === 'Hair') h = m.color.getHex(); }); return h; };
    const trader = new GltfCharacter({ ...base, color: 0x5a4636 }, 'ngoc_thao', src);
    const before = hair(trader);
    const lam = new GltfCharacter({ ...base, color: npc.robe, accent: npc.trim }, 'ngoc_thao', src);
    expect(names(lam)).toEqual(['Crest_to_lam', 'Mantle_to_lam']);
    expect(names(trader)).toEqual(['Mantle_ngoc_thao']);
    expect(hair(lam)).not.toBe(before);
    expect(hair(trader)).toBe(before);
    lam.dispose(); trader.dispose();
  } finally { vi.unstubAllGlobals(); }
});

it('trâm Lăng Tiêu: ẩn khi tóc cắt ngắn hoặc trọc, hiện với mọi kiểu tóc dài', async () => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
  try {
    for (const [id, gender] of [['nam_lang_tieu','male'],['nu_lang_tieu','female']] as const) {
      const c = await realPerson(id);
      const m = c.root.getObjectByName('Crest_' + id)!;
      HAIRS[gender].forEach((h, hair) => {
        c.setAppearance({ ...defaultAppearance('lang_tieu'), gender, hair });
        const hooded = h.shape === 'hood' && !!c.root.getObjectByName('Hood');
        expect(m.visible, h.id).toBe(!['bald','crew'].includes(h.shape) && !hooded);
      });
      c.dispose();
    }
  } finally { vi.unstubAllGlobals(); }
});

it.each(['suong_lang','nguyet_lang','van_lang'])('%s giữ khớp khi tụ lực và chết', async id => {
  const src = await loadGlb(id);
  const idle = src.animations.find(a => a.name === 'Idle')!;
  const variant = wolfIdle(src.scene, id, idle);
  for (const [i, t] of idle.tracks.entries()) {
    if (t.name === 'Head.quaternion') expect(variant.tracks[i].values).not.toEqual(t.values);
    else expect(variant.tracks[i]).toBe(t);
  }
  for (const clip of src.animations.filter(a => a !== idle)) expect(wolfIdle(src.scene,id,clip)).toBe(clip);
  const wolf = new GltfMonster(getMonster(id)!, MONSTER_MODELS[id], src);
  const m = wolf.root.getObjectByName('Crest_' + id) as THREE.Mesh;
  const bone = m.parent!.parent!;
  expect(bone.name).toBe(id === 'van_lang' ? 'Chest' : 'Head');
  expect(src.scene.getObjectByName(m.name)).toBeUndefined();
  wolf.charge(1);
  for (let i=0; i<90; i++) {
    wolf.update(1/60,0,i>=50);
    wolf.root.updateMatrixWorld(true);
    expect(m.getWorldPosition(new THREE.Vector3()).distanceTo(bone.getWorldPosition(new THREE.Vector3()))).toBeLessThan(.0001);
    if (i===45) expect(m.rotation.x).toBeLessThan(-.04);
    // Thanh máu đặt ở height + CREST_RISE + 0,1 phải nằm trên đỉnh phụ kiện ở mọi tư thế còn sống.
    if (i<50) expect(new THREE.Box3().setFromObject(m,true).max.y).toBeLessThan(wolf.height + CREST_RISE[id] + .1);
  }
  expect(Math.abs(m.rotation.x)).toBeLessThan(.001);
  wolf.setLod('proxy');
  expect(m.visible).toBe(false);
  wolf.dispose();
});
