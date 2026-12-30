import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildFx, FX_BUILDERS } from '../client/src/fx/builders';
import { FxManager } from '../client/src/fx/effects';
import { CROWD_BUSY, CROWD_PACKED, crowdLayers, crowdLevel, FX_BUDGET, FX_OBJECTS, objectRoom, particleRoom } from '../client/src/fx/fxBudget';
import { SkillFxPlayer } from '../client/src/fx/skillFxPlayer';
import { getSkillFx } from '../client/src/fx/skillFx/defs';
import type { FxCtx, FxPhase, FxScale } from '../client/src/fx/skillFx/types';
import type { UnitView } from '../client/src/entities/avatar';
import { getSkill, SKILLS } from '../shared/data/skills';
import { getHeightfield } from '../shared/terrain';

vi.mock('../client/src/audio/audio', () => ({ audio: { cue: vi.fn() } }));

beforeAll(() => {
  const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
afterAll(() => vi.unstubAllGlobals());

/** Chiêu đại diện của sáu môn phái. */
const SIGNATURE = ['lt_van_kiem', 'hn_hong_chung', 'tc_khon_tran', 'bt_luu_thuy', 'um_hap_huyet', 'ha_song_nhan'];
const PARTS = ['arc', 'beam', 'groundRing', 'motes', 'glint'];
const full: FxScale = { particles: 1, size: 1, alpha: 1, light: true, distort: true };

function stage() {
  const scene = new THREE.Scene();
  const fx = new FxManager(scene);
  const base = scene.children.length;
  const alive = new Set<THREE.EventDispatcher>();
  const watch = () => scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Sprite)) return;
    for (const r of [...[o.material].flat(), ...(o instanceof THREE.Sprite ? [] : [o.geometry])] as THREE.EventDispatcher[]) {
      if (alive.has(r)) continue;
      alive.add(r);
      (r as THREE.EventDispatcher<{ dispose: unknown }>).addEventListener('dispose', () => alive.delete(r));
    }
  });
  const run = (sec: number) => {
    for (let i = 0; i < Math.round(sec * 60); i++) {
      fx.update(1 / 60);
      watch();
    }
  };
  return { scene, fx, alive, run, watch, objects: () => scene.children.length - base };
}

function ctx(id: string, phase: FxPhase = 'release'): FxCtx {
  const sk = getSkill(id);
  return {
    sourceId: 1, targetId: 2, skillId: id, sectId: sk?.sectId ?? null, source: () => ({ x: 0, y: 0, z: 0 }), target: () => ({ x: 0, y: 0, z: 6 }),
    phase, startedAt: 0, duration: 0.3, color: 0xffffff, yaw: 0, radius: sk?.radius ?? 3,
  };
}

describe('E3 · Bộ mảnh dùng chung', () => {
  it('sáu chiêu đại diện ghép từ cùng bộ mảnh; mỗi mảnh có ít nhất một chiêu dùng, ba mảnh trở lên dùng ở ba chiêu', () => {
    const uses = new Map<string, number>();
    for (const id of SIGNATURE) {
      const names = new Set(getSkillFx(id)!.phases.release!.layers.map((l) => l.builder));
      for (const n of names) uses.set(n, (uses.get(n) ?? 0) + 1);
      expect([...names].filter((n) => PARTS.includes(n)).length, id).toBeGreaterThanOrEqual(2);
    }
    for (const p of PARTS) expect(uses.get(p) ?? 0, p).toBeGreaterThan(0);
    expect(PARTS.filter((p) => (uses.get(p) ?? 0) >= 3).length).toBeGreaterThanOrEqual(3);
  });

  it('dừng một lớp thì chỉ lớp đó tan, kể cả phần hẹn giờ; các lớp khác giữ nguyên', () => {
    for (const id of SIGNATURE) {
      const layers = getSkillFx(id)!.phases.release!.layers;
      for (let cut = 0; cut < layers.length; cut++) {
        const s = stage();
        const alone = stage();
        const handles = layers.map((l) => buildFx(s.fx, ctx(id), l, full));
        layers.forEach((l, i) => i !== cut && buildFx(alone.fx, ctx(id), l, full));
        s.run(0.1);
        alone.run(0.1);
        handles[cut].stop(0.1);
        s.run(0.15);
        alone.run(0.15);
        expect(s.objects(), `${id} lớp ${cut}`).toBe(alone.objects());
        s.run(3);
        expect(s.objects()).toBe(0);
        expect(s.alive.size, `${id} giải phóng hết`).toBe(0);
        expect(s.fx.particles).toBe(0);
      }
    }
  });

  it('mọi lớp của mọi chiêu dừng được giữa chừng, không nổ thêm và không để sót', () => {
    const seen = new Set<string>();
    for (const sk of SKILLS) for (const [phase, def] of Object.entries(getSkillFx(sk.id)!.phases)) for (const layer of def!.layers) {
      const key = JSON.stringify([layer.builder, layer.params?.style, sk.sectId, sk.radius]);
      if (seen.has(key)) continue;
      seen.add(key);
      const s = stage();
      const h = buildFx(s.fx, ctx(sk.id, phase as FxPhase), layer, full);
      s.run(0.1);
      h.stop(0.1);
      const before = s.fx.particles;
      s.run(0.12);
      expect(s.objects(), key).toBe(0);
      expect(s.fx.particles, key).toBeLessThanOrEqual(before);
      s.run(0.05);
      expect(s.fx.particles, key).toBe(0);
      expect(s.alive.size, key).toBe(0);
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it('làm mờ áp lên cả vật thể, không cộng dồn qua từng khung', () => {
    const peak = (alpha: number) => {
      const s = stage();
      buildFx(s.fx, ctx('hn_hong_chung'), { builder: 'groundRing', particles: 0, color: 0xffffff, params: { life: 1 } }, { ...full, alpha });
      let top = 0;
      for (let i = 0; i < 40; i++) {
        s.fx.update(1 / 60);
        s.scene.traverse((o) => void (o instanceof THREE.Mesh && o.geometry.type === 'RingGeometry' && (top = Math.max(top, (o.material as THREE.Material).opacity))));
      }
      return top;
    };
    expect(peak(0.35) / peak(1)).toBeCloseTo(0.35, 2);
    // Vật liệu mà hiệu ứng không tự đổi độ đục mỗi khung (quầng của viên đạn) cũng giữ nguyên mức mờ.
    const s = stage();
    s.fx.layer({ alpha: 0.5, particles: 1 }, () => s.fx.bolt(() => new THREE.Vector3(), () => new THREE.Vector3(0, 0, 20), 0xffffff));
    s.run(0.3);
    let halo = -1;
    s.scene.traverse((o) => void (o instanceof THREE.Sprite && (halo = o.material.opacity)));
    expect(halo).toBeCloseTo(0.5, 3);
  });
});

describe('E4 · Bản sắc môn phái', () => {
  it('mỗi chiêu đại diện có dáng, hướng và nhịp riêng', () => {
    const marks = SIGNATURE.map((id) => {
      const [main, ...rest] = getSkillFx(id)!.phases.release!.layers;
      const p = main.params!;
      return JSON.stringify([main.builder, p.kind, p.sides, p.dir ?? p.ease, rest.map((l) => l.params?.dir ?? l.params?.ease).join()]);
    });
    expect(new Set(marks).size).toBe(6);
  });

  it('không chiêu đại diện nào dùng màu báo đòn hay tô kín mặt đất', () => {
    const danger = new THREE.Color(0xff5a2a).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).h;
    for (const id of SIGNATURE) for (const l of getSkillFx(id)!.phases.release!.layers) {
      const { h, s } = new THREE.Color(l.color as number).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
      const gap = Math.min(Math.abs(h - danger), 1 - Math.abs(h - danger));
      if (s > 0.35) expect(gap * 360, `${id} ${l.builder}`).toBeGreaterThan(20);
      if (l.builder === 'groundRing') expect(Number(l.params!.width)).toBeLessThanOrEqual(0.15);
    }
  });
});

describe('E5 · Đông người', () => {
  it('bỏ phần phụ của người lạ trước, rồi tới đồng đội; chiêu của mình và đòn nhắm mình giữ nguyên', () => {
    expect([crowdLevel(CROWD_BUSY), crowdLevel(CROWD_BUSY + 1), crowdLevel(CROWD_PACKED + 1)]).toEqual([0, 1, 2]);
    const layers = ['chính', 'phụ', 'hạt'];
    const kept = (rel: 'self' | 'targetsSelf' | 'party' | 'other', crowd: 0 | 1 | 2) =>
      (['windup', 'release', 'travel', 'impact', 'linger'] as const).reduce((n, phase) => n + crowdLayers(layers, phase, rel, crowd).length, 0);
    for (const c of [0, 1, 2] as const) expect([kept('self', c), kept('targetsSelf', c)]).toEqual([15, 15]);
    expect([kept('party', 0), kept('party', 1), kept('party', 2)]).toEqual([15, 12, 3]);
    expect([kept('other', 0), kept('other', 1), kept('other', 2)]).toEqual([15, 3, 2]);
    for (const rel of ['party', 'other'] as const) expect(crowdLayers(layers, 'release', rel, 2)).toEqual(['chính']);
  });

  it('người khác dùng hết phần của họ thì chiêu của mình vẫn còn chỗ', () => {
    for (const q of ['high', 'low'] as const) {
      const theirs = particleRoom('other', 0, q);
      expect(particleRoom('self', theirs, q)).toBeCloseTo(FX_BUDGET[q].total * FX_BUDGET.reservedSelf);
      expect(objectRoom('other', FX_OBJECTS[q] * 0.6, q)).toBe(false);
      expect(objectRoom('party', FX_OBJECTS[q] * 0.6, q)).toBe(true);
      expect(objectRoom('self', 1e6, q)).toBe(true);
    }
  });

  it.each(['high', 'low'] as const)('20 người tung chiêu dồn dập, mức %s: trong giới hạn, chiêu của mình đủ lớp', (quality) => {
    const s = stage();
    const views = new Map<number, UnitView>();
    for (let id = 1; id <= 21; id++) {
      const root = new THREE.Group();
      root.position.set(id * 2, 0, (id % 5) * 3);
      views.set(id, { id, root, playAttack: vi.fn() } as unknown as UnitView);
    }
    const player = new SkillFxPlayer({ fx: s.fx, hf: getHeightfield(), scene: s.scene, selfId: 1, viewOf: (id) => views.get(id), quality: () => quality, othersFx: () => 'full', partyHas: (id) => id < 6 });
    let mine = 0;
    const layer = vi.spyOn(s.fx, 'layer');
    let top = 0;
    let particles = 0;
    let t = 0;
    for (let frame = 0; frame < 240; frame++, t += 1 / 60) {
      for (let id = 2; id <= 21; id++) if ((frame + id * 3) % 45 === 0) player.onUse({ k: 'use', s: id, d: 1 + (id % 20), sk: SIGNATURE[id % 6] }, t);
      if (frame === 120) {
        const at = s.fx.count;
        layer.mockClear();
        player.onUse({ k: 'use', s: 1, d: 2, sk: 'lt_van_kiem' }, t);
        mine = layer.mock.calls.length;
        expect(at).toBeGreaterThan(5);
      }
      player.update(t);
      s.fx.update(1 / 60);
      top = Math.max(top, s.fx.count);
      particles = Math.max(particles, s.fx.particles);
    }
    expect(mine, 'lớp tụ khí của mình').toBeGreaterThan(0);
    expect(particles).toBeLessThanOrEqual(FX_BUDGET[quality].total);
    // Mỗi lần dựng lớp có thể thêm vài vật thể sau khi đã kiểm tra giới hạn.
    expect(top).toBeLessThan(FX_OBJECTS[quality] * 1.25);
    player.dispose();
  });
});

describe('E7 · Giảm chớp', () => {
  it('sét không tắt bật, điểm lóe mờ đi', () => {
    const look = (soft: boolean) => {
      const s = stage();
      s.fx.soft = soft;
      buildFx(s.fx, ctx('tc_khon_tran'), { builder: 'glint', particles: 0, color: 0xffffff }, full);
      s.fx.lightning(() => new THREE.Vector3(), 0xffffff, 0, 0);
      let blinks = 0;
      let glow = 0;
      let was: boolean | null = null;
      for (let i = 0; i < 17; i++) {
        s.fx.update(1 / 60);
        for (const o of s.scene.children) if (o instanceof THREE.Group && o.children.some((c) => c instanceof THREE.Line)) {
          if (was !== null && was !== o.visible) blinks++;
          was = o.visible;
        }
        s.scene.traverse((o) => void (o instanceof THREE.Sprite && (glow = Math.max(glow, o.material.opacity))));
      }
      return { blinks, glow };
    };
    expect(look(false).blinks).toBeGreaterThan(0);
    expect(look(true).blinks).toBe(0);
    expect(look(true).glow).toBeLessThan(look(false).glow * 0.4);
  });
  it('mọi builder khai báo trong dữ liệu đều có thật', () => {
    for (const id of SIGNATURE) for (const l of getSkillFx(id)!.phases.release!.layers) expect(FX_BUILDERS[l.builder], l.builder).toBeTypeOf('function');
  });
});
