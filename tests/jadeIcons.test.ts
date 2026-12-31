import { describe, expect, it } from 'vitest';
import { itemPhoto, photo, skillPhoto } from '../client/src/ui/jadeIcons';
import { getItem, ITEMS } from '../shared/data/items';
import { getVisual, ITEM_VISUALS } from '../shared/data/visuals';

const nu = { sect: 'lang_tieu', sex: 'female' as const };
const robe = [...ITEMS].find((i) => i.slot === 'body' && /_t3$/.test(ITEM_VISUALS[i.id] ?? ''))!;
const at = (t: string) => `female-lang_tieu-body-${t}`;

describe('Ảnh trang bị V2', () => {
  it('không có dữ liệu thì mọi món và chiêu giữ biểu tượng của game', () => {
    expect([...ITEMS].filter((i) => itemPhoto(i)).map((i) => i.id)).toEqual([]);
    expect(skillPhoto('lt_basic')).toBeNull();
    expect(photo(null)).toBe('');
    expect(photo('skill-lt_basic')).toBe('');
  });
  it('ảnh là của đúng mảnh mặc trên người, theo giới và phái', () => {
    expect(getVisual(ITEM_VISUALS[robe.id])!.tier).toBe(3);
    expect(itemPhoto(robe, nu, new Set([at('t3'), 'male-lang_tieu-body-t3']), [at('t3')])).toBe(at('t3'));
    expect(itemPhoto(robe, { ...nu, sect: 'u_minh' }, new Set([at('t3')]), [at('t3')])).toBeNull();
  });
  it('mảnh đang mặc chưa có ảnh thì không mượn ảnh bậc thấp hơn', () => {
    expect(itemPhoto(robe, nu, new Set([at('t2')]), [at('t2'), at('t3')])).toBeNull();
    // Người cũng đang mặc bậc 2 vì thiếu mảnh bậc 3: ảnh bậc 2 mới là ảnh đúng.
    expect(itemPhoto(robe, nu, new Set([at('t2')]), [at('t2')])).toBe(at('t2'));
  });
  it('vũ khí phái khác hiện ảnh của phái ấy', () => {
    const w = getItem('w_u_minh_2')!, n = `female-u_minh-weapon-t${getVisual(ITEM_VISUALS[w.id])!.tier}`;
    expect(itemPhoto(w, nu, new Set([n]), [n])).toBe(n);
  });
});
