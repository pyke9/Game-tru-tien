import { it, expect, vi } from 'vitest';
import { Scene } from 'three';
import { AutoPilot } from '../client/src/autoPilot';
import { initialUiState } from '../client/src/ui/inventoryUi';
import { SIM_DT } from '../shared/constants';
import { getNpc } from '../shared/data/npcs';
import { getHeightfield } from '../shared/terrain';
import { findPath } from '../shared/pathfinding';
import { spawnState } from '../shared/movement';
import { startTestServer } from './helpers';

// Diagnostic replay, no renderer or human reaction time. Run explicitly with VTL_REPLAY=1.
it.runIf(process.env.VTL_REPLAY === '1')('opening through first boar contact', async () => {
  vi.stubGlobal('document', { createElement: () => ({ classList: { toggle() {} }, addEventListener() {}, remove() {} }) });
  try {
    for (const mode of ['script', 'Q']) {
      const env = await startTestServer({ spawnMonsters: false });
      try {
        const { w } = await env.join('KiemThu', 'lang_tieu');
        const world = env.server.world;
        const p = world.sessions.get(w.selfId)!;
        const hf = getHeightfield();
        p.state = spawnState(hf, 8, 0);
        const boar = world.monsters.spawnAt('da_tru', 1, -64, 64)!;
        boar.nextWanderTick = Infinity;
        const ui = initialUiState(p.sect, 1, 0);
        const send = (msg: Record<string, unknown>) => world['handleMessage'](p, msg);
        const pilot = new AutoPilot({
          hf, scene: new Scene(), ui, pos: () => p.state, level: () => p.level,
          sectId: () => p.sect.id, me: () => world['selfCombat'](p), nowTick: () => world.tick,
          monsters: () => [{ id: boar.id, defId: 'da_tru', level: 1, x: boar.x, z: boar.z, boss: false }],
          send: msg => send({ ...msg }), setTarget() {}, hasPotion: () => false, usePotion() {}, manualInput: () => false, notify() {},
        }, { appendChild() {} } as unknown as HTMLElement);
        if (mode === 'Q') pilot.toggle('quest');
        const log = p.record.quests;
        const route = ['van_hac', 'han_thiet', 'ba_to', 'ly_tuan_son'];
        let path: { x: number; z: number }[] = [];
        let stage = 0, moving = 0, firstHit = -1, firstSkill = -1;
        for (let seq = 1; seq <= 3600; seq++) {
          const pos = p.state;
          let mz = 0, camYaw = 0;
          if (mode === 'Q') {
            Object.assign(ui, { quests: log, bag: p.record.bag });
            pilot.update(SIM_DT);
            mz = pilot.cmd?.mz ?? 0;
            camYaw = pilot.cmd?.camYaw ?? 0;
          } else {
            const npc = route[stage];
            const dest = npc ? getNpc(npc)! : boar;
            const distance = (pt: typeof path[number]) => Math.hypot(pos.x - pt.x, pos.z - pt.z);
            if (distance(dest) > 2) {
              if (!path.length) path = [...(findPath(hf, pos, dest) ?? []), dest];
              while (path.length > 1 && distance(path[0]) < 1) path.shift();
              camYaw = Math.atan2(pos.x - path[0].x, pos.z - path[0].z);
              mz = 1;
            } else if (npc) {
              send({ t: 'talk', npc });
              if (stage === 1 || stage === 2) send({ t: 'qturnin', q: stage === 1 ? 'nhap_mon' : 'duoc_diem' });
              if (stage !== 2) send({ t: 'qaccept', q: ['nhap_mon','duoc_diem','','nan_lon_rung'][stage] });
              stage++;
              path = [];
            } else if (seq % 6 === 0) send({ t: 'skill', sk: 'lt_luu_van', d: boar.id });
          }
          send({ t: 'input', seq, mx: 0, mz, camYaw });
          world.step();
          if (Math.hypot(p.state.x - pos.x, p.state.z - pos.z) > 0.01) moving++;
          if (firstHit < 0 && boar.hp < boar.maxHp) firstHit = seq;
          if (world['selfCombat'](p).cds.lt_luu_van) { firstSkill = seq; break; }
        }
        console.log({ mode, moving, firstHit, firstSkill, log, stage, x:p.state.x,z:p.state.z });
        pilot.dispose();
        expect(log.done).toEqual(['nhap_mon', 'duoc_diem']);
        expect(log.active.nan_lon_rung).toBeDefined();
        expect(firstSkill).toBeGreaterThan(0);
      } finally { await env.close(); }
    }
  } finally { vi.unstubAllGlobals(); }
}, 30000);
