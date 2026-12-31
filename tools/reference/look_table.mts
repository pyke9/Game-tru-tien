// Bảng W15: mỗi ID ngoại hình theo phái, giới, ô dùng mảnh V2 nào. Chạy: npx tsx tools/reference/look_table.mts
import { readFileSync, writeFileSync } from 'node:fs';
import { VISUALS } from '../../shared/data/visuals.ts';
import { wardrobeSet } from '../../client/src/entities/wardrobeLocal.ts';
import { defaultAppearance } from '../../shared/appearance.ts';
import { readdirSync } from 'node:fs';
const R = 'reference/reports/TruTienJade15/pair-v2/';
const have = readdirSync(R).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const S = ['lang_tieu', 'huyen_nham', 'thien_co', 'bich_thuy', 'u_minh', 'huyet_anh'], K = { weapon: 'w', head: 'h', body: 'b', feet: 'f' } as const;
let out = '# W15 · Bảng ID ngoại hình với mẫu V2\n\nCột nguồn là đường dẫn trong kho trích. Cấp trong tên nguồn chỉ là tên mẫu, không phải cấp vật phẩm. Dự phòng khi thiếu mảnh: bậc thấp hơn gần nhất cùng ô; thiếu cả ô thì giữ nguyên hình của game.\n';
let rows = 0, exact = 0, same = 0; const sum: string[] = [];
for (const s of S) {
  const d = JSON.parse(readFileSync(R + s + '.json', 'utf8')); let n = 0, low = 0;
  for (const g of ['male', 'female'] as const) {
    out += `\n## ${s} · ${g === 'male' ? 'nam' : 'nữ'}\n\n| ID | Ô | Bậc | Mảnh V2 | Nguồn | Tình trạng |\n|---|---|---|---|---|---|\n`;
    const bad = d[g].parts['bỏ qua'] ?? {};
    for (const v of VISUALS) {
      if (v.slot === 'weapon' && !v.id.startsWith('w_' + s)) { if (/^w_(lang_tieu|huyen_nham|thien_co|bich_thuy|u_minh|huyet_anh)/.test(v.id)) continue; }
      const gear = { w: null, h: null, b: null, f: null, ring: 0, dao: null, e: 0, [K[v.slot]]: v.id };
      const set = wardrobeSet(s, { ...defaultAppearance(s), gender: g }, gear as never, have);
      const part = set?.pick[v.slot]; const key = part?.replace(`${g}-${s}-`, ''); const src = key && d[g].parts[key];
      rows++; n++;
      const named = !/_t\d$/.test(v.id), hit = !!key?.endsWith(`-t${v.tier}`) || (named && !!key?.endsWith('-u')); if (hit) exact++; else low++;
      out += `| ${v.id} | ${v.slot} | ${v.tier} | ${part ?? '—'} | ${[].concat(src ?? '—').join('<br>')} | ${hit ? 'có mẫu riêng, đã mặc thử' : 'dùng mẫu gần nhất'} |\n`;
    }
    if (Object.keys(bad).length) out += '\nNguồn bị loại: ' + Object.entries(bad).map(([k, w]) => `${k} (${w})`).join('; ') + '\n';
  }
  sum.push(`${s} ${n} dòng, ${low} dùng mẫu gần nhất`);
}
writeFileSync(R + 'bang-id.md', out); console.log(VISUALS.length, rows, exact, sum.join(' | '));
