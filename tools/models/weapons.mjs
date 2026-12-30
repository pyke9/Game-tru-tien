// Trượng, quạt, đàn, la bàn, phù, phiên từ các model CC BY 4.0 trên Sketchfab (tác giả ở `BY`, bảng đầy đủ trong CREDITS.md).
// Trục chuôi tới ngọn là +X, gốc ở chỗ cầm; mặt phẳng của quạt, la bàn, phiên là XY.
// Dùng: node tools/models/weapons.mjs <thư mục file gốc> [truong|quat|la_ban|phien]
import { statSync } from 'node:fs';
import { Document } from '@gltf-transform/core';
import { prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
const [, , dir, only] = process.argv;
const BY = {
  shakujo: '"japanese staff shakujo" by Tomorrow (https://sketchfab.com/3d-models/ed833dc0100d4cca972e6a2117e994c8)',
  bamboo: '"Bamboo Staff" by SunsetScorpion (https://sketchfab.com/3d-models/666e3cecdbc445a39e0852c0c2482df5)',
  fan: '"Chinese Hand Fan" by Alex Sanches (https://sketchfab.com/3d-models/735311cf14d544b1adbd61d7d8d6232e)',
  dragon: '"Chinese Dragon Fan" by Mrs. Chief (https://sketchfab.com/3d-models/2efb3988ffcb4bc2bd2a5911d9e764e7)',
  guqin: '"acient instrument Guqin" by yuleeeee (https://sketchfab.com/3d-models/91ff9e68505b4b65818995f14ec30ded)',
  banner: '"War Banner" by iceboxX708 (https://sketchfab.com/3d-models/daa954221277419c90262ca44b1fb62b)',
  astrolabe: '"Astrolabi de Barcelona" by JoanKeops (https://sketchfab.com/3d-models/54f4616e2bf3486db8783b028b876f83)',
};
/** Các mảnh của một file, đã nhân ma trận nút: [{ node, mat, p }]. */
async function load(file) {
  const out = [];
  for (const n of (await L.io.read(`${dir}/${file}.glb`)).getRoot().listNodes()) {
    if (!n.getMesh()) continue;
    const m = n.getWorldMatrix();
    for (const prim of n.getMesh().listPrimitives()) out.push({ node: n.getName(), mat: prim.getMaterial(), p: L.mapPos(L.readPart(prim), ([x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k])) });
  }
  return out;
}
const move = (p, f) => { const q = L.mapPos(L.clonePart(p), f); q.nor = L.weldedNormals(q); return q; };
const image = (mat) => mat.getBaseColorTexture().getImage();
const svg = (w, h, body) => L.sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).webp({ quality: 88 }).toBuffer();
const glyph = (x, y, size, color, ch, turn = 0) => `<text x="${x}" y="${y}" font-family="KaiTi, SimSun, Microsoft YaHei" font-weight="bold" font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central" transform="rotate(${turn} ${x} ${y})">${ch}</text>`;

/** Một file vũ khí: gom vật liệu, mảnh, rồi nén. */
function pack(out, sources) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(out);
  let total = 0;
  return {
    async mat(name, { map, normal, glow, color = [1, 1, 1], rough = 0.6, metal = 0, two = false }) {
      const tex = async (key, img, size) => doc.createTexture(name + key).setImage(await L.reWebp(img, size)).setMimeType('image/webp');
      const m = doc.createMaterial(name).setBaseColorFactor([...color, 1]).setRoughnessFactor(rough).setMetallicFactor(metal).setDoubleSided(two);
      if (map) m.setBaseColorTexture(await tex('_c', map, 512));
      if (normal) m.setNormalTexture(await tex('_n', normal.getNormalTexture().getImage(), 512));
      if (glow) m.setEmissiveTexture(await tex('_e', glow, 512)).setEmissiveFactor([1, 1, 1]);
      return m;
    },
    /** `list`: [vật liệu, mảnh, tỉ lệ giữ lưới]. */
    part(name, list) {
      const mesh = doc.createMesh(name), by = new Map(), lo = [9, 9, 9], hi = [-9, -9, -9];
      for (const [m, p, keep = 1, error = 0.012] of list) by.set(m, [...(by.get(m) ?? []), L.simplifyPart(p, keep, error)]);
      let n = 0;
      for (const [m, ps] of by) {
        const p = L.joinParts(ps.map((q) => ({ ...q, col: null, joints: null, weights: null })));
        if (!m.getBaseColorTexture()) p.uv = null;
        const b = L.bounds(p);
        for (const k of [0, 1, 2]) { lo[k] = Math.min(lo[k], b.min[k]); hi[k] = Math.max(hi[k], b.max[k]); }
        n += p.idx.length / 3;
        mesh.addPrimitive(L.writePrim(doc, buf, p, m));
      }
      scene.addChild(doc.createNode(name).setMesh(mesh));
      total += n;
      console.log(' ', name, 'tam giác', n, lo.map((v) => v.toFixed(2)).join(), '..', hi.map((v) => v.toFixed(2)).join());
    },
    async save() {
      doc.getRoot().getAsset().copyright = sources.map((k) => BY[k]).join('; ') + ', CC BY 4.0, modified';
      await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
      const file = `client/public/models/${out}.glb`;
      await L.io.write(file, doc);
      console.log(file, 'tam giác', total, Math.round(statSync(file).size / 1024) + ' KB');
    },
  };
}
const lum = (c) => (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
const tint = (color, k) => color.map((v) => v * k);

const JOBS = {
  async truong() {
    const f = pack('truong', ['bamboo', 'shakujo']);
    // Bậc 1: trúc trượng. Đoạn thân gốc nối thành ba để đủ dài, phần móc giữ nguyên
    {
      const src = await load('bamboo_staff'), list = [], K = 3.7, SPAN = 0.1269;
      const place = (p, up, turn) => move(p, ([x, y, z]) => {
        const a = (x + 0.0085) * K * 0.8, b = z * K * (y > 0.13 ? 1 : 0.8), c = Math.cos(turn), s = Math.sin(turn);
        return [(y + up) * K - 0.62, a * s + b * c, a * c - b * s];
      });
      const mats = new Map();
      for (const { mat, p } of src) {
        if (!mats.has(mat)) mats.set(mat, await f.mat('Art_' + mat.getName(), mat.getBaseColorTexture() ? { map: await L.recolor(image(mat), (c) => [c[0] * 1.12, c[1] * 0.92, c[2] * 0.8], 256).then((s) => s.webp({ quality: 86 }).toBuffer()), rough: 0.55, two: true } : { color: mat.getBaseColorFactor().slice(0, 3), rough: 0.55 }));
        for (const q of L.islands(p)) {
          const b = L.bounds(q), low = b.max[1] < 0.127 && mat.getName() !== 'BandageShapeMat';
          if (!low) { list.push([mats.get(mat), place(q, SPAN * 2, 0)]); continue; }
          [0, 1, 2].forEach((i) => list.push([mats.get(mat), place(q, SPAN * i, i * 2.2)]));
          // Đốt che hai chỗ nối
          if (mat.getName() === 'BambooJointMat' && b.min[1] > 0.09) [1, 2].forEach((i) => list.push([mats.get(mat), place(q, SPAN * i - 0.0951, 0)]));
        }
      }
      f.part('Staff_T1', list);
    }
    // Bậc 2: đồng cổ; bậc 3: vàng, đầu trượng bốn cánh
    const src = await load('japanese_staff_shakujo'), mat = src[0].mat, F = 0.00392;
    for (const [tier, metal, wood, head] of [[2, [196, 138, 74], [78, 44, 26], 1.25], [3, [255, 204, 92], [74, 20, 18], 1.4]]) {
      const isRed = (c) => c[0] > 90 && c[1] < 40;
      const M = await f.mat('Art_Metal' + tier, { color: metal.map((v) => (v / 255) ** 2.2), normal: mat, rough: 0.34, metal: 0.65 });
      const W = await f.mat('Art_Shaft' + tier, { map: await L.recolor(image(mat), (c) => (isRed(c) ? [96, 18, 16] : tint(wood, 0.75 + lum(c))), 256).then((s) => s.webp({ quality: 86 }).toBuffer()), normal: mat, rough: 0.5 });
      const place = (p, turn) => move(p, ([x, y, z]) => {
        const k = z < -178 ? F * head : F * 1.05, X = -0.6 + (214.87 - z) * F, c = Math.cos(turn), s = Math.sin(turn);
        return [X, (x * c - y * s) * k, -(x * s + y * c) * k];
      });
      const list = [];
      for (const { node, p } of src) {
        const shaft = node.startsWith('main');
        if (!shaft) { list.push([M, place(p, 0), 0.8]); if (tier === 3 && /^v3|^Circles/.test(node)) list.push([M, place(p, Math.PI / 2), 0.8]); continue; }
        // Thân gỗ; phần đai chạm gần đầu là kim loại
        list.push([W, place(L.filterPart(p, (m) => m[2] > -170), 0), 0.7], [M, place(L.filterPart(p, (m) => m[2] <= -170), 0), 0.7]);
      }
      f.part(`Staff_T${tier}`, list);
    }
    await f.save();
  },

  async quat() {
    const f = pack('quat', ['fan', 'dragon', 'guqin']);
    const [{ p, mat }] = await load('chinese_hand_fan');
    const flat = move(p, ([x, y, z]) => [x * 0.098 - 0.01, -z * 0.098, y * 0.098]);
    for (const [tier, paper, bloom, wood] of [[1, [236, 224, 188], [64, 128, 112], [142, 104, 62]], [2, [222, 240, 240], [38, 150, 160], [46, 82, 88]]]) {
      // Mặt sau để trơn trong ảnh gốc: chép cành hoa từ mặt trước sang
      const src = await L.loadImage(image(mat), 1024);
      const map = await L.recolor(image(mat), (own, a, u, v) => {
        let c = own;
        if (v < 0.44 && u < 0.85 && own[1] > 0.8 * own[0] && own[0] > 110) { const s = src.at(u, v + 0.424); if (v + 0.424 > 0.56 && (lum(s) < 0.42 || s[1] < 0.62 * s[0])) c = s; }
        const k = lum(c);
        if (c[0] > 150 && c[1] < 0.62 * c[0] && c[2] < 0.6 * c[0]) return tint(bloom, 0.55 + 1.1 * k);
        if (c[1] > 0.8 * c[0] && c[0] > 110) return tint(paper, 0.38 + 0.9 * k);
        return c[0] > 1.25 * c[1] ? tint(wood, 0.5 + 1.6 * k) : c;
      }, 1024).then((s) => s.webp({ quality: 88 }).toBuffer());
      f.part(`Fan_T${tier}`, [[await f.mat('Art_Paper' + tier, { map, normal: mat, rough: 0.75, two: true }), flat]]);
    }
    // Bậc 3: quạt rồng, xoay về mặt phẳng XY theo hai nan ngoài cùng
    {
      const src = await load('chinese_dragon_fan'), O = [3.9, -2.7, -24.4], sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const one = unit(sub([-16.5, 14, -29], O)), two = unit(sub([23, 2.4, -5.6], O)), X = unit(one.map((v, k) => v + two[k])), N = unit(cross(one, two)), Y = cross(N, X), k = 0.0137;
      const place = (q) => move(q, (v) => { const d = sub(v, O); return [dot(d, X) * k + 0.01, dot(d, Y) * k, dot(d, N) * k]; });
      const cloth = src.find((s) => s.node === 'Object_2'), sticks = src.find((s) => s.node === 'Object_6'), cord = src.find((s) => s.node === 'Object_3');
      const dye = (img, g) => L.recolor(img, g, 1024).then((s) => s.webp({ quality: 88 }).toBuffer());
      f.part('Fan_T3', [
        [await f.mat('Art_Silk3', { map: await dye(image(cloth.mat), (c) => { const t = L.clamp((c[0] - 20) / 200); return L.mix3([18, 104, 116], [246, 240, 214], t); }), rough: 0.6, metal: 0.1, two: true }), place(cloth.p)],
        [await f.mat('Art_Jade3', { map: await dye(image(sticks.mat), (c) => tint([196, 236, 222], 0.72 + lum(c))), rough: 0.35 }), place(sticks.p), 0.7],
        [await f.mat('Art_Cord3', { color: [0.72, 0.5, 0.16], rough: 0.6 }), place(cord.p), 0.1],
      ]);
    }
    const src = await load('acient_instrument_guqin'), Q = 0.0436;
    for (const [tier, body, metal] of [[2, [96, 46, 32], [30, 22, 20]], [3, [44, 104, 92], [214, 178, 96]]]) {
      const list = [];
      for (const { mat: m, p: q } of src) {
        const part = m.getName().slice(0, 2), main = part === '13';
        const map = await L.recolor(image(m), (c) => (main ? tint(body, 0.5 + 0.8 * lum(c)) : part === '08' ? [236, 230, 210] : tint(metal, 0.6 + 0.8 * lum(c))), 512).then((s) => s.webp({ quality: 86 }).toBuffer());
        list.push([await f.mat(`Art_Qin${tier}_${part}`, { map, rough: main ? 0.32 : 0.45, metal: main ? 0.05 : 0.3, two: true }), move(q, ([x, y, z]) => [x * Q, -z * Q, y * Q])]);
      }
      f.part(`Qin_T${tier}`, list);
    }
    await f.save();
  },

  async la_ban() {
    const f = pack('la_ban', ['astrolabe', 'banner']);
    const src = await load('astrolabi_de_barcelona'), R = 1.935;
    const TRI = [[1, 1, 1], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 0]];
    /** Mặt la bàn: 24 sơn, tám quẻ, vòng thái cực. */
    const face = (S, bg, ink, line) => {
      const c = S / 2, ring = (r, w = 2) => `<circle cx="${c}" cy="${c}" r="${r * c}" fill="none" stroke="${line}" stroke-width="${w}"/>`, at = (r, d) => [c + Math.sin((d * Math.PI) / 180) * r * c, c - Math.cos((d * Math.PI) / 180) * r * c];
      let s = bg ? `<defs><radialGradient id="g"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></radialGradient></defs><rect width="${S}" height="${S}" fill="url(#g)"/>` : `<rect width="${S}" height="${S}" fill="#000"/>`;
      for (const [r, w] of [[0.95, 5], [0.79, 3], [0.62, 3], [0.4, 3], [0.27, 5]]) s += ring(r, w);
      '子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥壬'.split('').forEach((ch, i) => { const [x, y] = at(0.705, i * 15); s += glyph(x, y, S * 0.062, ink, ch, i * 15); });
      for (let i = 0; i < 72; i++) { const [a, b] = at(0.95, i * 5), [d, e] = at(i % 6 ? 0.9 : 0.84, i * 5); s += `<line x1="${a}" y1="${b}" x2="${d}" y2="${e}" stroke="${line}" stroke-width="${i % 6 ? 1.6 : 3.5}"/>`; }
      TRI.forEach((q, i) => { let g = ''; q.forEach((solid, j) => { const y = c - (0.57 - j * 0.058) * c, w = 0.2 * c, h = 0.032 * c; g += solid ? `<rect x="${c - w / 2}" y="${y}" width="${w}" height="${h}" fill="${ink}"/>` : `<rect x="${c - w / 2}" y="${y}" width="${w * 0.42}" height="${h}" fill="${ink}"/><rect x="${c + w * 0.08}" y="${y}" width="${w * 0.42}" height="${h}" fill="${ink}"/>`; }); s += `<g transform="rotate(${i * 45} ${c} ${c})">${g}</g>`; });
      if (!bg) return s; // tâm không phát sáng để thái cực còn đọc được
      const r = 0.25 * c;
      return s + `<circle cx="${c}" cy="${c}" r="${r}" fill="#f2ead0"/><path d="M${c} ${c - r}a${r} ${r} 0 0 1 0 ${2 * r}a${r / 2} ${r / 2} 0 0 1 0 ${-r}a${r / 2} ${r / 2} 0 0 0 0 ${-r}" fill="${bg[1]}"/><circle cx="${c}" cy="${c - r / 2}" r="${r * 0.15}" fill="${bg[1]}"/><circle cx="${c}" cy="${c + r / 2}" r="${r * 0.15}" fill="#f2ead0"/>`;
    };
    for (const [tier, radius, bg, ink, line, metal, needle] of [[2, 0.15, ['#c79a56', '#7d5428'], '#2a1408', '#4a2a10', [0.42, 0.2, 0.07], [0.45, 0.04, 0.03]], [3, 0.17, ['#1d5a6a', '#0d2434'], '#ffe9a6', '#8fe6d2', [0.72, 0.46, 0.14], [0.85, 0.62, 0.2]]]) {
      const D = await f.mat('Art_Dial' + tier, { map: await svg(1024, 1024, face(1024, bg, ink, line)), glow: tier === 3 ? await svg(1024, 1024, face(1024, null, '#c9a94e', '#2f8f80')) : undefined, rough: 0.45, metal: 0.25 });
      const M = await f.mat('Art_Rim' + tier, { color: metal, rough: 0.35, metal: 0.65 }), N = await f.mat('Art_Needle' + tier, { color: needle, rough: 0.35, metal: 0.5 });
      const k = radius / R, list = [];
      for (const { node, p } of src) {
        const id = +node.slice(7), q = move(p, ([x, y, z]) => [(-z + 0.385) * k + 0.12, -x * k, y * k * 2.2 + 0.055]);
        if (id === 5 || id === 9 || id === 7) {
          // Hai mặt cùng vẽ bát quái, mặt sau lật ảnh để chữ đọc xuôi
          for (const s of [1, -1]) {
            if (id === 7 && s > 0) { list.push([M, q]); continue; } // vành và lưng kim loại, mặt vẽ đè ngay ngoài
            const h = L.filterPart(id === 7 ? L.mapPos(L.clonePart(q), ([x, y, z]) => [x, y, z - 0.0012]) : q, (_, i, j, l) => { const [a, b, c] = [i, j, l].map((v) => [q.pos[v * 3], q.pos[v * 3 + 1]]); return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) >= 0) === (s > 0); });
            h.uv = new Float32Array((h.pos.length / 3) * 2);
            for (let i = 0; i < h.uv.length / 2; i++) h.uv.set([0.5 - (s * h.pos[i * 3 + 1]) / (2 * radius), 0.5 - (h.pos[i * 3] - 0.12) / (2 * radius)], i * 2);
            list.push([D, h]);
          }
        } else list.push([id === 11 || id === 12 ? N : M, q, id >= 14 ? 0.35 : 1]);
      }
      f.part(`Disc_T${tier}`, list);
    }
    // Bậc 1: ba lá phù cắt từ vải của phiên
    const cloth = (await banner()).cloth, b = L.bounds(cloth), cx = L.mix(b.min[0], b.max[0], 0.62), cy = b.mid[1] + 6, W = 9, H = 21;
    let sheet = L.clipPart(L.clipPart(L.clipPart(L.clipPart({ ...cloth, col: null }, (v) => v[0] - cx + H), (v) => cx + H - v[0]), (v) => v[1] - cy + W), (v) => cy + W - v[1]);
    sheet = L.islands(sheet).sort((x, y) => y.idx.length - x.idx.length)[0];
    const sb = L.bounds(sheet);
    sheet.uv = new Float32Array((sheet.pos.length / 3) * 2);
    for (let i = 0; i < sheet.uv.length / 2; i++) sheet.uv.set([(sheet.pos[i * 3 + 1] - cy + W) / (2 * W), 1 - (sheet.pos[i * 3] - cx + H) / (2 * H)], i * 2);
    const red = '#b01c14', line = (d, w = 9) => `<path d="${d}" fill="none" stroke="${red}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const paper = `<rect width="256" height="560" fill="#e9c95c"/><rect x="14" y="14" width="228" height="532" fill="none" stroke="${red}" stroke-width="6"/><rect x="26" y="26" width="204" height="508" fill="none" stroke="${red}" stroke-width="2"/>${glyph(128, 84, 84, red, '敕')}${line('M52 140H204')}${line('M128 140V470')}${line('M70 180Q128 150 186 180T186 240Q128 215 70 240T70 300Q128 275 186 300T186 360Q128 335 70 360', 8)}${line('M92 400H164M80 432H176', 8)}${line('M128 470Q70 480 74 512M128 470Q186 480 182 512', 8)}`;
    const P = await f.mat('Art_Paper', { map: await svg(256, 560, paper), rough: 0.85, two: true });
    f.part('Charm_T1', [-0.42, 0, 0.42].map((a, i) => [P, move(sheet, ([x, y, z]) => {
      const X = (x - cx + H) * 0.0052 + 0.02, Y = (y - cy) * 0.0052;
      return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a), (z - sb.mid[2]) * 0.0025 + 0.045 + i * 0.004];
    }), 0.12, 0.05]));
    await f.save();
  },

  async phien() {
    const f = pack('phien', ['banner']), { cloth, ribbons, pole, bar, mats } = await banner(), b = L.bounds(cloth), K = 0.0104;
    const place = (p) => move(p, ([x, y, z]) => [((x < 24 ? 24 - (24 - x) * 1.9 : x) + 2) * K, y * K, z * K]);
    // Vải gốc một lớp: nhân đôi, lớp quay về -Z lật chiều tam giác và lật ảnh để chữ đọc xuôi từ cả hai phía
    const thin = L.simplifyPart(cloth, 0.35, 0.02), layer = (rear) => {
      const s = L.clonePart(thin);
      if (!rear) for (let i = 0; i < s.idx.length; i += 3) [s.idx[i], s.idx[i + 1]] = [s.idx[i + 1], s.idx[i]];
      s.uv = new Float32Array((s.pos.length / 3) * 2);
      for (let i = 0; i < s.uv.length / 2; i++) { const u = (s.pos[i * 3 + 1] - b.min[1]) / (b.max[1] - b.min[1]); s.uv.set([rear ? 1 - u : u, 1 - (s.pos[i * 3] - b.min[0]) / (b.max[0] - b.min[0])], i * 2); }
      return s;
    };
    // Ngọn lửa hồn và chữ trên vải; mặt chính quay về -Z
    const flame = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 60C-46 40-44-6-16-34C-18-10-6-4 0-14C6-34-4-54 8-78C16-46 44-22 42 14C40 42 24 56 0 60Z" fill="${fill}"/>`;
    const art = (bg, edge, mark, glow) => {
      let s = glow ? '<rect width="512" height="768" fill="#000"/>' : `<rect width="512" height="768" fill="${bg}"/>`;
      if (!glow) for (let i = 0; i < 90; i++) s += `<rect x="${(i * 197) % 512}" y="0" width="${2 + (i % 4)}" height="768" fill="${i % 2 ? '#000' : '#fff'}" opacity="0.05"/>`;
      if (!glow) s += `<rect x="16" y="0" width="16" height="768" fill="${edge}"/><rect x="480" y="0" width="16" height="768" fill="${edge}"/><rect x="0" y="70" width="512" height="10" fill="${edge}"/>`;
      for (let i = 0; i < 6; i++) s += flame(76 + i * 72, 640 - (i % 2) * 40, 0.7, mark);
      s += `<circle cx="256" cy="330" r="138" fill="none" stroke="${mark}" stroke-width="9"/><circle cx="256" cy="330" r="120" fill="none" stroke="${mark}" stroke-width="3"/>` + glyph(256, 332, 180, mark, '魂');
      return s + [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 256 330)">${flame(256, 172, 0.42, mark)}</g>`).join('');
    };
    for (const [tier, bg, edge, mark, trim, metal, wood] of [[1, '#8f8a7c', '#4a4238', '#2c2620', [118, 106, 88], [0.12, 0.1, 0.08], [96, 70, 46]], [2, '#3c2850', '#b9a988', '#a6e878', [92, 60, 116], [0.5, 0.42, 0.28], [58, 40, 34]], [3, '#17121e', '#6fae5a', '#8dff7a', [34, 74, 44], [0.55, 0.52, 0.42], [34, 28, 30]]]) {
      const C = await f.mat('Art_Flag' + tier, { map: await svg(512, 768, art(bg, edge, mark)), glow: tier === 3 ? await svg(512, 768, art('', '', '#2f8a34', true)) : undefined, rough: 0.9 });
      const T = await f.mat('Art_Ribbon' + tier, { color: trim.map((v) => (v / 255) ** 2.2), normal: mats.cloth, rough: 0.9, two: true });
      const M = await f.mat('Art_Bar' + tier, { color: metal, normal: mats.pole, rough: 0.45, metal: 0.5 }), W = await f.mat('Art_Pole' + tier, { color: wood.map((v) => (v / 255) ** 2.2), rough: 0.7 });
      f.part(`Banner_T${tier}`, [[C, place(layer(false))], [C, place(layer(true))], ...ribbons.map((r) => [T, place(r), 0.6]), [W, place(pole)], [M, place(bar), 0.8]]);
    }
    await f.save();
  },
};
/** "War Banner" đứng thẳng theo trục X, mặt vải quay về -Z. Bỏ sách, dấu sáp, nền đất và mọi phù hiệu của bản gốc. */
async function banner() {
  const src = await load('war_banner'), pick = (re) => src.filter((s) => re.test(s.node));
  const A = [-1, 2, -5.5], B = [-11, 115.8, -28], d = B.map((v, k) => v - A[k]), l = Math.hypot(...d), X = d.map((v) => v / l);
  let Y = [1, 0, -0.12]; const t = Y[0] * X[0] + Y[1] * X[1] + Y[2] * X[2]; Y = Y.map((v, k) => v - t * X[k]); const m = Math.hypot(...Y); Y = Y.map((v) => v / m);
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  const turn = (p) => L.mapPos(p, (v) => { const e = v.map((q, k) => q - A[k]); return [X, Y, Z].map((a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2]); });
  const main = pick(/Pole_Cloth_MAIN/)[0], parts = L.islands(turn(main.p)).sort((a, b) => b.idx.length - a.idx.length), pole = pick(/^Ghost_of_WAR_Pole_Ghost/)[0];
  return { cloth: parts[0], ribbons: parts.slice(1), pole: turn(pole.p), bar: turn(pick(/Stange_Ghost/)[0].p), mats: { cloth: main.mat, pole: pole.mat } };
}
for (const [name, job] of Object.entries(JOBS)) if (!only || only === name) await job();
