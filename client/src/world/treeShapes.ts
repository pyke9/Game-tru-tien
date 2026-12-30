import * as THREE from 'three';
import { mulberry32 } from '../../../shared/rng';
import { cellUv, type CellId } from './foliageAtlas';

/**
 * Dáng cây lớn: thân thuôn uốn cong, nhánh tách ở nhiều độ cao, rễ nổi, tán ghép từ các thẻ ảnh lá.
 * Đơn vị mét với tỉ lệ 1. Hàm thuần, cùng `seed` cho cùng dáng; `low` là bản xa giữ nguyên cành và khối tán, chỉ bớt thẻ lá.
 */

export interface TreeGeo {
  trunk: THREE.BufferGeometry | null;
  crown: THREE.BufferGeometry | null;
}

type V3 = THREE.Vector3;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Gom đỉnh có vị trí, pháp tuyến, màu và uv. */
class Sink {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  push(p: V3, n: V3, c: THREE.Color, k: number, u: number, v: number): void {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r * k, c.g * k, c.b * k);
    this.uv.push(u, v);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

const MOSS = new THREE.Color(0x6f8a48);

/** Ống theo đường cong, bán kính thuôn từ `r0` tới `r1`; `flare` làm gốc loe ra. */
function tube(s: Sink, pts: readonly V3[], r0: number, r1: number, sides: number, color: THREE.Color, flare = 0, mossTo = 0): void {
  const curve = new THREE.CatmullRomCurve3([...pts]);
  const rings = Math.max(2, pts.length + 1);
  const len = curve.getLength();
  const ring: { p: V3; n: V3; c: THREE.Color; u: number; v: number }[][] = [];
  let side = v3(1, 0, 0);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const at = curve.getPoint(t);
    const dir = curve.getTangent(t);
    side = side.clone().sub(dir.clone().multiplyScalar(side.dot(dir)));
    if (side.lengthSq() < 1e-4) side = v3(0, 0, 1).sub(dir.clone().multiplyScalar(dir.z));
    side.normalize();
    const other = dir.clone().cross(side);
    const rad = r0 + (r1 - r0) * Math.pow(t, 0.8) + flare * Math.pow(1 - t, 6);
    ring.push(Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      // Gốc có múi như bạnh vè, càng lên càng tròn.
      const lobe = 1 + flare * 0.5 * Math.pow(1 - t, 4) * Math.sin(a * 4 + 0.6);
      const p = at.clone().addScaledVector(n, rad * lobe);
      const moss = mossTo > 0 ? THREE.MathUtils.clamp(1 - p.y / mossTo, 0, 1) * (0.35 + 0.65 * Math.max(0, n.y + 0.5 * Math.sin(a * 2 + 1))) : 0;
      return { p, n, c: color.clone().lerp(MOSS, Math.min(0.75, moss)), u: Math.round(Math.max(1, r0 * 5)) * (k / sides), v: (t * len) / 1.8 };
    }));
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
    const [a, b, c, d] = [ring[i][k], ring[i][k + 1], ring[i + 1][k], ring[i + 1][k + 1]];
    for (const q of [a, b, c, c, b, d]) s.push(q.p, q.n, q.c, 1, q.u, q.v);
  }
}

/** Thẻ ảnh lá hai mặt; pháp tuyến lấy từ khối tán nên tán chuyển sáng tối mềm, không lộ mặt phẳng. */
function card(s: Sink, at: V3, right: V3, up: V3, w: number, h: number, normal: V3, shade: (p: V3) => number, color: THREE.Color, cell: CellId, rooted: boolean): void {
  const c = cellUv(cell);
  const corner = (x: number, y: number) => at.clone().addScaledVector(right, x * w).addScaledVector(up, (rooted ? y + 0.5 : y) * h);
  const q = ([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const).map(([x, y]) => ({ p: corner(x, y), u: c.u + (x + 0.5) * c.size, v: c.v + (0.5 - y) * c.size }));
  for (const i of [0, 1, 2, 2, 1, 3]) s.push(q[i].p, normal, color, shade(q[i].p), q[i].u, q[i].v);
}

interface Puff {
  at: V3;
  r: number;
  /** Tỉ lệ dẹt theo chiều đứng. */
  flat: number;
}

/**
 * Tán từ nhiều khối lá: thẻ nằm trên vỏ mỗi khối, thưa ở mặt dưới. Mặt dưới và phía trong tối hơn
 * nên tán có khối dù không có bóng đổ.
 */
function leafCrown(s: Sink, r: () => number, puffs: readonly Puff[], per: number, size: number, cells: readonly CellId[], tint: readonly [number, number]): void {
  const mid = puffs.reduce((a, p) => a.add(p.at), v3(0, 0, 0)).divideScalar(puffs.length);
  const lo = Math.min(...puffs.map((p) => p.at.y - p.r * p.flat));
  const hi = Math.max(...puffs.map((p) => p.at.y + p.r * p.flat));
  const [a, b] = tint.map((c) => new THREE.Color(c));
  puffs.forEach((puff, pi) => {
    const color = a.clone().lerp(b, r());
    for (let i = 0; i < per; i++) {
      // Rải đều trên mặt cầu theo góc vàng, ưu tiên nửa trên.
      const y = 1 - ((i + 0.5) / per) * 1.72;
      const ang = i * 2.39996 + pi * 1.7 + r() * 0.5;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const out = v3(Math.cos(ang) * flat, y, Math.sin(ang) * flat);
      const p = puff.at.clone().add(v3(out.x * puff.r, out.y * puff.r * puff.flat, out.z * puff.r).multiplyScalar(0.72 + r() * 0.16));
      const face = out.clone().add(v3((r() - 0.5) * 1.1, 0.15 + (r() - 0.5) * 0.9, (r() - 0.5) * 1.1)).normalize();
      const right = v3(face.z, 0, -face.x);
      if (right.lengthSq() < 1e-3) right.set(1, 0, 0);
      right.normalize().applyAxisAngle(face, r() * 6.283);
      const up = face.clone().cross(right);
      const normal = out.clone().multiplyScalar(0.7).add(p.clone().sub(mid).normalize().multiplyScalar(0.5)).add(v3(0, 0.25, 0)).normalize();
      const w = size * (0.85 + r() * 0.35);
      const shade = (q: V3) => {
        const high = THREE.MathUtils.clamp((q.y - lo) / (hi - lo), 0, 1);
        const local = THREE.MathUtils.clamp((q.y - puff.at.y) / (puff.r * puff.flat) * 0.5 + 0.5, 0, 1);
        return 0.42 + 0.38 * high + 0.34 * local;
      };
      card(s, p, right, up, w, w, normal, shade, color, cells[(i + pi) % cells.length], false);
    }
  });
}

interface Limb {
  /** Vị trí tách nhánh trên thân (0 gốc, 1 ngọn). */
  t: number;
  ang: number;
  len: number;
  rise: number;
  r: number;
}

/** Thân cong theo `bend`, đầu mỗi nhánh trả về để đặt khối lá. */
function skeleton(s: Sink, r: () => number, h: number, r0: number, bend: number, dir: number, limbs: readonly Limb[], color: number, low: boolean, roots = 0): { tips: V3[]; top: V3; at: (t: number) => V3 } {
  const c = new THREE.Color(color);
  const lean = v3(Math.cos(dir), 0, Math.sin(dir));
  const cross = v3(-lean.z, 0, lean.x);
  const wob = (r() - 0.5) * bend * 0.8;
  // Uốn chữ S: ngả đi rồi kéo ngược lại, ngọn không văng quá xa gốc.
  const pts = [0, 0.22, 0.48, 0.74, 1].map((t) => v3(0, h * t, 0).addScaledVector(lean, bend * Math.sin(t * 2.5)).addScaledVector(cross, wob * Math.sin(t * 5)));
  pts[0].y = -0.35;
  tube(s, pts, r0, r0 * 0.4, low ? 5 : 8, c, r0 * (roots ? 0.9 : 0.55), roots ? 2.2 : 0.9);
  const curve = new THREE.CatmullRomCurve3(pts);
  const tips = limbs.map((l) => {
    const from = curve.getPoint(l.t);
    const out = v3(Math.cos(l.ang), 0, Math.sin(l.ang));
    const tip = from.clone().addScaledVector(out, l.len).add(v3(0, l.rise, 0));
    const knee = from.clone().addScaledVector(out, l.len * 0.5).add(v3(0, l.rise * (0.2 + r() * 0.25), 0));
    tube(s, [from, knee, tip], l.r, l.r * 0.32, low ? 3 : 5, c);
    if (!low) for (const k of [-1, 1]) {
      const a = l.ang + k * (0.6 + r() * 0.4);
      tube(s, [knee.clone().lerp(tip, 0.35), tip.clone().add(v3(Math.cos(a) * l.len * 0.32, l.rise * 0.15 + r() * 0.3, Math.sin(a) * l.len * 0.32))], l.r * 0.42, 0.02, 3, c);
    }
    return tip;
  });
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * 6.283 + r() * 0.5;
    const len = r0 * (2.5 + r() * 1.3);
    const o = (d: number, y: number, turn: number) => v3(Math.cos(a + turn) * d, y, Math.sin(a + turn) * d);
    const w = (r() - 0.5) * 0.5;
    tube(s, [o(r0 * 0.5, r0 * 1.5, 0), o(r0 * 1.7, r0 * 0.5, w * 0.4), o(len * 0.7, 0, w), o(len, -0.75, w * 1.5)], r0 * 0.44, r0 * 0.1, low ? 4 : 6, c, 0, 1.4);
  }
  return { tips, top: pts[4], at: (t) => curve.getPoint(t) };
}

/** Cây lá rộng tán lệch: nhánh dồn về một phía, khối lá to nhỏ khác nhau, chừa khoảng trống ở phía kia. */
function leafy(seed: number, low: boolean, o: { h: number; r0: number; bend: number; limbs: number; reach: number; puff: number; color: number; cells: readonly CellId[]; tint: readonly [number, number]; size: number; roots?: number; per?: number; heavy?: number }): TreeGeo {
  const r = mulberry32(seed * 7919 + 11);
  const wood = new Sink();
  const leaves = new Sink();
  const heavy = o.heavy ?? r() * 6.283;
  const limbs: Limb[] = Array.from({ length: o.limbs }, (_, i) => {
    const ang = heavy + (i % 2 ? 1 : -1) * (0.35 + i * 0.52) + (r() - 0.5) * 0.4;
    const near = Math.cos(ang - heavy) * 0.5 + 0.5;
    return { t: 0.5 + (i / o.limbs) * 0.42, ang, len: o.reach * (0.62 + near * 0.38) * (1 - (i / o.limbs) * 0.25), rise: 0.55 + r() * 0.7 + (i / o.limbs) * 0.5, r: o.r0 * (0.42 - (i / o.limbs) * 0.14) };
  });
  const sk = skeleton(wood, r, o.h, o.r0, o.bend, heavy + Math.PI, limbs, o.color, low, o.roots);
  const puffs: Puff[] = sk.tips.map((t, i) => ({ at: t.clone().add(v3(0, o.puff * 0.25, 0)), r: o.puff * (0.78 + r() * 0.3) * (i % 3 === 2 ? 0.8 : 1), flat: 0.62 + r() * 0.12 }));
  puffs.push({ at: sk.top.clone().add(v3(0, o.puff * 0.35, 0)), r: o.puff * 1.02, flat: 0.72 });
  const per = o.per ?? 20;
  // Bản xa ít thẻ hơn nhưng thẻ to hơn, khối tán giữ nguyên chỗ.
  leafCrown(leaves, r, puffs, low ? Math.round(per * 0.36) : per, low ? o.size * 1.5 : o.size, o.cells, o.tint);
  return { trunk: wood.build(), crown: leaves.build() };
}

export function broadTree(seed: number, low = false): TreeGeo {
  // Biến thể cuối là cổ thụ: thân to, rễ nổi, tán xoè thấp và rộng.
  if (seed % 3 === 2) return ancientTree(seed, low, 0.8);
  return leafy(seed, low, { h: 4.5, r0: 0.3, bend: 0.75, limbs: 5, reach: 1.75, puff: 1.25, color: 0xc4a88a, cells: ['broad', 'broadThin'], tint: [0xa9c08e, 0xf2f0c4], size: 1.45 });
}

/** `heavy` là hướng tán ngả ra (rad); bỏ trống thì theo `seed`. */
export function ancientTree(seed: number, low = false, k = 1, heavy?: number): TreeGeo {
  return leafy(seed, low, { h: 4.3 * k + 0.5, r0: 0.62 * k, bend: 1.25 * k, limbs: 7, reach: 2.5 * k, puff: 1.35 * k + 0.1, color: 0xbda68e, cells: ['broad', 'broadThin'], tint: [0x9cb582, 0xe2e4b2], size: 1.5 * k + 0.1, roots: 7, per: 20, heavy });
}

export function blossomTree(seed: number, low = false): TreeGeo {
  return leafy(seed, low, { h: 3.7, r0: 0.27, bend: 0.95, limbs: 6, reach: 1.85, puff: 1.05, color: 0xa88878, cells: ['blossom'], tint: [0xf6d6de, 0xffffff], size: 1.3, per: 18 });
}

export function mapleTree(seed: number, low = false): TreeGeo {
  return leafy(seed, low, { h: 4.0, r0: 0.25, bend: 0.6, limbs: 5, reach: 1.6, puff: 1.12, color: 0xb08e78, cells: ['maple'], tint: [0xe0b0a0, 0xffffff], size: 1.35 });
}

/** Thông: thân uốn, tán xếp thành từng mâm dẹt rời nhau, mâm trên nhỏ dần. */
export function pineTree(seed: number, low = false): TreeGeo {
  const r = mulberry32(seed * 6007 + 5);
  const wood = new Sink();
  const leaves = new Sink();
  const h = 7.0;
  const n = 9;
  const turn = r() * 6.283;
  const limbs: Limb[] = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { t: 0.3 + t * 0.62, ang: turn + i * 2.3 + (r() - 0.5) * 0.7, len: (1.75 - t * 1.15) * (0.75 + r() * 0.35), rise: 0.12 + r() * 0.25, r: 0.085 - t * 0.045 };
  });
  const sk = skeleton(wood, r, h, 0.27, 0.35 + (seed % 3) * 0.28, turn, limbs, 0xc99c7c, low);
  const [a, b] = [new THREE.Color(0x9fb79a), new THREE.Color(0xf0f0d0)];
  const pad = (at: V3, axis: V3, rad: number, high: number, cards: number) => {
    for (let i = 0; i < cards; i++) {
      const ang = (i / cards) * 6.283 + r() * 0.5;
      const lift = 0.16 + r() * 0.5 + (i % 3 === 0 ? 0.5 : 0);
      const up = v3(Math.cos(ang) * Math.cos(lift), Math.sin(lift), Math.sin(ang) * Math.cos(lift));
      const right = v3(-Math.sin(ang), (r() - 0.5) * 0.5, Math.cos(ang)).normalize();
      const from = at.clone().addScaledVector(axis, (r() - 0.5) * rad * 0.7);
      const normal = up.clone().multiplyScalar(0.45).add(v3(0, 0.8, 0)).normalize();
      const len = rad * (0.95 + r() * 0.35);
      // Đầu lá sáng, gốc lá sát cành tối.
      card(leaves, from, right, up, len * 0.95, len, normal, (p) => 0.48 + 0.34 * high + 0.42 * Math.min(1, p.distanceTo(from) / len), a.clone().lerp(b, r()), i % 2 ? 'pine' : 'pineThin', true);
    }
  };
  const cards = low ? 5 : 10;
  limbs.forEach((l, i) => {
    const root = sk.at(l.t);
    pad(root.clone().lerp(sk.tips[i], 0.72), sk.tips[i].clone().sub(root), 0.95 + l.len * 0.32, i / n, cards);
  });
  pad(sk.top.clone().add(v3(0, -0.35, 0)), v3(0, 0.6, 0), 1.0, 1, low ? 4 : 8);
  return { trunk: wood.build(), crown: leaves.build() };
}

/** Bụi thấp: các nhánh lá toả từ gốc, có khối và hở chân. */
export function bush(seed: number, low = false): TreeGeo {
  const r = mulberry32(seed * 433 + 3);
  const leaves = new Sink();
  const n = low ? 7 : 16;
  const [a, b] = [new THREE.Color(0xd2dfae), new THREE.Color(0xfffbd8)];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * 6.283 * 2 + r() * 0.5;
    const inner = i % 3 === 0;
    const lift = inner ? 1.35 : 0.75 + r() * 0.45;
    const up = v3(Math.cos(ang) * Math.cos(lift), Math.sin(lift), Math.sin(ang) * Math.cos(lift));
    const right = v3(-Math.sin(ang), 0, Math.cos(ang));
    const from = v3(Math.cos(ang) * 0.12, -0.06, Math.sin(ang) * 0.12);
    const h = (low ? 1.55 : 1.4) * (0.7 + r() * 0.45);
    card(leaves, from, right, up, h * 0.95, h, up.clone().multiplyScalar(0.6).add(v3(0, 0.7, 0)).normalize(), (p) => 0.55 + 0.72 * THREE.MathUtils.clamp(p.y / 1.1, 0, 1), a.clone().lerp(b, r()), 'twig', true);
  }
  return { trunk: null, crown: leaves.build() };
}
