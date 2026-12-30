// Thiết kế riêng của từng loài sói: file gốc, bộ lông, màu, dáng, chi tiết phụ. `wolf.mjs` đọc bảng này.
// Tọa độ ở đây là của sói mẫu Black Wolf (mét): z về trước, y lên trên.
import { clamp, smooth, mix3 } from './lib.mjs';

/** Nội suy gấp khúc qua các cặp [tọa độ của loài, tọa độ của sói mẫu]; `back` đổi chiều. */
export function curve(pairs, v, back = false) {
  const [a, b] = back ? [1, 0] : [0, 1];
  let i = 1; while (i < pairs.length - 1 && v > pairs[i][a]) i++;
  const p = pairs[i - 1], q = pairs[i];
  return p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b]);
}
const scale = (k) => [[0, 0], [k, 1]];
/** Quy đổi tầm vóc của Arctic Wolf. */
const ARCTIC = [scale(0.93), scale(0.925), [[-0.67, -0.74], [-0.47, -0.53], [-0.08, -0.09], [0.12, 0.15], [0.43, 0.46], [0.72, 0.79]]];
const noise = (x, y, z) => Math.sin(x * 31 + z * 17) * 0.4 + Math.sin(y * 23 - z * 29 + 1.7) * 0.35 + Math.sin((x + y) * 53 + z * 41) * 0.25;
/** Các vùng chung trên thân sói, 0 đến 1. */
function zones([x, y, z], spine) {
  const ax = Math.abs(x);
  return {
    back: smooth(-0.02, 0.09, y - spine),
    belly: (z > -0.45 && z < 0.5 ? 1 : 0) * smooth(0, -0.13, y - spine) * smooth(0.13, 0.05, ax),
    chest: smooth(0.36, 0.46, z) * smooth(0.86, 0.72, y) * smooth(0.36, 0.5, y),
    muzzle: smooth(0.5, 0.56, z) * smooth(0.94, 0.89, y),
    bridge: smooth(0.5, 0.56, z) * smooth(0.94, 0.965, y),
    leg: z > -0.62 ? smooth(0.42, 0.16, y) : 0,
    tail: smooth(-0.5, -0.58, z), tailTip: smooth(-0.5, -0.58, z) * smooth(0.42, 0.22, y),
    mane: smooth(0.0, 0.12, z) * smooth(0.56, 0.44, z) * smooth(0.55, 0.72, y),
  };
}
const shade = (c, tip, id, hash, lift = 0.72, gain = 1.1) => c.map((v) => clamp(v * (hash(id) * 0.4 + 0.8) * (lift + tip * gain)));

/** Vai gù cao, bè ngang, lưng dốc xuống hông thấp; `k` là mức mạnh. */
const sloped = (k) => ([x, y, z]) => {
  const hump = Math.exp(-(((z - 0.25) / 0.2) ** 2)), up = smooth(0.52, 0.8, y), rump = smooth(-0.1, -0.42, z) * smooth(0.42, 0.62, y);
  return [x * (1 + 0.34 * k * hump * smooth(0.4, 0.62, y) - 0.05 * rump), y + (0.13 * hump * up - 0.045 * rump) * k, z];
};
/** Đá mọc trên thân: phiến vai xếp lớp, gai sống lưng nhỏ dần, giáp cẳng chân trước, mảnh hông và chùy đuôi. */
async function rocks({ L, stone, where, borrow, hash, TOP, bin }, k) {
  const { part, material } = await borrow('stone-golem', 'Rock'), src = L.islands(part).sort((a, b) => b.idx.length - a.idx.length).slice(0, 36), out = [];
  let n = 0; const put = (o) => { n++; out.push(stone(src[[5, 18, 23, 8, 11, 20, 25, 6, 9][n % 9]], { chip: n, ...o, keep: (o.keep ?? 0.3) * 0.5 })); };
  for (const s of [-1, 1]) {
    const S = s > 0 ? 'L' : 'R', w = 0.8 + 0.2 * k;
    // Vai: ba phiến chồng như ngói, phiến trên đè phiến dưới, mép dưới chìa ra
    put({ at: [s * 0.145, 0.56, 0.31], size: [0.09, 0.19 * w, 0.19], tilt: [-0.15, 0, s * 0.22], bone: `Front_Upper_${S}` });
    put({ at: [s * 0.15, 0.68, 0.28], size: [0.095, 0.21 * w, 0.27], tilt: [-0.3, 0, s * 0.42], bone: `Front_Upper_${S}`, keep: 0.4 });
    put({ at: [s * 0.115, 0.79, 0.22], size: [0.11, 0.24 * w, 0.27], tilt: [-0.55, 0, s * 0.72], bone: 'Chest', keep: 0.4 });
    put({ at: [s * 0.1, 0.78, 0.05], size: [0.075, 0.17 * w, 0.17], tilt: [-0.7, 0, s * 0.75], bone: 'Chest' });
    put({ at: [s * 0.105, 0.73, -0.36], size: [0.07, 0.17, 0.2], tilt: [-0.5, 0, s * 0.62], bone: 'Hips' });
    put({ at: [s * 0.125, 0.61, -0.41], size: [0.06, 0.16, 0.16], tilt: [-0.4, 0, s * 0.2], bone: `Hind_Upper_${S}` });
    const f = where(`Front_Lower_${S}`), g = where(`Front_Pastern_${S}`), mid = (t) => f.map((v, i) => v + (g[i] - v) * t);
    for (const [t, l] of [[0.3, 0.14], [0.72, 0.12]]) { const m = mid(t); put({ at: [m[0] + s * 0.014, m[1], m[2] + 0.026], size: [0.08, l, 0.066], bone: `Front_Lower_${S}` }); }
  }
  // Sống lưng: phiến nhọn ngả sau, cao thấp xen nhau, lệch hai bên
  const SPINE = [[0.27, 0.15, 'Chest'], [0.2, 0.25, 'Chest'], [0.11, 0.17, 'Chest'], [0.02, 0.21, 'Chest'], [-0.08, 0.13, 'Spine'], [-0.16, 0.15, 'Spine'], [-0.26, 0.09, 'Spine'], [-0.36, 0.1, 'Hips']];
  SPINE.forEach(([z, h, bone], i) => put({ at: [(i % 2 ? 0.026 : -0.026), TOP[bin(z)] + h * 0.3 * k, z - h * 0.15], size: [0.06 + h * 0.2, h * 1.35 * k, 0.09 + h * 0.36], tilt: [-0.65, (hash(i + 4) - 0.5) * 0.6, (i % 2 ? -1 : 1) * 0.22], taper: 0.62, bone, keep: 0.35 }));
  // Chùy đuôi: các cục đá bám kín quanh đoạn đuôi cuối
  const t = where('Tail3'), u = where('Tail5');
  for (const [i, f, w] of [[0, 0.0, 0.13], [1, 0.3, 0.19], [2, 0.65, 0.21], [3, 1, 0.15]]) put({ at: [(i % 2 ? 0.018 : -0.018), t[1] + (u[1] - t[1]) * f, t[2] + (u[2] - t[2]) * f], size: [w * k, w * k, w * 1.25 * k], tilt: [i, i * 2, i], bone: i < 2 ? 'Tail3' : 'Tail4' });
  const paintRock = (rock, dark = [0.2, 0.177, 0.15], light = [0.68, 0.61, 0.5]) => {
  const col = new Float32Array(rock.pos.length);
  for (let i = 0; i < col.length; i += 3) { const l = 1.15 + 0.35 * rock.nor[i + 1], v = 0.5 + 0.5 * noise(rock.pos[i] * 0.4, rock.pos[i + 1] * 0.4, rock.pos[i + 2] * 0.4); col.set(mix3(dark, light, clamp(v * 0.6 + (l - 0.6) * 0.4)).map((c) => clamp(c * (0.55 + l * 0.4))), i); }
  rock.col = col; rock.keepCol = true; return rock; };
  const rock = paintRock(L.joinParts(out)); rock.lite = paintRock(L.joinParts(out.map((o) => o.lite)));
  material.setRoughnessFactor(0.95); return { rock: ['Rock', rock, material], src, paintRock, material };
}

export const KINDS = {
  tich_lang: { src: 'black-wolf', title: 'Black Wolf', armour: true, fur: { mane: 1.25, long: 1.75, every: 2, droop: 0.12, crest: [0.2, 0.36, 0.5], tail: 1.25, tail2: 1.6 } },

  // Sói rừng gầy: thân hẹp, bờm rối thưa dính lá, xám xanh pha rêu
  thanh_lang: {
    src: 'gray-wolf', title: 'Gray Wolf', eye: [0.62, 0.95, 0.42],
    fur: { mane: 1.05, long: 1.45, every: 3, droop: 0.28, crest: [], tail: 1.05, tail2: 0 },
    shape: ([x, y, z]) => { const tuck = z > -0.42 && z < 0.12 ? Math.sin(((z + 0.42) / 0.54) * Math.PI) : 0; return [x * (1 - 0.13 * (z < 0.45 ? 1 : 0) - 0.06 * tuck), y < 0.6 && y > 0.4 ? y + tuck * 0.05 * smooth(0.62, 0.5, y) : y, z]; },
    bones: { Head: 1.12, Ear_L: 1.05, Ear_R: 1.05, Front_Paw_L: 1.12, Front_Paw_R: 1.12, Hind_Paw_L: 1.1, Hind_Paw_R: 1.1, Tail2: 1 },
    stance: { Neck1: [0.22], Head: [-0.2], Tail1: [0.35] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), n = noise(...p);
      let c = mix3([0.13, 0.165, 0.175], [0.03, 0.048, 0.056], z.back);
      c = mix3(c, [0.06, 0.095, 0.035], smooth(0.1, 0.5, n) * 0.6 * (1 - z.muzzle));
      c = mix3(c, [0.4, 0.41, 0.33], clamp(Math.max(z.belly, z.chest * 0.8, z.muzzle * 0.85)));
      c = mix3(c, [0.03, 0.045, 0.04], z.bridge * 0.8); c = mix3(c, [0.17, 0.16, 0.105], z.leg * 0.8); c = mix3(c, [0.03, 0.045, 0.035], z.tailTip * 0.9);
      return shade(c, tip, id, hash);
    },
    extras({ L, doc, tufts, rootOf, hash, spine }) { // lá: ngọn chùm lông ép dẹt, xoay lệch, cài vào bờm và lưng
      const m = doc.createMaterial('Leaf').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.65).setMetallicFactor(0).setDoubleSided(true), out = [];
      tufts.forEach((t, i) => {
        const { mid: [, y, z] } = L.bounds(t); if (t.solid || !(z > -0.4 && z < 0.5 && y > 0.6) || hash(i + 9) > 0.2) return;
        const r = rootOf(t), c = L.clonePart(t), up = [Math.sign(r[0] || 1) * 0.035, 0.03], a = hash(i) * 6.28;
        L.mapPos(c, (q) => { const v = q.map((s, k) => (s - r[k]) * 0.6), u = [v[0] * 1.9, v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)]; const far = Math.abs(r[0]) + Math.max(0, r[1] - spine(r[2])); return [r[0] + u[0] + up[0], r[1] + u[1] * 0.8 + up[1] * (far > 0 ? 1 : 0), r[2] + u[2] * 1.2]; });
        const g = [[0.12, 0.24, 0.03], [0.2, 0.26, 0.04], [0.26, 0.15, 0.035]][Math.floor(hash(i + 3) * 3)]; c.col = Float32Array.from({ length: c.pos.length }, (_, k) => g[k % 3]); out.push(L.simplifyPart(c, 0.2, 0.2));
      });
      const leaf = L.joinParts(out); leaf.keepCol = true; return [['Leaf', leaf, m]];
    },
  },

  // Vai u dày, bờm dựng đứng, đen ánh lam, rách một tai; không giáp, không sẹo
  hac_lang: {
    src: 'black-wolf', title: 'Black Wolf', eye: [0.35, 0.72, 1],
    fur: { mane: 1.35, long: 1.6, every: 1, droop: 0.04, crest: [0.02, 0.12, 0.24, 0.36, 0.48], crestSize: 0.15, crestLift: 1.0, tail: 1.2, tail2: 1.45 },
    shape: ([x, y, z]) => { const s = Math.exp(-(((z - 0.27) / 0.16) ** 2)) * smooth(0.36, 0.55, y); return [x * (1 + 0.24 * s), y + 0.05 * s * smooth(0.6, 0.76, y), z]; },
    ear: ({ min, max, mid }) => ([x, y]) => (Math.abs(y - min[1] - (max[1] - min[1]) * 0.55) / (max[1] - min[1])) * 3.2 - ((x - mid[0]) / (max[0] - mid[0]) - 0.05), // khuyết hình nêm ở mép ngoài
    bones: { Head: 1.18, Ear_L: 0.95, Ear_R: 0.95, Front_Paw_L: 1.36, Front_Paw_R: 1.36, Hind_Paw_L: 1.2, Hind_Paw_R: 1.2, Front_Upper_L: 1.08, Front_Upper_R: 1.08 },
    stance: { Neck1: [0.44], Neck2: [0.16], Head: [-0.42], Tail1: [0.55] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine);
      let c = mix3([0.034, 0.047, 0.088], [0.014, 0.02, 0.04], z.back);
      c = mix3(c, [0.06, 0.082, 0.135], clamp(Math.max(z.belly, z.chest * 0.7, z.muzzle * 0.9)));
      c = mix3(c, [0.004, 0.005, 0.01], z.bridge); c = mix3(c, [0.02, 0.027, 0.048], z.leg * 0.8);
      const s = shade(c, tip, id, hash, 0.7, 0.9); // ngọn lông bắt ánh lam
      return mix3(s, [0.09, 0.2, 0.42], smooth(0.55, 0.8, tip) * 0.45 * Math.max(z.back, z.mane, z.tail));
    },
  },

  // Bờm và đuôi rất dài, trắng phớt lam, sương đóng ở chân, bụng và chóp đuôi
  suong_lang: {
    src: 'arctic-wolf', title: 'Arctic Wolf', eye: [0.4, 0.86, 1], frame: ARCTIC,
    fur: { mane: 1.4, long: 2.1, every: 2, droop: 0.3, body: 1.12, crest: [0.2, 0.4], crestSize: 0.11, crestLift: 0.45, tail: 1.6, tail2: 2.1 },
    bones: { Head: 1.14, Ear_L: 0.95, Ear_R: 0.95, Front_Paw_L: 1.42, Front_Paw_R: 1.42, Hind_Paw_L: 1.36, Hind_Paw_R: 1.36, Tail2: 1.2 },
    stance: { Neck1: [0.2], Head: [-0.18], Tail1: [0.9], Tail3: [-0.3], Tail4: [-0.3] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), n = noise(...p);
      let c = mix3([0.62, 0.69, 0.76], [0.3, 0.4, 0.52], z.back * 0.85 * (0.75 + n * 0.4));
      c = mix3(c, [0.8, 0.84, 0.88], clamp(Math.max(z.belly, z.chest, z.muzzle * 0.8))); c = mix3(c, [0.2, 0.29, 0.4], z.bridge * 0.7);
      c = mix3(c, [0.26, 0.45, 0.62], Math.max(z.leg * 0.75, z.tailTip * 0.8));
      return shade(c, tip, id, hash, 0.62, 0.75);
    },
    extras({ L, doc, tufts, grow, hash }) { // gai băng: chùm lông vuốt nhọn, trong và bóng
      const m = doc.createMaterial('Frost').setBaseColorFactor([0.5, 0.78, 0.95, 1]).setEmissiveFactor([0.05, 0.14, 0.2]).setRoughnessFactor(0.14).setMetallicFactor(0), out = [];
      tufts.forEach((t, i) => {
        if (t.solid) return; const { mid: [x, y, z] } = L.bounds(t), leg = y < 0.42 && y > 0.12 && z > -0.6, tail = z < -0.55 && y < 0.45 && Math.abs(x) < 0.04, back = y > 0.72 && z > -0.3 && z < 0.3;
        if (!((leg && hash(i) < 0.75) || (tail && hash(i) < 0.45) || (back && hash(i) < 0.12))) return;
        out.push(L.simplifyPart(grow(t, tail ? 2.2 : leg ? 1 : 1.25, 0.012, leg ? 0.15 : 0), 0.12, 0.3));
      });
      const f = L.joinParts(out); f.uv = null; return [['Frost', f, m]];
    },
  },

  // Chân cao, thân gọn, bờm và chân đen than, vân than hồng hai bên lưng
  viem_lang: {
    src: 'maned-wolf', title: 'Maned Wolf', eye: [1, 0.62, 0.12],
    frame: [scale(1), [[0, 0], [0.19, 0.17], [0.43, 0.38], [0.72, 0.64], [0.83, 0.73], [0.95, 0.84], [1.06, 0.94], [1.15, 1.03]], [[-0.92, -0.74], [-0.76, -0.66], [-0.51, -0.53], [-0.32, -0.36], [-0.09, -0.09], [0.11, 0.15], [0.37, 0.36], [0.52, 0.46], [0.89, 0.79]]],
    fur: { mane: 1.25, long: 1.6, every: 2, droop: 0.06, crest: [0.02, 0.1, 0.18, 0.3, 0.44, 0.56], crestSize: 0.17, crestLift: 0.9, tail: 1.3, tail2: 1.7 },
    bones: { Head: 1.12, Ear_L: 0.92, Ear_R: 0.92, Front_Paw_L: 1.3, Front_Paw_R: 1.3, Hind_Paw_L: 1.25, Hind_Paw_R: 1.25, Tail2: 1.1 },
    stance: { Neck1: [0.28], Head: [-0.26], Tail1: [0.95] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), crest = Math.max(smooth(0.05, 0.13, p[1] - spine) * (p[2] < 0.47 ? 1 : 0), z.mane);
      let c = mix3([0.5, 0.11, 0.02], [0.24, 0.035, 0.01], z.back);
      c = mix3(c, [0.62, 0.27, 0.1], clamp(Math.max(z.belly, z.chest * 0.9, z.muzzle * 0.7)));
      c = mix3(c, [0.02, 0.012, 0.01], clamp(Math.max(crest * 0.95, z.leg * 1.1, z.bridge * 0.8)));
      const s = shade(c, tip, id, hash); // ngọn bờm và chóp đuôi ánh than
      return mix3(s, [0.6, 0.08, 0.01], smooth(0.68, 0.8, tip) * Math.max(crest * 0.3, z.tailTip * 0.7));
    },
    extras({ L, doc, body, TOP, bin }) { // khe than: đường ngoằn ngoèo cắt đúng theo mặt thân
      const m = doc.createMaterial('Vein').setBaseColorFactor([0.5, 0.07, 0.01, 1]).setEmissiveFactor([0.95, 0.15, 0.01]).setRoughnessFactor(0.6).setMetallicFactor(0);
      const f = ([x, y, z]) => {
        if (z < -0.5 || z > 0.3 || Math.abs(x) < 0.02) return -1;
        const d = TOP[bin(z)] - y, side = Math.sign(x) * 0.7, w = 0.0075 * smooth(-0.5, -0.38, z) * smooth(0.3, 0.16, z);
        const along = Math.abs(d - 0.1 - 0.022 * Math.sin(z * 26 + side) - 0.011 * Math.sin(z * 71 + side * 3));
        const k = (z + 0.02 * Math.sin(d * 60 + side) + 0.35 * d) / 0.13, cell = Math.floor(k), down = Math.abs(k - cell - 0.5) * 0.13, len = 0.24 + 0.06 * Math.sin(cell * 9 + side);
        return Math.max(w - along, d > 0.1 && d < len ? w * (1 - (d - 0.1) / (len - 0.1)) - down : -1);
      };
      const v = L.clipPart(body, f); v.uv = null; return [['Vein', L.inflate(v, 0.016), m]];
    },
  },

  // Thân thon, tím bạc, bờm mượt rủ một bên, vầng trăng khuyết sáng ở hai bên hông
  nguyet_lang: {
    src: 'arctic-wolf', title: 'Arctic Wolf', eye: [0.82, 0.68, 1], frame: ARCTIC,
    fur: { mane: 1.25, long: 1.9, every: 2, droop: 0.5, crest: [0, 0.08, 0.18, 0.3, 0.42, 0.54], crestSize: 0.17, crestLift: 0.3, crestLean: 0.9, tail: 1.45, tail2: 1.9 },
    shape: ([x, y, z]) => { const tuck = z > -0.42 && z < 0.12 ? Math.sin(((z + 0.42) / 0.54) * Math.PI) : 0; return [x * (z < 0.45 ? 0.86 : 0.95), y < 0.6 && y > 0.4 ? y + tuck * 0.055 * smooth(0.62, 0.5, y) : y, z]; },
    bones: { Head: 1.08, Ear_L: 1.35, Ear_R: 1.35, Front_Paw_L: 1.12, Front_Paw_R: 1.12, Hind_Paw_L: 1.1, Hind_Paw_R: 1.1, Tail2: 1.1 },
    stance: { Neck1: [0.02], Neck2: [0], Head: [-0.02], Tail1: [0.6] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine);
      let c = mix3([0.34, 0.3, 0.52], [0.105, 0.08, 0.23], z.back);
      c = mix3(c, [0.62, 0.6, 0.76], clamp(Math.max(z.belly, z.chest, z.muzzle * 0.9))); c = mix3(c, [0.09, 0.07, 0.2], z.bridge * 0.85);
      c = mix3(c, [0.075, 0.06, 0.17], z.leg * 0.85); c = mix3(c, [0.68, 0.66, 0.85], z.tailTip * 0.9);
      return mix3(shade(c, tip, id, hash, 0.65, 0.85), [0.7, 0.66, 0.92], smooth(0.6, 0.8, tip) * z.mane * 0.45);
    },
    extras({ L, doc, body }) {
      const m = doc.createMaterial('Vein').setBaseColorFactor([0.7, 0.66, 0.95, 1]).setEmissiveFactor([0.62, 0.52, 0.95]).setRoughnessFactor(0.5).setMetallicFactor(0);
      const moon = ([x, y, z]) => (Math.abs(x) < 0.02 ? -1 : Math.min(0.078 - Math.hypot(z + 0.17, y - 0.665), Math.hypot(z + 0.134, y - 0.684) - 0.066));
      const star = (cz, cy, r) => ([x, y, z]) => (Math.abs(x) < 0.02 ? -1 : r - Math.sqrt(Math.abs(z - cz)) * Math.sqrt(r) * 0.7 - Math.sqrt(Math.abs(y - cy)) * Math.sqrt(r) * 0.7);
      const cut = (f) => { const v = L.clipPart(body, f); v.uv = null; return L.inflate(v, 0.012); };
      return [['Vein', L.joinParts([cut(moon), cut(star(-0.29, 0.73, 0.016)), cut(star(-0.285, 0.62, 0.012)), cut(star(-0.055, 0.6, 0.012))]), m]];
    },
  },

  // Lông trắng ngà ánh ngọc, bờm và đuôi xù như mây
  van_lang: {
    src: 'gray-wolf', title: 'Gray Wolf', eye: [0.36, 0.95, 0.74],
    fur: { mane: 1.6, long: 1.95, every: 1, droop: 0.02, body: 1.35, crest: [0, 0.1, 0.22, 0.34, 0.46], crestSize: 0.13, crestLift: 0.7, tail: 2, tail2: 2.6 },
    shape: ([x, y, z]) => { const s = Math.exp(-(((z - 0.24) / 0.2) ** 2)) * smooth(0.36, 0.55, y); return [x * (1 + 0.16 * s), y, z]; },
    bones: { Head: 1.16, Ear_L: 0.85, Ear_R: 0.85, Front_Paw_L: 1.36, Front_Paw_R: 1.36, Hind_Paw_L: 1.3, Hind_Paw_R: 1.3, Tail2: 1.25 },
    stance: { Neck1: [0.12], Head: [-0.12], Tail1: [0.8], Tail2: [0.3], Tail3: [0.25], Tail4: [0.1], Tail5: [0.1] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), n = noise(...p);
      let c = mix3([0.62, 0.66, 0.57], [0.33, 0.45, 0.4], z.back * (0.7 + n * 0.5));
      c = mix3(c, [0.8, 0.8, 0.7], clamp(Math.max(z.belly, z.chest, z.muzzle * 0.8))); c = mix3(c, [0.16, 0.3, 0.26], z.bridge * 0.75);
      c = mix3(c, [0.28, 0.42, 0.37], z.leg * 0.6);
      return mix3(shade(c, tip, id, hash, 0.6, 0.8), [0.3, 0.62, 0.52], smooth(0.62, 0.8, tip) * Math.max(z.mane, z.tail) * 0.4);
    },
  },

  // Sói đá Thạch Cốc: u vai cao, lưng dốc về hông, đầu cúi thấp, đuôi cụt mang chùy đá; vai, sống lưng và cẳng chân mọc đá thật
  nham_lang: {
    src: 'gray-wolf', title: 'Gray Wolf', also: 'Stone Golem', eye: [1, 0.66, 0.14], keepCol: ['Rock'],
    fur: { mane: 1.0, long: 1.2, every: 3, droop: 0.12, crest: [0.04, 0.16, 0.28], crestSize: 0.09, crestLift: 1.25, tail: 0.62, tail2: 0 },
    shape: sloped(1),
    bones: { Head: 1.16, Ear_L: 0.68, Ear_R: 0.68, Front_Paw_L: 1.38, Front_Paw_R: 1.38, Hind_Paw_L: 1.2, Hind_Paw_R: 1.2, Tail1: 0.8, Tail2: 0.72 },
    stance: { Neck1: [0.52], Neck2: [0.2], Head: [-0.56], Tail1: [0.55], Tail2: [0.1], Tail3: [0.1] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), n = noise(...p);
      let c = mix3([0.2, 0.135, 0.075], [0.075, 0.052, 0.034], z.back);
      c = mix3(c, [0.11, 0.1, 0.085], smooth(0, 0.5, n) * 0.55);
      c = mix3(c, [0.42, 0.33, 0.21], clamp(Math.max(z.belly, z.chest * 0.75, z.muzzle * 0.8)));
      c = mix3(c, [0.035, 0.026, 0.02], clamp(Math.max(z.bridge * 0.9, z.leg * 0.75, z.mane * 0.45)));
      return shade(c.map((v) => Math.min(1, v * 2.5)), tip, id, hash); // sáng đủ để đọc dáng ở góc chơi, cả ban đêm
    },
    async extras(kit) { return [(await rocks(kit, 1)).rock]; },
    clips: {
      // Lấy đà của loài nặng vai: dồn thân về sau, chân trước phải cào đất hai lần, đầu nghiêng thấp rồi hạ vai
      Charge: ({ plant, both }) => {
        const back = { at: [0, -0.07, -0.12], Hips: [0.08], Neck1: [0.22, 0.1], Neck2: [0.1], Head: [-0.22, 0.12, 0.2], Jaw: [0.2], Tail1: [0.7], ...both('Ear', [-0.7]) };
        const dig = (up) => plant({ ...back, step: { Front_R: up ? [0.19, 0.13] : [0.004, -0.13] } }, ['Front', 'Hind']);
        const down = { at: [0, -0.115, -0.12], Hips: [0.14], Neck1: [0.34], Neck2: [0.12], Head: [-0.42], Jaw: [0.3], Tail1: [0.95], ...both('Ear', [-0.8]) };
        return [[0, {}], [0.2, plant(back, ['Front', 'Hind'])], [0.36, dig(true)], [0.5, dig(false)], [0.66, dig(true)], [0.8, dig(false)], [1.0, plant(down, ['Front', 'Hind'])], [1.2, plant({ ...down, at: [0, -0.125, -0.15] }, ['Front', 'Hind'])]];
      },
      Hit: ({ plant }) => [[0, {}], [0.09, plant({ at: [0.03, -0.05, -0.07], Neck1: [-0.28, 0.24], Head: [0.2, 0.2, 0.16], Jaw: [0.45], Ear_L: [-0.7], Ear_R: [-0.7], Tail1: [-0.3] }, ['Front', 'Hind'])], [0.22, plant({ at: [0.01, -0.03, -0.03], Neck1: [0.06, 0.08], Head: [0.05], Jaw: [0.12] }, ['Front', 'Hind'])], [0.42, {}]],
    },
  },

  // Nham Giác Vương: thú đầu đàn mang bốn sừng, cổ đeo vành đá. Pha đầu khoác giáp đá liền khối (Shell);
  // giáp vỡ thì lộ tinh thể hổ phách trên vai và sống lưng (Core), nên bóng dáng hai pha khác hẳn nhau.
  nham_giac_vuong: {
    src: 'gray-wolf', title: 'Gray Wolf', also: 'Stone Golem" and "White Rhino', eye: [1, 0.5, 0.08], keepCol: ['Rock', 'Shell', 'Core', 'Horn'],
    fur: { mane: 1.25, long: 1.65, every: 2, droop: 0.2, crest: [0.02, 0.12, 0.24, 0.36], crestSize: 0.13, crestLift: 1.05, tail: 0.6, tail2: 0 },
    shape: sloped(1.25),
    bones: { Head: 1.38, Ear_L: 0.5, Ear_R: 0.5, Front_Paw_L: 1.5, Front_Paw_R: 1.5, Hind_Paw_L: 1.28, Hind_Paw_R: 1.28, Tail1: 0.95, Tail2: 0.85, Front_Upper_L: 1.06, Front_Upper_R: 1.06 },
    stance: { Neck1: [0.5], Neck2: [0.2], Head: [-0.5], Tail1: [0.5], Tail2: [0.05], Tail3: [0.1] },
    tone(p, tip, id, { spine, hash }) {
      const z = zones(p, spine), n = noise(...p);
      let c = mix3([0.1, 0.066, 0.045], [0.032, 0.024, 0.02], z.back);
      c = mix3(c, [0.07, 0.06, 0.055], smooth(0, 0.5, n) * 0.5);
      c = mix3(c, [0.2, 0.155, 0.11], clamp(Math.max(z.belly, z.muzzle * 0.7)));
      c = mix3(c, [0.33, 0.29, 0.235], clamp(Math.max(z.mane * 0.8, z.chest * 0.9)) * (0.55 + 0.45 * hash(id + 6)));
      c = mix3(c, [0.018, 0.014, 0.012], clamp(Math.max(z.bridge * 0.9, z.leg * 0.85)));
      return shade(c.map((v) => Math.min(1, v * 2.7)), tip, id, hash); // sáng đủ để đọc dáng ở góc chơi, cả ban đêm
    },
    async extras(kit) {
      const { L, doc, stone, borrow, hash, TOP, bin } = kit, base = await rocks(kit, 1.12), { src, paintRock } = base;
      let n = 40; const make = (list) => L.joinParts(list), pick = () => src[[5, 18, 23, 8, 11, 20, 25, 6, 9][n % 9]];
      const slab = (o) => { n++; return stone(pick(), { chip: n, ...o, keep: 0.16 }); };
      // Giáp liền: vành cổ sáu phiến, mai vai lớn, phiến ngực, phiến trán, mai hông
      const shell = [];
      for (const s of [-1, 1]) {
        const S = s > 0 ? 'L' : 'R';
        shell.push(slab({ at: [s * 0.13, 0.86, 0.23], size: [0.15, 0.33, 0.4], tilt: [-0.5, 0, s * 0.72], bone: 'Chest' }),
          slab({ at: [s * 0.18, 0.7, 0.28], size: [0.12, 0.3, 0.34], tilt: [-0.3, 0, s * 0.3], bone: `Front_Upper_${S}` }),
          slab({ at: [s * 0.13, 0.76, -0.28], size: [0.12, 0.27, 0.36], tilt: [-0.4, 0, s * 0.7], bone: 'Hips' }),
          slab({ at: [s * 0.135, 0.8, -0.03], size: [0.1, 0.24, 0.26], tilt: [-0.45, 0, s * 0.72], bone: 'Spine' }));
        for (const [y, z, w] of [[0.9, 0.42, 0.13], [0.79, 0.47, 0.14], [0.67, 0.48, 0.13]]) shell.push(slab({ at: [s * (0.125 - Math.abs(y - 0.8) * 0.2), y, z], size: [0.07, w, w], tilt: [0.5, s * 0.5, s * 0.1], bone: y > 0.75 ? 'Neck1' : 'Chest' }));
      }
      shell.push(slab({ at: [0, 0.55, 0.45], size: [0.17, 0.2, 0.09], tilt: [0.3, 0, 0], bone: 'Chest' }), slab({ at: [0, 1.005, 0.555], size: [0.085, 0.045, 0.15], tilt: [0.32, 0, 0], bone: 'Head' }));
      const S1 = paintRock(make(shell), [0.13, 0.116, 0.106], [0.5, 0.45, 0.39]); S1.lite = paintRock(make(shell.map((o) => o.lite)), [0.13, 0.116, 0.106], [0.5, 0.45, 0.39]);
      const shellMat = doc.createMaterial('Shell').setRoughnessFactor(0.92).setMetallicFactor(0).setBaseColorTexture(base.material.getBaseColorTexture()).setNormalTexture(base.material.getNormalTexture());
      // Lõi: tinh thể hổ phách nhọn mọc ngược từ sống lưng và vai
      const gem = await borrow('stone-golem', 'Crystal'), gems = L.islands(gem.part), core = [];
      const grow = (o) => { n++; const c = stone(gems[n % gems.length], { chip: n, ...o, keep: 1 }); core.push(c); };
      [[0.27, 0.5], [0.17, 0.68], [0.05, 0.56], [-0.06, 0.44], [-0.17, 0.36], [-0.29, 0.27]].forEach(([z, h], i) => grow({ at: [(i % 2 ? 0.035 : -0.035), TOP[bin(z)] + h * 0.3, z - h * 0.2], size: [0.17, h, 0.17], tilt: [-0.55, 0, (i % 2 ? -1 : 1) * 0.2], taper: 0.85, bone: i < 3 ? 'Chest' : i < 5 ? 'Spine' : 'Hips' }));
      for (const s of [-1, 1]) for (const [y, z, h, o] of [[0.86, 0.26, 0.52, 0.55], [0.79, 0.14, 0.44, 0.9], [0.8, 0.37, 0.36, 0.8], [0.74, -0.3, 0.3, 0.7], [0.72, 0.27, 0.36, 1.15]]) grow({ at: [s * (0.1 + h * 0.22), y + h * 0.18, z - h * 0.18], size: [0.14, h, 0.14], tilt: [-0.5, 0, -s * o], taper: 0.85, bone: z > 0 ? 'Chest' : 'Hips' });
      const amber = (p) => { p.uv = null; p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) p.col.set(mix3([0.34, 0.06, 0.004], [0.95, 0.38, 0.05], clamp(0.5 + 0.5 * p.nor[i + 1] + 0.25 * Math.sin(p.pos[i + 1] * 40))), i); return p; };
      const C1 = amber(make(core)); C1.lite = amber(make(core.map((o) => o.lite)));
      const coreMat = doc.createMaterial('Core').setRoughnessFactor(0.18).setMetallicFactor(0).setEmissiveFactor([0.42, 0.12, 0.008]);
      // Bốn sừng: hai sừng lớn quét ra sau, hai sừng nhỏ chĩa tới
      const horn = (await borrow('white-rhino', 'Horn_Dark')).part, big = L.islands(horn).sort((a, b) => b.idx.length - a.idx.length)[0], horns = [];
      for (const s of [-1, 1]) {
        horns.push(stone(big, { chip: 0, at: [s * 0.135, 1.045, 0.4], size: [0.125, 0.33, 0.25], tilt: [-1.2, s * 0.5, -s * 0.72], bone: 'Head', keep: 0.7 }));
        horns.push(stone(big, { chip: 0, at: [s * 0.11, 0.96, 0.585], size: [0.062, 0.19, 0.12], tilt: [0.7, -s * 0.2, -s * 0.62], bone: 'Head', keep: 0.5 }));
      }
      const bone = (list, key) => { const p = make(list.map((h) => { const q = key ? h.lite : h, b = L.bounds(q); q.uv = null; q.col = new Float32Array(q.pos.length); const lo = [0, 0.95, 0.52]; let far = 0; for (let i = 0; i < q.pos.length; i += 3) far = Math.max(far, Math.hypot(q.pos[i] - lo[0], q.pos[i + 1] - lo[1], q.pos[i + 2] - lo[2])); for (let i = 0; i < q.pos.length; i += 3) { const t = Math.hypot(q.pos[i] - lo[0], q.pos[i + 1] - lo[1], q.pos[i + 2] - lo[2]) / far, ring = 0.8 + 0.2 * Math.sin(t * 60); q.col.set(mix3([0.05, 0.04, 0.032], [0.5, 0.4, 0.26], smooth(0.35, 1, t)).map((v) => v * ring), i); } return q; })); return p; };
      const H1 = bone(horns, false); H1.lite = bone(horns, true);
      const hornMat = doc.createMaterial('Horn').setRoughnessFactor(0.5).setMetallicFactor(0);
      return [base.rock, ['Shell', S1, shellMat], ['Core', C1, coreMat], ['Horn', H1, hornMat]];
    },
    clips: {
      // Húc: thân vươn dài thành một đường. Ngực hạ sát đất, mông nhổm cao, sừng chĩa thẳng tới, đuôi chùy dựng; chân trước cào hai lần
      Charge: ({ plant, both }) => {
        const aim = (k, up = 0) => plant({ at: [0, 0.02 * k, -0.1 * k], Hips: [0.4 * k], Neck1: [-0.02 * k], Neck2: [0.06 * k], Head: [0.12 * k, 0, up ? 0.12 : 0], Jaw: [0.3 * k], Tail1: [0.75 * k], Tail2: [0.3 * k], ...both('Ear', [-0.8 * k]), step: { Front_R: up ? [0.17, 0.2] : [0.004, 0.12 * k], Front_L: [0.004, 0.17 * k] } }, ['Front', 'Hind']);
        return [[0, {}], [0.24, aim(0.9)], [0.4, aim(0.95, 1)], [0.54, aim(0.95)], [0.7, aim(1, 1)], [0.84, aim(1)], [1.0, aim(1.06)], [1.2, aim(1.12)]];
      },
      Hit: (k) => KINDS.nham_lang.clips.Hit(k),
      // Giậm: dựng hai chân trước lên cao suốt lúc báo đòn, nện xuống đúng 50%
      Slam: ({ plant, both, crouch }) => {
        const rear = (up) => plant({ at: [0, 0.1 * up, -0.16 * up], Hips: [-0.62 * up], Neck1: [0.3 * up], Head: [0.3 * up], Jaw: [0.55], ...both('Front_Upper', [-0.75]), ...both('Front_Lower', [1.1]), ...both('Front_Paw', [0.5]), Tail1: [-0.3], ...both('Ear', [-0.6]) }, ['Hind']);
        return [[0, {}], [0.2, plant({ ...crouch, Tail1: [0.2] }, ['Front', 'Hind'])], [0.55, rear(0.9)], [0.85, rear(1.05)], [1.0, plant({ at: [0, -0.1, 0.06], Hips: [0.12], Neck1: [0.35], Head: [-0.2], Jaw: [0.2], Tail1: [0.9], step: { Front_L: [0, 0.12], Front_R: [0, 0.12] } }, ['Front', 'Hind'])], [1.25, plant({ at: [0, -0.07, 0.03], Neck1: [0.25], Head: [-0.1], Tail1: [0.4] }, ['Front', 'Hind'])], [2, {}]];
      },
      // Quét đuôi: quay đầu nhìn qua vai, chùy đuôi giơ cao rồi quật ngang
      Sweep: ({ plant, both }) => {
        const look = (side, lift) => plant({ at: [0.05 * side, -0.07, 0.05], Hips: [-0.12, 0.2 * side], Spine: [0, 0.25 * side], Neck1: [-0.1, 0.55 * side], Neck2: [0, 0.35 * side], Head: [0.1, 0.45 * side], Jaw: [0.35], Tail1: [1.5 * lift, side > 0 ? -0.4 * side : -1.05 * side], Tail2: [0.45 * lift, -0.45 * side], Tail3: [0.2, -0.35 * side], ...both('Ear', [-0.7]) }, ['Front', 'Hind']);
        return [[0, {}], [0.35, look(0.7, 0.8)], [0.7, look(1, 1)], [0.88, look(1.05, 1.05)], [1.0, look(-0.15, 0.25)], [1.14, look(-1, 0.25)], [1.4, look(-0.7, 0.3)], [2, {}]];
      },
      // Chuyển pha: cuộn tròn như tảng đá, đầu giấu vào ngực, lưng gồ, đuôi quấn sát sườn, rùng mình cho giáp nứt; rồi bung dậy ngửa cổ gầm
      Shift: ({ plant, both }) => {
        const down = (i) => plant({ at: [i % 2 ? 0.016 : -0.016, -0.2, 0.02], Hips: [-0.42, 0, i % 2 ? 0.05 : -0.05], Spine: [0.3], Chest: [0.34], Neck1: [0.95, i % 2 ? 0.08 : -0.08], Neck2: [0.55], Head: [0.55, 0, i % 2 ? 0.1 : -0.1], Jaw: [0.05], Tail1: [-0.5, 1.0], Tail2: [-0.1, 0.8], Tail3: [0, 0.6], ...both('Front_Upper', [0.24]), ...both('Front_Lower', [-0.8]), ...both('Front_Pastern', [0.34]), ...both('Ear', [-0.8]) }, ['Hind']);
        const roar = (j) => plant({ at: [0, 0.03, -0.05], Hips: [-0.16], Neck1: [-0.5], Neck2: [-0.2], Head: [-0.15, j * 0.05, j * 0.05], Jaw: [0.95], Tail1: [1.1], ...both('Ear', [-0.8]) }, ['Front', 'Hind']);
        return [[0, {}], [0.3, down(0)], [0.42, down(1)], [0.54, down(2)], [0.66, down(3)], [0.78, down(4)], [0.9, down(5)], [1.0, roar(0)], [1.15, roar(1)], [1.3, roar(-1)], [1.45, roar(1)], [2, {}]];
      },
      // Thế đứng pha hai: ngẩng cao, ngực ưỡn, đuôi chùy dựng và lắc
      Idle2: ({ plant, both }) => [0, 0.5, 1, 1.5, 2].map((t, i) => [t, plant({ at: [0, i % 2 ? -0.012 : 0.012, -0.02], Hips: [-0.13], Neck1: [i % 2 ? -0.46 : -0.5], Neck2: [-0.14], Head: [0.42], Jaw: [i % 2 ? 0.3 : 0.16], Tail1: [0.95, [0, 0.35, 0, -0.35, 0][i]], Tail2: [0.3, [0, 0.2, 0, -0.2, 0][i]], ...both('Ear', [-0.55]) }, ['Front', 'Hind'])]),
    },
  },
};
