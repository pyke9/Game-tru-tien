import { dropChance, goldRange, LOOT, type LootTable } from '../../../shared/data/loot';
import { getItem } from '../../../shared/data/items';
import { AUTO_AGGRO_LEVEL, attacksOnSight, getMonster, type MonsterDef, type SpawnZone } from '../../../shared/data/monsters';
import { beatenBy, ELEMENTS, monsterElement } from '../../../shared/elements';
import { COUNTERS } from '../../../shared/field';
import { isHealZone, telegraphWindup } from '../../../shared/telegraph';
import { SKETCHES } from '../../../shared/data/npcStory';
import { SKETCH_IDS, sketchUrl, type SketchSave } from '../../../shared/sketch';
import { assetUrl } from '../assetCatalog';
import { PLACES, ZONES, type Place } from './places';
import { esc } from './window';

/**
 * Sổ quái: chỉ lời kể và mẹo là viết tay. Nơi ở, cấp, hệ, chiêu, cách né và đồ rơi đọc từ dữ liệu máy chủ dùng,
 * nên không lệch khi cân bằng lại. Loài chưa có lời kể thì chưa có trang.
 */
export const LORE: Readonly<Record<string, { lore: string; tip: string }>> = {
  da_tru: {
    lore: 'Người trong thôn tránh rừng trúc lúc măng mọc, vì đó là mùa heo rừng ủi đất từ sáng tới tối. Chúng chẳng để ý ai, cho tới khi có người đánh trước.',
    tip: 'Nó húc vào đá hay thân cây là choáng tại chỗ. Trói chân lúc nó cào đất thì cú húc hỏng luôn.',
  },
  nham_lang: {
    lore: 'Sói ở Nham Ải lăn mình trong bùn đá mỗi mùa mưa. Lớp bùn khô dần thành giáp, con càng già lưng càng nặng, bước càng chậm.',
    tip: 'Giáp dày nên mỗi đòn ăn máu ít hơn sói thường. Trói chân lúc nó cào đất thì cú húc hỏng, đừng đứng thẳng hàng với đồng đội.',
  },
  loi_xa: {
    lore: 'Sau mỗi trận giông, chúng bò lên phiến đá còn ấm để phơi mình. Vảy giữ lại chút sét trời, đêm xuống ánh lên dọc sống lưng.',
    tip: 'Mổ hụt là đầu nó còn vươn dài phía trước. Đứng bên sườn mà phản công.',
  },
};
/** Lời kể của loài mới; trang chỉ hiện khi bãi của nó đang mở. */
export const NEW_LORE: Readonly<Record<string, { lore: string; tip: string }>> = {
  cu_chuong_hung: {
    lore: 'Con gấu già đứng bằng hai chân, đeo sọ những kẻ từng thách nó. Dân đốn củi thấy vết vuốt trên đá là quay về ngay.',
    tip: 'Đá che được cú tát. Nó đi nặng nề nên cứ đánh rồi lùi, đừng đứng yên trước mặt.',
  },
  long_nhan_ngac: {
    lore: 'Hai đốm trên trán nó trông như mắt rồng, nên người chài gọi là Long Nhãn. Nó nằm sát mép nước cả ngày và chỉ cựa mình khi bị quấy.',
    tip: 'Nó không lội ra chỗ sâu, lao tới mép nước là ghìm lại. Đứng bên sườn mà đánh, tránh xa hàm.',
  },
  tuyet_ung: {
    lore: 'Tuyết Ưng làm tổ trên vách đèo và săn theo bóng. Người đi đường nhìn đất trước rồi mới nhìn trời.',
    tip: 'Đáp hụt là nó còn sát mặt đất một lúc. Người đánh gần nên chờ đúng lúc đó.',
  },
  tuyet_ho: {
    lore: 'Đuôi nó to gần bằng thân, cuộn lại là đủ ấm qua đêm. Lúc rảnh nó ngửi tuyết hoặc nằm rạp, lúc đánh thì chẳng đứng yên bao giờ.',
    tip: 'Bị áp sát là nó nhảy sang bên. Để dành chiêu mạnh tới lúc nó vừa đáp xuống.',
  },
  bang_long: {
    lore: 'Cánh nó kết từ băng ngàn năm nên không bay được nữa. Cỏ quanh chỗ nó nằm sáng nào cũng phủ sương.',
    tip: 'Nửa máu sau nó thở rộng hơn. Giữ chỗ bên sườn để luôn có đường ra khỏi vòng băng.',
  },
  bach_ho: {
    lore: 'Sừng ngọc trên vai nó dài thêm một đốt mỗi mười năm. Lũ thú trong vùng nghe tiếng gầm là bỏ đi hết.',
    tip: 'Nó khóa hướng rồi mới vồ, nên né muộn vẫn kịp. Trói chân thì cú vồ hỏng.',
  },
  kinh_yeu: {
    lore: 'Yêu nữ tu trong gương cổ, soi ai thì mượn dáng người ấy. Nửa trận sau nó tách thêm một cái bóng giống hệt.',
    tip: 'Con thật có vầng gương sáng dưới chân. Bóng giả ít máu, đánh yếu và không rơi đồ.',
  },
};

export interface BeastPage {
  id: string;
  name: string;
  levels: [number, number];
  element: { name: string; css: string; weakTo: string } | null;
  lore: string;
  tip: string;
  /** Các bãi, trùng với tên và dấu nhận biết trên bản đồ; bãi đang xem đứng đầu. */
  homes: { id: string; name: string; sign: string; count: number; levels: [number, number] }[];
  habit: string;
  move: { name: string; warn: number; dodge: string } | null;
  gold: [number, number];
  drops: { name: string; often: string; chance: number }[];
}

const often = (chance: number): string => (chance >= 0.9 ? 'gần như luôn có' : chance >= 0.4 ? 'thường gặp' : chance >= 0.1 ? 'thỉnh thoảng' : 'hiếm');

/** Dữ liệu dựng trang. Tách ra để kiểm thử được cảnh thiếu dữ liệu và loài có nhiều bãi. */
export interface BeastSource {
  lore: Readonly<Record<string, { lore: string; tip: string }>>;
  zones: readonly SpawnZone[];
  places: readonly Pick<Place, 'id' | 'name' | 'sign'>[];
  loot: Readonly<Record<string, LootTable>>;
  monster: (id: string) => MonsterDef | undefined;
  item: (id: string) => { name: string } | undefined;
}
export const LIVE: BeastSource = { lore: { ...LORE, ...NEW_LORE }, zones: ZONES, places: PLACES, loot: LOOT, monster: getMonster, item: getItem };

/** Trang của loài sống ở một nơi trên bản đồ; nơi đang xem đứng đầu danh sách bãi. Thiếu dữ liệu bắt buộc thì trả null. */
export function beastPage(placeId: string, src: BeastSource = LIVE): BeastPage | null {
  const id = src.zones.find((z) => z.id === placeId)?.monsterId;
  const def = id && src.monster(id), text = id && src.lore[id], table = id && src.loot[id];
  if (!def || !text || !table) return null;
  const homes = src.zones.filter((z) => z.monsterId === id).flatMap((z) => {
    const p = src.places.find((x) => x.id === z.id);
    return p ? [{ id: z.id, name: p.name, sign: p.sign, count: z.count, levels: [z.minLevel, z.maxLevel] as [number, number] }] : [];
  }).sort((a, b) => Number(b.id === placeId) - Number(a.id === placeId));
  if (homes[0]?.id !== placeId) return null;
  const drops: BeastPage['drops'] = [];
  for (const d of table.drops) {
    if (d.quest) continue;
    const name = d.item ? src.item(d.item)?.name : `Vũ khí bậc ${d.weaponTier} của phái bạn`;
    if (!name) return null;
    drops.push({ name, chance: dropChance(d), often: often(dropChance(d)) });
  }
  const el = monsterElement(def.id), sp = def.special;
  const levels: [number, number] = [Math.min(...homes.map(h => h.levels[0])), Math.max(...homes.map(h => h.levels[1]))];
  const habit = !attacksOnSight(def, levels[1]) ? 'Không đánh trước'
    : levels[0] < AUTO_AGGRO_LEVEL ? `Từ cấp ${AUTO_AGGRO_LEVEL} mới chủ động tấn công trong khoảng ${def.aggroRange} m`
    : `Lại gần chừng ${def.aggroRange} m là nó lao tới`;
  return {
    id: def.id, name: def.name, ...text, homes,
    levels,
    element: el && { name: ELEMENTS[el].name, css: ELEMENTS[el].css, weakTo: ELEMENTS[beatenBy(el)].name },
    habit: `${habit}, gây sát thương ${def.damageType === 'magic' ? 'pháp thuật' : 'vật lý'}.`,
    move: sp && !isHealZone(def.id) ? { name: sp.name, warn: telegraphWindup(def), dodge: COUNTERS[sp.name] ?? '' } : null,
    gold: goldRange(table),
    drops: drops.sort((a, b) => b.chance - a.chance),
  };
}

const pages = new Map<string, BeastPage | null>();
/** Như `beastPage`, nhớ kết quả: bản đồ vẽ lại mười lần mỗi giây. */
export function beastAt(placeId: string): BeastPage | null {
  let page = pages.get(placeId);
  if (page === undefined) pages.set(placeId, (page = beastPage(placeId)));
  return page;
}

/** Nút mở sổ trong danh sách "Gần đây"; nơi không có trang thì không có nút. */
export function beastButton(placeId: string, page = beastAt(placeId)): string {
  return page ? `<button data-beast="${esc(placeId)}">Sổ quái: ${esc(page.name)}</button>` : '';
}

/** Tranh của Tố Lam và dòng nàng ghi bên lề. */
export const sketchHtml = (id: string): string =>
  `<figure class="beast-sketch"><img src="${assetUrl(sketchUrl(id))}" alt="Bản phác họa của Tố Lam" width="640" height="420"><figcaption>${esc(SKETCHES[id].note)}</figcaption></figure>`;

/** Phần tranh trên trang sổ: chưa có thì chỉ cách lấy, mọi thông tin khác vẫn đọc được. */
function sketchPart(id: string, name: string, s: SketchSave | null | undefined): string {
  if (!s || !SKETCH_IDS.includes(id)) return '';
  if (s.drawn.includes(id)) return sketchHtml(id);
  return `<p class="tip-meta">${s.met.includes(id) ? 'Chưa có phác họa. Về kể cho Tố Lam ở quảng trường.' : `Chưa có phác họa. Tới gần ${esc(name)} một lần rồi về kể cho Tố Lam.`}</p>`;
}

const span = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}–${b}`);
export function beastHtml(p: BeastPage, sketch?: SketchSave | null): string {
  const num = (v: number) => v.toLocaleString('vi-VN');
  return `<button class="beast-back" data-beast="">← Danh sách</button>
    <article class="beast"><h3>${esc(p.name)}</h3>
    <div class="beast-tags"><span>Cấp ${span(p.levels)}</span>${p.element ? `<span style="color:${p.element.css}">Hệ ${p.element.name}</span><span>Sợ hệ ${p.element.weakTo}</span>` : ''}</div>
    <p class="beast-lore">${esc(p.lore)}</p>
    <h4>Ở đâu</h4>${p.homes.map((h) => `<p><b>${esc(h.name)}</b>, ${p.homes.length > 1 ? `cấp ${span(h.levels)}, ` : ''}${h.count} con. ${esc(h.sign)}</p>`).join('')}
    <h4>Cách đánh</h4><p>${esc(p.habit)}</p>
    ${p.move ? `<p class="beast-dodge"><b>${esc(p.move.name)}</b>, báo trước ${num(p.move.warn)} giây. ${esc(p.move.dodge)}</p>` : ''}
    <p>${esc(p.tip)}</p>
    ${sketchPart(p.id, p.name, sketch)}<h4>Rơi đồ</h4><ul>${p.drops.map((d) => `<li>${esc(d.name)}<small>${d.often}</small></li>`).join('')}<li>Vàng<small>${p.gold[0]}–${p.gold[1]}</small></li></ul></article>`;
}
