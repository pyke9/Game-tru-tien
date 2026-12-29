// Hai boss lang nhân từ hai model "Werewolf" của vinish.dev (CC BY 4.0), lông thêm và vuốt lấy từ "Black Wolf" và "Werewolf" (Monsters).
//  huyet_vuong: gù lưng, đỏ máu, quần thành khố da rách, sẹo sáng ở ngực, vuốt dài.
//  bach_nha: cao lớn, bờm trắng bạc, nanh dài, giáp cổ và vòng ấn vàng cắt từ chính mặt thân.
// Dùng: node tools/models/werewolf.mjs <thư mục file gốc> <huyet_vuong|bach_nha>
import { statSync } from 'node:fs';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import * as L from './lib.mjs';
import * as F from './fur.mjs';
const { smooth, mix3, clamp } = L, { hash } = F;
const SRC = process.argv[2], ID = process.argv[3], OUT = `client/public/models/${ID}.glb`, BLOOD = ID === 'huyet_vuong';
const doc = await L.io.read(`${SRC}/${BLOOD ? 'werewolf-game' : 'werewolf-monster'}.glb`), root = doc.getRoot(), buf = root.listBuffers()[0], scene = root.listScenes()[0];
const bones = new Map(root.listNodes().map((n) => [n.getName(), n])), skin = root.listSkins()[0], joints = skin.listJoints().map((j) => j.getName()), J = (n) => joints.indexOf(n);
const nodes = root.listNodes().filter((n) => n.getMesh()), mat = (n) => root.listMaterials().find((m) => m.getName() === n);
const tufts = await F.wolfTufts(SRC), at = (n) => bones.get(n).getWorldTranslation();
let lods;

if (BLOOD) {
  const get = (n) => L.readPart(nodes.find((x) => x.getName() === n).getMesh().listPrimitives()[0]);
  const body = get('Body'), head = get('Head'), eyes = L.joinParts([get('Eye_L'), get('Eye_R')]);
  const kind = ([r, g, b]) => (r > 165 && g > 150 ? 'tooth' : b > r + 6 ? 'cloth' : r > g * 1.9 && r > 60 ? 'gum' : 'hide');
  // Sẹo vuốt: ba đường chéo trước ngực, một đường qua vai
  const scar = ([x, y, z]) => { let v = 0; for (const [ax, ay, bx, by, w] of [[-0.2, 1.6, 0.08, 1.24, 0.013], [-0.12, 1.64, 0.17, 1.27, 0.016], [-0.02, 1.64, 0.22, 1.34, 0.012]]) { if (z < 0.02) break; const d = [bx - ax, by - ay], l = Math.hypot(...d), u = ((x - ax) * d[0] + (y - ay) * d[1]) / (l * l), t = Math.abs((x - ax) * d[1] - (y - ay) * d[0]) / l + 0.004 * Math.sin(u * 37); if (u > 0 && u < 1) v = Math.max(v, 1 - t / (w * Math.sin(Math.PI * u) ** 0.6 + 1e-4)); } return clamp(v, -1, 1); };
  const skinOf = async (name, part, size) => {
    const m = mat(name), src = await L.loadImage(m.getBaseColorTexture().getImage(), size);
    const base = L.paint(size, [[name, part]], (P, _, u, v) => {
      const o = src.at(u, v), k = kind(o), l = (o[0] + o[1] + o[2]) / 3, [x, y, z] = P;
      if (k === 'tooth') return [o[0], o[1] * 0.95, o[2] * 0.86];
      if (k === 'gum') return [o[0] * 0.8, o[1] * 0.5, o[2] * 0.55];
      if (k === 'cloth') { const s = clamp(l / 80, 0.5, 1.5), band = smooth(0.012, 0.004, Math.abs(y - 1.045)) + smooth(0.012, 0.004, Math.abs(y - 1.005)); return mix3([46, 30, 26], [176, 120, 56], clamp(band)).map((q) => q * s); }
      const s = clamp((l / 92) ** 1.5, 0.35, 1.8), ax = Math.abs(x);
      let c = mix3([142, 26, 22], [84, 14, 18], smooth(0.04, -0.1, z)); // trước đỏ máu, lưng đen đỏ
      c = mix3(c, [152, 58, 44], smooth(0.2, 0.05, ax) * smooth(0.02, 0.14, z) * smooth(1.05, 1.2, y) * smooth(1.66, 1.5, y) * 0.6);
      c = mix3(c, [52, 22, 24], clamp(Math.max(smooth(1.15, 0.95, y) * smooth(0.36, 0.42, ax), smooth(0.45, 0.2, y)))); // tay chân đen
      if (name === 'Head') c = mix3(mix3([128, 26, 24], [66, 14, 18], smooth(1.84, 1.93, y)), [44, 18, 20], smooth(0.27, 0.34, z) * 0.7);
      c = c.map((q) => q * s); const w = scar(P); return w > 0 ? mix3([60, 4, 4], [255, 120, 50], smooth(0.1, 0.8, w)) : mix3(c, [30, 4, 6], smooth(-0.9, 0, w) * 0.7);
    });
    const glow = L.paint(size, [[name, part]], (P, _, u, v) => { const w = kind(src.at(u, v)) === 'hide' ? smooth(0.15, 0.9, scar(P)) : 0; return [255 * w, 50 * w, 18 * w]; }, new Uint8ClampedArray(size * size * 4));
    const tex = async (n, raw, out) => doc.createTexture(n).setImage(await L.webp(raw, size, out, 88)).setMimeType('image/webp');
    m.setBaseColorTexture(await tex(name + '_c', base, size)).setMetallicRoughnessTexture(null).setRoughnessFactor(0.7).setMetallicFactor(0);
    if (name === 'Body') m.setEmissiveTexture(await tex(name + '_e', glow, size / 2)).setEmissiveFactor([1, 1, 1]);
    m.getNormalTexture().setImage(await L.reWebp(m.getNormalTexture().getImage(), size / 2)).setMimeType('image/webp');
    return src;
  };
  const img = await skinOf('Body', body, 2048); await skinOf('Head', head, 1024);
  await F.iris(mat('Eye'), [1, 0.5, 0.12], 1, 256);
  const red = F.twoTone([0.06, 0.006, 0.008], [0.24, 0.018, 0.016], [0.42, 0.05, 0.03]), dark = F.twoTone([0.03, 0.009, 0.01], [0.13, 0.03, 0.026], [0.2, 0.02, 0.02]);
  const mane = F.scatter(body, joints, tufts, ([x, y, z], n, bone, i) => {
    const cloth = kind(img.at(body.uv[i * 2], body.uv[i * 2 + 1])) === 'cloth', ax = Math.abs(x);
    if (y > 0.86 && y < 0.985 && ax < 0.3) return { gap: 0.03, size: 0.27, width: 0.95, dir: [n[0] * 0.1, -1, n[2] * 0.1], sag: 0.02, lift: 0.12, jitter: 0.25, paint: dark }; // khố da, lông thú quanh hông
    if (cloth) return null;
    if (/Tail/.test(bone)) return { gap: 0.03, size: 0.19, dir: [0, -0.6, -1], sag: 0.2, paint: red };
    if (z > 0.1 && n[2] > 0.25 && ax < 0.24) return null; // chừa ngực và sẹo
    if (/Neck/.test(bone) || (y > 1.45 && z < 0.1 && ax < 0.36 && n[1] > -0.2)) return { gap: 0.031, size: 0.24, dir: [x * 0.6, -0.45, -0.8], sag: 0.2, paint: red };
    if (/Spine|Chest/.test(bone) && z < 0 && ax < 0.11) return { gap: 0.034, size: 0.2, dir: [0, -0.6, -0.7], sag: 0.1, paint: red };
    if (/ForeArm/.test(bone) && n[2] < 0.1 && y > 0.98) return { gap: 0.036, size: 0.16, dir: [Math.sign(x) * 0.3, -0.7, -0.6], sag: 0.05, paint: dark };
    if (/Shin|Hock/.test(bone) && n[2] < -0.3 && y > 0.3) return { gap: 0.042, size: 0.13, dir: [0, -0.6, -0.8], sag: 0.05, paint: dark };
    return null;
  });
  // Vuốt thật của lang nhân kia, cắm vào đầu ngón
  const other = (await L.io.read(`${SRC}/werewolf-monster.glb`)).getRoot().listMeshes()[0].listPrimitives().find((p) => p.getMaterial().getName() === 'Claw');
  const claw = F.normalTuft(L.islands(L.readPart(other)).filter((c) => L.bounds(c).mid[1] > 0.5)[0], 0.5), claws = [];
  const V = Array.from({ length: body.pos.length / 3 }, (_, i) => i), P = (i, k) => body.pos[i * 3 + k];
  const tip = (cand, axis, count, better, size, dir, id) => {
    const v = cand.map((i) => P(i, axis)), lo = Math.min(...v), hi = Math.max(...v);
    for (let b = 0; b < count; b++) { const inBin = cand.filter((i) => { const t = ((P(i, axis) - lo) / (hi - lo + 1e-6)) * count; return t >= b && t < b + 1; }); if (!inBin.length) continue; const i = inBin.reduce((m, q) => (better(q) > better(m) ? q : m)); claws.push(F.plant(body, i, [claw], { size, dir, sag: 0, width: 0.42, jitter: 0, lift: 0, id: id + b, paint: () => [0, 0, 0] })); }
  };
  for (const s of [1, -1]) { const side = V.filter((i) => P(i, 0) * s > 0); const fing = side.filter((i) => ['Fing2', 'Fing1'].some((n) => body.joints[i * 4] === J((s > 0 ? 'Left' : 'Right') + n))), foot = side.filter((i) => P(i, 1) < 0.07 && P(i, 2) > 0.02); tip(fing, 2, 4, (i) => -P(i, 1), 0.12, [0, -1, 0.35], 40 + s); tip(foot, 0, 4, (i) => P(i, 2), 0.1, [0, -0.25, 1], 60 + s); }
  const horn = doc.createMaterial('Claw').setBaseColorFactor([0.035, 0.025, 0.028, 1]).setRoughnessFactor(0.5).setMetallicFactor(0);
  const fur = doc.createMaterial('Mane').setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true), eye = mat('Eye');
  lods = [
    [['Body', L.simplifyPart(body, 0.5, 0.004), mat('Body')], ['Head', L.simplifyPart(head, 0.8, 0.003), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.5), eye], ['Mane', L.joinParts(mane), fur, true], ['Claw', L.joinParts(claws), horn]],
    [['Body', L.simplifyPart(body, 0.18, 0.02), mat('Body')], ['Head', L.simplifyPart(head, 0.4, 0.02), mat('Head')], ['Eye', L.simplifyPart(eyes, 0.2, 0.1), eye], ['Mane', L.joinParts(mane.filter((_, i) => i % 5 < 3).map((t) => L.simplifyPart(t, 0.4, 0.6))), fur, true], ['Claw', L.joinParts(claws.map((c) => L.simplifyPart(c, 0.3, 0.2))), horn]],
  ];
} else {
  const prims = new Map(nodes[0].getMesh().listPrimitives().map((p) => [p.getMaterial().getName(), p])), part = (n) => L.readPart(prims.get(n));
  const all = L.islands(part('Fur')).sort((a, b) => b.idx.length - a.idx.length), body = all[0], skull = all[1], solid = all.slice(2).filter((t) => t.idx.length / 3 > 500), hair = all.slice(2).filter((t) => t.idx.length / 3 <= 500);
  // Vòng ấn vàng: dải cắt theo trục cẳng tay, cẳng chân, thắt lưng và mảnh giáp cổ
  const along = (a, b, lo, hi, r) => { const A = at(a), B = at(b), d = B.map((v, k) => v - A[k]), l2 = d.reduce((s, v) => s + v * v, 0); const f = (p) => { const v = p.map((x, k) => x - A[k]), t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l2, off = Math.hypot(...v.map((x, k) => x - d[k] * t)); return off > r ? -1 : Math.min(t - lo, hi - t) * 4; }; f.uv = (p) => { const v = p.map((x, k) => x - A[k]), t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l2; return [Math.atan2(v[2] - d[2] * t, v[0] - d[0] * t) / Math.PI * 1.5, (t - lo) / (hi - lo)]; }; return f; };
  const gorget = (p) => (p[2] < 0 ? -1 : Math.min(1 - Math.hypot(p[0] / 0.25, (p[1] - 1.64) / 0.2), Math.hypot(p[0] / 0.17, (p[1] - 1.68) / 0.135) - 1, (p[2] - 0) * 12) * 1.3); gorget.uv = (p) => { const r = Math.hypot(p[0] / 0.25, (p[1] - 1.64) / 0.2); return [Math.atan2(p[0], 1.66 - p[1]) / Math.PI * 1.6 + 0.5, clamp((1 - r) / 0.42)]; }; // vòng cổ hình lưỡi liềm
  const belt = (p) => (Math.abs(p[0]) > 0.3 ? -1 : Math.min(p[1] - 1.06, 1.15 - p[1]) * 10); belt.uv = (p) => [Math.atan2(p[2] + 0.05, p[0]) / Math.PI * 2.5, (p[1] - 1.06) / 0.09];
  const bands = [...['L', 'R'].flatMap((s) => [along(`Forearm_${s}`, `Hand_${s}`, 0.4, 0.82, 0.14), along(`Arm_${s}`, `Forearm_${s}`, 0.52, 0.74, 0.16), along(`Shin_${s}`, `Foot_${s}`, 0.3, 0.72, 0.16)]), belt], cover = [...bands, gorget];
  const plate = (f, lift, dome) => { const p = L.clipPart(body, f); p.uv = new Float32Array((p.pos.length / 3) * 2); for (let i = 0; i < p.pos.length / 3; i++) p.uv.set(f.uv([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]), i * 2); return L.inflate(p, (q) => lift + dome * Math.sqrt(clamp(f(q) * 3))); };
  const gold = [...bands.map((f) => plate(f, 0.012, 0.014))], collar = plate(gorget, 0.03, 0.022);
  const svg = (w, h, s) => L.sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${s}</svg>`)).removeAlpha().webp({ quality: 90 }).toBuffer();
  const cloud = 'M0 0c26-8 44 12 34 30s-36 12-30-6 24-6 18 4', bandTex = await svg(512, 256, `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fbe7a6"/><stop offset=".5" stop-color="#d9a640"/><stop offset="1" stop-color="#9a6a20"/></linearGradient></defs><rect width="512" height="256" fill="url(#g)"/><g fill="none" stroke="#6b4210" stroke-width="7" stroke-linecap="round">${[0, 1, 2, 3].map((i) => `<path transform="translate(${36 + i * 128} 104) scale(1.6)" d="${cloud}"/>`).join('')}</g><g fill="#7a4d14"><rect y="22" width="512" height="8"/><rect y="226" width="512" height="8"/></g>${[0, 1, 2, 3].map((i) => `<circle cx="${i * 128}" cy="128" r="15" fill="#9fe4ff" stroke="#6b4210" stroke-width="7"/>`).join('')}`);
  const metal = (n, img) => doc.createMaterial(n).setBaseColorTexture(doc.createTexture(n).setImage(img).setMimeType('image/webp')).setRoughnessFactor(0.34).setMetallicFactor(0.6).setDoubleSided(true);
  const goldMat = metal('Gold_Band', bandTex);
  const tone = (p, tip, id) => {
    const [x, y, z] = p, ax = Math.abs(x);
    let c = mix3([0.62, 0.67, 0.74], [0.3, 0.37, 0.47], smooth(0.02, -0.16, z) * 0.8); // lưng ngả lam
    c = mix3(c, [0.2, 0.25, 0.33], smooth(0.12, 0.0, ax) * smooth(1.45, 1.2, y) * smooth(1.0, 1.1, y) * 0.35);
    if (z > 0.16 && y > 1.72) c = mix3(mix3([0.66, 0.7, 0.76], [0.14, 0.18, 0.25], smooth(1.9, 1.96, y) * smooth(0.09, 0.03, ax)), [0.12, 0.15, 0.2], smooth(0.44, 0.58, z) * 0.7);
    c = mix3(c, [0.09, 0.11, 0.15], clamp(Math.max(smooth(1.1, 0.95, y) * smooth(0.38, 0.44, ax), smooth(0.32, 0.12, y)))); // bàn tay, bàn chân sẫm
    return c.map((v) => clamp(v * (hash(id) * 0.35 + 0.82) * (0.62 + tip * 0.75)));
  };
  const color = (p, id, tuft) => { const e = tuft ? F.ends(p) : null; p.col = new Float32Array(p.pos.length); for (let i = 0; i < p.pos.length; i += 3) { const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]]; p.col.set(tone(q, e ? (Math.hypot(...q.map((v, k) => v - e.root[k])) / e.len) * 0.8 : 0.4, id), i); } return p; };
  const fur = [];
  hair.forEach((t, i) => {
    const [x, y, z] = L.bounds(t).mid, r = F.ends(t).root; if (cover.some((f) => f(r) > -0.02) && !(y > 1.4 && z < 0.02)) return;
    const mane = y > 1.42 && !(z > 0.2 && y > 1.8), forearm = Math.abs(x) > 0.36 && y < 1.3;
    fur.push(F.stretch(t, mane ? 1.45 : forearm ? 1.4 : 1.12, mane ? 0.08 : 0.04));
    if (mane && z < 0.12) fur.push(F.stretch(t, 2.15, 0.3, 0.25)); // lớp bờm dài phủ vai, lưng
  });
  for (const t of fur) { L.mapPos(t, (q) => (q[1] < 0.03 ? [q[0], 0.03, q[2]] : null)); F.faceOut(t, ([x, y, z]) => (Math.abs(x) > 0.36 && y < 1.6 ? [x - Math.sign(x) * 0.48, 0.02, z - 0.08] : y < 0.95 ? [x - Math.sign(x) * 0.17, 0.02, z - 0.02] : [x, y > 1.55 ? 0.12 : 0.04, z - 0.02])); }
  const teeth = part('Teeth'), list = L.islands(teeth).map((c) => ({ c, b: L.bounds(c) })), big = [...list].sort((a, b) => b.b.max[1] - b.b.min[1] - (a.b.max[1] - a.b.min[1])).slice(0, 4).map((x) => x.c);
  const fangs = L.joinParts(list.map(({ c, b }) => { const up = b.mid[1] > 1.81, base = up ? b.max[1] : b.min[1], s = big.includes(c) ? 2.4 : 1.25, w = big.includes(c) ? 1.6 : 1.1; return L.mapPos(c, (q) => [b.mid[0] + (q[0] - b.mid[0]) * w, base + (q[1] - base) * s, b.mid[2] + (q[2] - b.mid[2]) * w]); }));
  const claws = L.joinParts(L.islands(part('Claw')).map((c) => F.stretch(c, L.bounds(c).mid[1] > 0.5 ? 1.7 : 1.2))); L.mapPos(claws, (q) => (q[1] < 0.004 ? [q[0], 0.004, q[2]] : null));
  const eye = mat('Eye_Amber'); await F.iris(eye, [0.45, 0.88, 1]);
  { const t = mat('Fur').getBaseColorTexture(), { channels: ch } = await L.sharp(t.getImage()).stats(), mean = ((ch[0].mean + ch[1].mean + ch[2].mean) / 765) * 1.3; t.setImage(await (await L.recolor(t.getImage(), (c) => { const l = clamp((c[0] + c[1] + c[2]) / 765 / mean) ** 1.3; return [l * 250, l * 253, l * 255]; })).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp'); }
  mat('Fur').setRoughnessFactor(0.72); mat('Claw').setBaseColorFactor([0.04, 0.045, 0.06, 1]); mat('Teeth').setBaseColorFactor([0.9, 0.87, 0.78, 1]);
  const coat = L.joinParts([color(L.simplifyPart(body, 0.36, 0.01), 0), color(L.simplifyPart(skull, 0.45, 0.004), 0), ...solid.map((t, i) => color(L.simplifyPart(t, 0.3, 0.02), 0)), ...fur.map((t, i) => color(L.simplifyPart(t, 0.2, 0.3), i + 1, true))]);
  const far = L.joinParts([color(L.simplifyPart(body, 0.12, 0.03), 0), color(L.simplifyPart(skull, 0.15, 0.02), 0), ...solid.map((t) => color(L.simplifyPart(t, 0.1, 0.1), 0)), ...fur.flatMap((t, i) => (i % 2 ? [] : [color(L.simplifyPart(F.stretch(t, 1.12), 0.06, 0.6), i + 1, true)]))]);
  const near = [['Teeth', fangs, 0.5], ['Tongue', part('Tongue'), 0.4], ['Nose', part('Nose'), 0.2], ['Eye_Amber', part('Eye_Amber'), 0.25], ['Claw', claws, 0.5]], trim = (r, e) => [['Gold', L.simplifyPart(L.joinParts([...gold, collar]), r, e), goldMat]];
  lods = [[['Fur', coat, mat('Fur'), true], ...near.map(([n, p, r]) => [n, L.simplifyPart(p, r), mat(n)]), ...trim(0.5, 0.004)], [['Fur', far, mat('Fur'), true], ...near.filter(([n]) => n !== 'Tongue').map(([n, p, r]) => [n, L.simplifyPart(p, r * 0.3, 0.2), mat(n)]), ...trim(0.2, 0.02)]];
}
for (const n of nodes) n.dispose();
const tris = F.writeLods(doc, buf, ID, skin, scene, lods);

// ---- Dáng và động tác
const lean = BLOOD ? { Spine1: [0.1], Spine2: [0.2], Chest: [0.2], Neck1: [-0.1], Neck2: [-0.12], Head: [-0.22], LeftArm: [-0.12, 0, 0.08], RightArm: [-0.12, 0, -0.08], LeftForeArm: [-0.3], RightForeArm: [-0.3] } : { Chest: [-0.03], Neck: [0.06], Head: [-0.04], Arm_L: [0, 0, 0.14], Arm_R: [0, 0, -0.14] };
if (BLOOD) F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', 'Claw Strike': 'Attack', 'Howl at the Moon': 'Charge', Death: 'Death' }, { hit: 0.48, chargeEnd: 3.1, lean });
else F.retime(doc, buf, { Idle: 'Idle', Walk: 'Walk', Run: 'Run', Attack: 'Attack', Roar: 'Charge', Die: 'Death' }, { hit: 0.64, chargeEnd: 2.0, lean });
for (const [n, s] of Object.entries(BLOOD ? { Head: 1.12, LeftHand: 1.25, RightHand: 1.25, LeftArm: 1.08, RightArm: 1.08 } : { Head: 1.1, Hand_L: 1.15, Hand_R: 1.15 })) bones.get(n).setScale([s, s, s]);
root.getAsset().copyright = `"Werewolf"${BLOOD ? ' (two models) and "Black Wolf"' : ''} by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0, modified`;
await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 16 }));
await L.io.write(OUT, doc); console.log(OUT, 'tam giác', tris.join(' / '), lods[0].map(([n, p]) => `${n} ${p.idx.length / 3}`).join(', '), Math.round(statSync(OUT).size / 1024) + ' KB');
