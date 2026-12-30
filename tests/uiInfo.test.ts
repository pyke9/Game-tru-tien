import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rollDamage, STATUS_NAMES, type EffectDef, type StatusType } from '../shared/combat';
import { characterStats } from '../shared/inventory';
import { MONSTERS, monsterStats } from '../shared/data/monsters';
import { mulberry32 } from '../shared/rng';
import { getItem, ITEMS } from '../shared/data/items';
import { getSect, SECTS } from '../shared/data/sects';
import { sectSkills } from '../shared/data/skills';
import { QUESTS } from '../shared/data/quests';
import { getHeightfield } from '../shared/terrain';
import { itemImpact, itemSources, type Wearer } from '../shared/itemInsight';
import { TAG_LIMITS, hits, layoutTags, type Rect, type TagRole, type TagSpot } from '../client/src/entities/tagRules';
import { SKILL_GLYPHS, STATUS_GLYPHS, glyph, itemGlyph, type Glyph } from '../client/src/ui/icons';
import { goalsOf } from '../client/src/ui/mapUi';
import { initialUiState } from '../client/src/ui/inventoryUi';
import { questDestination } from '../client/src/ui/questUi';
import { PLACES, placeAt, windOf } from '../client/src/ui/places';
import { comfort } from '../client/src/comfort';

/** Hình ở đúng cỡ trên màn hình, một kênh độ đục. */
async function mask(id: Glyph, px: number): Promise<number[]> {
  const svg = glyph(id)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace('viewBox', 'fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" viewBox')
    .replace(/class="f"/g, 'fill="#fff"').replace(/class="cut"/g, 'stroke="#000"');
  const { data, info } = await sharp(Buffer.from(svg), { density: 300 }).resize(px, px).flatten({ background: '#000' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return Array.from({ length: px * px }, (_, i) => data[i * info.channels] / 255);
}
const overlap = (a: number[], b: number[]) => {
  let [both, any] = [0, 0];
  a.forEach((v, i) => {
    both += Math.min(v, b[i]);
    any += Math.max(v, b[i]);
  });
  return both / any;
};

describe('G1 · Biểu tượng phân biệt bằng hình khối', () => {
  const css = readFileSync('client/src/style.css', 'utf8');
  it('mỗi trạng thái một hình, đủ mọi trạng thái', () => {
    const ids = Object.keys(STATUS_NAMES) as StatusType[];
    expect(new Set(ids.map((s) => STATUS_GLYPHS[s])).size).toBe(ids.length);
  });
  it('đổi hết sang một màu, ở cỡ thật, không hai hình nào trong cùng nhóm trông như nhau', async () => {
    const groups: [string, Glyph[], number][] = [
      ['trạng thái', Object.values(STATUS_GLYPHS), 20],
      ['bản đồ', [...new Set(PLACES.map((p) => p.icon))], 18],
      ...SECTS.flatMap((s) => s.daoPaths.map((d): [string, Glyph[], number] => [d.id, sectSkills(s.id, d.id).map((k) => SKILL_GLYPHS[k.id]), 33])),
    ];
    for (const [name, ids, px] of groups) {
      const all = await Promise.all(ids.map((id) => mask(id, px)));
      for (let i = 0; i < ids.length; i++) {
        expect(all[i].reduce((a, b) => a + b, 0) / all[i].length, `${ids[i]} quá mảnh`).toBeGreaterThan(0.12);
        for (let k = 0; k < i; k++) expect(overlap(all[i], all[k]), `${name}: ${ids[i]} và ${ids[k]}`).toBeLessThan(0.72);
      }
    }
  });
  it('biểu tượng trạng thái có nền đục nên đọc được trên cảnh sáng lẫn tối', () => {
    const lum = (c: number[]) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a: number[], b: number[]) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const last = (sel: string, prop: string) => [...css.matchAll(new RegExp(`^${sel.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`, 'gm'))].map((m) => m[1].match(new RegExp(`(?:^|[ ;])${prop}: ([^;]+)`))?.[1]).filter(Boolean).at(-1)!;
    const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
    for (const kind of ['.status', '.status.debuff']) {
      const [r, g, b, a] = last(kind, 'background').match(/[\d.]+/g)!.map(Number);
      const ink = hex(last(`${kind} .gl`, 'color'));
      for (const world of [255, 0]) expect(ratio(ink, [r, g, b].map((v) => v * a + world * (1 - a))), `${kind} nền ${world}`).toBeGreaterThan(4.5);
    }
  });
});

describe('G2 · Bảng tên khi đông người', () => {
  const box = (x: number, y: number, w: number, h: number): Rect => ({ x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y });
  const spot = (id: number, role: TagRole, x: number, y: number, dist = 10): TagSpot => ({ id, role, dist, full: box(x, y, 150, 36), name: box(x, y, 90, 20) });
  const crowd = Array.from({ length: 20 }, (_, i) => spot(i + 1, 'player', 300 + (i % 7) * 70, 300 + Math.floor(i / 7) * 30, 8 + i));

  it('mục tiêu, kẻ đe dọa và đồng đội luôn có tên; người lạ thì bớt', () => {
    const out = layoutTags([...crowd, spot(90, 'target', 510, 320), spot(91, 'danger', 700, 330), spot(92, 'party', 420, 310)], [], new Map());
    for (const id of [90, 91, 92]) expect(out.get(id), String(id)).not.toBe('off');
    expect(out.get(90)).toBe('full');
    const shown = crowd.filter((s) => out.get(s.id) !== 'off');
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThanOrEqual(TAG_LIMITS.others);
    expect(shown.every((s) => out.get(s.id) === 'name')).toBe(true);
  });
  it('không bảng tên thứ yếu nào phủ lên thanh vận chiêu hay thân mục tiêu, và không đè nhau', () => {
    const clear = [box(510, 60, 260, 50), box(510, 380, 60, 120)];
    const all = [...crowd, ...crowd.map((s) => ({ ...spot(s.id + 100, 'beast', s.full.x0 + 75, 60) }))];
    const out = layoutTags(all, clear, new Map());
    const rects = all.filter((s) => out.get(s.id) !== 'off').map((s) => (out.get(s.id) === 'full' ? s.full : s.name));
    expect(rects.length).toBeGreaterThan(2);
    rects.forEach((r, i) => {
      for (const c of clear) expect(hits(r, c)).toBe(false);
      for (let k = 0; k < i; k++) expect(hits(r, rects[k])).toBe(false);
    });
  });
  it('ít người thì vẫn hiện đủ dòng', () => {
    const out = layoutTags([spot(1, 'player', 100, 100), spot(2, 'player', 600, 100)], [], new Map());
    expect([...out.values()]).toEqual(['full', 'full']);
  });
  it('đám đông nhúc nhích thì không thay phiên nhau hiện tên', () => {
    let was = new Map();
    let flips = 0;
    for (let i = 0; i < 60; i++) {
      const row = Array.from({ length: 14 }, (_, k) => spot(k + 1, 'player', 100 + k * 100, 200, 12 + Math.sin(i * 1.7 + k * 2.3) * 0.5));
      const out = layoutTags(row, [], was);
      if (i > 0) for (const [id, m] of out) if (m !== was.get(id)) flips++;
      was = out;
    }
    expect(flips).toBe(0);
  });
  it('lắc nhẹ quanh mép thì không nhấp nháy', () => {
    let was = new Map();
    let flips = 0;
    for (let i = 0; i < 60; i++) {
      const out = layoutTags([spot(1, 'target', 300, 100), spot(2, 'npc', 419 + Math.sin(i) * 2, 100)], [], was);
      if (i > 2 && out.get(2) !== was.get(2)) flips++;
      was = out;
    }
    expect(flips).toBe(0);
  });
});

describe('G3 · Thông tin trang bị', () => {
  const who = (sect: string, level: number, eq: Wearer['eq'] = {}): Wearer => ({ sect: getSect(sect)!, level, eq, enh: {} });

  it('mọi trang bị đều nói được lấy ở đâu', () => {
    const silent = ITEMS.filter((i) => i.kind === 'equip' && itemSources(i).length === 0).map((i) => i.id);
    expect(silent).toEqual([]);
    expect(itemSources(getItem('ring_lang_vuong')!)[0]).toContain('Hắc Phong Lang Vương');
  });
  it('hai món cho hai lối chơi: nói rõ món nào mạnh tay, món nào trụ lâu', () => {
    const me = who('lang_tieu', 12, { ring: 'ring_3', body: 'body_3' });
    const ring = itemImpact(getItem('ring_lang_vuong')!, 0, me)!;
    expect(ring.damage).toBeGreaterThan(3);
    const stone = itemImpact(getItem('body_thach_tam')!, 0, me)!;
    expect(stone.toughness).toBeGreaterThan(0);
    expect(Math.abs(stone.damage)).toBeLessThan(0.5);
    expect(ring.damage).toBeGreaterThan(stone.damage);
  });
  it('vũ khí cũ kém hơn, cùng món thì không đổi, vũ khí mới tăng sát thương của chiêu mạnh nhất', () => {
    const me = who('u_minh', 20, { weapon: 'w_u_minh_3' });
    expect(itemImpact(getItem('w_u_minh_1')!, 0, me)!.fits).toBe('worse');
    expect(itemImpact(getItem('w_u_minh_3')!, 0, me)!.fits).toBe('same');
    const up = itemImpact(getItem('w_u_minh_4')!, 0, me)!;
    expect(up.skill!.after).toBeGreaterThan(up.skill!.before);
  });
});

describe('G3 · Chọn theo bảng rồi đánh thử', () => {
  /** Đánh thử bằng đúng hàm gieo sát thương của server, không dùng phép tính kỳ vọng của bảng thông tin. */
  function trial(sect: string, level: number, slot: string, id: string, plus: number) {
    const me = characterStats(getSect(sect)!, level, { [slot]: id }, { [slot]: plus });
    const foe = monsterStats(MONSTERS.find((m) => !m.boss)!, level);
    const rng = mulberry32(77);
    const hit = (sk: { damageType: 'physical' | 'magic' }, coef: number, periodic = false) =>
      rollDamage({ ...me, level }, foe, { coef, type: sk.damageType, periodic } as never, rng).amount;
    const cast = (sk: { damageType: 'physical' | 'magic' }, list: readonly EffectDef[]): number => list.reduce((n, e) => {
      if (e.type === 'damage') for (let i = 0; i < (e.hits ?? 1); i++) n += hit(sk, e.coef);
      if (e.type === 'dot') for (let i = 0; i < Math.max(1, Math.floor(e.duration / (e.interval ?? 1))); i++) n += hit(sk, e.coef, true);
      if (e.type === 'deploy') for (let i = 0; i < Math.max(1, Math.floor(e.duration / e.tickSec)); i++) n += cast(sk, [e.effect]);
      return n;
    }, 0);
    const skills = sectSkills(sect, null).filter((s) => s.unlockLevel <= level);
    let dealt = 0;
    for (let i = 0; i < 1000; i++) for (const s of skills) dealt += cast(s as never, s.effects);
    let taken = 0;
    for (let i = 0; i < 5000; i++) taken += rollDamage({ ...foe, level, critChance: 0, critDamage: 0 } as never, me, { coef: 1, type: i % 2 ? 'physical' : 'magic' } as never, rng).amount;
    return { dealt, lasts: me.maxHp / taken };
  }

  it('cặp nhẫn đã chọn thử trên màn hình: đánh thử ra đúng món đã chọn cho từng lối', () => {
    const me: Wearer = { sect: getSect('lang_tieu')!, level: 65, eq: { ring: 'ring_5' }, enh: {} };
    const [blade, fang] = [itemImpact(getItem('ring_7')!, 8, me)!, itemImpact(getItem('ring_lang_vuong')!, 0, me)!];
    expect(blade.damage).toBeGreaterThan(fang.damage);
    expect(fang.toughness).toBeGreaterThan(blade.toughness);
    const [a, b] = [trial('lang_tieu', 65, 'ring', 'ring_7', 8), trial('lang_tieu', 65, 'ring', 'ring_lang_vuong', 0)];
    expect(a.dealt).toBeGreaterThan(b.dealt);
    expect(b.lasts).toBeGreaterThan(a.lasts);
  });
  it('món mà bảng chỉ cho lối tấn công thật sự đánh đau hơn, món cho lối thủ thật sự trụ lâu hơn', () => {
    const wrong: string[] = [];
    let judged = 0;
    let split = 0;
    for (const [sect, level] of [['lang_tieu', 12], ['lang_tieu', 65], ['bich_thuy', 35], ['huyen_nham', 50], ['u_minh', 20]] as const) {
      for (const slot of ['ring', 'body', 'weapon'] as const) {
        const all = ITEMS.filter((i) => i.slot === slot && (i.level ?? 1) <= level && (!i.sectId || i.sectId === sect));
        const pool = [...all.slice(-3), ...all.filter((i) => i.id === 'ring_lang_vuong')].filter((v, i, l) => l.indexOf(v) === i);
        for (const a of pool) for (const b of pool) {
          if (a.id >= b.id) continue;
          for (const plus of [0, 8]) {
            const said = itemImpact(b, 0, { sect: getSect(sect)!, level, eq: { [slot]: a.id }, enh: { [slot]: plus } })!;
            const [x, y] = [trial(sect, level, slot, a.id, plus), trial(sect, level, slot, b.id, 0)];
            if (said.fits === 'attack' || said.fits === 'defense') split++;
            // Lệch dưới 3% nằm trong sai số gieo ngẫu nhiên nên không chấm.
            for (const [pct, real] of [[said.damage, y.dealt / x.dealt], [said.toughness, y.lasts / x.lasts]]) {
              if (Math.abs(pct) < 3) continue;
              judged++;
              if (Math.sign(pct) !== Math.sign(real - 1)) wrong.push(`${sect} ${level}: ${a.name}+${plus} → ${b.name}: bảng ${pct}%, đánh thử ${((real - 1) * 100).toFixed(1)}%`);
            }
          }
        }
      }
    }
    console.log('đã chấm', judged, 'trong đó món đánh đổi', split);
    expect(judged).toBeGreaterThan(40);
    expect(split).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  }, 30000);
});

describe('F1, F7 · Đích phải nhìn thấy được', () => {
  it('cửa động luôn đứng đó, kể cả khi ngoại truyện tạm dừng', () => {
    const src = readFileSync('client/src/entities/journeyScene.ts', 'utf8');
    expect(src).not.toMatch(/portal\.visible/);
    expect(src).toContain('scene.add(this.root,this.portal)');
  });
});

describe('G4 · Bản đồ và nhiệm vụ', () => {
  it('mỗi nơi một tên, ở trên cạn, dòng tọa độ gọi đúng tên nơi đang đứng', () => {
    expect(new Set(PLACES.map((p) => p.name)).size).toBe(PLACES.length);
    const hf = getHeightfield();
    for (const p of PLACES) {
      expect(hf.heightAt(p.x, p.z), p.name).toBeGreaterThan(1.5);
      expect(placeAt(p.x, p.z)?.name).toBe(p.name);
    }
  });
  it('mọi đích nhiệm vụ nằm ở một nơi có tên', () => {
    for (const q of QUESTS) {
      const st = initialUiState(getSect('lang_tieu')!, q.level, 0);
      st.quests.active[q.id] = q.objectives.map(() => 0);
      const d = questDestination(st, q, { x: 0, z: 0 });
      expect(d, q.id).not.toBeNull();
      expect(placeAt(d!.x, d!.z), q.id).not.toBeNull();
    }
  });
  it('hướng trong mô tả khớp với bản đồ', () => {
    let checked = 0;
    for (const q of QUESTS) {
      const said = q.hint.match(/phía (tây nam|tây bắc|đông nam|đông bắc|tây|đông|nam|bắc)/)?.[1];
      if (!said) continue;
      const st = initialUiState(getSect('lang_tieu')!, q.level, 0);
      st.quests.active[q.id] = q.objectives.map(() => 0);
      const wind = windOf({ x: 0, z: 0 }, questDestination(st, q, { x: 0, z: 0 })!);
      expect(wind.split(' ').some((w) => said.split(' ').includes(w)), `${q.id}: nói ${said}, thật ra ${wind}`).toBe(true);
      checked++;
    }
    for (const p of PLACES) {
      const said = p.sign.match(/phía (tây nam|tây bắc|tây|đông|nam|bắc)/)?.[1];
      if (said) expect(windOf({ x: 0, z: 0 }, p).split(' ').some((w) => said.split(' ').includes(w)), p.name).toBe(true);
    }
    expect(checked).toBeGreaterThan(3);
  });
  it('tắt dẫn đường hay tạm dừng ngoại truyện thì mục tiêu vẫn còn', () => {
    const st = initialUiState(getSect('lang_tieu')!, 5, 0);
    const q = QUESTS.find((x) => x.objectives[0].type === 'kill')!;
    st.quests.active[q.id] = [0];
    st.me = { journey: { stage: 'seal', paused: true } } as never;
    const on = goalsOf(st, { x: 0, z: 0 });
    comfort.guide = false;
    expect(goalsOf(st, { x: 0, z: 0 })).toEqual(on);
    comfort.guide = true;
    expect(on.map((g) => g.id)).toEqual(['journey', q.id]);
  });
});

it('hình vật phẩm dùng trong bảng 12 biểu tượng đều có thật', () => {
  for (const id of ['pot_hp_1', 'pot_mp_1', 'mat_luyen_thach', 'body_1']) expect(itemGlyph(getItem(id)!)).not.toBeNull();
});
