import { expect, it } from 'vitest';
import { SECTS } from '../shared/data/sects';
import { weaponFor } from '../shared/data/items';
import { sectSkills } from '../shared/data/skills';
import { addItem } from '../shared/inventory';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';

it.each(SECTS.map(s => s.id))('level 12 %s can finish the wolf trial solo', async sect => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const world = env.server.world;
    const p = world.sessions.get((await env.join('ThiLuyen', sect)).w.selfId)!;
    p.level = 12;
    p.record.eq = { weapon: weaponFor(sect, 2), head:'head_2', body:'body_2', feet:'feet_2', ring:'ring_2' };
    p.refreshStats(true);
    p.state = spawnState(getHeightfield(), -234, -133);
    addItem(p.record.bag, 'pot_hp_2', 6);
    addItem(p.record.bag, 'pot_mp_2', 6);
    const boss = world.monsters.spawnAt('hac_phong_vuong',12,-234,-135)!;
    let seed = 42;
    world.combat['rng'] = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296);
    const skills = sectSkills(sect).filter(s => s.slot && s.unlockLevel <= 12);
    for (let frame = 0; frame < 30*120 && boss.alive && p.alive; frame++) {
      const pup = [...world.monsters.monsters.values()].find(m => m.alive && m.packOwner === boss.id);
      const target = pup && boss.phase < 3 && Math.hypot(pup.x-p.state.x,pup.z-p.state.z) < 4 ? pup : boss;
      const dx = target.x - p.state.x, dz = target.z - p.state.z;
      if (Math.hypot(dx,dz) > 2.3 && !p.cast) {
        world['handleMessage'](p, { t:'input', seq: frame, mx:0, mz:1, camYaw:Math.atan2(-dx,-dz) });
      }
      if (frame % 6 === 0) {
        if (p.hp < p.maxHp * 0.65) world.items.use(p, 0);
        if (p.mp < p.maxMp * 0.3) world.items.use(p, 1);
        world.combat.setAuto(p,target.id);
        for (const sk of skills) {
          if (!world.combat.useSkill(p,sk.id,sk.target === 'ally' ? p.id : target.id)) break;
        }
      }
      world.step();
    }
    expect(boss.hp, 'HP left after solo attempt').toBeLessThanOrEqual(0);
    expect(p.alive).toBe(true);
  } finally { await env.close(); }
});
