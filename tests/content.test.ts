import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_LEVEL, expToNext } from '../shared/progression';
import { PBT_PARAMS } from './arbitraries';
import { startTestServer, type TestEnv } from './helpers';

let env: TestEnv;
beforeEach(async () => {
  env = await startTestServer({ spawnMonsters: false });
});
afterEach(async () => {
  await env.close();
});

describe('content', () => {
  // Feature: gameplay-polish-pre-deploy, Property 1: Hết cấp thì kinh nghiệm không tăng thêm
  it('giữ nguyên kinh nghiệm và cấp khi người chơi đã ở MAX_LEVEL', async () => {
    const { w } = await env.join('Cấp Tối Đa');
    const p = env.server.world.sessions.get(w.selfId)!;

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 10_000 }),
        async (amount, expBefore) => {
          p.level = MAX_LEVEL;
          p.record.exp = expBefore;
          p.refreshStats(true);
          const beforeLevel = p.level;
          const beforeHp = p.maxHp;
          env.server.world.grantExp(p, amount);
          expect(p.level).toBe(beforeLevel);
          expect(p.record.exp).toBe(expBefore);
          expect(p.maxHp).toBe(beforeHp);
          expect(p.level).toBe(MAX_LEVEL);
        },
      ),
      PBT_PARAMS,
    );
    expect(expToNext(MAX_LEVEL)).toBe(0);
  });
});
