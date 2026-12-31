import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { RESIDENTS, Residents, SWAP, blocksView, chatTurn } from '../client/src/world/residents';
import type { CharacterView, ModelFactory } from '../client/src/entities/modelApi';
import type { AnimInput } from '../client/src/entities/characterModel';
import { NPCS } from '../shared/data/npcs';
import { sites } from '../shared/expeditions';
import { PATROLS, SHELTERS } from '../shared/npcLife';
import { getHeightfield } from '../shared/terrain';
import { resolveCollisions } from '../shared/structures';

function bench() {
  const calls = new Map<number, { a: AnimInput; lod: string }>();
  let n = 0;
  const factory = {
    character: () => {
      const i = n++, rec = { a: null as unknown as AnimInput, lod: 'full' };
      calls.set(i, rec);
      return {
        root: new THREE.Group(), setBlinkSeed() {}, setLookCandidates() {}, near() {}, dispose() {},
        setLod: (l: string) => void (rec.lod = l), update: (_: number, a: AnimInput) => void (rec.a = a),
      } as unknown as CharacterView;
    },
  } as unknown as ModelFactory;
  const scene = new THREE.Scene(), r = new Residents(scene, () => 0, factory);
  const at = (p: { x: number; z: number }, o: { indoors?: boolean; talk?: { x: number; z: number }; time?: number; reach?: number } = {}) =>
    r.update(1 / 60, o.time ?? 0, p, p, o.reach ?? 85, !!o.indoors, [], o.talk ?? null);
  return { r, at, calls, scene, seen: () => r.items.map((i) => i.root.visible) };
}

describe('S6 · cư dân phụ ở quảng trường', () => {
  it('không đứng gần hay chắn lối tới NPC có việc, kể cả đường tuần tra và chỗ trú mưa', () => {
    const hf = getHeightfield();
    const spots = [...NPCS, ...Object.values(PATROLS).flat(), ...Object.values(SHELTERS), { x: sites.home[0], z: sites.home[1] }];
    for (const r of RESIDENTS) {
      expect(NPCS.some((n) => n.id === r.id)).toBe(false);
      const out = resolveCollisions(hf, r.x, r.z, hf.heightAt(r.x, r.z));
      expect(Math.hypot(out.x - r.x, out.z - r.z), `${r.id} đứng trong vật cản`).toBeLessThan(1e-6);
      for (const n of spots) {
        expect(Math.hypot(n.x - r.x, n.z - r.z), `${r.id} quá gần`).toBeGreaterThan(8);
        expect(blocksView(r, { x: 0, z: 0 }, n, 2.5), `${r.id} chắn lối`).toBe(false);
      }
    }
  });

  it('đang nói chuyện mà cư dân lọt vào giữa camera và NPC thì tạm ẩn, xong lại hiện', () => {
    const b = bench(), pair = RESIDENTS[0];
    const cam = { x: pair.x + 4, z: pair.z }, npc = { x: pair.x - 9, z: pair.z };
    b.at(cam);
    expect(b.seen()[0]).toBe(true);
    b.at(cam, { talk: npc });
    expect(b.seen()[0]).toBe(false);
    b.at(cam);
    expect(b.seen()[0]).toBe(true);
  });

  it('đêm và mưa thì vắng, nhưng không biến mất hay hiện ra ngay trước mặt người chơi', () => {
    const b = bench(), near = { x: 5, z: 15 }, far = { x: 0, z: 23 + SWAP + 6 };
    b.at(near);
    expect(b.seen()[0]).toBe(true);
    b.at(near, { indoors: true });
    expect(b.seen()[0]).toBe(true);
    b.at(far, { indoors: true });
    b.at(near, { indoors: true });
    expect(b.seen()[0]).toBe(false);
    b.at(near);
    expect(b.seen()[0]).toBe(false);
    b.at(far);
    b.at(near);
    expect(b.seen()[0]).toBe(true);
  });

  it('xa thì giảm chi tiết theo LOD rồi ẩn; hai người nói thay phiên, có lúc im', () => {
    const b = bench(), p = RESIDENTS[0];
    b.at({ x: p.x, z: p.z + 3 });
    expect(b.calls.get(0)!.lod).toBe('full');
    b.at({ x: p.x, z: p.z + 25 });
    expect(b.calls.get(0)!.lod).toBe('reduced');
    b.at({ x: p.x, z: p.z + 25 }, { reach: 20 });
    expect(b.seen()[0]).toBe(false);
    const seen = new Set<unknown>();
    for (let t = 0; t < 40; t += 0.5) {
      b.at({ x: p.x, z: p.z + 3 }, { time: t });
      const said = [0, 1].map((i) => b.calls.get(i)!.a.speech);
      seen.add(chatTurn(t));
      expect(said.filter((s) => s === 'speak').length).toBe(chatTurn(t) === null ? 0 : 1);
      expect(b.calls.get(2)!.a.talking).toBe(false);
    }
    expect(seen).toEqual(new Set([0, 1, null]));
    b.r.dispose();
    expect(b.scene.children.length).toBe(0);
  });
});
