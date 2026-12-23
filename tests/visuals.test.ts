import { describe, expect, it } from 'vitest';
import { ITEMS, ITEM_TIERS, getItem, weaponFor } from '../shared/data/items';
import { SECTS } from '../shared/data/sects';
import {
  ITEM_VISUALS,
  SECT_WEAPON_KIND,
  VISUALS,
  getVisual,
  hasVisualSlot,
  tierOf,
  visualFor,
} from '../shared/data/visuals';
import { TUCK_OUTER_R } from '../client/src/entities/faceLayout';
import { diffGear, gearFallbackItems, slotVisual } from '../client/src/entities/gear';
import type { GearVis } from '../shared/data/visuals';

describe('Visual_Catalog bậc 1 đến 3', () => {
  it('mọi món ô vũ khí, mũ, áo, giày có mục đúng ô', () => {
    const items = ITEMS.filter(hasVisualSlot);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      const visId = ITEM_VISUALS[item.id];
      expect(visId, item.id).toBeDefined();
      const vis = getVisual(visId)!;
      expect(vis, item.id).toBeDefined();
      expect(vis.slot).toBe(item.slot);
      const r = visualFor(item.id, item.slot, item.sectId ?? 'lang_tieu');
      expect(r.fallback).toBe(false);
      expect(r.vis.id).toBe(visId);
    }
  });

  it('id hình duy nhất, nhẫn không có hình', () => {
    expect(new Set(VISUALS.map((v) => v.id)).size).toBe(VISUALS.length);
    for (const item of ITEMS) if (item.slot === 'ring') expect(ITEM_VISUALS[item.id]).toBeUndefined();
  });

  it('vũ khí mỗi phái mỗi bậc riêng và giữ loại vũ khí của phái', () => {
    for (const sect of SECTS) {
      const kind = SECT_WEAPON_KIND[sect.id];
      expect(kind, sect.id).toBeDefined();
      const shapes = new Set<string>();
      for (let t = 1; t <= ITEM_TIERS; t++) {
        const vis = getVisual(ITEM_VISUALS[weaponFor(sect.id, t)])!;
        expect(vis.sectId).toBe(sect.id);
        expect(vis.weaponKind).toBe(kind);
        expect(vis.tier).toBe(t);
        shapes.add(vis.shape);
      }
      expect(shapes.size).toBe(ITEM_TIERS);
    }
    // Cùng bậc, khác phái: khác kiểu dựng hoặc khác màu.
    for (let t = 1; t <= ITEM_TIERS; t++) {
      const keys = SECTS.map((s) => {
        const v = getVisual(ITEM_VISUALS[weaponFor(s.id, t)])!;
        return `${v.shape}|${v.palette.join(',')}`;
      });
      expect(new Set(keys).size).toBe(SECTS.length);
    }
  });

  it('các bậc của cùng ô khác nhau rõ (kiểu dựng, vật liệu, số chi tiết tăng dần)', () => {
    for (const slot of ['head', 'body', 'feet'] as const) {
      const tiers = [1, 2, 3].map((t) => getVisual(ITEM_VISUALS[`${slot}_${t}`])!);
      expect(new Set(tiers.map((v) => v.shape)).size).toBe(3);
      expect(new Set(tiers.map((v) => v.material)).size).toBe(3);
      for (let i = 1; i < tiers.length; i++) expect(tiers[i].details.length).toBeGreaterThan(tiers[i - 1].details.length);
    }
  });

  it('món hiếm có tên có hình riêng', () => {
    for (const id of ['head_moc_linh', 'body_thach_tam', 'feet_phong_lang']) {
      const vis = getVisual(ITEM_VISUALS[id])!;
      expect(vis.unique).toBe(true);
      const shared = VISUALS.filter((v) => !v.unique).map((v) => v.shape);
      expect(shared).not.toContain(vis.shape);
    }
  });

  it('mọi mũ có hatClear lớn hơn bán kính tóc tuck', () => {
    for (const v of VISUALS.filter((v) => v.slot === 'head')) {
      expect(v.hatClear, v.id).toBeDefined();
      expect(v.hatClear!).toBeGreaterThan(TUCK_OUTER_R);
    }
  });

  it('tierOf theo mốc cấp', () => {
    expect(tierOf({ level: 1 })).toBe(1);
    expect(tierOf({ level: 5 })).toBe(1);
    expect(tierOf({ level: 6 })).toBe(2);
    expect(tierOf({ level: 11 })).toBe(2);
    expect(tierOf({ level: 12 })).toBe(3);
    expect(tierOf({})).toBe(1);
    for (let t = 1; t <= ITEM_TIERS; t++) expect(tierOf(getItem(`body_${t}`)!)).toBe(t);
  });

  it('không có mục: dùng hình bậc gần nhất cùng ô, vũ khí cùng phái, cờ fallback', () => {
    const w = visualFor('w_bich_thuy_9', 'weapon', 'bich_thuy');
    expect(w.fallback).toBe(true);
    expect(w.vis.slot).toBe('weapon');
    expect(w.vis.sectId).toBe('bich_thuy');
    expect(w.vis.weaponKind).toBe('fan');
    const h = visualFor('khong_co', 'head', 'u_minh');
    expect(h.fallback).toBe(true);
    expect(h.vis.slot).toBe('head');
    expect(h.vis.unique).toBeFalsy();
    // Mục sai ô cũng là fallback.
    const b = visualFor('head_3', 'body', 'lang_tieu');
    expect(b.fallback).toBe(true);
    expect(b.vis.slot).toBe('body');
    // Phái lạ vẫn có hình vũ khí.
    expect(visualFor('x', 'weapon', 'khong_phai').vis.slot).toBe('weapon');
  });
});

describe('Equipment_Visual phần thuần (gear.ts)', () => {
  const empty: GearVis = { w: null, h: null, b: null, f: null, ring: 0, e: 0, dao: null };

  it('diffGear chỉ báo ô có id hình khác', () => {
    expect(diffGear(empty, empty)).toEqual([]);
    expect(diffGear(null, empty)).toEqual([]);
    expect(diffGear(null, { ...empty, h: 'h_t1', f: 'f_t2' })).toEqual(['head', 'feet']);
    const a: GearVis = { w: 'w_lang_tieu_t1', h: 'h_t1', b: 'b_t1', f: 'f_t1', ring: 0, e: 0, dao: null };
    // Nhẫn và cấp cường hóa không phải ô có lưới riêng.
    expect(diffGear(a, { ...a, ring: 1, e: 7 })).toEqual([]);
    expect(diffGear(a, { ...a, w: 'w_lang_tieu_t2', b: null })).toEqual(['weapon', 'body']);
  });

  it('ô trống: vũ khí bậc 1 của phái, mũ/áo/giày dùng trang phục cơ bản', () => {
    for (const sect of SECTS) {
      const w = slotVisual('weapon', null, sect.id);
      expect(w.vis?.tier).toBe(1);
      expect(w.vis?.sectId).toBe(sect.id);
      expect(w.fallback).toBe(false);
    }
    for (const slot of ['head', 'body', 'feet'] as const) expect(slotVisual(slot, null, 'lang_tieu')).toEqual({ vis: null, fallback: false });
  });

  it('id hình lạ hoặc sai ô: hình bậc gần nhất cùng ô và cờ fallback', () => {
    const h = slotVisual('head', 'h_t9', 'lang_tieu');
    expect(h.fallback).toBe(true);
    expect(h.vis?.slot).toBe('head');
    expect(h.vis?.tier).toBe(ITEM_TIERS);
    expect(h.vis?.unique).toBeFalsy();
    const b = slotVisual('body', 'h_t2', 'lang_tieu');
    expect(b.fallback).toBe(true);
    expect(b.vis?.id).toBe('b_t2');
    const w = slotVisual('weapon', 'w_khong_co', 'u_minh');
    expect(w.fallback).toBe(true);
    expect(w.vis?.sectId).toBe('u_minh');
    expect(slotVisual('feet', 'f_phong_lang', 'lang_tieu')).toEqual({ vis: getVisual('f_phong_lang'), fallback: false });
  });

  it('vũ khí của phái khác đổi sang hình cùng bậc của phái người mặc', () => {
    const r = slotVisual('weapon', 'w_bich_thuy_t2', 'huyet_anh');
    expect(r.vis?.id).toBe('w_huyet_anh_t2');
    expect(r.fallback).toBe(false);
  });

  it('gearFallbackItems trả id vật phẩm thiếu hình', () => {
    expect(gearFallbackItems({ weapon: 'w_lang_tieu_1', head: 'head_2', ring: 'ring_1' }, 'lang_tieu')).toEqual([]);
    expect(gearFallbackItems({ head: 'mu_la', body: 'body_1' }, 'lang_tieu')).toEqual(['mu_la']);
  });
});
