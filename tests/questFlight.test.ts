import { afterEach, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import { AutoPilot, type AutoHost } from '../client/src/autoPilot';
import { initialUiState } from '../client/src/ui/inventoryUi';
import { getNpc } from '../shared/data/npcs';
import { SECTS } from '../shared/data/sects';
import { QUESTS } from '../shared/data/quests';
import { getHeightfield } from '../shared/terrain';
import { spawnState, stepMovement } from '../shared/movement';
import { SIM_DT } from '../shared/constants';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  vi.stubGlobal('document', { createElement: () => ({
    addEventListener: vi.fn(), classList: { toggle: vi.fn() }, remove: vi.fn(),
  }) });
  const hf = getHeightfield();
  const npc = getNpc('van_hac')!;
  const pos = spawnState(hf, npc.x - 30, npc.z + 20);
  Object.assign(pos, { flying: true, grounded: false, y: pos.y + 10 });
  const send = vi.fn();
  const host: AutoHost = {
    hf, scene: new Scene(), ui: initialUiState(SECTS[0], 20, 0), pos: () => pos,
    level: () => 20, sectId: () => SECTS[0].id, me: () => null, nowTick: () => 0,
    monsters: () => [], send, setTarget: vi.fn(), hasPotion: () => false,
    usePotion: vi.fn(), manualInput: () => false, notify: vi.fn(),
  };
  const pilot = new AutoPilot(host, { appendChild: vi.fn() } as unknown as HTMLElement);
  pilot.toggle('quest');
  return { pilot, pos, host, send, npc };
}

it('Q guides to the challenge, stops outside aggro, then resumes for turn-in', () => {
  const { pilot, host, pos, send } = setup();
  const defId = 'hac_phong_vuong';
  const boss = { id: 99, defId, x: -234, z: -135, boss: true, level: 12 };
  host.ui.quests.active.lang_vuong = [0];
  host.monsters = () => [boss];
  Object.assign(pos, spawnState(host.hf, -234, -100));
  pilot.update(SIM_DT);
  expect(pilot.cmd?.mz).toBe(1);
  pos.z = -112;
  pilot.update(SIM_DT);
  expect(pilot.active).toBe(false);
  expect(host.notify).toHaveBeenCalledWith(expect.stringContaining('Nhấn Q'));
  expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ d: 99 }));
  host.ui.quests.active.lang_vuong = [1];
  pilot.toggle('quest');
  pilot.update(SIM_DT);
  expect(pilot.active).toBe(true);
  pilot.dispose();
});

it('farm mode ignores bosses even when they are closest', () => {
  const { pilot, host, pos } = setup();
  host.monsters = () => [
    { id: 99, defId:'hac_phong_vuong', x:pos.x+1,z:pos.z, boss:true, level:12 },
    { id: 98, defId:'hac_lang', x:pos.x+3,z:pos.z, boss:false, level:10 },
  ];
  pilot.toggle('farm');
  pilot.update(SIM_DT);
  expect(host.setTarget).toHaveBeenCalledWith(98);
  pilot.dispose();
});

it('Q flies to the quest giver and lands before accepting', () => {
  const { pilot, pos, host, send, npc } = setup();
  for (let seq = 0; seq < 300 && pos.flying; seq++) {
    pilot.update(SIM_DT);
    const cmd = pilot.cmd!;
    expect(send).not.toHaveBeenCalled();
    const distance = () => Math.hypot(npc.x - pos.x, npc.z - pos.z);
    const before = distance();
    if (before > 4.5) expect(cmd.down).toBe(false);
    Object.assign(pos, stepMovement(pos, { ...cmd, seq, mx: 0, fly: true, up: false },
      { runSpeed: 6, canFly: true }, host.hf));
    if (!cmd.down) expect(distance()).toBeLessThan(before);
  }
  expect(pos.grounded).toBe(true);
  pilot.update(SIM_DT);
  expect(send).toHaveBeenCalledWith({ t: 'qaccept', q: 'nhap_mon' });
  pilot.dispose();
});

it('flies towards quest monsters and Q can cancel without landing', () => {
  const { pilot, pos, host } = setup();
  const hunt = QUESTS.find(q => q.objectives.some(o => o.type === 'kill' && o.monster === 'da_tru'))!;
  host.ui.quests.active[hunt.id] = [0];
  host.monsters = () => [{ id: 42, defId: 'da_tru', x: pos.x + 40, z: pos.z, level: 2, boss: false }];
  pilot.update(SIM_DT);
  expect(pilot.cmd).toMatchObject({ mz: 1, down: false, jump: false });
  expect(pilot.cmd!.camYaw).toBeCloseTo(-Math.PI / 2);
  pilot.toggle('quest');
  expect(pilot.cmd).toBeNull();
  expect(pos.flying).toBe(true);
  pilot.dispose();
});
