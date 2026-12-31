import { expect, it, vi } from 'vitest';
import { startTestServer } from './helpers';
import { spawnState } from '../shared/movement';
import { getHeightfield } from '../shared/terrain';
import { getNpc } from '../shared/data/npcs';
import { QUESTS, questAvailability } from '../shared/data/quests';
import { collidersFor } from '../shared/structures';
import { WOLF_ROCKS } from '../shared/world/rockLayout';

const at = (x: number,z: number) => spawnState(getHeightfield(),x,z);

async function setup() {
  const env = await startTestServer({ spawnMonsters:false });
  const world = env.server.world;
  world.combat['rng'] = () => 0.25;
  const { c,w } = await env.join('KiemSi');
  const p = world.sessions.get(w.selfId)!;
  p.state = at(-234,-133);
  const spawn = (id: string, x = -234, z = -135) => {
    const m = world.monsters.spawnAt(id,12,x,z)!;
    m.addThreat(p.id,1);
    m.state = 'chase';
    return m;
  };
  return { env,world,p,c,spawn };
}

it('private sword marks, starter skill and independent detonation at level 10', async () => {
  const {env,world,p,spawn} = await setup();
  try {
    const other = world.sessions.get((await env.join('KiemKhach')).w.selfId)!;
    other.state = at(-234,-133);
    const m = spawn('hac_phong_vuong');
    expect(world.combat.useSkill(p,'lt_luu_van',m.id)).toBeNull();
    expect(m.marks.size).toBe(0);
    world.tick += 150;
    for (const actor of [p, other]) {
      actor.level = 10;
      actor.refreshStats(true);
      expect(world.combat.useSkill(actor,'lt_phi_kiem',m.id)).toBeNull();
    }
    world.tick += 40;
    expect(world.combat.useSkill(p,'lt_luu_van',m.id)).toBeNull();
    expect(m.encounter(p,world.tick)?.combo).toBe(2);
    expect(m.encounter(other,world.tick)?.combo).toBe(1);
    world.tick += 40;
    const strike = vi.spyOn(world.combat,'strike');
    expect(world.combat.useSkill(p,'lt_kiem_khi',null)).toBeNull();
    expect(strike.mock.calls.map(args => args[2])).toEqual([1.3,1.5]);
    expect(m.marks.has(p.id)).toBe(false);
    expect(m.marks.has(other.id)).toBe(true);
    expect(m.encounter(other,world.tick+181)?.combo).toBe(0);
  } finally { await env.close(); }
});

it('interrupts the heal, allows recovery, and resets stagger on leash',async () => {
  const {env,world,p,spawn} = await setup();
  try {
    const m = spawn('moc_linh');
    m.hp = Math.floor(m.maxHp/2);
    world.step();
    expect(m.pendingSpecial?.skill.coef).toBe(0);
    const hit = () => world.combat.strike(p,m,0.1,'physical');
    hit(); hit();
    expect(m.pendingSpecial).toBeNull();
    expect(m.statuses.some(s=>s.type==='stun')).toBe(true);
    for(let i=0;i<5;i++) hit();
    expect(m.guard).toBe(0);
    world.tick += 400;
    world.step();
    const before = m.hp;
    world.tick = m.pendingSpecial!.atTick-1;
    world.step();
    expect(m.hp).toBeGreaterThan(before);
    hit();
    expect(m.guard).toBe(25);
    p.state = at(0,0);
    world.step();
    expect(m.guard).toBe(0);
    expect(m.state).toBe('return');
  } finally { await env.close(); }
});

it('stone armor reduces frontal damage while the back stays vulnerable',async () => {
  const {env,world,p,spawn} = await setup();
  try {
    const m = spawn('thach_khoi');
    m.face(p.state);
    const front = world.combat.strike(p,m,2,'physical');
    p.state = at(-234,-137);
    expect(world.combat.strike(p,m,2,'physical')).toBeGreaterThan(front);
  } finally { await env.close(); }
});

it('pack splits, reserves two attacks and drops threat outside leash',async () => {
  const {env,world,p,spawn} = await setup();
  try {
    p.level = 12;
    p.refreshStats(true);
    const wolves = Array.from({length:5},()=>spawn('thanh_lang',-234,-143));
    world.step();
    expect((wolves[0].x+234)*(wolves[1].x+234)).toBeLessThan(0);
    let peak = 0;
    for(let i=0;i<80;i++) {
      world.step();
      peak = Math.max(peak,wolves.filter(w=>w.charge||w.pendingSpecial).length);
    }
    expect(peak).toBe(2);
    expect(p.alive).toBe(true);
    p.state = at(0,0);
    world.step();
    expect(wolves.every(w=>w.state==='return' && !w.threat.size)).toBe(true);
  } finally { await env.close(); }
});

it.each(['hide','interrupt','exposed','return','death'])('wolf multi-threshold crossing, finale and cleanup: %s',async action => {
  const {env,world,p,spawn} = await setup();
  try {
    const boss = spawn('hac_phong_vuong');
    const pups = () => [...world.monsters.monsters.values()].filter(m => m.packOwner===boss.id);
    const emit = vi.spyOn(world.combat,'emit');
    boss.hp = Math.floor(boss.maxHp*0.14);
    world.step();
    expect(boss.phase).toBe(3);
    expect(pups()).toHaveLength(2);
    const end = boss.pendingSpecial!.atTick;
    world.step();
    expect(pups()).toHaveLength(2);
    for(const rock of WOLF_ROCKS) {
      expect(collidersFor(getHeightfield()).some(c=>c.x===rock.x && c.z===rock.z)).toBe(true);
    }
    p.state = at(-245,-135);
    expect(boss.encounter(p,world.tick)?.covered).toBe(true);
    if (action==='return') p.state = at(0,0);
    if (action==='death') world.combat.strike(p,boss,10000,'physical');
    if (action==='interrupt') {
      for(let i=0;i<2;i++) world.combat.strike(p,boss,0.1,'physical');
      expect(boss.pendingSpecial).toBeNull();
    }
    if (action==='exposed') p.state = at(-245,-130);
    if (action==='hide'||action==='exposed') {
      world.tick = end-1;
      world.step();
      expect(p.hp < p.maxHp).toBe(action==='exposed');
    }
    if (action!=='death') {
      p.state = at(0,0);
      world.step();
    }
    expect(boss.phase).toBe(0);
    expect(pups()).toHaveLength(0);
    expect(boss.pendingSpecial).toBeNull();
    if (['return','death','interrupt'].includes(action))
      expect(emit.mock.calls.some(([ev])=>ev.k==='tgx' && ev.s===boss.id)).toBe(true);
  } finally { await env.close(); }
});

it('opens with a leap, keeps the roar, advances once and can be pulled again',async () => {
  const {env,world,p,spawn} = await setup();
  try {
    p.state = at(-234,-130);
    const boss = spawn('hac_phong_vuong');
    world.step();
    expect(boss.pendingSpecial?.skill.shape).toBe('line');
    world.combat.cancelMonsterSpecial(boss);
    world.step();
    expect(boss.pendingSpecial?.skill.name).toBe('Phong Lang Hống');
    world.combat.cancelMonsterSpecial(boss);
    for (const [ratio,phase] of [[0.69,1],[0.39,2],[0.8,2],[0.14,3]]) {
      boss.hp = Math.floor(boss.maxHp*ratio);
      world.step();
      expect(boss.phase).toBe(phase);
      expect([...world.monsters.monsters.values()].filter(w=>w.packOwner===boss.id)).toHaveLength(2);
    }
    p.state = at(0,0);
    world.step();
    world.step();
    expect(boss.hp).toBe(boss.maxHp);
    expect(boss.phase).toBe(0);
    expect(boss.pendingSpecial).toBeNull();
    p.state = at(-234,-130);
    world.step();
    expect(boss.threat.size).toBe(0);
    world.combat.applyDamage(p, boss, { amount: 1, miss: false, crit: false }, false);
    world.step();
    world.step();
    expect(boss.pendingSpecial?.skill.shape).toBe('line');
  } finally { await env.close(); }
});

it('late join sees the current phase and active cast over the socket',async () => {
  const {env,world,p,spawn} = await setup();
  try {
    const boss = spawn('hac_phong_vuong');
    boss.hp = Math.floor(boss.maxHp/10);
    world.step();
    const late = await env.join('DenSau');
    world.sessions.get(late.w.selfId)!.state = at(-245,-135);
    const snap = await late.c.snap(s=>s.encounters?.[boss.id]?.phase===3);
    expect(snap.encounters?.[boss.id]).toMatchObject({covered:true,until:boss.pendingSpecial!.atTick});
    expect(p.alive).toBe(true);
  } finally { await env.close(); }
});

it('wolf title and clue unlock once and survive reconnect for new and legacy completions',async () => {
  const {env,world,p,c} = await setup();
  try {
    const npc = getNpc('van_hac')!;
    p.state = at(npc.x,npc.z);
    p.record.quests.active.lang_vuong = [1];
    world.quests.turnIn(p,'lang_vuong');
    const gold = p.record.gold;
    world.quests.turnIn(p,'lang_vuong');
    expect(p.record.gold).toBe(gold);
    expect(p.record.quests.done).toContain('lang_vuong');
    expect(world.achievements.view(p).earned).toContain('wolf_1');
    world.achievements.setTitle(p,'title_wolf_1');
    c.close();
    const again = await env.join('KiemSi');
    const player = world.sessions.get(again.w.selfId)!;
    expect(world.achievements.view(player).title).toBe('title_wolf_1');
    expect(player.record.gold).toBe(gold);
    delete player.record.achievements;
    world.achievements.reconcileOnLoad(player);
    world.achievements.reconcileOnLoad(player);
    expect(world.achievements.view(player).earned.filter(x=>x==='wolf_1')).toHaveLength(1);
    expect(questAvailability(QUESTS.find(q=>q.requires==='lang_vuong')!,player.record.quests,13)).toBeNull();
  } finally { await env.close(); }
});
