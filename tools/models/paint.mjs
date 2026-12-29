// Vẽ lại ảnh màu theo vị trí trên thân, làm bản nhìn xa bằng màu đỉnh, nới sải chân: dùng chung cho tinh linh và khôi lỗi.
import * as L from './lib.mjs';
import * as F from './fur.mjs';
const { clamp } = L;
/** Bản nhìn xa: màu nằm ở đỉnh và đỉnh trùng chỗ được gộp, nhờ vậy rút lưới được dù ảnh gốc bị cắt vụn. */
export function farPart(p, src, shade, at = p) {
  const seen = new Map(), to = [], sum = [], linear = (v) => (v / 255) ** 2.2;
  for (let i = 0; i < p.pos.length / 3; i++) {
    const key = [0, 1, 2].map((k) => Math.round(p.pos[i * 3 + k] * 1e4)).join(); if (!seen.has(key)) { seen.set(key, i); sum[i] = [0, 0, 0, 0]; } to[i] = seen.get(key);
    const [c] = shade(src.at(p.uv[i * 2], p.uv[i * 2 + 1]), [at.pos[i * 3], at.pos[i * 3 + 1], at.pos[i * 3 + 2]], i); c.forEach((v, k) => (sum[to[i]][k] += linear(v))); sum[to[i]][3]++;
  }
  const idx = []; for (let t = 0; t < p.idx.length; t += 3) { const v = [0, 1, 2].map((k) => to[p.idx[t + k]]); if (new Set(v).size === 3) idx.push(...v); }
  const q = { ...p, idx: new Uint32Array(idx), uv: null, col: new Float32Array(p.pos.length) }; q.nor = L.weldedNormals(q);
  for (const i of seen.values()) for (let k = 0; k < 3; k++) q.col[i * 3 + k] = clamp(sum[i][k] / sum[i][3]);
  return L.compact(q);
}
/** Bản nhìn xa cho mảnh đã có màu đỉnh: bỏ ảnh, gộp đỉnh trùng chỗ. */
export const farWeld = (p) => farPart({ ...p, uv: new Float32Array((p.pos.length / 3) * 2) }, { at: () => 0 }, (_, q, i) => [[0, 1, 2].map((k) => 255 * p.col[i * 3 + k] ** (1 / 2.2))]);
/** Vẽ lại ảnh màu và ảnh sáng theo vị trí trên thân; `shade(gốc, vị trí)` trả về [màu, sáng]. */
export async function repaint(doc, name, p, size, shade, rough, metal, glowSize = size / 2) {
  const m = doc.getRoot().listMaterials().find((x) => x.getName() === name), src = await L.loadImage(m.getBaseColorTexture().getImage(), size), glow = new Uint8ClampedArray(size * size * 4), wrap = (v) => ((Math.floor(v * size) % size) + size) % size;
  const base = L.paint(size, [[name, p]], (Q, _, u, v) => { const [c, g] = shade(src.at(u, v), Q); glow.set([...g, 255], (wrap(v) * size + wrap(u)) * 4); return c; });
  const tex = async (n, raw, out) => doc.createTexture(n).setImage(await L.webp(raw, size, out, 88)).setMimeType('image/webp');
  m.setBaseColorTexture(await tex(name + '_c', base, size)).setEmissiveTexture(await tex(name + '_e', glow, glowSize)).setEmissiveFactor([1, 1, 1]).setMetallicRoughnessTexture(null).setRoughnessFactor(rough).setMetallicFactor(metal);
  const nt = m.getNormalTexture(); if (nt) nt.setImage(await L.reWebp(nt.getImage(), size / 2)).setMimeType('image/webp');
  return src;
}

/** Nới sải chân: tăng biên độ góc đùi quanh tư thế trung bình của clip, để chân ngắn vẫn theo kịp tốc độ chạy. */
export function widen(root, clip, bonesOf, k) {
  for (const c of root.listAnimations().find((a) => a.getName() === clip).listChannels()) {
    if (!bonesOf.includes(c.getTargetNode().getName()) || c.getTargetPath() !== 'rotation') continue;
    const out = c.getSampler().getOutput().clone(), n = out.getCount(), q = Array.from({ length: n }, (_, i) => out.getElement(i, [])), m = [0, 0, 0, 0];
    for (const v of q) { const s = v.reduce((a, x, j) => a + x * q[0][j], 0) < 0 ? -1 : 1; v.forEach((x, j) => (m[j] += x * s)); }
    const mean = F.unit(m), inv = [-mean[0], -mean[1], -mean[2], mean[3]];
    q.forEach((v, i) => { let d = F.quatMul(inv, v); if (d[3] < 0) d = d.map((x) => -x); const h = Math.acos(clamp(d[3], -1, 1)), s = Math.sin(h); if (s > 1e-5) d = [...d.slice(0, 3).map((x) => (x / s) * Math.sin(h * k)), Math.cos(h * k)]; out.setElement(i, F.quatMul(mean, d)); });
    c.getSampler().setOutput(out);
  }
}
