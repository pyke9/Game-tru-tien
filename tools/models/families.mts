// Bảng họ chuyển động của quái và thú (mục K2), đo thẳng trên file GLB của game.
// Dùng: npx tsx tools/models/families.mts > .kiro/specs/asset-reference-study/motion-families.md
import { BEAST_MODELS, MONSTER_MODELS } from '../../client/src/assets';
import { loadGlb } from '../../tests/helpers/glb';
import { borrowClip, compareRigs, gaitOf, hipHeight, readRig, walkInGame } from '../../tests/helpers/motion';

const SPEEDS = [1.2, 2, 3.5, 5, 7];

const ids = [...Object.keys(MONSTER_MODELS), ...Object.keys(BEAST_MODELS)];
const all = await Promise.all(ids.map(async (id) => { const g = await loadGlb(id); return { id, ...g, rig: readRig(g.scene) }; }));
type Item = (typeof all)[number];
const families: Item[][] = [];
for (const m of all) {
  const f = families.find((g) => compareRigs(g[0].rig, m.rig).same);
  f ? f.push(m) : families.push([m]);
}
families.sort((a, b) => b.length - a.length);
const clip = (m: Item, n: string) => m.animations.find((a) => a.name === n);
const f2 = (v: number, d = 2) => v.toFixed(d).replace('.', ',');
const pct = (v: number) => `${Math.round(v * 100)}%`;
const out: string[] = [];
out.push('## Họ theo bộ xương', '', '| Họ | Số xương | Loài | Clip có sẵn | Tư thế nghỉ lệch nhất trong họ | Đốt xương lệch tỷ lệ nhất |', '|---|---:|---|---|---|---|');
families.forEach((g, i) => {
  const c = g.slice(1).map((m) => ({ m, ...compareRigs(g[0].rig, m.rig) }));
  const r = c.reduce((a, b) => (b.rest.deg > (a?.rest.deg ?? 0) ? b : a), c[0]);
  const l = c.reduce((a, b) => (b.bone.off > (a?.bone.off ?? 0) ? b : a), c[0]);
  out.push(`| H${i + 1} | ${g[0].rig.parent.size} | ${g.map((m) => `\`${m.id}\``).join(', ')} | ${g[0].animations.map((a) => a.name).join(', ')} | ${r ? `${f2(r.rest.deg, 0)}° ở ${r.rest.bone} (${r.m.id})` : 'chỉ một loài'} | ${l ? `${pct(l.bone.off)} ở ${l.bone.bone} (${l.m.id})` : '–'} |`);
});
out.push('', '## Dùng lại bước chân trong cùng họ', '', 'Clip của loài cho chạy trên loài nhận, hông đặt lại theo cỡ. Trượt là phần lệch trung bình của bàn chân chống so với tốc độ đất; lún là bàn chân thấp hơn tư thế nghỉ.', '', '| Họ | Clip | Loài cho → loài nhận | Trượt: clip riêng / clip mượn | Lệch hướng mượn | Lún mượn (cm) | Kết luận |', '|---|---|---|---|---|---|---|');
families.forEach((g, i) => {
  if (g.length < 2) return;
  for (const m of g.slice(1)) for (const n of ['Walk', 'Run']) {
    const [a, b] = [clip(g[0], n), clip(m, n)];
    if (!a || !b) continue;
    const own = gaitOf(m.scene, b), got = gaitOf(m.scene, borrowClip(a, g[0].rig, m.rig));
    const ok = got.slip < Math.max(0.3, own.slip * 1.25) && Math.abs(got.side) < 6 && got.sink > -0.05 * hipHeight(m.rig);
    out.push(`| H${i + 1} | ${n} | ${g[0].id} → ${m.id} | ${pct(own.slip)} / ${pct(got.slip)} | ${f2(got.side, 1)}° | ${f2(got.sink * 100, 1)} | ${ok ? 'dùng chung' : 'cần chỉnh'} |`);
  }
});
out.push('', '## Mượn clip giữa các họ', '', 'Chỉ liệt kê cặp có từ 45% tên xương trùng nhau. Các cặp còn lại phải có bảng tên xương, tư thế nghỉ và điểm chạm đất riêng nên coi như làm mới.', '', '| Từ họ → sang họ | Xương trùng tên | Cần làm |', '|---|---:|---|');
const kind = (g: Item[]) => (g[0].rig.parent.has('Front_Upper_L') || g[0].rig.parent.has('Fore_Thigh_L') || g[0].id === 'hac_phong_vuong' ? 'bốn chân' : g[0].id === 'thanh_dieu' ? 'chim' : g[0].id === 'quy_khu_chu' ? 'xúc tu' : g[0].rig.parent.has('Hips') ? 'hai chân' : 'nửa thân');
let far = 0;
families.forEach((g, i) => families.forEach((h, j) => {
  if (j <= i) return;
  const c = compareRigs(g[0].rig, h[0].rig);
  if (kind(g) !== kind(h) || c.shared < 0.45) return void far++;
  out.push(`| H${i + 1} (${g[0].id}) → H${j + 1} (${h[0].id}) | ${pct(c.shared)} | ${c.shared > 0.9 ? 'gần như dùng thẳng, bỏ hoặc thêm xương phụ rồi đo lại' : 'chuyển bằng bảng tên xương, chỉnh lại bàn chân'} |`);
}));
out.push('', `Còn ${far} cặp cần làm mới.`);

// Đi, chạy trong game: đúng cách chọn clip và nhịp tua của GltfMonster, đo ở 60 FPS.
const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
out.push('', '## Đổi tốc độ trong game', '', 'Trượt chân trung bình lúc chống khi đi đều, đo trên hình đã co về cỡ thật; góc là hướng bước so với hướng đi. Dòng Dã Trư là đối chứng. `!` là nhịp tua đã chạm giới hạn.', '', `| Loài | ${SPEEDS.map((v) => `${f2(v, 1)} m/s`).join(' | ')} |`, `|---|${SPEEDS.map(() => '---').join('|')}|`);
for (const id of ['da_tru', 'thanh_lang', 'hac_phong_vuong', 'thach_khoi', 'xich_vuong', 'tinh_quan']) {
  const row: string[] = [];
  for (const v of SPEEDS) { const r = await walkInGame(id, v); row.push(`${r.clip} ${pct(r.slip)}, ${f2(r.side, 1)}°${r.capped ? ' !' : ''}`); }
  out.push(`| \`${id}\` | ${row.join(' | ')} |`);
}
console.log(out.join('\n'));
