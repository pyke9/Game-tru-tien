// Tà áo, tóc của người: dùng chung cho nhân vật chính, Vân Hạc và dân làng.
import * as L from './lib.mjs';
const { clamp, smooth, mix } = L, TAU = Math.PI * 2;

/** Trộn trọng số trái, phải và hông ở tà áo cho mềm để không rách giữa hai chân khi chạy. */
export function draper(joints) {
  const J = (n) => joints.indexOf(n);
  return (p) => {
    for (let i = 0; i < p.pos.length / 3; i++) {
      const [x, y] = [p.pos[i * 3], p.pos[i * 3 + 1]]; if (y > 1.0 || Math.abs(x) > 0.4) continue;
      const k = smooth(1.0, 0.86, y), side = smooth(-0.12, 0.12, x), leg = smooth(1.0, 0.82, y) * (0.97 - 0.2 * Math.exp(-((x / 0.05) ** 2))), low = smooth(0.66, 0.36, y) * 0.8;
      const w = new Map([[J('Hips'), 1 - leg], [J('LeftUpLeg'), leg * side * (1 - low)], [J('RightUpLeg'), leg * (1 - side) * (1 - low)], [J('LeftLeg'), leg * side * low], [J('RightLeg'), leg * (1 - side) * low]]);
      for (const m of w.keys()) w.set(m, w.get(m) * k);
      for (let q = 0; q < 4; q++) { const j = p.joints[i * 4 + q]; w.set(j, (w.get(j) ?? 0) + p.weights[i * 4 + q] * (1 - k)); }
      const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0);
      top.forEach(([j, v], q) => { p.joints[i * 4 + q] = j; p.weights[i * 4 + q] = v / s; });
    }
    return p;
  };
}
/** Bó `want` lọn dọc theo đường cong; `high` là đuôi ngựa xòe, còn lại là búi hoặc đuôi thấp gọn. */
export function bundle(back, curve, want, high) {
  const out = [];
  const at = (t) => { const n = curve.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i, P = (k) => curve[clamp(k, 0, n)], [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * f ** 3)); };
  for (let i = 0; i < want; i++) {
    const s = L.clonePart(back[Math.floor((i * back.length) / want)]), b = L.bounds(s), a = i * 2.39996, r = Math.sqrt((i + 0.5) / want), len = 0.82 + 0.18 * ((i * 7) % 11) / 10;
    // Trục của lọn gốc theo độ cao, để uốn lọn theo đường cong mới mà giữ bề ngang
    const bins = Array.from({ length: 9 }, () => [0, 0, 0]);
    for (let q = 0; q < s.pos.length; q += 3) { const k = Math.round(((b.max[1] - s.pos[q + 1]) / (b.max[1] - b.min[1])) * 8); bins[k][0] += s.pos[q]; bins[k][1] += s.pos[q + 2]; bins[k][2]++; }
    L.mapPos(s, (p) => {
      const t0 = (b.max[1] - p[1]) / (b.max[1] - b.min[1]), k = axis(bins, t0 * 8), t = high && i % 5 > 2 ? 0.42 + 0.58 * t0 : t0, c = at(t * len), rad = high ? 0.016 + 0.05 * smooth(0.12, 0.6, t) * (1 - 0.45 * smooth(0.75, 1, t)) : 0.012 + 0.024 * Math.sin(Math.PI * t);
      const w = (p[0] - k[0]) * mix(0.3, 1.2, smooth(0, 0.35, t)), q = p[2] - k[1];
      return [c[0] + Math.cos(a) * r * rad * 1.15 - Math.sin(a) * w, c[1] + q * 0.6 + (t < 0.4 ? Math.sin(a) * r * rad * 0.8 : 0), c[2] + Math.sin(a) * r * rad * 0.8 + Math.cos(a) * w];
    });
    out.push(s);
  }
  return out;
}
/** Vuốt tóc ôm sát sọ và lượn ra sau gáy để buộc cao, thay vì rủ xuống hai bên. */
export function slick(list, head) {
  const C = [0, 1.69, -0.008], NU = 48, NV = 24, grid = new Float32Array(NU * NV);
  const dir = (p) => { const v = p.map((x, k) => x - C[k]), r = Math.hypot(...v) || 1; return [(Math.atan2(v[0], v[2]) / TAU + 0.5) * NU, (Math.acos(clamp(v[1] / r, -1, 1)) / Math.PI) * NV, r]; };
  for (let i = 0; i < head.pos.length; i += 3) { const p = [...head.pos.slice(i, i + 3)]; if (p[1] < 1.56 || Math.abs(p[0]) > 0.082) continue; const [u, v, r] = dir(p), k = (Math.floor(v) % NV) * NU + (Math.floor(u) % NU); grid[k] = Math.max(grid[k], r); }
  let g = grid; for (let n = 0; n < 4; n++) { const o = new Float32Array(g.length); for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { let a = 0, w = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const V = v + y; if (V < 0 || V >= NV) continue; const q = g[V * NU + ((u + x + NU) % NU)]; if (q) { a += q; w++; } } o[v * NU + u] = w ? a / w : 0; } g = o; }
  const skull = (u, v) => { const u0 = Math.floor(u - 0.5), v0 = clamp(Math.floor(v - 0.5), 0, NV - 2), fu = u - 0.5 - u0, fv = clamp(v - 0.5 - v0), G = (a, b) => g[b * NU + ((a + NU) % NU)]; return mix(mix(G(u0, v0), G(u0 + 1, v0), fu), mix(G(u0, v0 + 1), G(u0 + 1, v0 + 1), fu), fv); };
  return list.map((s0, n) => {
    const s = L.clonePart(s0);
    return L.mapPos(s, ([x, y, z]) => {
      const low = 0.23 * (1 - Math.exp(-Math.max(0, 1.755 - y) / 0.23)), Y = 1.755 - low * 0.62, Z = z - low * 0.62;
      const [u, v, r] = dir([x, Y, Z]), R = skull(u, v) || 0.1, want = Math.min(r, R + 0.01 + 0.006 * ((n * 5) % 7) / 7), over = Math.max(want, R + 0.007), k = over / r;
      return [x * k, C[1] + (Y - C[1]) * k, C[2] + (Z - C[2]) * k];
    });
  }).filter((s) => { for (let i = 0; i < s.pos.length; i += 3) if (s.pos[i + 2] > 0.055 && s.pos[i + 1] < 1.738) return false; return true; }) // bỏ sợi vướng trán
    .map((s) => L.clipPart(s, (p) => p[1] - 1.632)).filter((s) => s.idx.length);
}
/** Tóc xõa: kéo các lọn phía sau dài xuống lưng, hai bên ép gần mặt. */
export function loosen(s) {
  return L.mapPos(L.clonePart(s), ([x, y, z]) => { const low = Math.max(0, 1.66 - y), back = smooth(0.03, -0.05, z); return [x * (1 - 0.16 * smooth(1.72, 1.6, y)), y - low * back * 1.5, z - low * back * 0.42]; });
}
/** Tâm lọn tóc ở ô `f`, nội suy giữa các ô có điểm để lọn không gấp khúc. */
export function axis(bins, f) { const ok = bins.map((b, i) => [i, b[0] / b[2], b[1] / b[2], b[2]]).filter((b) => b[3]); let a = ok[0], c = ok[ok.length - 1]; for (const b of ok) { if (b[0] <= f) a = b; else { c = b; break; } } if (c[0] <= f) return [c[1], c[2]]; const t = clamp((f - a[0]) / (c[0] - a[0] || 1)); return [mix(a[1], c[1], t), mix(a[2], c[2], t)]; }
export function nearestWeights(p) { let best = 0, z = -9; for (let i = 0; i < p.pos.length / 3; i++) if (Math.abs(p.pos[i * 3]) < 0.03 && p.pos[i * 3 + 2] > z) { z = p.pos[i * 3 + 2]; best = i; } return { j: [...p.joints.slice(best * 4, best * 4 + 4)], w: [...p.weights.slice(best * 4, best * 4 + 4)] }; }
/** Pháp tuyến tóc tỏa từ giữa đầu ra để mảng tóc sáng đều, không loang lổ theo từng lá. */
export function headNormals(p) { const out = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const y = p.pos[i + 1], v = [p.pos[i], (y - 1.68) * (y > 1.68 ? 1 : 0.25), p.pos[i + 2] + 0.01], l = Math.hypot(...v) || 1; out.set(v.map((x) => x / l), i); } return out; }

/** Bịt các lỗ hở của mảnh bị cắt bằng quạt tam giác quanh tâm lỗ. */
export function capHoles(p) {
  const key = (i) => [0, 1, 2].map((k) => Math.round(p.pos[i * 3 + k] * 1e4)).join(), edges = new Map();
  for (let t = 0; t < p.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = p.idx[t + k], b = p.idx[t + ((k + 1) % 3)], r = `${key(b)}|${key(a)}`; if (edges.has(r)) edges.delete(r); else edges.set(`${key(a)}|${key(b)}`, [a, b]); }
  const next = new Map([...edges.values()].map(([a, b]) => [key(a), [a, b]])), pos = Array.from(p.pos), idx = Array.from(p.idx), seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue; const loop = []; let k = start; while (next.has(k) && !seen.has(k)) { seen.add(k); loop.push(next.get(k)); k = key(next.get(k)[1]); }
    if (loop.length < 3) continue; const c = pos.length / 3, m = [0, 0, 0]; for (const [a] of loop) for (let j = 0; j < 3; j++) m[j] += p.pos[a * 3 + j] / loop.length; pos.push(...m); for (const [a, b] of loop) idx.push(b, a, c);
  }
  return { ...p, pos: Float32Array.from(pos), idx: Uint32Array.from(idx), nor: null, uv: null, joints: null, weights: null };
}
