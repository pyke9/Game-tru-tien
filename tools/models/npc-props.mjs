// Đạo cụ nghề nghiệp của NPC: bản đồ cuộn của Tố Lam, nia thuốc và ba nhành dược liệu của Thanh Y. Hình và tranh bản đồ tự dựng cho dự án.
// Bản đồ: gốc là chỗ tay phải nắm trục phải, +X dọc trục lên trên, giấy trải về -Y, mặt vẽ quay về -Z. Kích thước khớp SCROLL và TRAY trong client/src/entities/motion/handWork.ts.
// Nia: gốc là chỗ người đứng, +Z trước mặt. Nhành thuốc: gốc là chỗ cầm, cành theo +X.
// Dùng: node tools/models/npc-props.mjs, rồi node tools/models/pack.mjs dao_cu_nghe
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { dedup, prune } from '@gltf-transform/functions';
import * as L from './lib.mjs';
import { crease, hash, loft, noise, paint } from './forms.mjs';
const OUT = 'client/public/models/dao_cu_nghe.glb', TAU = Math.PI * 2;
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene('dao_cu_nghe');
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Vỏ kín luôn hướng mặt ra ngoài. */
const out = (p) => { let v = 0; for (let i = 0; i < p.idx.length; i += 3) { const q = [0, 1, 2].map((k) => Array.from(p.pos.slice(p.idx[i + k] * 3, p.idx[i + k] * 3 + 3))), c = cross(q[1], q[2]); v += q[0][0] * c[0] + q[0][1] * c[1] + q[0][2] * c[2]; } if (v < 0) for (let i = 0; i < p.idx.length; i += 3) [p.idx[i + 1], p.idx[i + 2]] = [p.idx[i + 2], p.idx[i + 1]]; return p; };
/** Thân chạy theo `pts`, mỗi điểm [x,y,z,rộng,dày]; `side` là hướng bề rộng. */
const rod = (pts, side = [0, 1, 0], n = 8) => out(loft(pts.map((p, i) => {
  const t = unit([0, 1, 2].map((k) => pts[Math.min(pts.length - 1, i + 1)][k] - pts[Math.max(0, i - 1)][k])), f = unit(cross(t, side)), e = cross(f, t);
  return Array.from({ length: n }, (_, j) => { const a = (j / n) * TAU; return [0, 1, 2].map((k) => p[k] + e[k] * Math.cos(a) * p[3] + f[k] * Math.sin(a) * (p[4] ?? p[3])); });
}), (u, v) => [u, v]));
const disc = (rows, n = 40, wob = 0) => out(loft(rows.map(([r, y]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = r * (1 + wob * (hash(i, r * 9, 2) - 0.5)); return [Math.cos(a) * k, y, Math.sin(a) * k]; })), (u, v) => [u, v]));
const move = (p, f) => L.mapPos(p, f);
const mat = (name, rough, metal = 0) => doc.createMaterial(name).setRoughnessFactor(rough).setMetallicFactor(metal);
let tris = 0;
const add = (parent, name, p, m, at) => { tris += p.idx.length / 3; delete p.rim; if (!m.getBaseColorTexture()) p.uv = null; const o = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(L.writePrim(doc, buf, p, m))); if (at) o.setTranslation(at); parent.addChild(o); return o; };

// ---------- Bản đồ cuộn ----------
const map = doc.createNode('Ban_do'); scene.addChild(map);
const [LOW, HIGH] = [0.052, 0.352];
const wood = mat('Truc', 0.42), brass = mat('Dong', 0.36, 0.7), silk = mat('Lua', 0.8).setDoubleSided(true);
const grain = (q) => L.mix3([0.13, 0.05, 0.026], [0.27, 0.11, 0.05], noise(q[0] * 7, q[1] * 220, q[2] * 220));
const roller = () => [
  paint(crease(rod([[-0.056, 0, 0, 0.0095], [0, 0, 0, 0.0105], [0.044, 0, 0, 0.0095], [0.05, 0, 0, 0.008], [0.36, 0, 0, 0.008], [0.364, 0, 0, 0.0095], [0.392, 0, 0, 0.0095]], [0, 1, 0], 14), 50), grain),
  L.joinParts([rod([[-0.07, 0, 0, 0.004], [-0.066, 0, 0, 0.011], [-0.055, 0, 0, 0.0125], [-0.051, 0, 0, 0.0105]], [0, 1, 0], 14), rod([[0.388, 0, 0, 0.0105], [0.393, 0, 0, 0.0125], [0.404, 0, 0, 0.011], [0.408, 0, 0, 0.004]], [0, 1, 0], 14)].map((p) => paint(crease(p, 50), () => [0.62, 0.43, 0.17]))),
  // Phần giấy còn quấn quanh trục, mép lụa xanh chàm hai đầu.
  paint(crease(rod([[LOW - 0.004, 0, 0, 0.0125], [LOW, 0, 0, 0.0155], [HIGH, 0, 0, 0.0155], [HIGH + 0.004, 0, 0, 0.0125]], [0, 1, 0], 18), 50), (q) => (q[0] < LOW + 0.018 || q[0] > HIGH - 0.018 ? [0.045, 0.1, 0.19] : L.mix3([0.6, 0.48, 0.29], [0.7, 0.58, 0.38], noise(q[0] * 60, q[1] * 300, q[2] * 300)))),
];
for (const side of ['phai', 'trai']) { const g = doc.createNode('Truc_' + side); map.addChild(g); roller().forEach((p, i) => add(g, `Truc_${side}_${i}`, p, [wood, brass, silk][i])); }
// Tranh: núi mực nhiều lớp, sông, đường mòn, lưới tọa độ, dấu son. Bề ngang 1024 ứng với giấy mở hết.
const W = 1024, H = 640, rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const peak = (x, y, w, h) => { const p = [[x - w, y], [x - w * 0.62, y - h * 0.42], [x - w * 0.36, y - h * 0.5], [x - w * 0.1, y - h], [x + w * 0.14, y - h * 0.86], [x + w * 0.4, y - h * 0.46], [x + w * 0.7, y - h * 0.3], [x + w, y]]; const d = p.map((q, i) => (i ? 'L' : 'M') + q.map((v) => v.toFixed(1)).join(' ')).join(''); let folds = ''; for (let i = 0; i < 5; i++) { const t = -0.3 + i * 0.17; folds += `M${x + w * t} ${y - h * (0.78 - Math.abs(t) * 0.9)}l${-w * 0.09} ${h * 0.2}l${w * 0.03} ${h * 0.16}`; } return `<path d="${d}Z" fill="url(#mist)"/><path d="${d}" fill="none" stroke="#2c2a24" stroke-width="4.2" stroke-linejoin="round"/><path d="${folds}" fill="none" stroke="#4b463a" stroke-width="2.2" opacity=".75"/>`; };
const tree = (x, y) => `<path d="M${x} ${y}v-14" stroke="#3b3428" stroke-width="2.4"/><circle cx="${x}" cy="${y - 19}" r="8" fill="#5a7355" opacity=".85"/><circle cx="${x + 6}" cy="${y - 14}" r="6" fill="#486247" opacity=".85"/>`;
const hut = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 0h28v-12h-28z" fill="#e2cfa3" stroke="#3a2a1d" stroke-width="2.4"/><path d="M-22 -11q12 -4 22 -16q10 12 22 16z" fill="#8c3a2a" stroke="#3a2a1d" stroke-width="2.4"/></g>`;
let trees = ''; for (let i = 0; i < 46; i++) { const x = 60 + rnd() * 900, y = 330 + rnd() * 240; if (Math.abs(x - 520) > 90 || Math.abs(y - 400) > 70) trees += tree(x, y); }
let grid = ''; for (let i = 1; i < 8; i++) grid += `M${i * 128} 34V606`; for (let i = 1; i < 5; i++) grid += `M34 ${i * 128}H990`;
let fibre = ''; for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H; fibre += `M${x} ${y}l${rnd() * 26 - 13} ${rnd() * 8 - 4}`; }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c8a80" stop-opacity=".92"/><stop offset=".55" stop-color="#93a58c" stop-opacity=".6"/><stop offset="1" stop-color="#e4d2a6" stop-opacity=".25"/></linearGradient><radialGradient id="age" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#a97b3a" stop-opacity="0"/><stop offset="1" stop-color="#8a5a24" stop-opacity=".42"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="#ead9ae"/><path d="${fibre}" stroke="#b99a5f" stroke-width="1" opacity=".5"/><path d="${grid}" stroke="#a5864f" stroke-width="1.4" stroke-dasharray="7 7" opacity=".6"/>
${peak(150, 250, 120, 170)}${peak(860, 270, 130, 200)}${peak(330, 215, 110, 130)}${peak(690, 210, 120, 150)}${peak(505, 190, 130, 135)}
<path d="M610 205C560 270 700 300 640 360S470 470 560 640" fill="none" stroke="#3f6f86" stroke-width="30" opacity=".55"/><path d="M606 205C552 272 690 300 630 360S456 470 546 640M618 205C572 270 712 300 652 360S488 470 578 640" fill="none" stroke="#2f5364" stroke-width="2.6"/>
${trees}<path d="M40 470C150 430 220 520 330 450S460 400 505 402M505 402C640 420 760 520 985 455M505 402C470 330 400 300 380 236" fill="none" stroke="#a03021" stroke-width="5" stroke-dasharray="15 9"/>
<circle cx="505" cy="402" r="36" fill="#e9dcb8" stroke="#3a2a1d" stroke-width="3"/><circle cx="505" cy="402" r="24" fill="none" stroke="#b0843a" stroke-width="3"/>${hut(505, 412, 1)}${hut(195, 455, 0.8)}${hut(815, 470, 0.9)}${hut(380, 250, 0.7)}
<g transform="translate(905 545)" stroke="#3a2a1d" stroke-width="2.4" fill="none"><circle r="33"/><path d="M0 -44L9 0L0 44L-9 0Z" fill="#a03021"/><path d="M-44 0L0 8L44 0L0 -8Z" fill="#d9b566"/></g>
<rect x="70" y="60" width="54" height="54" rx="6" fill="#a62a1c"/><path d="M80 74h34M80 87h22v14M97 74v27M108 87v14" stroke="#f0dcb0" stroke-width="4.5" fill="none"/>
<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="#5b4426" stroke-width="4"/><rect x="31" y="31" width="${W - 62}" height="${H - 62}" fill="none" stroke="#5b4426" stroke-width="1.6"/><rect width="${W}" height="${H}" fill="url(#age)"/></svg>`;
if (process.argv[2]) await L.sharp(Buffer.from(svg)).png().toFile(process.argv[2]);
const paperMat = mat('To_ban_do', 0.88).setBaseColorTexture(doc.createTexture('Ban_do').setImage(await L.sharp(Buffer.from(svg)).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'));
// Lưng cuộn là mặt khách nhìn thấy trước: lụa ngà, viền chàm, dải mây và huy hiệu la bàn.
const cloud = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-46 10h92M-40 10c-14 0 -14 -20 2 -20c2 -18 30 -18 32 -2c8 -10 26 -6 24 8c14 -4 22 14 8 14M-22 4c-6 -8 8 -14 12 -6" fill="none" stroke="#4f6f82" stroke-width="5" stroke-linecap="round"/>`;
const back = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="480"><rect width="768" height="480" fill="#d9cba6"/><path d="${Array.from({ length: 48 }, (_, i) => `M0 ${i * 10}H768`).join('')}" stroke="#c9b88d" stroke-width="2" opacity=".6"/><rect width="768" height="48" fill="#1f3d5c"/><rect y="432" width="768" height="48" fill="#1f3d5c"/><path d="M0 54H768M0 426H768" stroke="#c39a45" stroke-width="5"/><path d="${Array.from({ length: 16 }, (_, i) => `M${i * 48 + 6} 24l18 -13l18 13l-18 13zM${i * 48 + 6} 456l18 -13l18 13l-18 13z`).join('')}" fill="none" stroke="#c39a45" stroke-width="3"/>
${cloud(150, 170, 1)}${cloud(230, 340, 0.8)}${cloud(610, 160, 0.85)}${cloud(560, 345, 1)}
<g transform="translate(384 240)" stroke="#7c2b20" stroke-width="5" fill="none"><circle r="92"/><circle r="78" stroke-width="2.5"/><path d="M0 -112L17 -17L112 0L17 17L0 112L-17 17L-112 0L-17 -17Z" fill="#b8893a" stroke="#5f2a1c"/><path d="M0 -62L10 0L0 62L-10 0Z" fill="#7c2b20"/><circle r="9" fill="#e9dcb8"/></g></svg>`;
const backMat = mat('Lot_lua', 0.72).setBaseColorTexture(doc.createTexture('Lot').setImage(await L.sharp(Buffer.from(back)).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'));
/** Tờ giấy bề ngang 1 (kéo giãn theo độ mở), hơi võng ra ngoài ở giữa; mặt sau là lụa lót. */
const sheet = (front) => { const nx = 16, ny = 4, pos = [], nor = [], uv = [], idx = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, z = 0.012 * Math.sin(u * Math.PI) * (1 - 0.4 * v) + (front ? -0.0006 : 0.0006); pos.push(L.mix(LOW, HIGH, v), -(1 - u), z); nor.push(0, 0, front ? -1 : 1); uv.push(u, 1 - v); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1, q = [a, a + 1, b, b, a + 1, b + 1]; idx.push(...(front ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); } return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx), rim: [] }; };
add(map, 'Giay', sheet(true), paperMat);
add(map, 'Lot', sheet(false), backMat);

// ---------- Nia thuốc ----------
const TOP = 0.86, Z = 0.5, R = 0.235, tray = doc.createNode('Nia').setTranslation([0, 0, 0]); scene.addChild(tray);
const cane = mat('Tre', 0.66), leafMat = mat('La', 0.78), clay = mat('Gom', 0.5);
const bamboo = (q) => { const k = Math.abs(((q[1] * 5.2 + 100) % 1) - 0.5); return L.mix3(L.mix3([0.33, 0.24, 0.1], [0.5, 0.39, 0.18], noise(q[0] * 80, q[1] * 6, q[2] * 80)), [0.17, 0.11, 0.045], k < 0.035 ? 0.75 : 0); };
const legs = [0, 1, 2].map((i) => { const a = (i / 3) * TAU + Math.PI / 2, at = (r, y) => [Math.cos(a) * r, y, Z + Math.sin(a) * r]; return rod([[...at(0.25, -0.02), 0.013], [...at(0.075, 0.46), 0.0125], [...at(-0.17, TOP - 0.035), 0.012]], [1, 0, 0], 10); });
const ties = [disc([[0.062, 0.44], [0.092, 0.45], [0.092, 0.475], [0.062, 0.485]], 24)].map((p) => move(p, (q) => [q[0], q[1], q[2] + Z]));
add(tray, 'Chan', L.joinParts([...legs.map((p) => paint(crease(p, 50), bamboo)), ...ties.map((p) => paint(crease(p, 40), (q) => L.mix3([0.2, 0.12, 0.05], [0.34, 0.22, 0.1], noise(q[0] * 90, q[1] * 300, q[2] * 90))))]), cane);
// Nia đan nong mốt: ô sáng tối xen kẽ, vành cạp hai lớp.
const weave = (q) => { const a = Math.floor(q[0] / 0.0135), b = Math.floor((q[2] - Z) / 0.0135), k = ((a + b) & 1) ? 0 : 1; return L.mix3([0.36, 0.25, 0.1], [0.6, 0.46, 0.22], 0.2 + 0.6 * k + 0.2 * hash(a, b, 3)); };
const floorRows = []; for (let i = 0; i <= 17; i++) floorRows.push([Math.max(0.002, (R - 0.012) * (i / 17)), TOP - 0.008]);
const bed = disc([...floorRows, [R - 0.004, TOP + 0.03], [R + 0.008, TOP + 0.034], [R + 0.012, TOP + 0.02], [R + 0.004, TOP - 0.016], [0.01, TOP - 0.02]], 72);
add(tray, 'Mat_nia', paint(crease(move(bed, (q) => [q[0], q[1], q[2] + Z]), 40), (q) => (Math.hypot(q[0], q[2] - Z) > R - 0.006 ? bamboo([q[0], Math.atan2(q[2] - Z, q[0]) * 0.8, q[2]]) : weave(q))), cane);
// Lá: phiến dẹt có gân giữa, hơi cong.
const leaf = (len, w, bend, c0, c1) => { const n = 7, p = rod(Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [t * len, 0, bend * len * t * t, Math.max(0.0006, w * Math.sin(Math.PI * Math.min(0.98, 0.08 + t * 0.9)) ** 0.8), 0.0009]; }), [0, 1, 0], 6); return paint(crease(p, 70), (q) => L.mix3(L.mix3(c0, c1, q[0] / len), c0.map((v) => v * 1.45), Math.abs(q[1]) < w * 0.16 ? 0.6 : 0)); };
const turn = (p, yaw, pitch, roll, at) => { const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)], f = ([x, y, z]) => { [y, z] = [y * cr - z * sr, y * sr + z * cr]; [x, y] = [x * cp - y * sp, x * sp + y * cp]; return [x * cy + z * sy, y, -x * sy + z * cy]; }; for (const [arr, o] of [[p.pos, at], [p.nor, [0, 0, 0]]]) for (let i = 0; i < arr.length; i += 3) arr.set(f([arr[i], arr[i + 1], arr[i + 2]]).map((v, k) => v + o[k]), i); return p; };
const pile = (cx, cz, n, make) => L.joinParts(Array.from({ length: n }, (_, i) => { const a = i * 2.4, r = 0.052 * Math.sqrt(i / n); return turn(make(i), hash(i, 1, 4) * TAU, (hash(i, 2, 4) - 0.35) * 0.5, Math.PI / 2 + (hash(i, 3, 4) - 0.5) * 0.9, [cx + Math.cos(a) * r, TOP + 0.002 + 0.028 * (1 - r / 0.052) * hash(i, 5, 5), Z + cz + Math.sin(a) * r]); }));
add(tray, 'Dong_la', L.joinParts([
  pile(0.125, 0.06, 30, (i) => leaf(0.045 + 0.02 * hash(i, 7, 1), 0.011, 0.35, [0.1, 0.2, 0.06], [0.2, 0.32, 0.1])),
  pile(0.02, 0.145, 26, (i) => leaf(0.03 + 0.015 * hash(i, 8, 1), 0.008, 0.6, [0.42, 0.17, 0.05], [0.62, 0.3, 0.08])),
  pile(-0.13, 0.07, 22, (i) => { const l = 0.05 + 0.02 * hash(i, 9, 2); return paint(crease(rod([[0, 0, 0, 0.003], [l * 0.3, 0.002, 0.004, 0.0065], [l * 0.7, -0.002, 0.003, 0.0055], [l, 0.003, 0, 0.0015]], [0, 1, 0], 7), 60), (q) => L.mix3([0.45, 0.3, 0.15], [0.66, 0.5, 0.3], noise(q[0] * 200, q[1] * 90, 3))); }),
]), leafMat);
const bowl = move(disc([[0.02, 0], [0.03, 0.001], [0.044, 0.018], [0.05, 0.038], [0.046, 0.038], [0.04, 0.02], [0.012, 0.008]], 28), (q) => [q[0] + 0.115, q[1] + TOP - 0.008, q[2] + Z - 0.095]);
add(tray, 'Bat', paint(crease(bowl, 40), (q) => (q[1] > TOP + 0.026 ? [0.2, 0.11, 0.06] : L.mix3([0.3, 0.42, 0.38], [0.4, 0.52, 0.46], noise(q[0] * 70, q[1] * 70, q[2] * 70)))), clay);

// ---------- Ba nhành thuốc ----------
const stem = (l, c) => paint(crease(rod([[-0.035, 0, 0, 0.0022], [0.04, 0, 0, 0.0024], [l * 0.6, 0.003, 0.004, 0.002], [l, 0, 0.012, 0.001]], [0, 1, 0], 6), 60), () => c);
const twig = (l, n, w, c0, c1, cs) => [stem(l, cs), ...Array.from({ length: n }, (_, i) => { const t = 0.28 + (0.7 * i) / n, s = i & 1 ? 1 : -1; return turn(leaf(w * (1.15 - t * 0.45), w * 0.24, 0.3, c0, c1), 0, s * (0.95 - t * 0.35), s * 0.5 + (hash(i, 4, 6) - 0.5) * 0.7, [l * t, 0, 0.012 * t * t]); })];
const petal = (l, colour, heart) => Array.from({ length: 6 }, (_, i) => turn(paint(crease(rod([[0, 0, 0, 0.001, 0.0008], [0.008, 0, 0.002, 0.0048, 0.0008], [0.015, 0, 0.0055, 0.004, 0.0008], [0.019, 0, 0.009, 0.0008]], [0, 1, 0], 6), 70), (q) => L.mix3(heart, colour, L.smooth(0.002, 0.009, q[0]))), 0, (i / 6) * TAU, 0, [0, 0, 0])).map((p) => turn(p, Math.PI / 2, 0, 0, [l, 0, 0.012]));
const herbs = [
  [...twig(0.2, 9, 0.058, [0.06, 0.2, 0.05], [0.2, 0.42, 0.12], [0.2, 0.27, 0.1]), ...petal(0.2, [0.86, 0.82, 0.93], [0.75, 0.5, 0.12])],
  [...twig(0.18, 13, 0.04, [0.09, 0.22, 0.13], [0.3, 0.44, 0.26], [0.33, 0.12, 0.1]), ...[0, 1, 2, 3, 4].map((i) => { const a = i * 1.26; return turn(paint(crease(rod([[0, 0, 0, 0.001], [0.004, 0, 0, 0.0055], [0.009, 0, 0, 0.0055], [0.013, 0, 0, 0.001]], [0, 1, 0], 8), 80), () => [0.62, 0.05, 0.04]), 0, a, 0, [0.176 + 0.008 * Math.cos(a), 0.008 * Math.sin(a), 0.012]); })],
  twig(0.19, 7, 0.075, [0.1, 0.24, 0.16], [0.34, 0.45, 0.16], [0.28, 0.2, 0.1]),
];
herbs.forEach((h, i) => add(scene, 'Nhanh_' + (i + 1), L.mapPos(L.joinParts(h), (q) => q.map((v) => v * 1.25)), leafMat));

// ---------- Đèn lồng cầm tay ----------
// Gốc là chỗ nắm, cán theo +X; `Den_than` treo ở đầu cán, rủ theo -Y, client giữ cho nó luôn thẳng đứng.
const den = doc.createNode('Den'); scene.addChild(den);
const REACH = 0.42, DROP = 0.3, red = mat('Den_giay', 0.6).setEmissiveFactor([1, 0.4, 0.12]);
add(den, 'Den_can', paint(crease(rod([[-0.1, 0, 0, 0.011], [-0.092, 0, 0, 0.0135], [-0.05, 0, 0, 0.0125], [0.06, 0, 0, 0.0115], [0.07, 0, 0, 0.0095], [0.26, 0.004, 0, 0.0085], [REACH - 0.01, 0.016, 0, 0.007], [REACH + 0.018, 0.026, 0, 0.0085], [REACH + 0.026, 0.027, 0, 0.003]], [0, 0, 1], 12), 50), grain), wood);
const than = doc.createNode('Den_than').setTranslation([REACH, 0.004, 0]); den.addChild(than);
const RIB = 12, ballR = (y) => 0.098 * Math.sqrt(Math.max(0, 1 - ((y + DROP) / 0.118) ** 2)) + 0.012;
const ball = out(loft(Array.from({ length: 15 }, (_, j) => { const y = -DROP - 0.108 + (j / 14) * 0.216; return Array.from({ length: RIB * 4 }, (_, i) => { const a = (i / (RIB * 4)) * TAU, k = ballR(y) * (1 - 0.045 * Math.abs(Math.cos((a * RIB) / 2)) ** 6); return [Math.cos(a) * k, y, Math.sin(a) * k]; }); }), (u, v) => [u, v]));
add(than, 'Den_vo', paint(crease(ball, 60), (q) => { const a = Math.atan2(q[2], q[0]), rib = Math.abs(Math.cos((a * RIB) / 2)) ** 14, k = Math.abs(q[1] + DROP) / 0.108; return L.mix3(L.mix3([1, 0.56, 0.2], [0.8, 0.16, 0.05], k * k), [0.35, 0.05, 0.02], rib * 0.7); }), red);
add(than, 'Den_khung', L.joinParts([
  ...[[-DROP + 0.106, 1], [-DROP - 0.106, -1]].map(([y, s]) => disc([[0.012, y + s * 0.022], [0.034, y + s * 0.022], [0.043, y + s * 0.01], [0.043, y - s * 0.006], [0.02, y - s * 0.008]], 24)),
  rod([[0, 0, 0, 0.002], [0, -DROP + 0.13, 0, 0.002]], [1, 0, 0], 6), rod([[0, -0.004, 0, 0.004], [0, -0.018, 0, 0.0085], [0, -0.03, 0, 0.0045]], [1, 0, 0], 10),
].map((p) => paint(crease(p, 45), () => [0.6, 0.42, 0.16]))), brass);
add(than, 'Den_tua', L.joinParts([rod([[0, -DROP - 0.126, 0, 0.003], [0, -DROP - 0.142, 0, 0.0105], [0, -DROP - 0.158, 0, 0.004]], [1, 0, 0], 10), rod([[0, -DROP - 0.157, 0, 0.004], [0, -DROP - 0.166, 0, 0.0095], [0, -DROP - 0.25, 0, 0.0125], [0, -DROP - 0.253, 0, 0.004]], [1, 0, 0], 14)].map((p) => paint(crease(p, 60), (q) => L.mix3([0.62, 0.1, 0.05], [0.4, 0.04, 0.03], hash(Math.round(Math.atan2(q[2], q[0]) * 6), 1, 2))))), leafMat);

doc.getRoot().getAsset().copyright = 'Hand lantern, map scroll, herb tray and herb sprigs: original work for this project';
await doc.transform(prune(), dedup()); await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris, Math.round(statSync(OUT).size / 1024) + ' KB');
