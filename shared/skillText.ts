import type { EffectDef } from './combat';
import { getSect } from './data/sects';
import type { SkillDef } from './data/skills';
import { scaledSkill } from './skillScaling';

const fmt = (n: number) => Number(n.toFixed(4));
function describe(e: EffectDef, name: string): string {
  switch (e.type) {
    case 'mana': return 'Hồi ' + e.pct + '% linh lực tối đa.';
    case 'sacrifice': return 'Tiêu ' + e.pct + '% HP tối đa.';
    case 'guard': return 'Chịu thay ' + e.pct + '% sát thương trong ' + e.duration + ' giây.';
    case 'mark': return 'Đòn tiếp theo tăng ' + e.pct + '% sát thương trong ' + e.duration + ' giây.';
    case 'revive': return 'Hồi sinh đồng đội ngã xuống trong ' + e.windowSec + ' giây qua với ' + e.pct + '% HP.';
    case 'silence': return 'Câm lặng ' + e.duration + ' giây.';
    case 'confuse': return 'Hỗn loạn ' + e.duration + ' giây.';
    case 'bind': return 'Khóa kỹ năng di chuyển ' + e.duration + ' giây.';
    case 'resource_gen': return `Tạo ${e.amount} ${name}.`;
    case 'resource_cost': return `Tiêu ${e.amount} ${name}.` + (e.thenBonus ? ' ' + describe(e.thenBonus, name) : '');
    case 'damage': return `Gây ${e.hits && e.hits > 1 ? e.hits + ' đòn × ' : ''}${fmt(e.coef * 100)}% công.`;
    case 'heal': return `Hồi ${fmt(e.coef * 100)}% công phép.`;
    case 'dot': case 'hot': return `${e.type === 'dot' ? 'Gây sát thương' : 'Hồi máu'} ${fmt(e.coef * 100)}% công mỗi ${e.interval ?? 1} giây trong ${e.duration} giây.`;
    case 'shield': return `Khiên ${fmt(e.pctMaxHp)}% HP trong ${e.duration} giây.`;
    case 'summon': return `Triệu hồi ${e.count ?? 1} linh thể trong ${e.durationSec} giây, tối đa ${e.maxAlive} cùng lúc.`;
    case 'deploy': return `Đặt vùng bán kính ${e.radius} m trong ${e.duration} giây, mỗi ${e.tickSec} giây một lần. ${describe(e.effect, name)}`;
    case 'stun': case 'root': return `${e.type === 'stun' ? 'Choáng' : 'Trói'} ${e.duration} giây.`;
    case 'buff': return `${e.stat === 'damageTaken' ? 'Sát thương nhận' : e.stat === 'damageDealt' ? 'Sát thương gây ra' : 'Tốc chạy'} ${e.pct > 0 ? '+' : ''}${e.pct}% trong ${e.duration} giây.`;
    case 'slow': return `Làm chậm ${e.pct}% trong ${e.duration} giây.`;
    case 'stealth': return `Tàng hình ${e.duration} giây.`;
    case 'lifesteal': return `Hút máu ${e.pct}%.`;
    case 'taunt': return 'Khiêu khích quái.';
    case 'cleanse': return 'Giải hiệu ứng bất lợi.';
    case 'dash': return e.mode === 'behind_target' ? 'Lướt ra sau mục tiêu.' :
      e.mode === 'to_target' ? 'Lướt tới trước mục tiêu.' : 'Lướt ' + (e.distance ?? 0) + ' m.';
  }
}

export function skillText(base: SkillDef, skillLevel = 1): string {
  const sk = scaledSkill(base, skillLevel);
  const name = getSect(sk.sectId)!.resource.name;
  return [sk.ultimate ? 'Tuyệt kỹ.' : '', ...sk.effects.map(e => describe(e, name)),
    sk.backstabCrit ? 'Bạo kích sau lưng hoặc khi ẩn thân +' + sk.backstabCrit + '%.' : '',
    'Hồi chiêu ' + sk.cooldown + ' giây.'].filter(Boolean).join(' ');
}
