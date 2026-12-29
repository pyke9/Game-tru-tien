import { SPAWN_ZONES, getMonster } from '../../../shared/data/monsters';
import type { SectDef } from '../../../shared/data/sects';
import { sectSkills } from '../../../shared/data/skills';
import {
  BEATS, BIRTHS, ELEMENTS, ELEMENT_IDS, HARMONY, ROOTS, ROOT_LEVEL, ROOT_STAT_NAMES, beatenBy, harmonyOf, monsterElement, relation, rootChangeCost, skillElement, type ElementId, type Relation,
} from '../../../shared/elements';
import { esc } from './window';

export interface RootState {
  sect: SectDef;
  level: number;
  gold: number;
  root: ElementId | null;
  dao: string | null;
}

/** Tên hệ kèm màu; luôn có chữ nên không phải nhớ màu. */
export const elementTag = (e: ElementId): string => `<span class="el-tag" style="--el:${ELEMENTS[e].css}">${ELEMENTS[e].name}</span>`;

const points = birthOrder().map((e, i) => {
  const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
  return { e, x: 100 + Math.cos(a) * 68, y: 92 + Math.sin(a) * 68 };
});

/** Xếp theo vòng tương sinh: kề nhau là sinh, cách một là khắc. */
function birthOrder(): ElementId[] {
  const out: ElementId[] = ['moc'];
  while (out.length < 5) out.push(BIRTHS[out[out.length - 1]]);
  return out;
}

function wheel(pick: ElementId): string {
  const at = (e: ElementId) => points.find((p) => p.e === e)!;
  const arrow = (from: ElementId, to: ElementId, cls: string) => {
    const a = at(from);
    const b = at(to);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / d;
    const uy = (b.y - a.y) / d;
    return `<line class="${cls}${from === pick || to === pick ? ' on' : ''}" x1="${a.x + ux * 21}" y1="${a.y + uy * 21}" x2="${b.x - ux * 25}" y2="${b.y - uy * 25}" marker-end="url(#el-${cls})"/>`;
  };
  const head = (cls: string) => `<marker id="el-${cls}" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path class="${cls}-head" d="M0 0L8 4L0 8z"/></marker>`;
  return `<svg class="el-wheel" viewBox="0 0 200 180" role="img" aria-label="Vòng tương sinh và tương khắc"><defs>${head('sinh')}${head('khac')}</defs>
    ${ELEMENT_IDS.map((e) => arrow(e, BIRTHS[e], 'sinh') + arrow(e, BEATS[e], 'khac')).join('')}
    ${points.map((p) => `<g class="node${p.e === pick ? ' on' : ''}" data-root="${p.e}" style="--el:${ELEMENTS[p.e].css}"><circle cx="${p.x}" cy="${p.y}" r="19"/><text x="${p.x}" y="${p.y + 5}">${ELEMENTS[p.e].name}</text></g>`).join('')}</svg>`;
}

function statList(e: ElementId): string {
  return Object.entries(ROOTS[e].stats).map(([k, v]) => `<span class="${v > 0 ? 'tip-good' : 'cult-hurt'}">${v > 0 ? '+' : ''}${v}% ${ROOT_STAT_NAMES[k as keyof typeof ROOT_STAT_NAMES]}</span>`).join(' · ');
}

/** Quái gần cấp mình thuộc một hệ, để thấy ngay lựa chọn này lợi hay hại ở đâu. */
function nearby(e: ElementId, level: number): string {
  const names = SPAWN_ZONES.filter((z) => z.maxLevel >= level - 2 && z.minLevel <= level + 6 && monsterElement(z.monsterId) === e).map((z) => getMonster(z.monsterId)!.name);
  return names.length ? ` (${esc([...new Set(names)].slice(0, 3).join(', '))})` : '';
}

export function rootPanel(st: RootState, pick: ElementId): string {
  const groups = new Map<Relation, string[]>();
  let all = '';
  for (const sk of sectSkills(st.sect.id, st.dao)) {
    const e = skillElement(sk, null);
    if (sk.slot === 0 || !e || (e !== 'all' && !harmonyOf(sk, pick))) continue;
    if (e === 'all') all = sk.name;
    else {
      const r = relation(pick, e);
      groups.set(r, [...(groups.get(r) ?? []), sk.name]);
    }
  }
  const cost = st.root ? rootChangeCost(st.level) : 0;
  const why = st.level < ROOT_LEVEL ? `Cấp ${ROOT_LEVEL} linh căn mới thức tỉnh.`
    : pick === st.root ? 'Đây là linh căn hiện tại của bạn.'
    : st.gold < cost ? `Cần ${cost.toLocaleString('vi-VN')} vàng, bạn có ${st.gold.toLocaleString('vi-VN')}.` : '';
  return `<div class="root-head">${wheel(pick)}<div>
      <h3 style="color:${ELEMENTS[pick].css}">${ELEMENTS[pick].name} linh căn</h3>
      <p>${ROOTS[pick].style}.</p><p>${statList(pick)}</p>
      <p class="tip-meta"><i class="key-sinh"></i>sinh <i class="key-khac"></i>khắc. Bấm vào một hệ để xem.</p></div></div>
    <h4>Khi giao chiến</h4>
    <p>Đánh thường mang hệ ${elementTag(pick)}: mạnh trước ${elementTag(BEATS[pick])}${nearby(BEATS[pick], st.level)}, yếu trước ${elementTag(beatenBy(pick))}${nearby(beatenBy(pick), st.level)}.</p>
    <p>Đòn hệ ${elementTag(beatenBy(pick))} làm bạn đau hơn, đòn hệ ${elementTag(BEATS[pick])} nhẹ hơn.</p>
    <h4>Với công pháp ${esc(st.sect.name)}</h4>
    ${[...groups].map(([r, names]) => `<p><b>${HARMONY[r].name}</b>: ${HARMONY[r].text}<br/><span class="tip-meta">${names.map(esc).join(', ')}</span></p>`).join('')}
    ${all ? `<p class="tip-meta">${esc(all)} mang đủ năm hệ, linh căn không ảnh hưởng.</p>` : ''}
    <div class="cult-actions">${why ? `<p class="cult-why">${why}</p>` : ''}
      <button class="primary" data-awaken="${pick}" ${why ? 'disabled' : ''}>${st.root ? `Tẩy sang ${ELEMENTS[pick].name} (${cost.toLocaleString('vi-VN')} vàng)` : `Thức tỉnh ${ELEMENTS[pick].name} linh căn, miễn phí`}</button></div>`;
}
