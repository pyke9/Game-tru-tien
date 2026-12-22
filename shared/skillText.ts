import type { EffectDef } from './combat';
import { getSect } from './data/sects';
import type { SkillDef } from './data/skills';

function describe(e: EffectDef, name: string): string {
  switch (e.type) {
    case 'resource_gen': return `Tạo ${e.amount} ${name}.`;
    case 'resource_cost': return `Tiêu ${e.amount} ${name}.` + (e.thenBonus ? ' ' + describe(e.thenBonus, name) : '');
    case 'damage': return `Gây thêm ${Math.round(e.coef * 100)}% công.`;
    case 'heal': return `Hồi thêm ${Math.round(e.coef * 100)}% công phép.`;
    case 'shield': return `Tạo khiên bằng ${e.pctMaxHp}% HP trong ${e.duration} giây.`;
    case 'summon': return `Tồn tại ${e.durationSec} giây, tối đa ${e.maxAlive} cùng lúc.`;
    case 'deploy': return `Đặt vùng bán kính ${e.radius} m trong ${e.duration} giây, mỗi ${e.tickSec} giây một lần. ${describe(e.effect, name)}`;
    default: return '';
  }
}

export function skillText(sk: SkillDef): string {
  const name = getSect(sk.sectId)!.resource.name;
  const extra = sk.effects.filter(e => ['resource_gen','resource_cost','deploy','summon'].includes(e.type));
  return [sk.description, ...extra.map(e => describe(e, name))].filter(Boolean).join(' ');
}
