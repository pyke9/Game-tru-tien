import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SIM_DT, WATER_LEVEL } from '../shared/constants';
import { episodes } from '../shared/journey';
import { spawnState, stepMovement, type MoveInput, type MoveState } from '../shared/movement';
import { BODY_RADIUS, collidersFor, decorativeRocks, onFloor, onStructure, sightDistance } from '../shared/structures';
import { getHeightfield } from '../shared/terrain';
import { buildings, CAVE_ARCH, LANDING, toWorldXZ } from '../shared/world/buildings';
import { CAVE_PILLARS, CAVE_PILLAR, cavePath, cavePosts, skyRoute } from '../shared/world/routes';
import { OLD_TREE } from '../shared/world/scenery';
import { TRAILS, trailMask } from '../shared/world/trails';
import { computeVegetationSpots } from '../shared/world/vegetationLayout';
import { sites } from '../shared/expeditions';
import { SPAWN_ZONES } from '../shared/data/monsters';
import { LodInstances, LOD_BACK } from '../client/src/world/lodInstances';
import { assignLod, type Lod } from '../client/src/entities/lod';
import { heightTexture } from '../client/src/world/shared';
import { OrbitCamera } from '../client/src/cameraController';

const hf = getHeightfield();
const spots = computeVegetationSpots(hf);
const CAVE = episodes.seal[2];
type P3 = { x: number; y: number; z: number };

/** Tán cây che tầm nhìn: bán kính và khoảng cao của tán theo loài. */
const CROWNS = [
  ...[spots.pine].flat().map((s) => ({ ...s, r: 1.5 * s.s, lo: s.y + 1.8 * s.s, hi: s.y + 7.5 * s.s })),
  ...[spots.broad, spots.blossom, spots.maple].flat().map((s) => ({ ...s, r: 2.6 * s.s, lo: s.y + 2.8 * s.s, hi: s.y + 6.8 * s.s })),
  // Cổ thụ ở khúc cua ngả tán về phía lối đi.
  { x: OLD_TREE.x, z: OLD_TREE.z - 2.2 * OLD_TREE.scale, r: 3 * OLD_TREE.scale, lo: hf.heightAt(OLD_TREE.x, OLD_TREE.z) + 2.8 * OLD_TREE.scale, hi: hf.heightAt(OLD_TREE.x, OLD_TREE.z) + 6.8 * OLD_TREE.scale },
  ...spots.bamboo.map((s) => ({ ...s, r: 1.2 * s.s, lo: s.y, hi: s.y + 8 * s.s })),
].filter((s) => Math.hypot(s.x, s.z) < 260);

function sees(a: P3, b: P3): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const [dx, dy, dz] = [(b.x - a.x) / len, (b.y - a.y) / len, (b.z - a.z) / len];
  if (sightDistance(hf, a.x, a.y, a.z, dx, dy, dz, len) < len - 1.2) return false;
  for (let t = 1; t < len - 0.5; t += 1) if (hf.heightAt(a.x + dx * t, a.z + dz * t) > a.y + dy * t) return false;
  const flat = dx * dx + dz * dz;
  for (const c of CROWNS) {
    const t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / flat;
    if (t <= 0 || t >= len) continue;
    if (Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.r && a.y + dy * t > c.lo && a.y + dy * t < c.hi) return false;
  }
  return true;
}
const eye = (x: number, z: number): P3 => ({ x, y: hf.heightAt(x, z) + 1.6, z });

function walk(s: MoveState, tx: number, tz: number, sec: number): MoveState {
  for (let i = 0; i < sec / SIM_DT && Math.hypot(s.x - tx, s.z - tz) > 0.6; i++) {
    // camYaw sao cho "tiến" là hướng tới đích.
    const inp: MoveInput = { mx: 0, mz: 1, camYaw: Math.atan2(-(tx - s.x), -(tz - s.z)), jump: false, up: false, down: false, fly: false } as MoveInput;
    s = stepMovement(s, inp, { runSpeed: 6, canFly: false } as never, hf);
  }
  return s;
}

describe('F1 · Dẫn đường bằng cảnh vật', () => {
  const marks: P3[] = [
    ...cavePosts().map((p) => ({ x: p.x, z: p.z, y: hf.heightAt(p.x, p.z) + 4.8 })),
    ...CAVE_PILLARS.map((p) => ({ ...p, y: hf.heightAt(p.x, p.z) + CAVE_PILLAR.height + 0.9 })),
  ];

  it('ở mọi chỗ trên đường từ cổng tây luôn thấy mốc phía trước, và các mốc dẫn tới tận cửa động', () => {
    const path = cavePath();
    let done = 0;
    let worst = 0;
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1], path[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d < len; d += 2, done++) {
        const at = eye(a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len);
        // Phía trước nghĩa là gần cửa động hơn tính theo đường đi.
        const ahead = marks.filter((m, k) => k >= marks.length - 2 || cavePosts()[k] && order(m) > done * 2 + 1);
        const near = ahead.filter((m) => sees(at, m)).map((m) => Math.hypot(m.x - at.x, m.z - at.z));
        expect(near.length, `mốc nhìn thấy từ ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`).toBeGreaterThan(0);
        worst = Math.max(worst, Math.min(...near));
      }
    }
    expect(worst).toBeLessThan(40);

    function order(m: P3): number {
      let best = Infinity;
      let at = 0;
      let gone = 0;
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const t = Math.max(0, Math.min(1, ((m.x - a[0]) * (b[0] - a[0]) + (m.z - a[1]) * (b[1] - a[1])) / len ** 2));
        const d = Math.hypot(a[0] + t * (b[0] - a[0]) - m.x, a[1] + t * (b[1] - a[1]) - m.z);
        if (d < best) [best, at] = [d, gone + t * len];
        gone += len;
      }
      return at;
    }
  });

  it('người đi chỉ nhìn mốc, không có mũi tên, vẫn tới cửa động', () => {
    let s = spawnState(hf, -34, 0);
    const seen = new Set<number>();
    const lost: string[] = [];
    for (let step = 0; step < 40 && Math.hypot(s.x - CAVE.x, s.z - CAVE.z) > 7; step++) {
      const at = eye(s.x, s.z);
      // Tới mốc gần nhất còn chưa ghé mà mắt nhìn thấy.
      const next = marks.map((m, i) => ({ i, m, d: Math.hypot(m.x - at.x, m.z - at.z) })).filter((k) => !seen.has(k.i) && sees(at, k.m)).sort((a, b) => a.d - b.d)[0];
      if (!next) {
        lost.push(`${s.x.toFixed(0)}, ${s.z.toFixed(0)}`);
        break;
      }
      seen.add(next.i);
      const l = Math.hypot(at.x - next.m.x, at.z - next.m.z) || 1;
      s = walk(s, next.m.x + ((at.x - next.m.x) / l) * 1.2, next.m.z + ((at.z - next.m.z) / l) * 1.2, 12);
    }
    expect(lost).toEqual([]);
    expect(Math.hypot(s.x - CAVE.x, s.z - CAVE.z)).toBeLessThan(8);
  });

  it('cột đèn không đứng giữa đường hay chỗ diễn ra nhiệm vụ', () => {
    for (const p of cavePosts()) {
      expect(trailMask(p.x, p.z)).toBeLessThan(0.5);
      for (const e of Object.values(episodes)) expect(Math.hypot(e[2].x - p.x, e[2].z - p.z)).toBeGreaterThan(3);
    }
  });
});

describe('F2 · Bộ kiến trúc lắp ghép', () => {
  it('hai công trình dùng chung mảnh nhưng khác dáng', () => {
    const [arch, deck] = buildings(hf).map((b) => new Set(b.parts.map((p) => p.kind)));
    for (const k of ['column', 'beam', 'roof', 'lantern'] as const) expect(arch.has(k) && deck.has(k), k).toBe(true);
    expect(arch.has('stairs')).toBe(false);
    for (const k of ['slab', 'stairs', 'rail'] as const) expect(deck.has(k), k).toBe(true);
  });

  it('đi xuyên cổng lầu cả hai chiều, đâm vào cột thì bị chặn', () => {
    const f = toWorldXZ(CAVE_ARCH, 0, 7);
    const b = toWorldXZ(CAVE_ARCH, 0, -7);
    for (const [from, to] of [[f, b], [b, f]]) {
      const s = walk(spawnState(hf, from.x, from.z), to.x, to.z, 6);
      expect(Math.hypot(s.x - to.x, s.z - to.z)).toBeLessThan(0.7);
    }
    const col = toWorldXZ(CAVE_ARCH, 3.2, 1.2);
    const start = toWorldXZ(CAVE_ARCH, 3.2, 5);
    const s = walk(spawnState(hf, start.x, start.z), col.x, col.z, 4);
    expect(Math.hypot(s.x - col.x, s.z - col.z)).toBeGreaterThan(0.34 + BODY_RADIUS - 0.02);
  });

  it('lên đài đáp bằng cầu thang không cần nhảy, lan can chặn ba mặt, đi xuống lại được', () => {
    const deck = buildings(hf).find((b) => b.id === 'dai_dap')!;
    const top = deck.baseY + 0.9;
    const foot = toWorldXZ(LANDING, 0, 9.5);
    const mid = toWorldXZ(LANDING, 0, 1);
    let s = walk(spawnState(hf, foot.x, foot.z), mid.x, mid.z, 6);
    expect(s.y).toBeCloseTo(top, 2);
    for (const [x, z] of [[8, 0], [-8, 0], [0, -8]]) {
      const out = toWorldXZ(LANDING, x, z);
      const r = walk({ ...s }, out.x, out.z, 3);
      expect(r.y, `lan can phía ${x}, ${z}`).toBeCloseTo(top, 2);
    }
    s = walk(s, foot.x, foot.z, 6);
    expect(Math.hypot(s.x - foot.x, s.z - foot.z)).toBeLessThan(0.7);
    expect(s.y).toBeLessThan(top - 0.3);
  });
});

describe('F3 · Cây, đá, cỏ và công trình', () => {
  it('không có gốc cây trên đường mòn hoặc xuyên công trình', () => {
    for (const [name, list] of Object.entries(spots)) for (const t of list) {
      expect(trailMask(t.x, t.z), `${name} trên đường tại ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`).toBeLessThanOrEqual(0.05);
      expect(onStructure(hf, t.x, t.z, 0.5), `${name} trong công trình tại ${t.x.toFixed(0)}, ${t.z.toFixed(0)}`).toBe(false);
    }
    for (const r of decorativeRocks(hf)) expect(trailMask(r.x, r.z)).toBe(0);
  });

  it('cỏ không mọc xuyên sàn: mọi điểm trên nền và bậc có mặt nạ bằng 1', () => {
    const tex = heightTexture(hf).image.data as Float32Array;
    const w = hf.res + 1;
    const mask = (x: number, z: number) => {
      const [fx, fz] = [(x + hf.half) / hf.step, (z + hf.half) / hf.step];
      const [ix, iz] = [Math.floor(fx), Math.floor(fz)];
      const at = (i: number, k: number) => tex[(k * w + i) * 4 + 2];
      return Math.min(at(ix, iz), at(ix + 1, iz), at(ix, iz + 1), at(ix + 1, iz + 1));
    };
    let n = 0;
    for (const c of collidersFor(hf)) if (c.floor) for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
      const [lx, lz] = [(i / 2) * c.hw * 0.98, (k / 2) * c.hd * 0.98];
      const [x, z] = [c.x + lx * c.cos + lz * c.sin, c.z - lx * c.sin + lz * c.cos];
      if (!onFloor(hf, x, z, 0)) continue;
      n++;
      expect(mask(x, z), `${c.tag} tại ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0.99);
    }
    expect(n).toBeGreaterThan(300);
  });
});

describe('F4 · Đổi mức chi tiết', () => {
  it('camera lắc quanh ngưỡng: cây và đá không đổi hình qua lại', () => {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 200);
    for (let i = 0; i < 200; i++) im.setMatrixAt(i, new THREE.Matrix4().setPosition(43 + (i / 200) * 4, 0, 0));
    const lod = new LodInstances(im, new THREE.InstancedMesh(im.geometry, im.material, 200));
    const range = { far: 45, radius: 240, shadow: 0 };
    lod.update(new THREE.Vector3(), new THREE.Vector3(), range);
    const first = lod.swaps;
    for (let i = 1; i < 40; i++) lod.update(new THREE.Vector3(Math.sin(i) * 2, 0, 0), new THREE.Vector3(), range);
    // Mỗi vật đổi nhiều nhất một lần.
    expect(lod.swaps - first).toBeLessThanOrEqual(200 - first);
    const settled = lod.swaps;
    for (let i = 0; i < 40; i++) lod.update(new THREE.Vector3(Math.sin(i) * 2, 0, 0), new THREE.Vector3(), range);
    expect(lod.swaps).toBe(settled);
    lod.update(new THREE.Vector3(47 - 45 * LOD_BACK + 4, 0, 0), new THREE.Vector3(), range);
    expect(lod.near.count).toBeGreaterThan(0);
  });

  it('người chơi đứng sát ngưỡng giữ nguyên mức', () => {
    for (const edge of [20, 120, 200]) {
      let was: Lod[] = [];
      let swaps = 0;
      for (let i = 0; i < 60; i++) {
        const now = assignLod([edge + Math.sin(i * 1.7) * edge * 0.04], 'high', was);
        if (was.length && now[0] !== was[0]) swaps++;
        was = now;
      }
      expect(swaps, `ngưỡng ${edge} m`).toBeLessThanOrEqual(1);
    }
  });
});

describe('F6 · Camera cận chiến', () => {
  const run = (x: number, z: number, yaw: number, opts: { bodies?: { x: number; z: number; r: number; top: number }[]; y?: number } = {}) => {
    const cam = new THREE.PerspectiveCamera();
    const o = new OrbitCamera(cam, hf);
    o.bodies = opts.bodies ?? [];
    o.yaw = yaw;
    const at = new THREE.Vector3(x, opts.y ?? hf.heightAt(x, z), z);
    for (let i = 0; i < 90; i++) o.update(at, 1 / 60, false);
    return { o, cam, at };
  };

  it('ở chân tường, trong cửa và quanh công trình: không vật dày nào nằm giữa camera và nhân vật', () => {
    let pulled = 0;
    let blind = 0;
    let angles = 0;
    const places = [[53, 9.5], [53, -6], [62, 12.5], [-31.5, 4.4], [-31.5, 0], [CAVE_ARCH.x, CAVE_ARCH.z], [14, 38]];
    for (const [x, z] of places) for (let k = 0; k < 24; k++) {
      const floor = Math.max(...collidersFor(hf).filter((c) => c.floor && Math.hypot(c.x - x, c.z - z) < c.reach && onFloor(hf, x, z, 0)).map((c) => c.top), hf.heightAt(x, z));
      const { o, cam, at } = run(x, z, (k / 24) * Math.PI * 2, { y: Math.min(floor, hf.heightAt(x, z) + 4) });
      const f = at.clone().setY(at.y + 1.6);
      const d = cam.position.clone().sub(f);
      const len = d.length();
      d.normalize();
      expect(sightDistance(hf, f.x, f.y, f.z, d.x, d.y, d.z, len), `${x}, ${z}, góc ${k}`).toBeGreaterThanOrEqual(Math.min(len, 0.12) === len ? 0 : len - 1e-6);
      if (o.reach < 9) pulled++;
      if (o.reach < 1.3) blind++;
      angles++;
      // Hướng đi theo `yaw`: camera thu gần không đổi hướng điều khiển.
      expect(Math.atan2(d.x, d.z)).toBeCloseTo(Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw)), 3);
    }
    expect(pulled).toBeGreaterThan(10);
    // Gần như luôn thấy được nhân vật; còn lại là góc kẹt giữa tường và mái.
    expect(blind / angles, `${blind}/${angles}`).toBeLessThan(0.05);
  });

  it('boss áp sát sau lưng: camera ở trước thân boss, không chui vào trong', () => {
    const boss = { x: 0, z: 26, r: 2.2, top: hf.heightAt(0, 26) + 6 };
    const { o, cam } = run(0, 20, 0, { bodies: [boss] });
    expect(o.reach).toBeGreaterThanOrEqual(3);
    expect(Math.hypot(cam.position.x - boss.x, cam.position.z - boss.z)).toBeGreaterThan(boss.r);
  });

  it('hết vật chắn thì lùi ra từ từ, không giật', () => {
    const { o, at } = run(0, 20, 0, { bodies: [{ x: 0, z: 26, r: 2.2, top: 99 }] });
    o.bodies = [];
    let last = o.reach;
    for (let i = 0; i < 120; i++) {
      o.update(at, 1 / 60, false);
      expect(o.reach - last).toBeLessThan(0.7);
      last = o.reach;
    }
    expect(last).toBeCloseTo(10, 1);
  });
});

describe('F7 · Đường bay khám phá', () => {
  const route = skyRoute(hf);
  it('đốm linh khí luôn trên mặt đất và mặt nước, đốm sau nhìn thấy được từ đốm trước', () => {
    for (const w of route) expect(w.y - Math.max(hf.heightAt(w.x, w.z), WATER_LEVEL)).toBeGreaterThan(5);
    for (const leg of ['out', 'secret', 'back'] as const) {
      const l = route.filter((w) => w.leg === leg);
      for (let i = 1; i < l.length; i++) expect(sees(l[i - 1], l[i]), `${leg} ${i}`).toBe(true);
    }
  });

  it('đường đi qua đài đáp và tới sát rương trong hang; đường về dẫn tới cổng tây', () => {
    const last = (leg: string) => route.filter((w) => w.leg === leg).at(-1)!;
    expect(Math.hypot(last('out').x - LANDING.x, last('out').z - LANDING.z)).toBeLessThan(2);
    expect(Math.hypot(last('secret').x - sites.chest[0], last('secret').z - sites.chest[1])).toBeLessThan(8);
    expect(Math.hypot(last('back').x + 46, last('back').z - 8)).toBeLessThan(22);
    // Đứng trên đài thấy ngay chặng kế tiếp và đường quay về bằng chính chặng đã bay.
    const deck = { x: LANDING.x, z: LANDING.z + 2, y: buildings(hf)[1].baseY + 2.5 };
    expect(route.filter((w) => w.leg === 'secret').slice(0, 3).filter((w) => sees(deck, w)).length).toBeGreaterThanOrEqual(2);
    expect(route.filter((w) => w.leg === 'out').slice(-3).some((w) => sees(deck, w))).toBe(true);
  });

  it('công trình mới không nằm trong bãi quái', () => {
    for (const b of buildings(hf)) for (const z of SPAWN_ZONES) expect(Math.hypot(b.x - z.x, b.z - z.z)).toBeGreaterThan(z.radius + 6);
    expect(TRAILS.at(-1)!.id).toBe('trail_cua_dong');
  });
});
