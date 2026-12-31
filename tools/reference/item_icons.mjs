// Cắt ảnh trang bị hợp với từng mảnh V2 ra pair-v2/icon/<mảnh>.png và một tấm duyệt: node --no-warnings tools/reference/item_icons.mjs
// Chỉ nhận ô có tên trùng mẫu đang mặc hoặc đúng cách gọi khác đã đối chiếu; không có thì ghi vào danh sách thiếu.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { openAtlas } from './atlas.mjs';

const OUT = 'reference/reports/TruTienJade15/pair-v2/';
const SECTS = ['lang_tieu', 'huyen_nham', 'thien_co', 'bich_thuy', 'u_minh', 'huyet_anh'];
const LOOKS = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'u'], SLOTS = ['head', 'body', 'feet', 'weapon'];
/** Ảnh đã xem và thấy khác hẳn món mặc trên người. */
const REJECT = new Set();
/** ID của game → tên ảnh nguồn đã xem, không dựa vào số thứ tự. Trong một thanh kỹ năng không ảnh nào trùng nhau. */
export const NAMED = {
  iconlist_skill: {
    'skill-lt_basic': '灵剑残心', 'skill-lt_luu_van': '夺神斩', 'skill-lt_phi_kiem': '剑之御空', 'skill-lt_kiem_khi': '归元剑气', 'skill-lt_lang_khong': '天罡步尘', 'skill-lt_van_kiem': '御剑诀',
    'skill-pha_quan_6': '怒斩', 'skill-pha_quan_7': '破魔剑气', 'skill-pha_quan_8': '斩龙奥义',
    'skill-kiem_tran_6': '神剑御雷真诀', 'skill-kiem_tran_7': '少阳剑气', 'skill-kiem_tran_8': '天诛剑气',
    'skill-kiem_tam_6': '天剑随心', 'skill-kiem_tam_7': '七劫斩龙诀', 'skill-kiem_tam_8': '剑心通明',
  },
  iconlist_pet: { 'item-pet_tuyet_tho': '玉兔1', 'item-pet_linh_ho': '宠物狐狸头像1', 'item-pet_thanh_dieu': '黄鸟改色中级', 'item-mount_ngoc_loc': '宠物鹿头像1' },
};

/** Các tên có thể có trong bảng ảnh của một file mẫu, sát nhất trước. */
export function names(stem) {
  const out = [stem];
  const alt = stem.replace('元素大师', '青罗');
  out.push(alt, alt.replace(/青罗[男女]扇0\d$/, '青罗武器'), stem.replace(/怀光[男女]镰$/, '怀光镰'), stem.replace(/画影(真仙|仙魔|战场)?帽/, '画影$1盔'), '法宝' + stem);
  return [...new Set(out)];
}

async function main() {
  const atlas = openAtlas('iconlist_ivtr'), at = new Map(atlas.labels.map((l, i) => [l.replace(/\.\w+$/, '').trim().toLowerCase(), i]));
  rmSync(OUT + 'icon', { recursive: true, force: true });
  mkdirSync(OUT + 'icon', { recursive: true });
  const [w, h] = atlas.grid, report = { found: {}, missing: [] }, tiles = [];
  let y = 0;
  for (const sect of SECTS) {
    const data = JSON.parse(readFileSync(OUT + sect + '.json', 'utf8'));
    for (const sex of ['male', 'female']) {
      for (const [r, slot] of SLOTS.entries()) for (const [c, look] of LOOKS.entries()) {
        const src = data[sex].parts[`${slot}-${look}`];
        if (!src) continue;
        // Trong một cụm vũ khí, cán trơn chỉ để treo phướn nên không đại diện cho món đồ.
        const stems = [].concat(src).map((p) => p.split('\\').at(-1).slice(0, -4)).filter((n) => !n.includes('新手'));
        const name = stems.flatMap(names).find((n) => at.has(n.toLowerCase())), part = `${sex}-${sect}-${slot}-${look}`;
        if (!name || REJECT.has(part)) { report.missing.push(part); continue; }
        const png = await sharp(Buffer.from(atlas.cell(at.get(name.toLowerCase()))), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
        writeFileSync(`${OUT}icon/${part}.png`, png);
        report.found[part] = { icon: name, exact: stems.includes(name), cell: at.get(name.toLowerCase()) };
        tiles.push({ input: await sharp(png).resize(60, 60, { kernel: 'lanczos3' }).toBuffer(), left: c * 64 + (sex === 'female' ? 600 : 0), top: y + r * 64 });
      }
    }
    y += 270;
  }
  atlas.close();
  for (const [i, [table, list]] of Object.entries(NAMED).entries()) {
    const a = openAtlas(table), [gw, gh] = a.grid;
    for (const [k, [id, label]] of Object.entries(list).entries()) {
      const cell = a.labels.findIndex((l) => l.replace(/\.\w+$/, '') === label);
      if (cell < 0) throw Error(`${table} không có ${label}`);
      const png = await sharp(Buffer.from(a.cell(cell)), { raw: { width: gw, height: gh, channels: 4 } }).png().toBuffer();
      writeFileSync(`${OUT}icon/${id}.png`, png);
      report.found[id] = { icon: label, table, cell, exact: false };
      tiles.push({ input: await sharp(png).resize(60, 60).toBuffer(), left: k * 64, top: y + i * 64 });
    }
    a.close();
  }
  y += 130;
  await sharp({ create: { width: 1180, height: y, channels: 3, background: '#33414f' } }).composite(tiles).jpeg({ quality: 88 }).toFile(OUT + 'anh/w19-duyet-anh.jpg');
  writeFileSync(OUT + 'icon.json', JSON.stringify(report, null, 1));
  const all = Object.values(report.found);
  console.log(all.length, 'ảnh;', all.filter((x) => x.exact).length, 'trùng tên;', report.missing.length, 'thiếu');
}
if (process.argv[1]?.endsWith('item_icons.mjs')) await main();
