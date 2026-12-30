// Dựng Lôi Xà và boss Xà Vương trên cùng bộ xương: da vảy liền có ảnh màu, ảnh nổi và vân sét phát sáng; đầu, sừng, nanh, vây lưng tạo bằng mặt cắt nối dọc.
// Dùng: node --import tsx tools/models/loi-xa.mjs, rồi node tools/models/pack.mjs loi_xa và xa_vuong.
// Ghi bản đủ động tác vào reference/reports/loi-xa (trình xem) và bản cho game vào client/public/models.
import * as T from 'three';
import {Document, NodeIO} from '@gltf-transform/core';
import {mkdirSync} from 'node:fs';
import sharp from 'sharp';
import {joint, pose, base, last, local, radius, duration, contact, slam, jaw, tongue} from '../snakeMotion.ts';

const VIEW = 'reference/reports/loi-xa', GAME = 'client/public/models';
const rest = pose('Idle', 0);
/** Hai khớp thêm ở đầu: bản lề hàm dưới, và lưỡi nằm trên hàm dưới. Toạ độ dựng vẫn tính theo hệ của đầu. */
const JAW = last + 1, TONGUE = last + 2, OFF = {[JAW]: [0, -.03, -.07], [TONGUE]: [0, -.034, .02]}, TUCK = .17;
rest[JAW] = rest[0].clone().multiply(new T.Matrix4().makeTranslation(...OFF[JAW]));
rest[TONGUE] = rest[0].clone().multiply(new T.Matrix4().makeTranslation(...OFF[TONGUE]));

const KINDS = {
  loi_xa: {
    copyright: 'Loi Xa: original work for this project', hood: .335, eye: 0xf0a01e, eyeGlow: [.3, .15, .01], glow: [.6, .8, .85],
    skin: {night: 0x0d1833, deep: 0x17395f, jade: 0x1c9092, pale: 0x8fe6d2, ivory: 0xefdcaa, tan: 0xb78a52, gold: 0xe8b54c, spark: 0xa6f7ff},
    dark: 0x2a2f45, bone: 0xf3e2b4, fin: 0x4fd0c4, tip: 0x9ffbee, brow: 0x4a5a70, rim: 0xffd98a,
    modes: [['Idle', 4, 0], ['Walk', 1.5, 1], ['Run', .75, 1], ['Attack', duration, 0], ['Hit', .4, 0], ['Death', .8, 0], ['Slam', slam.length, 0], ['Charge', .8, 0]],
  },
  xa_vuong: {
    copyright: 'Xa Vuong: original work for this project', king: true, hood: .43, eye: 0xff4a2a, eyeGlow: [.7, .1, .02], glow: [1, .8, .4],
    skin: {night: 0x120a1f, deep: 0x35184d, jade: 0x7a3c9e, pale: 0xe0aef5, ivory: 0xf3d695, tan: 0xb8803e, gold: 0xffc552, spark: 0xffe9a0},
    dark: 0x2b1a33, bone: 0xf6dda0, fin: 0xb06ad8, tip: 0xffd27a, brow: 0x5a3a66, rim: 0xffd27a,
    modes: [['Idle', 4, 0], ['Idle2', 4, 0], ['Walk', 1.5, 1], ['Run', .75, 1], ['Attack', duration, 0], ['Hit', .4, 0], ['Death', .8, 0], ['Slam', slam.length, 0], ['Sweep', 1.8, 0], ['SweepR', 1.8, 0], ['Shift', 2, 0], ['Charge', .8, 0]],
  },
};
const mix = (a, b, t) => a + (b - a) * t, clamp = T.MathUtils.clamp, ease = T.MathUtils.smoothstep;
const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

// ---------- Ảnh da: một ô dài tám đốt, lặp dọc thân. u đi quanh thân, 0,25 là sống lưng, 0,75 là bụng. ----------
const W = 1024, H = 1024, ROWS = 26, COLS = 30;
async function skinImages(paint) {
  const color = Buffer.alloc(W * H * 3), glow = Buffer.alloc(W * H * 3), height = new Float32Array(W * H);
  const {night, deep, jade, pale, ivory, tan, gold, spark} = Object.fromEntries(Object.entries(paint).map(([k, v]) => [k, rgb(v)]));
  const rand = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, k = y * W + x;
    const side = Math.abs(((u - .25 + 1.5) % 1) - .5) * 2; // 0 ở sống lưng, 1 ở giữa bụng
    // Vảy hình thoi lợp so le; vảy bụng là bản ngang rộng.
    let h, edge, tone;
    if (side > .7) {
      const p = (v * 16) % 1;
      edge = ease(p, 0, .1) * (1 - ease(p, .9, 1)); h = .35 + .5 * p * edge; tone = rand(Math.floor(v * 16), 5);
    } else {
      const a = u * COLS, b = v * ROWS, near = [];
      for (const oy of [0, 1]) for (const ox of [0, .5]) {
        const row = Math.floor(b) + oy, off = ((row % 2) + 2) % 2 * .5, col = Math.round(a - off + (ox - .25) * .02);
        near.push([Math.abs(a - off - col), b - row + .5, col, row]);
      }
      near.sort((p, q) => (p[0] * 1.15 + Math.abs(p[1] - .5)) - (q[0] * 1.15 + Math.abs(q[1] - .5)));
      const [dx, dy, col, row] = near[0], d = dx * 1.15 + Math.abs(dy - .5) * .98;
      edge = 1 - ease(d, .38, .53); h = edge * (.45 + .4 * (1 - d) + .22 * (1 - ease(dx, .0, .07))); tone = rand(((col % COLS) + COLS) % COLS, ((row % ROWS) + ROWS) % ROWS);
    }
    height[k] = h;
    // Yên lưng sẫm hình thoi lớn, viền ngọc, hông ngọc sáng dần xuống bụng ngà.
    const beat = Math.abs(((v * 2) % 1) - .5) * 2, saddle = side - (.2 + .24 * (1 - beat));
    let c = blend(night, deep, ease(saddle, -.12, .03));
    c = blend(c, jade, ease(saddle, .0, .09));
    c = blend(c, pale, (1 - ease(Math.abs(saddle - .025), .012, .04)) * .75);
    c = blend(c, blend(jade, deep, .6), ease(side, .48, .66));
    c = blend(c, blend(ivory, tan, .16 + .3 * tone), ease(side, .67, .73));
    c = blend(c, gold, (1 - ease(Math.abs(side - .695), .008, .022)) * .85);
    // Tia sét chạy dọc sống lưng, nhánh rẽ ở mỗi nhịp.
    const w = u - .25, zig = .036 * (Math.abs(((v * 4 + .1) % 1) - .5) * 4 - 1) + .012 * Math.sin(v * Math.PI * 12);
    let bolt = 1 - ease(Math.abs(w - zig), .0025, .0085);
    for (let i = 0; i < 4; i++) {
      const at = (i + .15) / 4, dv = v - at, s = i % 2 ? 1 : -1;
      if (dv > 0 && dv < .11) bolt = Math.max(bolt, (1 - dv / .11) * (1 - ease(Math.abs(w - s * (.03 + dv * 1.05 + .008 * Math.sin(dv * 190))), .001, .006)));
    }
    c = blend(c, spark, bolt * .82);
    const shade = (.5 + .5 * edge) * (.86 + .28 * tone) * (.92 + .2 * h);
    for (let i = 0; i < 3; i++) { color[k * 3 + i] = clamp(c[i] * mix(shade, 1, bolt * .7), 0, 255); glow[k * 3 + i] = spark[i] * bolt * (.35 + .65 * edge); }
  }
  const normal = Buffer.alloc(W * H * 3), at = (x, y) => height[((y + H) % H) * W + ((x + W) % W)];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = new T.Vector3((at(x - 1, y) - at(x + 1, y)) * 3.2, (at(x, y + 1) - at(x, y - 1)) * 3.2, 1).normalize();
    [n.x, n.y, n.z].forEach((v, i) => { normal[(y * W + x) * 3 + i] = (v * .5 + .5) * 255; });
  }
  const raw = {raw: {width: W, height: H, channels: 3}};
  return {color: await sharp(color, raw).png().toBuffer(), glow: await sharp(glow, raw).resize(512).png().toBuffer(), normal: await sharp(normal, raw).png().toBuffer()};
}

// ---------- Lưới ----------
class Mesh {
  constructor() { this.p = []; this.c = []; this.uv = []; this.j = []; this.w = []; this.i = []; }
  /** Đỉnh ở hệ của khớp `a`, trộn sang khớp `b` theo `t`. */
  add(a, b, t, x, y, z, color, u = 0, v = 0) {
    const at = (j) => { const o = OFF[j] ?? [0, 0, 0]; return new T.Vector3(x - o[0], y - o[1], z - o[2]).applyMatrix4(rest[j]); };
    const q = at(a);
    if (t > 0) q.lerp(at(b), t);
    this.p.push(q.x, q.y, q.z); this.c.push(...new T.Color(color).toArray()); this.uv.push(u, v);
    this.j.push(a, t > 0 ? b : 0, 0, 0); this.w.push(1 - t, t, 0, 0);
    return this.p.length / 3 - 1;
  }
  /** Đỉnh da: trộn bốn đốt liền nhau theo đường cong bậc ba nên chỗ uốn không gãy góc. */
  along(s, x, y, color, u, v) {
    const i = Math.floor(s), t = s - i, w = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3], use = new Map(), q = new T.Vector3();
    w.forEach((n, k) => { const j = clamp(i - 1 + k, 0, last); use.set(j, (use.get(j) ?? 0) + n / 6); });
    for (const [j, n] of use) q.addScaledVector(new T.Vector3(x, y, 0).applyMatrix4(rest[j]), n);
    this.p.push(q.x, q.y, q.z); this.c.push(...new T.Color(color).toArray()); this.uv.push(u, v);
    const list = [...use, [0, 0], [0, 0], [0, 0]].slice(0, 4); this.j.push(...list.map((e) => e[0])); this.w.push(...list.map((e) => e[1]));
    return this.p.length / 3 - 1;
  }
  /** Nối các vòng mặt cắt; `close` là vòng kín không có đường nối ảnh. */
  loft(rings, close = true) {
    for (let r = 1; r < rings.length; r++) { const A = rings[r - 1], B = rings[r], n = A.length; for (let k = 0; k < (close ? n : n - 1); k++) { const m = (k + 1) % n; this.i.push(A[k], B[k], B[m], A[k], B[m], A[m]); } }
  }
  fan(ring, tip, flip) { for (let k = 0; k < ring.length; k++) { const m = (k + 1) % ring.length; this.i.push(...(flip ? [ring[k], ring[m], tip] : [ring[m], ring[k], tip])); } }
}
/** Sừng, nanh, gai: ống thuôn cong theo các điểm, tiết diện dẹt được. */
function spike(m, j, pts, r, flat, from, to, n, steps, root = 1) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), rings = [];
  for (let s = 0; s < steps; s++) {
    const t = s / steps, c = curve.getPoint(t), d = curve.getTangent(t), x = new T.Vector3().crossVectors(d, Math.abs(d.y) > .9 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0)).normalize(), y = new T.Vector3().crossVectors(d, x);
    const w = r * Math.pow(1 - t, .8) * Math.min(1, root + t * 6) * (1 + .06 * Math.sin(t * 40)), col = new T.Color(from).lerp(new T.Color(to), t).getHex();
    rings.push(Array.from({length: n}, (_, k) => { const a = k / n * Math.PI * 2, q = c.clone().addScaledVector(x, Math.cos(a) * w * flat).addScaledVector(y, Math.sin(a) * w); return m.add(j, j, 0, q.x, q.y, q.z, col); }));
  }
  const e = curve.getPoint(1); m.loft(rings); m.fan(rings.at(-1), m.add(j, j, 0, e.x, e.y, e.z, to), true);
}
/** Độ bạnh dọc cổ: nở nhanh ngay sau gáy, tròn vai rồi thuôn dần xuống ngực. */
const hood = (i) => (i < base ? Math.exp(-((Math.abs(i - 4.3) / (i < 4.3 ? 3.2 : 4.5)) ** 3.1)) : 0);
let K = KINDS.loi_xa;
/** Mặt cắt thân: bụng phẳng, lưng gồ; cổ bạnh dẹt và khum về phía bụng. */
function section(i, a) {
  const f = hood(i), r = radius(i), x = Math.cos(a), y = Math.sin(a), w = r + K.hood * f, h = r * (i < base ? mix(.98, .58, f) : 1);
  const px = w * x * (1 + .05 * Math.sin(a * 2) ** 2), py = h * (y < 0 ? Math.max(y * .96, -.9) : y * 1.05);
  return [px, py - .15 * f * x * x + .035 * f * Math.exp(-((x / .22) ** 2)) * (y > 0 ? 1 : 0)];
}
const LEN = 8; // số đốt mỗi lần lặp ảnh da
function body(m, sides, step) {
  const rings = [];
  for (let s = .4; s <= last - .02; s += s < base + 2 ? step / 2 : step) {
    const f = hood(s), ring = [];
    for (let k = 0; k <= sides; k++) {
      const u = k / sides, [x, y] = section(s, u * Math.PI * 2), fade = mix(.35, 1, ease(s, .4, 2.3)), throat = s < 1.1;
      const eye = f > .3 && y > 0 ? 1 : 0;
      ring.push(m.along(s, x * fade, y * fade, throat ? 0x4a1420 : f > .5 && eye && Math.abs(Math.cos(u * Math.PI * 2)) > .93 ? K.rim : 0xffffff, u, s / LEN));
    }
    rings.push(ring);
  }
  m.loft(rings, false);
  const tip = m.add(last, last, 0, 0, 0, -.1, 0x9fe8e0, .25, last / LEN); m.fan(rings.at(-1), tip, true);
}
/** Đầu: sọ trên và hàm dưới là hai khối liền, có gờ mày, má phồng, mõm tròn. Mỗi hàng: z, nửa rộng, cao sọ, sâu hàm. */
const SKULL = [[-.31, .06, .05, .05], [-.255, .085, .082, .08], [-.2, .118, .105, .1], [-.14, .15, .132, .098], [-.07, .178, .146, .09], [0, .176, .146, .08], [.06, .15, .134, .07], [.115, .122, .108, .06], [.16, .11, .09, .054], [.197, .095, .074, .046], [.217, .076, .058, .037], [.229, .05, .036, .024], [.234, .004, .005, .004]];
function head(skin, mouth, sides, rows) {
  const line = [1, 2, 3].map((c) => new T.CatmullRomCurve3(SKULL.map((r) => new T.Vector3(r[c], 0, r[0])))), up = [], low = [], roof = [], bed = [];
  let run = -.45, was = null;
  for (let r = 0; r <= rows; r++) {
    const pts = line.map((c) => c.getPoint(r / rows)), z = pts[0].z, [w, h, d] = pts.map((p) => Math.max(.004, p.x));
    const lip = -.03 + .012 * Math.sin(clamp((z + .1) / .32, 0, 1) * Math.PI * 2), A = [], B = [];
    // Tọa độ ảnh theo chiều cong thật của mặt cắt: vảy đầu mõm không bị dồn thành tia.
    run += was ? Math.hypot(z - was[0], w - was[1]) : 0; was = [z, w];
    const v = run * 1.5, half = .24 * Math.min(1, Math.sqrt((w + h) / .33));
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * Math.PI, x = Math.cos(a), y = Math.sin(a), side = Math.abs(x), wide = w * Math.sign(x) * side ** .86;
      const brow = Math.exp(-(((side - .74) / .15) ** 2)) * Math.exp(-(((z - .07) / .06) ** 2));
      const socket = Math.exp(-(((side - .93) / .07) ** 2)) * Math.exp(-(((z - .085) / .032) ** 2));
      const nose = Math.exp(-(((side - .45) / .12) ** 2)) * Math.exp(-(((z - .19) / .012) ** 2));
      const crease = Math.exp(-((x / .12) ** 2)) * .012 * ease(z, .02, .12);
      A.push(skin.add(0, 0, 0, wide * (1 + .1 * brow - .1 * socket), lip + h * y ** .9 + .03 * brow - crease - .012 * nose, z, nose > .5 ? 0x10182c : 0xffffff, .25 + half * (2 * k / sides - 1), v));
      B.push(skin.add(0, JAW, ease(z, -.15, -.04), wide * .94, lip + .006 - (d + .006) * y ** .85, z - .006, side > .97 ? 0x0c0f1c : 0xffffff, .75 + half * (1 - 2 * k / sides), v));
    }
    up.push(A.reverse()); low.push(B);
    // Vòm miệng và sàn miệng: chỉ thấy khi há, nhạt dần vào họng tối.
    if (z < -.17 || z > .222) continue;
    const flesh = new T.Color(0x3a0d18).lerp(new T.Color(0xc2566a), ease(z, -.08, .16)).getHex(), R = [], F = [];
    for (let k = 0; k <= 6; k++) {
      const x = 1 - k / 3, dome = 1 - x * x;
      R.push(mouth.add(0, 0, 0, w * .94 * x, lip + .005 + h * .34 * dome, z - .008, flesh));
      F.push(mouth.add(0, JAW, ease(z, -.15, -.04), w * .89 * x, lip + .001 - d * .42 * dome, z - .014, flesh));
    }
    roof.push(R); bed.push(F.reverse());
  }
  skin.loft(up, false); skin.loft(low, false); mouth.loft(roof, false); mouth.loft(bed, false);
}
function ball(m, p, r, squash, color, n) {
  const g = new T.SphereGeometry(r, n, Math.ceil(n * .7)).scale(...squash).translate(...p), v = g.attributes.position, at = m.p.length / 3;
  for (let i = 0; i < v.count; i++) m.add(0, 0, 0, v.getX(i), v.getY(i), v.getZ(i), color);
  for (const x of g.index.array) m.i.push(at + x);
}
function build(near) {
  const skin = new Mesh(), horn = new Mesh(), eye = new Mesh(), mouth = new Mesh(), n = near ? 8 : 5, k = near ? 9 : 5;
  body(skin, near ? 24 : 12, near ? .5 : 1); head(skin, mouth, near ? 28 : 12, near ? 26 : 12);
  const {dark, bone, fin: jade, tip, king} = K;
  for (const s of [-1, 1]) {
    spike(horn, 0, [[s * .088, .085, -.03], [s * .125, .15, -.12], [s * .15, .185, -.24], [s * .135, .235, -.36]], .034, .85, dark, bone, n, k + 2);
    spike(horn, 0, [[s * .135, .05, -.06], [s * .2, .075, -.13], [s * .235, .085, -.22]], .022, .8, dark, bone, n, k);
    spike(horn, 0, [[s * .15, -.03, -.09], [s * .2, -.045, -.15], [s * .225, -.04, -.22]], .017, .8, dark, jade, n, k);
    if (near) {
      spike(horn, 0, [[s * .092, -.026, .172], [s * .096, -.07, .182], [s * .088, -.112, .168]], .0135, 1, 0xfff6dc, 0xfffdf4, 7, 7);
      for (const [x, z, h] of [[.066, .198, .05], [.082, .165, .034], [.092, .13, .028], [.1, .095, .022]]) spike(horn, JAW, [[s * x, -.045, z], [s * (x + .002), -.045 + h * .55, z + .004], [s * (x - .004), -.045 + h, z - .002]], .0075, 1, 0xfff6dc, 0xfffdf4, 6, 4);
      for (const [x, z, h] of [[.098, .135, .034], [.108, .1, .028]]) spike(horn, 0, [[s * x, -.026, z], [s * x, -.026 - h * .6, z + .003], [s * (x - .004), -.026 - h, z - .004]], .007, 1, 0xfff6dc, 0xfffdf4, 6, 4);
      spike(horn, TONGUE, [[s * .004, -.03, .06], [s * .006, -.03, .24], [s * .026, -.05, .34]], .0068, 1.7, 0x8e1d3a, 0xe04f74, 6, 7);
    }
    ball(eye, [s * .122, .034, .088], .022, [.75, .95, 1.2], K.eye, near ? 14 : 6);
    ball(horn, [s * .1345, .034, .09], .0125, [.5, 1.45, .42], 0x07080f, near ? 8 : 5);
    // Gờ mày sừng đè trên mắt cho ánh nhìn dữ.
    spike(horn, 0, [[s * .098, .062, .142], [s * .14, .07, .1], [s * .162, .088, .03], [s * .175, .115, -.04]], .017, 1.5, dark, K.brow, n, k + 3, .12);
  }
  // Vây lưng: cao ở gáy, thấp dần về đuôi, đuôi có chùm gai.
  for (let i = 2; i < last - 1; i += near ? 1 : 2) {
    const f = hood(i), [, y] = section(i, Math.PI / 2), size = (i < base ? .1 : .115) * (1 - .8 * Math.pow(Math.max(0, i - base) / (last - base), 1.3)) * (1 - .45 * f);
    spike(horn, i, [[0, y - .012, .03], [0, y + size * .62, -.012], [0, y + size, -.055 - size * .55]], size * .4, .26, dark, i % 2 ? jade : tip, near ? 6 : 3, near ? 5 : 2);
  }
  for (const s of [-1, 1]) for (const i of [last - 6, last - 3]) spike(horn, i, [[s * .02, .01, 0], [s * .07, .03, -.05], [s * .1, .035, -.13]], .014, .4, dark, tip, near ? 6 : 3, near ? 5 : 2);
  // Gai viền bạnh cổ, nghiêng ra sau cho bớt trơn.
  for (const s of [-1, 1]) for (let i = 2.5; i <= (near ? 8 : 7); i += near ? (king ? .7 : 1.1) : 2) {
    const f = hood(i), j = Math.round(i), z = (j - i) * .108, x = radius(i) + K.hood * f, l = (king ? .15 : .075) * f;
    spike(horn, j, [[s * (x - .03), -.15 * f, z], [s * (x + l * .6), -.15 * f - .01, z - l * .35], [s * (x + l), -.15 * f - .01, z - l * 1.1]], l * .22 + .006, .5, dark, king ? tip : jade, near ? 6 : 3, near ? 5 : 2);
  }
  if (!king) return {skin, horn, eye, mouth};
  // ---------- Riêng Xà Vương ----------
  const shell = new Mesh(), core = new Mesh();
  // Vương miện: hai cặp sừng cong vút và một sừng giữa trán.
  for (const s of [-1, 1]) {
    spike(horn, 0, [[s * .06, .11, -.02], [s * .1, .24, -.1], [s * .16, .36, -.26], [s * .11, .5, -.42]], .042, .85, dark, bone, n + 2, k + 5);
    spike(horn, 0, [[s * .125, .075, -.05], [s * .22, .15, -.15], [s * .31, .19, -.3], [s * .3, .27, -.44]], .03, .85, dark, bone, n, k + 3);
    spike(horn, JAW, [[s * .09, -.08, -.02], [s * .15, -.16, -.08], [s * .16, -.23, -.17]], .02, .7, dark, tip, n, k);
    // Râu dài vắt hai bên mõm.
    spike(horn, 0, [[s * .085, -.01, .19], [s * .17, .0, .22], [s * .25, -.08, .15], [s * .28, -.2, .02], [s * .25, -.31, -.06]], .0105, 1, K.fin, tip, near ? 6 : 3, near ? 14 : 5);
  }
  spike(horn, 0, [[0, .105, .06], [0, .19, .05], [0, .27, -.03]], .026, .7, dark, tip, n, k);
  for (let q = 0; q < (near ? 5 : 2); q++) spike(horn, JAW, [[(q - 2) * .018, -.085, .12 - Math.abs(q - 2) * .02], [(q - 2) * .026, -.15, .1], [(q - 2) * .02, -.22 + Math.abs(q - 2) * .025, .05]], .012, .7, dark, tip, near ? 5 : 3, near ? 6 : 2);
  // Pha đầu: lớp xác cũ sẫm màu lợp trên lưng như ngói, thoát xác thì rụng hết.
  for (let i = 1; i <= 34; i += near ? 1 : 2) {
    const rows = [], w = (near ? 8 : 4), len = near ? 1.35 : 2.4, wide = i < base ? .95 : .86;
    for (let r = 0; r <= 3; r++) {
      const v = r / 3, at = i - .4 + v * len, j = clamp(Math.round(at), 0, last), z = (j - at) * .108, row = [];
      for (let q = 0; q <= w; q++) {
        const u = q / w * 2 - 1, a = Math.PI / 2 - u * wide * (1 - .35 * v * v), [x, y] = section(at, a), up = .012 + .05 * v * (1 - .5 * Math.abs(u)), n2 = Math.hypot(x, y) || 1;
        const rag = r === 3 ? .045 * Math.sin(q * 5.3 + i * 2.1) : 0;
        row.push(shell.add(j, j, 0, x + x / n2 * up, y + y / n2 * up, z + rag, new T.Color(0x3a3230).lerp(new T.Color(0x8f7a58), v * v * .85 + .15 * Math.abs(u)).getHex(), a / Math.PI / 2, at / LEN));
      }
      rows.push(row.reverse());
    }
    shell.loft(rows, false);
  }
  // Pha hai: vây sét sáng mọc suốt sống lưng và trên bạnh cổ.
  for (let i = 1; i < last - 2; i += near ? 1 : 2) {
    const f = hood(i), [, y] = section(i, Math.PI / 2), size = (.24 + .07 * Math.sin(i * 2.4)) * (1 - .85 * Math.exp(-(((i - 11) / 2.2) ** 2))) * (1 - .6 * Math.max(0, i - base) / (last - base));
    spike(core, i, [[0, y - .01, .02], [.02 * Math.sin(i * 9), y + size * .55, -.02], [0, y + size, -.09 - size * .5]], size * .24, .3, 0xff8a1c, 0xffeb9c, near ? 5 : 3, near ? 5 : 2);
  }
  return {skin, horn, eye, mouth, shell, core};
}

function write(id, {near, far, images}, joints) {
  const {modes} = K;
  const doc = new Document(); doc.getRoot().getAsset().copyright = K.copyright;
  const buf = doc.createBuffer(), scene = doc.createScene(id), bones = [], skin = doc.createSkin();
  const attr = (type, data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buf);
  for (let i = 0; i <= last; i++) {
    const m = local(rest, i), q = new T.Quaternion().setFromRotationMatrix(m);
    const bone = doc.createNode(joint(i)).setTranslation(new T.Vector3().setFromMatrixPosition(m).toArray()).setRotation(q.toArray());
    (bones[i - 1] ?? scene).addChild(bone); bones.push(bone); skin.addJoint(bone);
  }
  for (const [i, name, parent] of [[JAW, 'Jaw', 0], [TONGUE, 'Tongue', JAW]]) {
    const o = OFF[parent] ?? [0, 0, 0], bone = doc.createNode(name).setTranslation(OFF[i].map((v, k) => v - o[k]));
    bones[parent].addChild(bone); bones[i] = bone; skin.addJoint(bone);
  }
  skin.setSkeleton(bones[0]).setInverseBindMatrices(attr('MAT4', new Float32Array(rest.flatMap((m) => m.clone().invert().toArray()))));
  const tex = (name, image) => doc.createTexture(name).setImage(image).setMimeType('image/png');
  const mats = {
    skin: doc.createMaterial('Scale').setBaseColorTexture(tex('color', images.color)).setNormalTexture(tex('normal', images.normal)).setEmissiveTexture(tex('glow', images.glow)).setEmissiveFactor(K.glow).setRoughnessFactor(.4).setMetallicFactor(.12),
    horn: doc.createMaterial('Horn').setRoughnessFactor(.45).setMetallicFactor(.05).setDoubleSided(true),
    eye: doc.createMaterial('Eye_Gold').setRoughnessFactor(.2).setEmissiveFactor(K.eyeGlow),
    mouth: doc.createMaterial('Mouth').setRoughnessFactor(.35).setDoubleSided(true),
    shell: doc.createMaterial('Shell').setRoughnessFactor(.7).setMetallicFactor(.1).setDoubleSided(true),
    core: doc.createMaterial('Core').setRoughnessFactor(.4).setEmissiveFactor([.62, .27, .03]).setDoubleSided(true),
  };
  mats.shell.setNormalTexture(mats.skin.getNormalTexture());
  for (const [parts, end] of [[near, 'LOD0'], [far, 'LOD1']]) {
    const mesh = doc.createMesh(id + '_' + end);
    for (const [key, m] of Object.entries(parts)) {
      const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(m.p, 3)).setIndex(m.i); geo.computeVertexNormals();
      const N = geo.attributes.normal.array;
      // Đường nối ảnh có hai cột đỉnh trùng chỗ: gộp pháp tuyến để không lộ vệt.
      const same = new Map(); for (let i = 0; i < m.p.length / 3; i++) { const id = [0, 1, 2].map((q) => m.p[i * 3 + q].toFixed(5)).join(); (same.get(id) ?? same.set(id, []).get(id)).push(i); }
      if (key === 'skin') for (const list of same.values()) if (list.length > 1) { const v = new T.Vector3(); for (const i of list) v.add(new T.Vector3().fromArray(N, i * 3)); v.normalize(); for (const i of list) v.toArray(N, i * 3); }
      const prim = doc.createPrimitive().setIndices(attr('SCALAR', new Uint16Array(m.i))).setMaterial(mats[key])
        .setAttribute('POSITION', attr('VEC3', new Float32Array(m.p))).setAttribute('NORMAL', attr('VEC3', new Float32Array(N))).setAttribute('COLOR_0', attr('VEC3', new Float32Array(m.c)))
        .setAttribute('JOINTS_0', attr('VEC4', new Uint16Array(m.j))).setAttribute('WEIGHTS_0', attr('VEC4', new Float32Array(m.w)));
      if (key === 'skin' || key === 'shell') prim.setAttribute('TEXCOORD_0', attr('VEC2', new Float32Array(m.uv)));
      mesh.addPrimitive(prim);
    }
    scene.addChild(doc.createNode(id + '_' + end).setMesh(mesh).setSkin(skin));
  }
  for (const [name, length, speed] of modes) {
    const animation = doc.createAnimation(name), times = Array.from({length: Math.ceil(length * 30) + 1}, (_, i) => Math.min(i / 30, length));
    if (name === 'Attack') times.push(contact, .15); times.sort((a, b) => a - b);
    const input = attr('SCALAR', new Float32Array(times));
    const frames = times.map((t) => { const d = speed * t / length * Math.PI * 2 / 3.45, f = pose(name, t, d); for (const m of f) m.elements[14] -= d; return f; });
    for (let i = 0; i < joints; i++) {
      const tr = [], rot = []; let prev = null;
      for (const f of frames) { const m = local(f, i), q = new T.Quaternion().setFromRotationMatrix(m); if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev = q; tr.push(...new T.Vector3().setFromMatrixPosition(m).toArray()); rot.push(...q.toArray()); }
      for (const [path, data, type] of [['translation', tr, 'VEC3'], ['rotation', rot, 'VEC4']]) {
        const sampler = doc.createAnimationSampler().setInput(input).setOutput(attr(type, new Float32Array(data)));
        animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones[i]).setTargetPath(path).setSampler(sampler));
      }
    }
    const nod = (a) => new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), a).toArray(), lick = times.map((t) => tongue(name, t));
    const root = OFF[TONGUE].map((v, k) => v - OFF[JAW][k]);
    for (const [i, path, data, type] of [[JAW, 'rotation', times.flatMap((t) => nod(jaw(name, t))), 'VEC4'], [TONGUE, 'rotation', lick.flatMap((l) => nod(l.tilt)), 'VEC4'], [TONGUE, 'translation', lick.flatMap((l) => [root[0], root[1], root[2] - TUCK * (1 - l.out)]), 'VEC3']]) {
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(attr(type, new Float32Array(data)));
      animation.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(bones[i]).setTargetPath(path).setSampler(sampler));
    }
  }
  return doc;
}
mkdirSync(VIEW, {recursive: true});
// Trong game thân sau bám đất theo quãng đường thật (client/src/entities/serpentTail.ts), nên chỉ giữ động tác của đầu và cổ.
// Trình xem (tools/reference/snake.mjs) cũng nạp file này: lúc đó không đụng tới bản đã nén của game.
const direct = /loi-xa\.mjs$/.test(process.argv[1] ?? '');
for (const id of Object.keys(KINDS)) {
  K = KINDS[id];
  const parts = {near: build(true), far: build(false), images: await skinImages(K.skin)};
  await new NodeIO().write(`${VIEW}/${id}.glb`, write(id, parts, last + 1));
  if (direct) await new NodeIO().write(`${GAME}/${id}.glb`, write(id, parts, base + 1));
  const count = (b) => Object.values(b).reduce((s, m) => s + m.i.length / 3, 0);
  let [lo, hi] = [1e9, -1e9]; for (const [k, m] of Object.entries(parts.near)) if (k !== 'core') for (let i = 1; i < m.p.length; i += 3) { lo = Math.min(lo, m.p[i]); hi = Math.max(hi, m.p[i]); }
  console.log(id, 'tam giác', count(parts.near), 'bản xa', count(parts.far), 'cao', (hi - lo).toFixed(3));
}
