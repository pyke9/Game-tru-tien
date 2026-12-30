// Hai bộ trang phục nguyên bản cho đệ tử Lăng Tiêu, mỗi bộ tách áo, vai, đai, tà để thay từng phần.
// Vân Lộ: vải nhẹ, vân kiên bốn cánh, đai lụa có ngọc bội, bốn dải tà dài. Huyền Nhạc: áo ngắn bó tay, giáp vai ba lớp, đai bản, giáp đùi ghép phiến.
// Vải lấy từ thân áo "Old Wizard" (vinish.dev, CC BY 4.0) nắn theo đúng khớp của từng dáng người; hoa văn vẽ mới bằng công thức.
// Dùng: node tools/models/outfits.mjs <thư mục file gốc> nam|nu, rồi node tools/models/pack.mjs trang_phuc_nam trang_phuc_nu
import * as L from './lib.mjs';
import { kit } from './kit.mjs';
const { clamp, smooth, mix3 } = L, TAU = Math.PI * 2;
const SRC = process.argv[2], FEMALE = process.argv[3] === 'nu', ID = FEMALE ? 'nu_lang_tieu' : 'nam_lang_tieu', OUT = `client/public/models/trang_phuc_${FEMALE ? 'nu' : 'nam'}.glb`;
const { open, doc, joints, REST, wizardRest, take, robe0, bring, clip, renew, wrap, pixels, cloth, stick, items, side, collar, drape, armY, armZ, write, texture } = await kit(SRC, ID, FEMALE);
const J = (n) => REST[joints.indexOf(n)], yw = 1.0 + (REST[3][1] - wizardRest[3][1]), wrist = J('LeftHand')[0], armX = J('LeftArm')[0], top = 1.475 + (FEMALE ? 0 : 0.025);
const GOLD = [196, 152, 78], BRIGHT = [232, 196, 122], INK = [40, 41, 46], PALE = [240, 238, 232];
const lin = (v) => { const c = clamp(v / 255); return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
/** Vải nhuộm được: nền xám, thêu vàng; ghi độ sáng nền và màu mặc định cho game. */
const dyed = async (name, parts, size, shade, base, trim) => {
  let sum = 0, n = 0;
  const m = await cloth(name, parts, size, (p, i) => { const c = shade(p, i), l = lin(c[0]) * 0.3 + lin(c[1]) * 0.59 + lin(c[2]) * 0.11; if ((c[0] - c[2]) / (Math.max(...c) + 1) < 0.15 && l < 0.4) { sum += l; n++; } return c; });
  return m.setExtras({ dye: { level: Math.round((sum / n) * 1e4) / 1e4, base, trim } });
};

// ---- Hoa văn vẽ bằng công thức
/** Như ý vân: ba vòng mây lồng nhau trên một dải sóng. Trả 0..1. */
const cloud = (u, v) => {
  const x = u - Math.floor(u), r = (cx, cy, R) => Math.abs(Math.hypot(x - cx, v - cy) - R), near = (...d) => Math.min(...d), inside = (cx, cy, R) => Math.hypot(x - cx, v - cy) < R;
  const a = inside(0.5, 0.6, 0.23), lobe = near(r(0.5, 0.6, 0.23), r(0.5, 0.6, 0.12), a ? 9 : r(0.24, 0.4, 0.19), a ? 9 : r(0.76, 0.4, 0.19), r(0.24, 0.4, 0.09), r(0.76, 0.4, 0.09));
  const tail = Math.abs(v - 0.12 - 0.05 * Math.sin(x * TAU));
  return smooth(0.045, 0.018, Math.min(lobe, tail));
};
/** Non cao: ba lớp sống núi gấp khúc, đỉnh lệch nhau. */
const ridge = (u, v) => {
  const tri = (x) => 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1), h = (x, k) => 0.2 + 0.24 * k + 0.34 * tri(x + k * 0.37) * (0.75 + 0.25 * tri(x * 3 + k)); let m = 0;
  for (const k of [0, 1, 2]) m = Math.max(m, smooth(0.05, 0.02, Math.abs(v - h(u, k))) * (k && v < h(u, k - 1) ? 0 : 1));
  return m;
};
const ang = (p) => Math.atan2(p[0], p[2]), PLAIN = 92;
/** Nền vải yên, chỉ có sợi dệt rất nhẹ. */
const weave = (p) => PLAIN * (0.97 + 0.03 * Math.sin(p[1] * 900) * Math.sin((p[0] + p[2]) * 700));
const hemmed = (e, w) => (e < 0.006 || (e > w && e < w + 0.004) ? BRIGHT : e < w ? INK : null);

// ---- Dáng áo
const gown = ({ waist, flare, bust = 0, sleeve, girth = 0 }) => ([x, y, z]) => {
  const a = Math.abs(x);
  if (a > armX + 0.05 && y > 1.1) { const k = 1 + sleeve * smooth(armX + 0.1, wrist + (sleeve > 0 ? 0.08 : -0.06), a); return [x, armY + (y - armY) * k, armZ + (z - armZ) * k]; }
  const k = 1 - waist * Math.exp(-(((y - yw - 0.07) / 0.1) ** 2)) + flare * smooth(0.95, 0.15, y) + girth * smooth(0.7, 1.1, y) * smooth(1.5, 1.36, y);
  return [x * k, y, z * k + (z > 0 ? bust * Math.exp(-(((y - yw - 0.25) / 0.06) ** 2)) * Math.exp(-(((a - 0.065) / 0.05) ** 2)) : 0)];
};
const shape = (o) => renew(L.mapPos(drape(L.clonePart(robe0)), gown(FEMALE ? { waist: 0.2, flare: 0.16, bust: 0.03, ...o } : { waist: 0.09, flare: 0.06, girth: 0.01, ...o })));
const loose = shape({ sleeve: 0.12 }), tight = shape({ sleeve: -0.36, flare: FEMALE ? 0.12 : 0.04 });
const isArm = (p) => Math.abs(p[0]) > armX + 0.06 && p[1] > 1.1;
/** Khoảng cách từ thân: tà, giáp đùi nằm ngoài mọi lớp áo của cả bộ mới lẫn áo cũ. */
const over = (p) => 0.026 + 0.026 * smooth(yw, 0.6, p[1]);

/** Gom tam giác của thân áo để bắn tia. */
const solid = (body) => { const t = []; for (let i = 0; i < body.idx.length; i += 3) t.push([body.idx[i], body.idx[i + 1], body.idx[i + 2]]); return { body, t }; };
/** Điểm chạm xa nhất của tia với thân (không quá `far`), kèm trọng số xương ở đó. */
const hit = ({ body, t }, o, d, far) => {
  const P = body.pos; let best = -1, tri = null, bu = 0, bv = 0;
  for (const q of t) {
    const [a, b, c] = q.map((i) => i * 3), e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-4 || u > 1.0001) continue;
    const k = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * k[0] + d[1] * k[1] + d[2] * k[2]) / det; if (v < -1e-4 || u + v > 1.0001) continue;
    const r = (e2[0] * k[0] + e2[1] * k[1] + e2[2] * k[2]) / det; if (r > best && r < far) { best = r; tri = q; bu = u; bv = v; }
  }
  if (!tri) return null;
  const w = new Map(); tri.forEach((i, n) => { const m = [1 - bu - bv, bu, bv][n]; for (let k = 0; k < 4; k++) if (body.weights[i * 4 + k]) w.set(body.joints[i * 4 + k], (w.get(body.joints[i * 4 + k]) ?? 0) + m * body.weights[i * 4 + k]); });
  return { r: best, w };
};
/**
 * Mảnh may theo thân: lưới `nu` × `nv` bắn tia ra tìm mặt áo rồi làm mịn, nên mép luôn thẳng và không rách.
 * `ray(u, v)` trả gốc và hướng tia; `out` là khoảng cách tới áo; `ring` nối kín vòng; `d` là bề dày.
 */
const shell = (sol, { nu, nv, ray, out, uv, far = 0.5, ring = false, d = 0.005, iron = 3 }) => {
  const make = (NU, NV, depth) => {
    const cols = ring ? NU : NU + 1, G = [], at = (i, j) => G[j * cols + (ring ? (i + NU) % NU : clamp(i, 0, NU))];
    for (let j = 0; j <= NV; j++) for (let i = 0; i < cols; i++) { const { o, dir } = ray(i / NU, j / NV), l = Math.hypot(...dir), n = dir.map((v) => v / l); G.push({ o, n, u: i / NU, v: j / NV, h: hit(sol, o, n, far) }); }
    for (let k = 0; k < 6; k++) for (let j = 0; j <= NV; j++) for (let i = 0; i < cols; i++) { const g = at(i, j); if (g.h) continue; const s = [at(i - 1, j), at(i + 1, j), at(i, Math.max(0, j - 1)), at(i, Math.min(NV, j + 1))].find((x) => x.h && x !== g); if (s) g.h = { r: s.h.r, w: new Map(s.h.w) }; }
    for (const g of G) g.min = g.h.r;
    for (let k = 0; k < iron; k++) { const nr = G.map((g, m) => { const i = m % cols, j = Math.floor(m / cols), s = [at(i - 1, j), at(i + 1, j), at(i, Math.max(0, j - 1)), at(i, Math.min(NV, j + 1))]; return { r: Math.max(g.min, (g.h.r + s.reduce((q, x) => q + x.h.r, 0)) / 5), s }; }), nw = nr.map(({ s }, m) => { const w = new Map(); for (const x of [G[m], ...s]) for (const [b, q] of x.h.w) w.set(b, (w.get(b) ?? 0) + q / 5); return w; }); G.forEach((g, m) => { g.h = { r: nr[m].r, w: nw[m] }; }); }
    const pos = [], tex = [], jo = [], we = [], idx = [], faces = depth ? 2 : 1;
    const put = (i, j, sink) => { const g = at(i, j), r = g.h.r + out(g.u, g.v) - sink, u = ring ? i / NU : g.u, top4 = [...g.h.w].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top4.reduce((q, x) => q + x[1], 0); pos.push(...g.o.map((c, k) => c + g.n[k] * r)); tex.push(...uv(u, g.v)); for (let k = 0; k < 4; k++) { jo.push(top4[k]?.[0] ?? 0); we.push((top4[k]?.[1] ?? 0) / sum); } return pos.length / 3 - 1; };
    for (let f = 0; f < faces; f++) { const b = pos.length / 3; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) put(i, j, f * depth); for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = b + j * (NU + 1) + i, c = a + NU + 1; idx.push(...(f ? [a, a + 1, c, a + 1, c + 1, c] : [a, c, a + 1, a + 1, c, c + 1])); } }
    if (depth) { const edge = (list) => { const b = pos.length / 3; for (const [i, j] of list) { put(i, j, 0); put(i, j, depth); } for (let k = 0; k + 1 < list.length; k++) { const a = b + k * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }, R = (n) => Array.from({ length: n + 1 }, (_, i) => i);
      edge(R(NU).map((i) => [i, NV])); edge(R(NU).map((i) => [NU - i, 0])); if (!ring) { edge(R(NV).map((j) => [0, j])); edge(R(NV).map((j) => [NU, NV - j])); } }
    const p = { pos: new Float32Array(pos), uv: new Float32Array(tex), joints: new Float32Array(jo), weights: new Float32Array(we), idx: new Uint32Array(idx) };
    // Chiều mặt: mặt đầu tiên phải hướng ra ngoài
    const [a, b, c] = p.idx, v = (i) => pos.slice(i * 3, i * 3 + 3), e = v(b).map((x, k) => x - v(a)[k]), g = v(c).map((x, k) => x - v(a)[k]), n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], dir = ray(0, 0).dir;
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) for (let i = 0; i < p.idx.length; i += 3) [p.idx[i], p.idx[i + 1]] = [p.idx[i + 1], p.idx[i]];
    p.nor = facet(p); return p;
  };
  const full = make(nu, nv, d); full.low = make(Math.max(2, Math.round(nu / 2)), Math.max(1, Math.round(nv / 2)), 0); return full;
};
/** Pháp tuyến theo chỉ số đỉnh: mặt ngoài, mép và mặt trong tách riêng nên cạnh vải vẫn sắc. */
const facet = (p) => { const n = new Float32Array(p.pos.length), P = p.pos; for (let i = 0; i < p.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => p.idx[i + k] * 3), e = [0, 1, 2].map((k) => P[b + k] - P[a + k]), g = [0, 1, 2].map((k) => P[c + k] - P[a + k]), m = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[q + k] += m[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; } return n; };
const bareJoin = (l) => L.joinParts(l.map((x) => ({ pos: x.pos, nor: x.nor, uv: x.uv, joints: x.joints, weights: x.weights, idx: x.idx })));
const sew = (list) => { const p = bareJoin(list); p.low = bareJoin(list.map((x) => x.low ?? x)); return p; };
/** Tia ngang quanh trục thân ở góc `a`, cao `y`. */
const around = (a, y) => ({ o: [0, y, -0.02], dir: [Math.sin(a), 0, Math.cos(a)] });
/** Dải tà: tâm ở góc `a0` quanh hông, nửa bề ngang `w` mét, nhọn dần ở gấu (`tip`). */
const strip = (sol, a0, w, y1, y0, tip, out, box = [0, 1], nv = 22) => shell(sol, { nu: 8, nv, d: 0.0045, iron: 8,
  ray: (u, v) => { const s = u * 2 - 1, y = y1 + (y0 + tip * Math.abs(s) ** 1.4 - y1) * v, r = 0.17 + 0.16 * smooth(1.0, 0.1, y); return around(a0 + (s * w * (1 + 0.28 * v)) / r, y); },
  out: (u, v) => (over([0, y1 + (y0 - y1) * v]) + out) * (0.62 + 0.38 * smooth(0, 0.16, v)) + 0.004 * Math.sin(u * Math.PI), uv: (u, v) => [0.01 + u * 0.98, box[0] + (0.01 + v * 0.98) * (box[1] - box[0])] });
/** Mặt trước xa nhất của thân tại (x, y). */
const front = (sol, x, y) => hit(sol, [x, y, -0.02], [0, 0, 1], 0.6)?.r - 0.02;
const painted = async (name, W, H, f, rough, metal, dye) => { const m = doc.createMaterial(name).setBaseColorTexture(await pixels(name + '_c', W, H, f)).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(true); return dye ? m.setExtras({ dye }) : m; };

const LOOSE = solid(loose), TIGHT = solid(tight);

/** Vạt áo: từ góc `a0` tới `a1` quanh hông, mép mở dần `open` radian xuống gấu; giữ nếp gấp của áo gốc. */
const skirtOf = (sol, a0, a1, open0, open1, y1, y0, nu, out = 0.006, dip = 0) => shell(sol, { nu, nv: 16, iron: 1, d: 0.003, ray: (u, v) => around(a0 + open0 * v + (a1 - open1 * v - a0 - open0 * v) * u, y1 + (y0 - y1) * v - dip * v * Math.abs(u * 2 - 1) ** 2), out: () => out, uv: (u, v) => [0.004 + u * 0.992, 0.004 + v * 0.992] });

// ==== Bộ Vân Lộ ====
{
  const slit = (p) => (p[2] > 0 && p[1] < yw + 0.02 ? Math.abs(p[0]) - 0.012 - 0.1 * (yw + 0.02 - p[1]) : 9), hem = (p) => p[1] - 0.034, end = L.bounds(robe0).max[0];
  const robe = renew(L.inflate(clip(loose, (p) => p[1] - yw - 0.03), ([, y]) => 0.004 + 0.008 * smooth(yw, 0.5, y))), lining = shell(LOOSE, { nu: 30, nv: 12, iron: 1, d: 0, ray: (u, v) => around((u - 0.5) * 2.9, yw + 0.02 - (yw - 0.05) * v), out: () => -0.014, uv: (u, v) => [u, v] });
  const neck = { top, waist: yw + 0.02, w: 0.038, trim: BRIGHT, inner: PALE, body: INK };
  const mat = await dyed('Van_ao', [robe], 1024, (p) => {
    const c = collar(p, neck); if (c) return c;
    if (isArm(p)) { const e = end - Math.abs(p[0]), t = hemmed(e, 0.05); if (t) return t === INK ? mix3(INK, BRIGHT, cloud(Math.atan2(p[1] - armY, p[2] - armZ) * 1.6, e / 0.05)) : t; return Array(3).fill(weave(p)); }
    const s = hemmed(slit(p), 0.02); if (s && p[1] < yw) return s;
    const h = hem(p), k = cloud((ang(p) / TAU) * 16, clamp(h / 0.1)); if (h < 0.006 || (h > 0.1 && h < 0.105)) return BRIGHT;
    return mix3(Array(3).fill(weave(p) * (h < 0.1 ? 0.62 : 1)), GOLD, h < 0.1 ? k : 0);
  }, 0x7fb6d8, 0xdcc084);
  const lot = await painted('Van_lot', 256, 256, (x, y) => PALE.map((c) => c * (0.93 + 0.05 * Math.sin((x / 256) * 130)) * (y > 236 ? 0.9 : 1)), 0.85, 0);
  const vat = skirtOf(LOOSE, 0.16, TAU - 0.16, 0.3, 0.3, yw + 0.05, 0.055, 72), vatMat = await painted('Van_vat', 1024, 512, (x, y) => {
    const u = x / 1024, v = y / 512, e = Math.min(u, 1 - u) * 1.9, h = (1 - v) * 0.96;
    for (const d of [e, h * 0.9]) if (d < 0.006) return BRIGHT;
    if (e < 0.022) return INK; if (e < 0.027 || (h > 0.115 && h < 0.121)) return BRIGHT;
    if (h < 0.115) return mix3([58, 59, 62], GOLD, cloud(u * 17, clamp((h - 0.008) / 0.1))); return Array(3).fill(PLAIN * (0.97 + 0.05 * Math.sin(u * 230)));
  }, 0.85, 0, { level: 0.107, base: 0x7fb6d8, trim: 0xdcc084 });
  items.push(['Van_ao', robe, mat, 0.72], ['Van_ao_vat', vat, vatMat, 1], ['Van_ao_lot', lining, lot, 1]);

  // Vân kiên: bốn cánh mây phủ trước, sau và hai vai, hai lớp chồng nhau; tia tỏa từ giữa ngực nên cánh ôm theo vai
  const petal = (len, lift) => shell(LOOSE, { nu: 64, nv: 9, ring: true, far: 0.3, iron: 5, d: 0.005,
    ray: (u, v) => { const a = u * TAU, wide = Math.abs(Math.sin(a)), lobe = Math.abs(Math.cos(a * 2)) ** 0.55, edge = (len - 0.34 * wide ** 2) * (0.8 + 0.2 * lobe), f = 0.5 + (edge - 0.5) * v; return { o: [0, top - 0.17, -0.025], dir: [Math.sin(a) * Math.sin(f), Math.cos(f), Math.cos(a) * Math.sin(f)] }; },
    out: (u, v) => lift + 0.012 * v ** 2, uv: (u, v) => [u, 0.02 + v * 0.96] });
  const vai = await painted('Van_vai', 1024, 128, (X, Y) => { const u = X / 1024, d = 1 - Y / 128; if (d < 0.05 || (d > 0.17 && d < 0.2)) return BRIGHT; if (d < 0.17) return INK; if (d < 0.58) return mix3([74, 75, 80], GOLD, cloud(u * 20, clamp((d - 0.2) / 0.38))); if (d < 0.61) return GOLD; return Array(3).fill(PLAIN * (0.86 + 0.2 * d)); }, 0.7, 0, { level: 0.09, base: 0x35589c, trim: 0xe0c284 });
  items.push(['Van_vai', sew([petal(1.62, 0.026), petal(1.22, 0.04)]), vai, 1]);

  // Đai lụa rộng có nút buộc, hai đầu dải và ngọc bội
  const girdle = (sol, y0, y1, out, box, d) => shell(sol, { nu: 40, nv: 4, ring: true, iron: 10, d, ray: (u, v) => around(u * TAU, y1 + (y0 - y1) * v), out: (u, v) => out + 0.006 * Math.sin(v * Math.PI), uv: (u, v) => [box[0] + u * box[1], box[2] + v * box[3]] });
  const belt = girdle(LOOSE, yw + 0.005, yw + 0.115, 0.046, [0, 1, 0.01, 0.48], 0.006), tails = [0.34, 0.5].map((a, i) => strip(LOOSE, a, 0.019, yw + 0.03, 0.62 - i * 0.07, -0.03, 0.012, [0.53, 1], 12));
  const dai = await painted('Van_dai', 1024, 256, (x, y) => {
    if (y >= 130) { const v = (y - 132) / 120, u = Math.min(x, 1023 - x) / 1024; return u < 0.06 ? BRIGHT : v > 0.72 ? mix3([210, 214, 220], GOLD, cloud(x / 1024, clamp((v - 0.72) / 0.27))) : [214, 218, 224]; }
    const v = y / 128, k = cloud((x / 1024) * 18, clamp((v - 0.22) / 0.56)); return v < 0.06 || v > 0.94 ? BRIGHT : v < 0.12 || v > 0.88 ? INK : mix3([206, 212, 220], GOLD, v > 0.2 && v < 0.8 ? k : 0);
  }, 0.5, 0);
  items.push(['Van_dai', sew([belt, ...tails]), dai, 1]);
  const wiz = await open('old-wizard'), gem = await bring(wiz, 'Leather', 256, 'Van_ngoc'), cl = take(wiz, 'Clasp'), b = L.bounds(cl), at = (x, y, s, up) => L.mapPos(L.clonePart(cl), (p) => [x + (p[0] - b.mid[0]) * s, y + (p[1] - b.mid[1]) * s, front(LOOSE, x, y) + up + (p[2] - b.mid[2]) * s * 0.8]);
  const jade = stick(L.joinParts([at(0.082, yw + 0.055, 1.35, 0.069), at(0.105, yw - 0.075, 1.1, 0.055)]), 'Spine'); items.push(['Van_dai_ngoc', jade, gem, 0.8]);

  // Bốn dải tà dài: vải trơn, hoa văn dồn ở gấu
  const ta = [-0.3, 0.3, -1.45, 1.45].map((a, i) => strip(LOOSE, a, i < 2 ? 0.05 : 0.062, yw + 0.04, i < 2 ? 0.2 : 0.3, 0.075, i < 2 ? 0.004 : 0));
  const taMat = await painted('Van_ta', 256, 1024, (x, y) => { const u = Math.min(x, 255 - x) / 128, v = y / 1024, e = u; if (e < 0.05 || (e > 0.17 && e < 0.2)) return BRIGHT; if (e < 0.17) return INK; const h = clamp((v - 0.62) / 0.3), rows = h * 3, k = h > 0 && h < 1 ? cloud(x / 128 + Math.floor(rows) * 0.5, rows - Math.floor(rows)) : 0; return mix3(Array(3).fill(PLAIN * (1.05 - 0.3 * smooth(0.45, 0.75, v))), GOLD, k * smooth(0.6, 0.72, v)); }, 0.75, 0, { level: 0.1, base: 0x35589c, trim: 0xe0c284 });
  items.push(['Van_ta', sew(ta), taMat, 1]);
}

// ==== Bộ Huyền Nhạc ====
{
  const slit = (p) => (p[1] < yw ? Math.min(Math.abs(p[0]) - 0.006 - 0.14 * (yw - p[1]), 9) : 9), slits = (p) => (p[2] > -0.02 ? slit(p) : p[1] < yw - 0.1 ? Math.abs(p[0]) - 0.004 - 0.1 * (yw - 0.1 - p[1]) : 9), H = 0.42, hem = (p) => p[1] - H - 0.05 * smooth(0.05, 0.16, Math.abs(p[0])), end = wrist - 0.05;
  const coat = renew(L.inflate(clip(tight, (p) => p[1] - yw - 0.02, (p) => (p[1] > 1.1 ? end - Math.abs(p[0]) : 9)), 0.005)), skirt = shell(TIGHT, { nu: 40, nv: 9, ring: true, iron: 1, d: 0, ray: (u, v) => around(u * TAU, yw + 0.02 - (yw - H - 0.07) * v), out: () => -0.012, uv: (u, v) => [u, v] });
  const neck = { top, waist: yw + 0.02, w: 0.046, trim: GOLD, inner: [150, 152, 158], body: [30, 31, 36] };
  const mat = await dyed('Nhac_ao', [coat], 1024, (p) => {
    const c = collar(p, neck); if (c) return c;
    if (isArm(p)) return Array(3).fill(weave(p) * 0.92);
    const e = Math.min(hem(p), slits(p)), t = e < 0.005 || (e > 0.024 && e < 0.028) ? GOLD : e < 0.024 ? [30, 31, 36] : null; if (t) return t;
    const h = clamp((hem(p) - 0.028) / 0.13), k = h > 0 && h < 1 ? ridge((ang(p) / TAU) * 14, h) : 0;
    // Đường chần thẳng đứng trên thân
    const q = Math.abs((((ang(p) / TAU) * 28) % 1 + 1) % 1 - 0.5) > 0.485 && p[1] > yw + 0.12 && !isArm(p) ? 0.8 : 1; return mix3(Array(3).fill(weave(p) * q), GOLD, k * 0.9);
  }, 0x3b4660, 0xd8b478);
  const lot = await painted('Nhac_lot', 256, 256, (x, y) => (y > 238 ? GOLD : y > 230 ? [20, 20, 24] : [44, 45, 52].map((c) => c * (0.85 + 0.2 * Math.sin((x / 256) * TAU * 26)))), 0.9, 0);
  const vat = sew([[0.03, 1.5, 0.2, 0], [TAU - 1.5, TAU - 0.03, 0, 0.2], [1.56, 3.1, 0, 0.22], [TAU - 3.1, TAU - 1.56, 0.22, 0]].map(([a, b, p, q]) => skirtOf(TIGHT, a, b, p, q, yw + 0.04, H + 0.03, 20, 0.006, 0.03))), vatMat = await painted('Nhac_vat', 512, 512, (x, y) => {
    const u = x / 512, v = y / 512, e = Math.min(u, 1 - u) * 0.42, h = (1 - v) * 0.6, d = Math.min(e, h); if (d < 0.006) return GOLD; if (d < 0.024) return [30, 31, 36]; if (d < 0.029) return GOLD;
    return mix3(Array(3).fill(PLAIN * (0.95 + 0.05 * Math.sin(u * 90))), GOLD, h < 0.16 ? ridge(u * 3 + 0.2, clamp((h - 0.03) / 0.13)) * 0.9 : 0);
  }, 0.85, 0, { level: 0.105, base: 0x3b4660, trim: 0xd8b478 });
  // Quần gọn dưới áo ngắn: ống nam dừng trong miệng ủng cao, ống nữ xuống tới giày thấp
  const legs = L.inflate(L.filterPart(take(await open(FEMALE ? 'woman-casual' : 'man-casual'), 'Jeans'), (m) => m[1] < 0.8), -0.012), quan = FEMALE ? legs : clip(legs, (p) => p[1] - 0.34); quan.uv = null;
  const quanMat = doc.createMaterial('Nhac_quan').setBaseColorFactor([0.022, 0.024, 0.036, 1]).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  items.push(['Nhac_ao', coat, mat, 0.72], ['Nhac_ao_vat', vat, vatMat, 1], ['Nhac_ao_quan', quan, quanMat, 0.3], ['Nhac_ao_lot', skirt, lot, 1]);
  const ranger = await open('forest-ranger'), cuff = await bring(ranger, 'Leather', 512, 'Nhac_tay'); cuff.setBaseColorFactor([0.42, 0.4, 0.46, 1]);
  items.push(['Nhac_ao_tay', L.joinParts(['Bracer_L', 'Bracer_R'].map((n) => L.mapPos(take(ranger, n), ([x, y, z]) => [x, armY + (y - armY) * 1.06, armZ + (z - armZ) * 1.06]))), cuff, 0.5]);

  /** Phiến thép: nền xám có vệt rèn, viền đồng, sống núi khắc ở giữa, đinh hai góc. `u`, `v` 0..1. */
  const plate = (u, v, n, etch) => {
    const X = (u * n) % 1, e = Math.min(X * 1.4, (1 - X) * 1.4, (1 - v) * 0.9, v * 1.4), s = 0.8 + 0.26 * v + 0.05 * Math.sin(u * 420 + Math.sin(v * 30) * 2);
    if (Math.hypot((X - 0.13) * 1.4, v - 0.24) < 0.05 || Math.hypot((X - 0.87) * 1.4, v - 0.24) < 0.05) return BRIGHT;
    if (e < 0.02) return [22, 23, 28]; if (e < 0.085) return GOLD.map((c) => c * (0.85 + 0.2 * v)); if (e < 0.105) return [36, 38, 44];
    return mix3([104, 110, 122].map((c) => c * s), GOLD, etch ? ridge(X + 0.12, clamp((v - 0.15) / 0.75)) * 0.85 : 0);
  };
  // Giáp vai ba lớp mỗi bên, lớp ngoài gối dưới lớp trong; thêm giáp cổ ôm ngực trên
  const lame = (sd, x0, x1, lift) => shell(TIGHT, { nu: 16, nv: 5, iron: 4, d: 0.006, far: 0.2,
    ray: (u, v) => { const a = (u - 0.5) * (2.9 - 0.5 * v), x = x0 + (x1 - x0) * v; return { o: [sd * x, armY - 0.02, armZ], dir: [0, Math.cos(a), Math.sin(a)] }; }, out: (u, v) => lift + 0.02 * v ** 1.5, uv: (u, v) => [0.01 + u * 0.98, 0.005 + v * 0.49] });
  const lames = [1, -1].flatMap((sd) => [lame(sd, armX + 0.07, armX + 0.17, 0.028), lame(sd, armX + 0.015, armX + 0.115, 0.042), lame(sd, armX - 0.035, armX + 0.06, 0.056)]);
  const gorget = shell(TIGHT, { nu: 56, nv: 8, ring: true, far: 0.26, iron: 5, d: 0.006,
    ray: (u, v) => { const a = u * TAU, wide = Math.abs(Math.sin(a)), f = 0.5 + (1.5 - 0.62 * wide ** 1.5 - 0.5) * v; return { o: [0, top - 0.17, -0.025], dir: [Math.sin(a) * Math.sin(f), Math.cos(f), Math.cos(a) * Math.sin(f)] }; }, out: (u, v) => 0.024 + 0.006 * v ** 3, uv: (u, v) => [u, 0.505 + v * 0.49] });
  const steel = await painted('Nhac_vai', 1024, 512, (x, y) => (y < 256 ? plate(x / 1024, y / 256, 3, true) : (() => { const d = 1 - (y - 256) / 256; return d < 0.03 ? [22, 23, 28] : d < 0.1 ? BRIGHT : d < 0.13 ? [30, 31, 36] : mix3([104, 110, 122].map((c) => c * (1.08 - 0.24 * d)), GOLD, d < 0.6 ? ridge((x / 1024) * 14, clamp((d - 0.14) / 0.44)) * 0.85 : d < 0.63 ? 0.9 : 0); })()), 0.42, 0.3, { level: 0.155, base: 0x79869c, trim: 0xe2b768 });
  items.push(['Nhac_vai', sew([...lames, gorget]), steel, 1]);

  // Đai bản: da dày hai nẹp thép, khóa bát giác khắc núi
  const belt = shell(TIGHT, { nu: 40, nv: 4, ring: true, iron: 10, d: 0.007, ray: (u, v) => around(u * TAU, yw + 0.105 - 0.11 * v), out: () => 0.046, uv: (u, v) => [u * 0.86, 0.01 + v * 0.98] });
  const zf = front(TIGHT, 0, yw + 0.05) + 0.027, oct = (r, z) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [Math.cos(a) * r * 1.15, yw + 0.05 + Math.sin(a) * r, z]; }), rings = [oct(0.062, zf + 0.02), oct(0.062, zf + 0.047), oct(0.054, zf + 0.054), oct(0.05, zf + 0.05), oct(0.001, zf + 0.056)], pos = [], uv = [], idx = [];
  rings.forEach((r) => r.forEach((p) => { pos.push(...p); uv.push(0.93 + (p[0] / (0.062 * 1.15 * 2)) * 0.13, 0.5 - ((p[1] - yw - 0.05) / 0.124) * 0.96); }));
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < 8; i++) { const a = j * 8 + i, b = j * 8 + ((i + 1) % 8); idx.push(a, b, a + 8, a + 8, b, b + 8); }
  const flat = { pos: new Float32Array(idx.flatMap((i) => pos.slice(i * 3, i * 3 + 3))), uv: new Float32Array(idx.flatMap((i) => uv.slice(i * 2, i * 2 + 2))), idx: new Uint32Array(idx.map((_, i) => i)) }; flat.nor = new Float32Array(flat.pos.length);
  for (let i = 0; i < flat.pos.length; i += 9) { const q = flat.pos, a = [q[i + 3] - q[i], q[i + 4] - q[i + 1], q[i + 5] - q[i + 2]], b = [q[i + 6] - q[i], q[i + 7] - q[i + 1], q[i + 8] - q[i + 2]], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) flat.nor.set(n.map((v) => v / l), i + k * 3); }
  const dai = await painted('Nhac_dai', 1024, 128, (x, y) => { const u = x / 1024, v = y / 128; if (u > 0.86) { const X = (u - 0.93) / 0.065, Y = (v - 0.5) / 0.48, r = Math.max(Math.abs(X), Math.abs(Y), (Math.abs(X) + Math.abs(Y)) * 0.72); return r > 0.92 ? BRIGHT : r > 0.8 ? [40, 34, 28] : mix3([150, 122, 74], [252, 226, 160], ridge(X * 0.5 + 0.62, clamp(0.5 - Y * 0.6))); } if (v < 0.13 || v > 0.87) return [146, 150, 160].map((c) => c * (0.9 + 0.15 * Math.sin(x * 0.9))); if (v < 0.17 || v > 0.83) return [18, 16, 18]; const k = (u * 24) % 1, r = Math.hypot((k - 0.5) * 1.7, v - 0.5); return r < 0.13 ? BRIGHT : r < 0.17 ? [20, 16, 16] : [78, 52, 40].map((c) => c * (0.86 + 0.2 * Math.sin(x * 1.7 + y * 2.3) ** 2)); }, 0.48, 0.2);
  items.push(['Nhac_dai', sew([belt, stick(flat, 'Spine')]), dai, 1]);

  // Giáp đùi: sáu tấm quanh hông, mỗi tấm bốn hàng phiến
  const ta = [-0.42, 0.42, -1.3, 1.3, -2.35, 2.35].map((a, i) => strip(TIGHT, a, i < 2 ? 0.06 : 0.068, yw + 0.03, i < 2 ? 0.66 : 0.6, 0.03, 0, [0, 1], 12));
  const taMat = await painted('Nhac_ta', 256, 512, (x, y) => { const r = (y / 512) * 4, row = Math.floor(r), u = x / 256; if (Math.min(u, 1 - u) < 0.03) return GOLD; return plate(u * 0.98 + (row % 2) * 0.0, r - row, 2, row === 3); }, 0.45, 0.28, { level: 0.155, base: 0x79869c, trim: 0xe2b768 });
  items.push(['Nhac_ta', sew(ta), taMat, 1]);
}
console.log(items.map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '));
await write(`"Old Wizard" and "Forest Ranger"`, OUT, /ngoc/);
