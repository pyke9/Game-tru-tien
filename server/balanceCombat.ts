import { tierForLevel } from '../shared/balance';
import { rollDamage } from '../shared/combat';
import { weaponFor } from '../shared/data/items';
import { monsterStats, type MonsterDef } from '../shared/data/monsters';
import { SECTS } from '../shared/data/sects';
import { basicAttack } from '../shared/data/skills';
import { characterStats } from '../shared/inventory';
import { mulberry32 } from '../shared/rng';

// Two independent fights per sample so even the losing side gets a time to kill.
// Include misses and critical hits, without pets, buffs or skill upgrades.
export function combatSample(level:number, monster:MonsterDef, seed:number, fights=256) {
  const tier = tierForLevel(level);
  const target = {...monsterStats(monster,level),level};
  const rows = SECTS.map(sect=>{
    const rng = mulberry32(seed);
    const player = {...characterStats(sect,level,{
      weapon:weaponFor(sect.id,tier),head:'head_'+tier,body:'body_'+tier,feet:'feet_'+tier,ring:'ring_'+tier,
    }),level};
    const attack = basicAttack(sect.id);
    const damage = attack.effects.find(e=>e.type==='damage');
    if (!damage || !attack.cooldown) throw Error('Invalid basic attack '+attack.id);
    const outgoing = {coef:damage.coef,type:attack.damageType};
    const incoming = {coef:1,type:monster.damageType};
    let kill = 0, survive = 0, total = 0;
    for (let i=0;i<fights;i++) {
      let hp = target.maxHp;
      while (hp>0) {
        const hit = rollDamage(player,target,outgoing,rng).amount;
        hp -= hit;
        total += hit;
        kill++;
      }
      hp = player.maxHp;
      while (hp>0) {
        hp -= rollDamage(target,player,incoming,rng).amount;
        survive++;
      }
    }
    return {sect,kill:kill/fights,survive:survive/fights,dps:total/(kill*attack.cooldown)};
  });
  const mean = rows.reduce((sum,r)=>sum+r.dps,0)/rows.length;
  return rows.map(r=>({...r,deviation:Math.abs(r.dps-mean)/mean}));
}
