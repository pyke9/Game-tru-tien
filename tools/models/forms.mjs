// Dựng đồ vật cứng (đe, búa, kiếm) từ các vòng điểm; không dùng cho người và sinh vật.
import * as L from './lib.mjs';
export const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y, z) => { const f = Math.floor, i = [f(x), f(y), f(z)], u = [x, y, z].map((v, k) => L.smooth(0, 1, v - i[k])); let r = 0; for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2]; r += hash(i[0] + o[0], i[1] + o[1], i[2] + o[2]) * o.reduce((m, b, k) => m * (b ? u[k] : 1 - u[k]), 1); } return r; };

/** Nối các vòng điểm thành vỏ kín hai đầu. `rings`: [[x,y,z]...] cùng số điểm. */
export function loft(rings, uv) {
  const n = rings[0].length, pos = [], idx = [], tex = [];
  rings.forEach((r, j) => { for (let i = 0; i <= n; i++) { pos.push(...r[i % n]); tex.push(...uv(i / n, j / (rings.length - 1))); } });
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const [j, flip] of [[0, true], [rings.length - 1, false]]) { const c = pos.length / 3, m = rings[j].reduce((s, p) => s.map((v, k) => v + p[k] / n), [0, 0, 0]), base = c + 1; pos.push(...m); tex.push(0.5, 0.5); rings[j].forEach((p, i) => { pos.push(...p); tex.push(0.5 + 0.45 * Math.cos((i / n) * 6.2832), 0.5 + 0.45 * Math.sin((i / n) * 6.2832)); }); for (let i = 0; i < n; i++) idx.push(...(flip ? [c, base + ((i + 1) % n), base + i] : [c, base + i, base + ((i + 1) % n)])); }
  return { pos: new Float32Array(pos), uv: new Float32Array(tex), idx: new Uint32Array(idx) };
}
/** Pháp tuyến có nếp gãy: hai mặt lệch nhau quá `deg` độ thì giữ cạnh sắc. Đỉnh được tách theo mặt. */
export function crease(p, deg = 34) {
  const F = p.idx.length / 3, fn = [], at = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(p.pos[i * 3 + k] * 1e4)).join();
  for (let f = 0; f < F; f++) { const q = [0, 1, 2].map((k) => { const i = p.idx[f * 3 + k] * 3; return [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; }), u = q[1].map((v, k) => v - q[0][k]), w = q[2].map((v, k) => v - q[0][k]); fn.push([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]); for (let k = 0; k < 3; k++) { const h = key(p.idx[f * 3 + k]); (at.get(h) ?? at.set(h, []).get(h)).push(f); } }
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, un = fn.map(unit), cos = Math.cos((deg * Math.PI) / 180), pos = [], nor = [], uv = [], rim = [];
  for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) { const i = p.idx[f * 3 + k], near = at.get(key(i)), s = [0, 0, 0]; let sharp = 0; for (const g of near) { const d = un[f].reduce((m, v, a) => m + v * un[g][a], 0); if (d > cos) fn[g].forEach((v, a) => (s[a] += v)); else sharp = 1; } pos.push(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); nor.push(...unit(s)); uv.push(p.uv[i * 2], p.uv[i * 2 + 1]); rim.push(sharp); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), rim, idx: new Uint32Array(F * 3).map((_, i) => i) };
}
export const paint = (p, f) => { p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length / 3; i++) p.col.set(f([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]], [p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]], p.rim[i]), i * 3); return p; };
