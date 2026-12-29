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
};
