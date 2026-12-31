import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrateRecord } from '../server/characterStore';
import { beastHtml, beastPage, LORE } from '../client/src/ui/bestiary';
import { SKETCHES } from '../shared/data/npcStory';
import { getNpc } from '../shared/data/npcs';
import { SPAWN_ZONES } from '../shared/data/monsters';
import { spawnState } from '../shared/movement';
import { readSketch, SKETCH_IDS, sketchUrl, toSketch } from '../shared/sketch';
import { getHeightfield } from '../shared/terrain';
import { startTestServer } from './helpers';

// T8: gặp yêu thú, về kể cho Tố Lam thì có bản phác họa; lưu theo nhân vật.
afterEach(() => vi.restoreAllMocks());

describe('Bản phác họa của Tố Lam', () => {
  it('loài nào có trang sổ quái thì có lời kể và tranh', () => {
    expect([...SKETCH_IDS].sort()).toEqual(Object.keys(LORE).sort());
    for (const id of SKETCH_IDS) {
      expect(SKETCHES[id].say && SKETCHES[id].note).toBeTruthy();
      expect(fs.statSync(`client/public${sketchUrl(id)}`).size).toBeLessThan(60_000);
    }
  });

  it('hồ sơ cũ nạp như trước; dữ liệu lạ bị bỏ, đã vẽ thì tính là đã gặp', () => {
    expect(migrateRecord({ name: 'Cũ' }).sketch).toBeUndefined();
    expect(migrateRecord({ name: 'Hỏng', sketch: { met: ['da_tru', 'da_tru', 'khong_co'], drawn: ['loi_xa', 7] } as never }).sketch).toEqual({ met: ['da_tru', 'loi_xa'], drawn: ['loi_xa'] });
    expect(readSketch({ met: 'da_tru' } as never)).toEqual({ met: [], drawn: [] });
  });

  it('chưa có tranh vẫn đọc đủ cách né, mẹo và đồ rơi; có tranh chỉ thêm hình', () => {
    for (const id of SKETCH_IDS) {
      const page = beastPage(SPAWN_ZONES.find((z) => z.monsterId === id)!.id)!;
      const none = beastHtml(page, { met: [], drawn: [] }), met = beastHtml(page, { met: [id], drawn: [] }), done = beastHtml(page, { met: [id], drawn: [id] });
      for (const h of [beastHtml(page), beastHtml(page, null), none, met, done]) {
        if (page.move) for (const t of [page.move.name, page.move.dodge]) expect(h).toContain(t);
        for (const d of page.drops) expect(h).toContain(d.name);
        expect(h).toContain(page.homes[0].name);
      }
      expect([none, met, done].map((h) => h.includes(sketchUrl(id)))).toEqual([false, false, true]);
      expect(met).toContain('Về kể cho Tố Lam');
    }
  });

  it('phải gặp trước, phải đứng cạnh Tố Lam, nói lại không mở trùng; đăng nhập lại vẫn còn, nhân vật khác không có', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtl-sketch-'));
    const open = () => startTestServer({ spawnMonsters: false, dataDir, keepData: true });
    let env = await open();
    try {
      const world = env.server.world, lam = getNpc('to_lam')!;
      const { c, w } = await env.join('NguoiKe');
      const p = world.sessions.get(w.selfId)!;
      const put = (x: number, z: number) => void (p.state = spawnState(getHeightfield(), x, z));
      expect((await c.waitFor('sketch')).view).toEqual({ met: [], drawn: [] });
      const beside = () => { const at = world.npcLife.spot(lam) ?? lam; put(at.x + 1, at.z); };
      beside();
      c.send({ t: 'sketch', beast: 'loi_xa' });
      c.send({ t: 'sketch', beast: 'constructor' });
      await new Promise((r) => setTimeout(r, 200));
      expect(p.record.sketch).toEqual({ met: [], drawn: [] });

      const snake = world.monsters.spawnAt('loi_xa', 11, -282, 18)!;
      snake.nextWanderTick = Infinity;
      put(-282, 18 + 14);
      for (let i = 0; i < 40; i++) world.step();
      expect(p.record.sketch!.met, 'còn xa thì chưa nhìn rõ').toEqual([]);
      put(-282, 18 + 11);
      for (let i = 0; i < 40; i++) { world.step(); p.hp = p.maxHp; }
      expect(toSketch(p.record.sketch!)).toEqual(['loi_xa']);
      expect((await c.waitFor('sketch')).view.met).toEqual(['loi_xa']);
      world.monsters.removeTemporary(snake);
      // Đứng xa nàng thì chưa vẽ được.
      world.sketch.tell(p, 'loi_xa');
      expect(p.record.sketch!.drawn).toEqual([]);
      beside();
      const save = vi.spyOn(world, 'persist'), say = vi.spyOn(world, 'notify');
      c.send({ t: 'sketch', beast: 'loi_xa' });
      expect((await c.waitFor('sketch')).view.drawn).toEqual(['loi_xa']);
      const told = () => say.mock.calls.filter(([, t]) => t.includes('phác họa')).length;
      expect([told(), save.mock.calls.length > 0]).toEqual([1, true]);
      c.send({ t: 'sketch', beast: 'loi_xa' });
      await new Promise((r) => setTimeout(r, 200));
      expect([p.record.sketch!.drawn, told()]).toEqual([['loi_xa'], 1]);
      const other = await env.join('NguoiKhac');
      expect((await other.c.waitFor('sketch')).view).toEqual({ met: [], drawn: [] });
      await env.close();

      env = await open();
      const back = await env.login('test_1');
      back.c.send({ t: 'play', id: back.ok.chars.find((x) => x.name === 'NguoiKe')!.id });
      expect((await back.c.waitFor('sketch')).view).toEqual({ met: ['loi_xa'], drawn: ['loi_xa'] });
    } finally {
      await env.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  }, 20_000);
});
