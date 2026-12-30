import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Group, Scene } from 'three';
import type { FxManager } from '../client/src/fx/effects';
import { SkillFxPlayer } from '../client/src/fx/skillFxPlayer';
import type { UnitView } from '../client/src/entities/avatar';
import { getSkill } from '../shared/data/skills';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';

const { cue } = vi.hoisted(() => ({ cue: vi.fn() }));
vi.mock('../client/src/audio/audio', () => ({ audio: { cue } }));

// D4: chiêu đã hủy thì không được tung hình, vệt hay âm về sau.
const CAST = 'bt_xuan_phong';
const INSTANT = 'lt_luu_van';

function stage() {
  cue.mockReset();
  const stop = vi.fn();
  const stopVoice = vi.fn();
  cue.mockImplementation((id: string) => ({ id, stopped: false, fade: vi.fn(), stop: stopVoice }));
  const drawn: string[] = [];
  const layer = (_: unknown, build: () => void) => (build(), { stop });
  const fx = new Proxy({ particles: 0, particleScale: 1, count: 0, layer } as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : () => (drawn.push(String(k)), { stop, update() {}, dispose() {} })),
  });
  const views = new Map<number, UnitView>();
  for (const id of [1, 2, 3]) {
    const root = new Group();
    root.position.set(id * 3, 0, 0);
    views.set(id, { id, root, playAttack: vi.fn() } as unknown as UnitView);
  }
  const player = new SkillFxPlayer({
    fx: fx as unknown as FxManager, hf: getHeightfield(), scene: new Scene(), selfId: 1, viewOf: (id) => views.get(id),
    quality: () => 'high', othersFx: () => 'full', partyHas: () => false,
  });
  return { player, views, drawn, stop, stopVoice, reset: () => { drawn.length = 0; cue.mockClear(); } };
}

describe('Hình và âm của chiêu bị hủy', () => {
  it.each([['bị ngắt', (p: SkillFxPlayer) => p.onInterrupt(2, 0.3)], ['chết', (p: SkillFxPlayer) => p.onDown(2, false, 0.3)], ['biến mất', (p: SkillFxPlayer) => p.onDown(2, true, 0.3)]] as const)('đang vận công mà %s: tắt tụ khí, tắt tiếng, về sau không tung gì', (_, cancel) => {
    const s = stage();
    s.player.onCast({ k: 'cast', s: 2, sk: CAST, end: 36, x: 6, z: 0 }, 0);
    cancel(s.player);
    expect(s.stop).toHaveBeenCalled();
    expect(s.stopVoice).toHaveBeenCalledTimes(1);
    s.reset();
    for (let t = 0.35; t < 4; t += 0.05) s.player.update(t);
    expect(s.drawn).toEqual([]);
    expect(cue).not.toHaveBeenCalled();
    expect(s.views.get(2)!.playAttack).not.toHaveBeenCalled();
  });

  it('chết trước khi kịp tung thì bỏ nhát chém và âm của nó; chiêu của người khác vẫn chạy', () => {
    const s = stage();
    s.player.onUse({ k: 'use', s: 2, d: 3, sk: INSTANT }, 0);
    s.player.onUse({ k: 'use', s: 3, d: 2, sk: INSTANT }, 0);
    s.reset();
    s.player.onDown(2, false, 0.02);
    for (let t = 0.02; t < 3; t += 0.02) s.player.update(t);
    const alone = [...s.drawn];
    const other = stage();
    other.player.onUse({ k: 'use', s: 3, d: 2, sk: INSTANT }, 0);
    other.reset();
    for (let t = 0.02; t < 3; t += 0.02) other.player.update(t);
    expect(alone).toEqual(other.drawn);
    expect(alone.length).toBeGreaterThan(0);
  });

  it('người đánh và mục tiêu cùng biến mất thì hiệu ứng ở lại chỗ cuối, không nhảy về gốc bản đồ', () => {
    const s = stage();
    s.views.get(2)!.root.position.set(40, 1, -30);
    s.views.get(3)!.root.position.set(46, 1, -30);
    const ctx = (s.player as unknown as { context(skill: string, sect: string, from: number, to: number, phase: string, at: number, sec: number): { source(): object; target(): object } }).context(INSTANT, 'lang_tieu', 2, 3, 'travel', 0, 1);
    s.views.get(3)!.root.position.set(47, 1, -29);
    ctx.target();
    s.views.clear();
    expect(ctx.source()).toEqual({ x: 40, y: 1, z: -30 });
    expect(ctx.target()).toEqual({ x: 47, y: 1, z: -29 });
  });

  it('chiêu đã tung rồi mới chết thì phần còn lại vẫn đi nốt, vì server đã tính đòn', () => {
    const s = stage();
    s.player.onUse({ k: 'use', s: 2, d: 3, sk: CAST }, 0);
    s.player.update(0.3);
    const jobs = (s.player as unknown as { jobs: unknown[] }).jobs.length;
    s.player.onDown(2, false, 0.3);
    expect((s.player as unknown as { jobs: unknown[] }).jobs).toHaveLength(jobs);
  });

  it('đổi mục tiêu lúc chiêu đang bay: chiêu vẫn tới chỗ mục tiêu cũ, kể cả khi nó đã biến mất', () => {
    const s = stage();
    s.player.onUse({ k: 'use', s: 1, d: 3, sk: INSTANT }, 0);
    const ctx = vi.spyOn(s.player as unknown as { context(...a: unknown[]): { target(): { x: number } } }, 'context');
    s.views.delete(3);
    for (let t = 0.02; t < 2; t += 0.02) s.player.update(t);
    expect(ctx.mock.results.length).toBeGreaterThan(0);
    for (const r of ctx.mock.results) expect((r.value as { target(): { x: number } }).target().x).toBe(9);
  });
});

describe('Server báo ngắt chiêu', () => {
  let env: Awaited<ReturnType<typeof startTestServer>>;
  beforeAll(async () => { env = await startTestServer(); });
  afterAll(() => env.close());

  it('choáng lúc đang vận công: báo ngắt đúng một lần, không ra chiêu', async () => {
    const { w } = await env.join('Bị Choáng', 'bich_thuy');
    const { w: wa } = await env.join('Người Khống', 'huyen_nham');
    const world = env.server.world;
    const p = world.sessions.get(w.selfId)!;
    const src = world.sessions.get(wa.selfId)!;
    const sent = vi.spyOn(world.combat, 'emit');
    expect(world.combat.useSkill(p, CAST, null)).toBeNull();
    expect(p.cast).not.toBeNull();
    const stun = getSkill('hn_dinh_than')!;
    (world.combat as unknown as { applyEffect(...a: unknown[]): unknown }).applyEffect(src, p, stun.effects.find((e) => e.type === 'stun'), stun, false);
    expect(p.cast).toBeNull();
    await new Promise((r) => setTimeout(r, 300));
    const mine = sent.mock.calls.map(([e]) => e).filter((e) => 's' in e && e.s === p.id);
    expect(mine.filter((e) => e.k === 'int')).toHaveLength(1);
    expect(mine.filter((e) => e.k === 'use')).toHaveLength(0);
  });

  it('quái bị choáng giữa cú lao: báo hủy để hình không đánh tiếp', async () => {
    const own = await startTestServer({ spawnMonsters: false });
    try {
      const { w } = await own.join('Chặn Lao', 'lang_tieu');
      const world = own.server.world;
      const p = world.sessions.get(w.selfId)!;
      const m = world.monsters.spawnAt('da_tru', 5, p.state.x + 6, p.state.z)!;
      m.charge = { yaw: 0, remaining: 9, touched: new Set() };
      world.combat.addStatus(p, m, { id: 'test', damageType: 'physical' }, 'stun', 2, { name: 'Choáng' });
      const sent = vi.spyOn(world.combat, 'emit');
      world.step();
      world.step();
      const mine = sent.mock.calls.map(([e]) => e).filter((e) => 's' in e && e.s === m.id);
      expect(m.charge).toBeNull();
      expect(mine.map((e) => e.k)).toEqual(['tgx']);
    } finally {
      await own.close();
    }
  });
});
