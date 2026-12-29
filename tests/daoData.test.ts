import { isReady } from '../shared/breakthrough';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SECTS } from '../shared/data/sects';
import { getSkill, sectSkills } from '../shared/data/skills';
import { skillText } from '../shared/skillText';
import { startTestServer } from './helpers';

it('matches all path names and unlocks against the sect design', () => {
  const lines = readFileSync('docs/design/01-mon-phai.md', 'utf8').split('\n').filter(l => l.startsWith('- **Đạo '));
  expect(lines).toHaveLength(18);
  for (const sect of SECTS) {
    expect(sect.daoPaths).toHaveLength(3);
    for (const path of sect.daoPaths) {
      const line = lines.find(l => l.includes('**' + path.name + '**'))!;
      const skills = path.skillIds.map(id => getSkill(id)!);
      expect(skills.map(s => s.slot)).toEqual([6, 7, 8]);
      expect(skills.map(s => s.unlockLevel)).toEqual([31, 38, 46]);
      expect(sectSkills(sect.id, path.id)).toHaveLength(9);
      for (const sk of skills) {
        expect(line).toContain(sk.name);
        expect(sk.ultimate).toBe(sk.slot === 8);
        expect(sk.sectId).toBe(sect.id);
        expect(sk.daoId).toBe(path.id);
      }
    }
  }
});

it('describes scaled damage and cooldowns without modifying the catalog', () => {
  const sk = getSkill('pha_quan_6')!;
  expect(skillText(sk, 10)).toContain('380.8%');
  expect(skillText(sk, 10)).toContain('8.5 giây');
  expect(skillText(sk)).toContain('280%');
});

it('delivers ranks, cooldowns and actual shield strength over a live session', async () => {
  const env = await startTestServer({ spawnMonsters: false });
  try {
    const { c, w } = await env.join('KiemTam', 'lang_tieu');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    while (p.level < 60) {
      world.grantExp(p, 100000000);
      if (isReady(p.level, p.record.exp)) world.ascend(p); // độ kiếp ở 15, 30, 45
    }
    p.record.gold = 100000;
    c.send({ t: 'dao', id: 'kiem_tam' });
    await c.snap(m => m.me.dao === 'kiem_tam' && m.me.skillPoints === 59);
    const id = 'kiem_tam_6';
    for (let rank = 2; rank <= 4; rank++) {
      await c.snap(m => m.tick >= p.nextSkillChangeTick);
      c.send({ t: 'skillup', id });
      await c.snap(m => m.me.skillLevels?.[id] === rank);
    }
    const text = await c.waitFor('skillbook', m => m.texts[id]?.includes('9.5 giây'));
    expect(text.texts[id]).toContain('28%');
    c.send({ t: 'skill', sk: id, d: null });
    const m = await c.waitFor('snap', m => !!m.me.cds[id]);
    expect(m.ev).toContainEqual(expect.objectContaining({ k: 'use', sk: id, rank: 4 }));
    expect(m.me.cds[id] - m.tick).toBeLessThanOrEqual(285);
    expect(m.me.cds[id] - m.tick).toBeGreaterThan(280);
    expect(p.statuses.some(s => s.type === 'shield' && s.amount === Math.round(p.maxHp * 0.28))).toBe(true);
  } finally { await env.close(); }
});
