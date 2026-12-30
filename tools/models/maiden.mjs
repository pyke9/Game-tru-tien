// Khuôn mặt nữ trẻ trên đầu "Casual Woman": nắn dáng, vẽ da, mi, mày, môi và tóc ôm mặt.
// Tọa độ theo hệ đầu nam của `kit.mjs`; khe mắt đo từ lưới gốc: tâm (0.031, 1.6664), rộng 23 mm, cao 10 mm.
import * as L from './lib.mjs';
const { clamp, smooth, mix, mix3 } = L, EX = 0.031, EYE = 1.6664, SEAM = 1.5972;

/** Độ cao mép mí trên và dưới của lưới gốc tại `ax`. */
const upper = (ax) => 1.6718 - 0.0024 * Math.min(1.6, Math.abs((ax - EX) / 0.0122)) ** 2.4;
const lower = (ax) => 1.6612 + 0.0016 * Math.min(1.6, Math.abs((ax - EX) / 0.0122)) ** 2.6;
/** Trọng số vùng mắt: đủ trong khe mắt, tắt dần trước khi tới mày và mũi. */
const around = (a, y, z) => smooth(0.034, 0.0125, Math.hypot(a - EX, (y - EYE) * 1.1)) * smooth(0.03, 0.06, z);

/** Nắn mặt: mắt to, nửa mặt dưới ngắn, cằm thon, mũi nhỏ, miệng lùi, cổ mảnh. */
export const maidenShape = (d) => (x, y, z) => {
  const s = Math.sign(x) || 1; let a = Math.abs(x);
  const e = around(a, y, z), dx = a - EX, dy = y - EYE; a += dx * d.eyeW * e; let Y = y + (dy * d.eyeH + dx * d.tilt) * e;
  const nose = smooth(0.028, 0.006, a) * smooth(0.092, 0.106, z) * smooth(1.606, 1.622, y) * smooth(1.69, 1.655, y); a *= 1 - (d.nose ?? 0.3) * nose; z -= (d.noseZ ?? 0.0055) * nose; Y += 0.002 * nose;
  const mouth = smooth(1.572, 1.586, y) * smooth(1.617, 1.606, y) * smooth(0.05, 0.085, z); a *= 1 - d.mouth * mouth; z -= (d.mouthZ ?? 0.0045) * mouth; Y += (y - SEAM) * 0.16 * mouth + d.smile * mouth * smooth(0.009, 0.022, Math.abs(x));
  const front = smooth(0.0, 0.06, z), jaw = smooth(1.652, 1.585, y) * smooth(1.5, 1.545, y); a *= 1 - d.jaw * jaw - d.chin * smooth(1.6, 1.558, y) * smooth(1.52, 1.545, y) * front;
  Y += d.short * Math.min(Math.max(0, 1.652 - y), 0.1) * smooth(1.455, 1.55, y);
  const neck = smooth(1.578, 1.548, y) * smooth(1.45, 1.495, y) * (1 - smooth(0.035, 0.06, z)); a *= 1 - (d.neck ?? 0.15) * neck; z += (-0.024 - z) * (d.neck ?? 0.13) * neck;
  z -= (d.ridge ?? 0) * smooth(1.675, 1.688, y) * smooth(1.71, 1.698, y) * smooth(0.07, 0.09, z);
  Y += (d.jawline ?? 0.013) * smooth(0.075, 0.0, z) * smooth(1.595, 1.56, y) * smooth(1.5, 1.55, y); // đường hàm chếch lên tai
  return [s * a, Y, z];
};
/** Nhãn cầu phóng đều để tròng mắt tròn, đi theo khe mắt. */
export const maidenEye = (d) => (x, y, z) => { const s = Math.sign(x) || 1, k = 1 + d.eyeW, dx = Math.abs(x) - EX, dy = y - EYE; return [s * (EX + dx * k), EYE + dy * k + dx * d.tilt, z]; };

/** Tròng mắt to hơn (thu UV quanh tâm) và đốm sáng phía trên; trả hàm vẽ đốm theo UV. */
export const brightEyes = (eyes, big) => {
  const n = eyes.pos.length / 3, spots = [];
  for (const s of [1, -1]) {
    const ids = [...Array(n).keys()].filter((i) => eyes.pos[i * 3] * s > 0), c = ids.reduce((a, i) => (eyes.pos[i * 3 + 2] > eyes.pos[a * 3 + 2] ? i : a), ids[0]), mid = [0, 1].map((k) => { const v = ids.map((i) => eyes.pos[i * 3 + k]); return (Math.min(...v) + Math.max(...v)) / 2; });
    const near = ids.reduce((a, i) => { const q = (j) => Math.hypot(eyes.pos[j * 3] - mid[0], eyes.pos[j * 3 + 1] - mid[1]) - (eyes.pos[j * 3 + 2] > eyes.pos[c * 3 + 2] - 0.004 ? 1 : 0); return q(i) < q(a) ? i : a; }, c), u0 = [eyes.uv[near * 2], eyes.uv[near * 2 + 1]];
    const at = (dx, dy) => { let b = near, m = 9; for (const i of ids) { if (eyes.pos[i * 3 + 2] < eyes.pos[c * 3 + 2] - 0.006) continue; const q = Math.hypot(eyes.pos[i * 3] - eyes.pos[near * 3] - dx, eyes.pos[i * 3 + 1] - eyes.pos[near * 3 + 1] - dy); if (q < m) { m = q; b = i; } } return [eyes.uv[b * 2], eyes.uv[b * 2 + 1]]; };
    const Y = at(0, 0.006), X = at(0.006, 0), g = (p) => [(p[0] - u0[0]) / 0.006 / big, (p[1] - u0[1]) / 0.006 / big], gx = g(X), gy = g(Y); spots.push([u0, gx, gy]);
    for (const i of ids) for (const k of [0, 1]) eyes.uv[i * 2 + k] = u0[k] + (eyes.uv[i * 2 + k] - u0[k]) / big;
  }
  console.log('mắt', JSON.stringify(spots));
  const [u0, gx, gy] = spots[0], per = Math.hypot(...gx), dot = (dx, dy, r, u, v) => smooth(r * per, r * per * 0.55, Math.hypot(u - u0[0] - gx[0] * dx - gy[0] * dy, v - u0[1] - gx[1] * dx - gy[1] * dy));
  return (c, u, v) => mix3(mix3(c, [255, 255, 255], dot(0.0012, 0.0021, 0.0013, u, v)), [255, 236, 224], 0.3 * dot(-0.0014, -0.0022, 0.0014, u, v));
};

/** Vẽ mặt: da mịn, má hồng, mí mảnh, mi trên đậm đúng mép mí, mày mềm, môi cong. */
export const maidenPaint = (d) => (c, x, y, z) => {
  const ax = Math.abs(x), T = d.tone, front = smooth(0.03, 0.06, z), dx = ax - EX, l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  let o = mix3(c[0] > c[2] && l > 0.45 ? c : T, T, 0.88);
  o = mix3(o, [238, 128, 122], front * 0.26 * smooth(1.7, 0.2, Math.hypot((ax - 0.045) / 0.021, (y - 1.643) / 0.014)));
  o = mix3(o, [240, 150, 136], 0.16 * smooth(0.013, 0.002, Math.hypot(ax, y - 1.632)) * smooth(0.1, 0.112, z));
  o = mix3(o, T.map((v) => v * 0.86), 0.45 * smooth(0.012, 0.006, Math.abs(ax - 0.013)) * smooth(0.012, 0.004, Math.abs(y - 1.682)) * front); // bóng nhẹ hai bên sống mũi
  o = mix3(o, [214, 140, 128], 0.5 * smooth(0.0035, 0.0015, Math.hypot(ax - 0.0065, (y - 1.6205) * 1.4)) * smooth(0.098, 0.103, z));
  const inEye = smooth(0.0205, 0.016, Math.abs(dx - 0.001)) * front, up = y - upper(ax), dn = lower(ax) - y;
  if (up > -0.0002) o = mix3(o, d.shadow, inEye * 0.42 * smooth(0.0085, 0.001, up)); // phấn mắt
  o = mix3(o, [128, 70, 62], inEye * 0.42 * smooth(0.0007, 0.0002, Math.abs(up - 0.0034 - 0.0006 * smooth(-0.01, 0.01, dx)))); // mí
  const thick = 0.0005 + 0.0015 * smooth(-0.011, 0.009, dx); // mi trên dày dần ra đuôi mắt
  if (dx > -0.0118 && dx < 0.0125) o = mix3(o, [22, 14, 16], front * 0.97 * smooth(thick * 1.25, thick * 0.75, up) * smooth(-0.0032, -0.0016, up));
  if (dx > 0.0095 && dx < 0.0185) { const t = (dx - 0.0095) / 0.009, w = 0.0015 * (1 - t) + 0.0002; o = mix3(o, [22, 14, 16], front * 0.95 * smooth(w * 1.3, w * 0.6, Math.abs(y - (1.6703 + 0.0031 * t)))); }
  if (dx > -0.009 && dx < 0.0125) o = mix3(o, [120, 66, 60], front * 0.55 * smooth(0.0008, 0.0002, Math.abs(dn - 0.0002)) * smooth(-0.009, 0.006, dx));
  { const b = d.brow, t = clamp((ax - b.x) / b.len), by = b.y + b.arch * Math.sin(Math.PI * Math.min(1, t * 0.78)) - b.drop * smooth(0.6, 1, t), half = b.w * smooth(-0.1, 0.25, t) * (1 - 0.85 * smooth(0.45, 1, t)) + 0.00025; // mày
    if (ax > b.x - 0.001 && ax < b.x + b.len) o = mix3(o, b.c, front * b.k * (0.75 + 0.25 * smooth(0, 0.3, t)) * (0.86 + 0.14 * Math.sin(ax * 5200 + y * 3800)) * smooth(half * 1.7, half * 0.5, Math.abs(y - by))); }
  const W = 0.0205, q = clamp(ax / W), top = SEAM + 0.0083 * (1 - q ** 1.7) - 0.0016 * Math.exp(-((ax / 0.0034) ** 2)), bot = SEAM - 0.0102 * (1 - q ** 2.2);
  if (ax < W && z > 0.06) { // môi
    const k = smooth(-0.0008, 0.0008, Math.min(top - y, y - bot)), v = y > SEAM ? 0.88 : 1; let p = d.lip.map((m) => m * v);
    p = mix3(p, [255, 190, 186], 0.42 * smooth(0.0032, 0.0006, Math.hypot((ax - 0.001) * 0.35, y - SEAM + 0.0048))); p = mix3(p, d.lip.map((m) => m * 0.42), 0.75 * smooth(0.0011, 0.0002, Math.abs(y - SEAM)));
    o = mix3(o, p, k * 0.86);
  }
  if (ax > 0.018 && ax < 0.024 && z > 0.05) o = mix3(o, d.lip.map((m) => m * 0.6), 0.7 * smooth(0.024, 0.02, ax) * smooth(0.0016, 0.0004, Math.abs(y - SEAM - 0.0006))); // khóe miệng
  return d.extra ? d.extra(o, x, y, z, front) : o;
};

/** Tóc trước: hai mảng rẽ ngôi ôm thái dương rồi buông thành lọn mai dài tới `end`; `fringe` là số sợi mái thưa trước trán. */
export const framing = (back, { end = 1.5, fringe = 0, part = 0.004, n = 18 } = {}) => {
  const c = [], r = (i, k) => { const v = Math.sin(i * 12.9 + k * 78.2) * 43758.5; return v - Math.floor(v); };
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) { const t = i / (n - 1), j = r(i + s, 1) * 0.006, low = end + 0.09 * r(i, 3 + s) + 0.05 * t; // rẽ ngôi: mép trước sát trán, mép sau trùm lên tai
      c.push([[s * part, 1.772 + 0.012 * t, 0.052 - 0.062 * t], [s * (0.03 + 0.008 * t), 1.754 + 0.016 * t, 0.071 - 0.066 * t], [s * (0.056 + 0.016 * t), 1.722 + 0.024 * t, 0.071 - 0.058 * t], [s * (0.0755 + 0.008 * t), 1.68 + 0.012 * t, 0.05 - 0.036 * t], [s * (0.08 + 0.005 * t - j * 0.5), 1.635, 0.04 - 0.028 * t], [s * (0.077 - j), (1.635 + low) / 2, 0.036 - 0.03 * t], [s * (0.068 - j), low, 0.04 - 0.03 * t]]); }
  }
  for (let i = 0; i < fringe; i++) { const t = (i + 0.5) / fringe * 2 - 1, x = t * 0.045, z = 0.1 - 0.45 * x * x * 10; c.push([[x * 0.35, 1.775, 0.05], [x * 0.7, 1.757, 0.068], [x * 0.95, 1.728, z - 0.01], [x * 1.1 + 0.012 * (r(i, 2) - 0.5), 1.684 + 0.026 * r(i, 5) - 0.1 * Math.abs(x) * 0.8, z + 0.002]]); }
  return c;
};

/** Vẽ mặt nam: da mịn, mày kiếm dày, mi đậm đúng mép, khối gò má và sống mũi, môi rõ nét. */
export const gentPaint = (d) => (c, x, y, z) => {
  const ax = Math.abs(x), T = d.tone, front = smooth(0.03, 0.06, z), dx = ax - EX, l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, seam = 1.5946, deep = T.map((v, k) => v * [0.8, 0.74, 0.72][k]);
  let o = mix3(c[0] > c[2] && l > 0.42 && y > 1.62 ? c : T, T, 0.88);
  o = mix3(o, deep, front * d.sculpt * smooth(1, 0.1, Math.hypot((ax - 0.058 - (y - 1.62) * 0.7) / 0.016, (y - 1.62) / 0.026))); // hõm dưới gò má
  o = mix3(o, deep, 0.5 * front * smooth(0.0065, 0.001, Math.abs(ax - 0.0125)) * smooth(1.648, 1.665, y) * smooth(1.695, 1.683, y)); // hốc mắt cạnh sống mũi
  o = mix3(o, deep, 0.32 * smooth(0.005, 0.001, Math.abs(ax - 0.0095)) * smooth(1.636, 1.645, y) * smooth(1.67, 1.655, y) * front);
  o = mix3(o, [255, 226, 206], 0.3 * smooth(0.0035, 0.0008, ax) * smooth(1.632, 1.642, y) * smooth(1.69, 1.675, y) * front);
  o = mix3(o, [218, 128, 112], front * 0.13 * smooth(1.6, 0.2, Math.hypot((ax - 0.046) / 0.02, (y - 1.642) / 0.013)));
  o = mix3(o, [150, 84, 72], 0.55 * smooth(0.0036, 0.0014, Math.hypot(ax - 0.0072, (y - 1.6235) * 1.5)) * smooth(0.098, 0.104, z));
  o = mix3(o, deep, 0.35 * smooth(0.0045, 0.0015, Math.abs(y - 1.5765)) * smooth(0.016, 0.004, ax) * smooth(0.08, 0.1, z)); // dưới môi
  const inEye = smooth(0.0205, 0.016, Math.abs(dx - 0.001)) * front, up = y - upper(ax), dn = lower(ax) - y;
  if (up > -0.0002) o = mix3(o, d.shadow, inEye * 0.42 * smooth(0.0075, 0.001, up));
  o = mix3(o, [104, 62, 52], inEye * 0.55 * smooth(0.0007, 0.0002, Math.abs(up - 0.003 - 0.0006 * smooth(-0.01, 0.01, dx))));
  const thick = 0.0006 + 0.0009 * smooth(-0.011, 0.01, dx);
  if (dx > -0.0118 && dx < 0.0128) o = mix3(o, [24, 17, 17], front * 0.95 * smooth(thick * 1.25, thick * 0.75, up) * smooth(-0.0032, -0.0016, up));
  if (dx > 0.0095 && dx < 0.0162) { const t = (dx - 0.0095) / 0.0067, w = 0.0011 * (1 - t) + 0.0002; o = mix3(o, [24, 17, 17], front * 0.85 * smooth(w * 1.3, w * 0.6, Math.abs(y - (1.6702 + 0.0014 * t)))); }
  if (dx > -0.009 && dx < 0.0125) o = mix3(o, [92, 56, 48], front * 0.5 * smooth(0.0008, 0.0002, Math.abs(dn - 0.0002)) * smooth(-0.009, 0.004, dx));
  { const b = d.brow, t = clamp((ax - b.x) / b.len), by = b.y + b.rise * smooth(0, 0.75, t) - b.drop * smooth(0.72, 1, t), half = b.w * (0.72 + 0.28 * smooth(0, 0.3, t)) * smooth(-0.06, 0.12, t) * (1 - 0.88 * smooth(0.5, 1, t)) + 0.0003, h = (y - by) / half;
    const strand = 0.74 + 0.26 * Math.sin((ax * 0.85 - (y - by) * 0.9) * 7600) * smooth(1.2, 0, Math.abs(h) - 0.2); // sợi mày chếch ra đuôi
    if (ax > b.x - 0.001 && ax < b.x + b.len) o = mix3(o, b.c, front * b.k * strand * (0.7 + 0.3 * smooth(0, 0.25, t)) * smooth(1.5, 0.6, Math.abs(h))); }
  const W = 0.0222, q = clamp(ax / W), top = seam + 0.0074 * (1 - q ** 1.6) - 0.0014 * Math.exp(-((ax / 0.0036) ** 2)), bot = seam - 0.0098 * (1 - q ** 2.1);
  if (ax < W && z > 0.06) { const k = smooth(-0.0012, 0.0012, Math.min(top - y, y - bot)); let p = d.lip.map((v) => v * (y > seam ? 0.88 : 1)); p = mix3(p, [236, 176, 160], 0.26 * smooth(0.0034, 0.0006, Math.hypot(ax * 0.35, y - seam + 0.0048))); o = mix3(o, p, k * 0.72); }
  if (ax < 0.0245 && z > 0.05) o = mix3(o, [104, 48, 44], 0.78 * smooth(0.0245, 0.02, ax) * smooth(0.0012, 0.0002, Math.abs(y - seam)));
  return d.extra ? d.extra(o, x, y, z, front) : o;
};
