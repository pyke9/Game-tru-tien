import { pathToFileURL } from 'node:url';
import { COMBAT_TARGETS, ENHANCEMENT_TABLES, EXP_TIME_TARGETS, FARM_MONSTER, levelEstimate, realmSeconds, zoneBudget, validateBalanceData } from '../shared/balance';
import { SPAWN_ZONES } from '../shared/data/monsters';
import { MAX_LEVEL, REALMS } from '../shared/progression';
import { getItem } from '../shared/data/items';
import { validateBreakthroughs } from '../shared/breakthrough';
import { validatePath } from '../shared/path';
import { combatSample } from './balanceCombat';
import { elementReport } from './balanceElements';
import { fateReport } from './balanceFate';
import { pathReport } from './balancePath';
import { tribulationReport } from './balanceTribulation';

export function balanceReport(): string {
  const errors = [...validateBalanceData(), ...validateBreakthroughs((id) => !!getItem(id)), ...validatePath()];
  if (errors.length) throw Error(errors.join('\n'));
  const lines = ['Cày đơn · '+FARM_MONSTER.name+' đồng cấp · không tính nhiệm vụ',
    'Cảnh giới\tQuái/phút\tPhút dự kiến\tMục tiêu (phút)'];
  for (const t of EXP_TIME_TARGETS) {
    const name = REALMS.find(r=>r.id===t.realmId)!.name;
    lines.push([name,t.killsPerMinute,(realmSeconds(t.realmId)/60).toFixed(1),t.minSec/60+'–'+t.maxSec/60].join('\t'));
  }
  lines.push('\nCấp\tEXP cần\tEXP/quái\tSố quái\tGiây');
  for (let i=1;i<=MAX_LEVEL;i++) {
    const r = levelEstimate(i);
    lines.push([i,r.exp,r.perKill,r.kills.toFixed(2),r.seconds.toFixed(1)].join('\t'));
  }
  lines.push('\nVùng\tEXP từ nhiệm vụ\tEXP cần\tTỉ lệ\tVàng tối thiểu');
  for (const z of SPAWN_ZONES) {
    const {exp,required,gold} = zoneBudget(z);
    lines.push([z.id,exp,required,(exp*100/required).toFixed(1)+'%',gold].join('\t'));
  }
  lines.push('\nĐánh thường · đủ trang bị cùng bậc +0', 'Cấp\tPhái\tĐòn hạ quái\tĐòn chịu được\tDPS\tĐộ lệch');
  for (const {level} of COMBAT_TARGETS) for (const r of combatSample(level,FARM_MONSTER,level)) {
    lines.push([level,r.sect.name,r.kill.toFixed(1),r.survive.toFixed(1),r.dps.toFixed(1),(r.deviation*100).toFixed(1)+'%'].join('\t'));
  }
  lines.push('\nCường hóa vũ khí · không dùng bùa · kỳ vọng cộng dồn từ +0',
    'Bậc\tMốc\tTỉ lệ\tVàng/lần\tĐá/lần\tSố lần\tTổng vàng\tTổng đá');
  ENHANCEMENT_TABLES.forEach((rows,i)=>{
    for (const r of rows) lines.push([i+1,'+'+r.level,Math.round(r.cost.rate*100)+'%',r.cost.gold,r.cost.stones,
      r.attempts.toFixed(2),r.gold.toFixed(1),r.stones.toFixed(2)].join('\t'));
  });
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log([balanceReport(), tribulationReport(), elementReport(), fateReport(), pathReport()].join('\n\n'));
