import { dropChance, goldRange, LOOT } from '../../../shared/data/loot';
import { getItem } from '../../../shared/data/items';
import { getMonster, SPAWN_ZONES } from '../../../shared/data/monsters';
import { beatenBy, ELEMENTS, monsterElement } from '../../../shared/elements';
import { COUNTERS } from '../../../shared/field';
import { PLACES } from './places';
import { esc } from './window';

/**
 * Sổ quái: chỉ lời kể và mẹo là viết tay. Nơi ở, cấp, hệ, chiêu, cách né và đồ rơi đọc từ dữ liệu máy chủ dùng,
 * nên không lệch khi cân bằng lại. Loài chưa có lời kể thì chưa có trang.
 */
const LORE: Record<string, { lore: string; tip: string }> = {
  loi_xa: {
    lore: 'Sau mỗi trận giông, chúng bò lên phiến đá còn ấm để phơi mình. Vảy giữ lại chút sét trời, đêm xuống ánh lên dọc sống lưng.',
    tip: 'Mổ hụt là đầu nó còn vươn dài phía trước. Đứng bên sườn mà phản công.',
  },
};

export interface BeastPage {
  id: string;
  name: string;
  levels: [number, number];
  element: { name: string; css: string; weakTo: string } | null;
  lore: string;
  tip: string;
  /** Nơi ở, trùng với tên và dấu nhận biết trên bản đồ. */
  home: { name: string; sign: string; count: number };
  habit: string;
  move: { name: string; warn: number; dodge: string } | null;
  gold: [number, number];
  drops: { name: string; often: string; chance: number }[];
}

const often = (chance: number): string => (chance >= 0.9 ? 'gần như luôn có' : chance >= 0.4 ? 'thường gặp' : chance >= 0.1 ? 'thỉnh thoảng' : 'hiếm');

export function beastPage(monsterId: string): BeastPage | null {
  const def = getMonster(monsterId), text = LORE[monsterId], zone = SPAWN_ZONES.find((z) => z.monsterId === monsterId);
  const place = zone && PLACES.find((p) => p.id === zone.id), table = LOOT[monsterId];
  if (!def || !text || !zone || !place || !table) return null;
  const el = monsterElement(monsterId), sp = def.special;
  return {
    id: def.id, name: def.name, levels: [zone.minLevel, zone.maxLevel], ...text,
    element: el && { name: ELEMENTS[el].name, css: ELEMENTS[el].css, weakTo: ELEMENTS[beatenBy(el)].name },
    home: { name: place.name, sign: place.sign, count: zone.count },
    habit: `${def.aggressive ? `Lại gần chừng ${def.aggroRange} m là nó lao tới` : 'Không đánh trước'}, gây sát thương ${def.damageType === 'magic' ? 'pháp thuật' : 'vật lý'}.`,
    move: sp ? { name: sp.name, warn: sp.windup ?? 0, dodge: COUNTERS[sp.name] ?? '' } : null,
    gold: goldRange(table),
    drops: table.drops.filter((d) => !d.quest).map((d) => ({ name: d.item ? getItem(d.item)!.name : `Vũ khí bậc ${d.weaponTier} của phái bạn`, chance: dropChance(d), often: often(dropChance(d)) }))
      .sort((a, b) => b.chance - a.chance),
  };
}

/** Loài có trang sổ ở một nơi trên bản đồ. */
export function beastAt(placeId: string): string | null {
  const id = SPAWN_ZONES.find((z) => z.id === placeId)?.monsterId;
  return id && id in LORE ? id : null;
}

export function beastHtml(p: BeastPage): string {
  const num = (v: number) => v.toLocaleString('vi-VN');
  return `<button class="beast-back" data-beast="">← Danh sách</button>
    <article class="beast"><h3>${esc(p.name)}</h3>
    <div class="beast-tags"><span>Cấp ${p.levels[0]}–${p.levels[1]}</span>${p.element ? `<span style="color:${p.element.css}">Hệ ${p.element.name}</span><span>Sợ hệ ${p.element.weakTo}</span>` : ''}</div>
    <p class="beast-lore">${esc(p.lore)}</p>
    <h4>Ở đâu</h4><p><b>${esc(p.home.name)}</b>, ${p.home.count} con. ${esc(p.home.sign)}</p>
    <h4>Cách đánh</h4><p>${esc(p.habit)}</p>
    ${p.move ? `<p class="beast-dodge"><b>${esc(p.move.name)}</b>, báo trước ${num(p.move.warn)} giây. ${esc(p.move.dodge)}</p>` : ''}
    <p>${esc(p.tip)}</p>
    <h4>Rơi đồ</h4><ul>${p.drops.map((d) => `<li>${esc(d.name)}<small>${d.often}</small></li>`).join('')}<li>Vàng<small>${p.gold[0]}–${p.gold[1]}</small></li></ul></article>`;
}
