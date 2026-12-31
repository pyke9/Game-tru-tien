// Đọc từng ô của bảng ảnh lớn (tới 16384) ngay trên đĩa, không giải nén cả bảng. Chỉ dùng ngoại tuyến;
// trình đọc trong trang xem (dds.mjs) vẫn giữ giới hạn 2048.
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { rgba } from './dds.mjs';

export const DATA = 'reference/reports/TruTienJade15/wardrobe-v2/';
const LIMIT = 16384;

/** Kích thước và định dạng từ 128 byte đầu; `size` là số byte của file. */
export function header(b, size) {
  if (b.length < 128 || b.toString('ascii', 0, 4) !== 'DDS ' || b.readUInt32LE(4) !== 124) throw Error('Đầu DDS thiếu hoặc sai');
  const w = b.readUInt32LE(16), h = b.readUInt32LE(12), four = b.readUInt32LE(84);
  if (!w || !h || w > LIMIT || h > LIMIT || b.readUInt32LE(112)) throw Error(`Ngoài giới hạn ảnh 2D: ${w} × ${h}`);
  let format = b.toString('latin1', 84, 88);
  if (!four) {
    const bits = b.readUInt32LE(88);
    if (!(b.readUInt32LE(80) & 64) || (bits !== 24 && bits !== 32) || [92, 96, 100].some((o, i) => b.readUInt32LE(o) !== [0xff0000, 0xff00, 0xff][i])) throw Error('Thứ tự màu chưa hỗ trợ');
    format = 'BGR' + bits;
  } else if (!['DXT1', 'DXT3', 'DXT5'].includes(format)) throw Error('Định dạng DDS chưa hỗ trợ: ' + format);
  const need = four ? Math.ceil(w / 4) * Math.ceil(h / 4) * (format === 'DXT1' ? 8 : 16) : w * h * (format === 'BGR32' ? 4 : 3);
  if (size < 128 + need) throw Error(`Thiếu dữ liệu ảnh: có ${size}, cần ${128 + need}`);
  return { width: w, height: h, format };
}

/** Góc trên trái của ô, tính theo hàng từ trên xuống. */
export function place(index, [w, h, rows, cols], count) {
  if (!Number.isInteger(index) || index < 0 || index >= Math.min(count, rows * cols)) throw RangeError(`Ô ${index} ngoài bảng ${count} nhãn`);
  return [(index % cols) * w, Math.floor(index / cols) * h];
}

/** RGBA của vùng chữ nhật; `at(offset, length)` đọc byte tính từ đầu file DDS. */
export function region(at, head, x, y, w, h) {
  if (x < 0 || y < 0 || x + w > head.width || y + h > head.height) throw RangeError('Vùng ngoài ảnh');
  const raw = head.format.startsWith('BGR'), unit = raw ? 1 : 4;
  if ([x, y, w, h].some((v) => v % unit)) throw Error('Vùng không khớp khối 4 × 4');
  const bytes = raw ? (head.format === 'BGR32' ? 4 : 3) : head.format === 'DXT1' ? 8 : 16;
  const row = Math.ceil(head.width / unit) * bytes, parts = [];
  for (let j = 0; j < h / unit; j++) parts.push(at(128 + (y / unit + j) * row + (x / unit) * bytes, (w / unit) * bytes));
  return rgba({ data: Uint8Array.from(Buffer.concat(parts)), width: w, height: h }, head.format);
}

/** Bảng tên + ảnh trong kho V2. Nhớ gọi `close`. */
export function openAtlas(name, dir = DATA) {
  if (!existsSync(dir + 'source.bin')) throw Error('Chưa có kho V2: ' + dir);
  const info = JSON.parse(readFileSync(dir + 'atlases.json', 'utf8'))[name];
  const entry = JSON.parse(readFileSync(dir + 'index.json', 'utf8'))[`surfaces\\iconset\\${name}.dds`];
  if (!info || !entry) throw Error('Không có bảng ' + name);
  const file = openSync(dir + 'source.bin', 'r');
  const at = (offset, length) => {
    if (offset < 0 || offset + length > entry.size) throw RangeError('Đọc quá cuối ảnh');
    const b = Buffer.alloc(length);
    if (readSync(file, b, 0, length, entry.offset + offset) !== length) throw Error('Kho bị cắt ngắn');
    return b;
  };
  try {
    const head = header(at(0, 128), entry.size), [w, h] = info.grid;
    return {
      ...head, grid: info.grid, labels: info.labels,
      cell: (i) => region(at, head, ...place(i, info.grid, info.labels.length), w, h),
      close: () => closeSync(file),
    };
  } catch (e) {
    closeSync(file);
    throw e;
  }
}

// node tools/reference/atlas.mjs iconlist_ivtr 0 226 227 444-449 cuoi → ảnh kèm nhãn trong wardrobe-v2/anh
if (process.argv[1]?.replaceAll('\\', '/').endsWith('/atlas.mjs')) {
  const { default: sharp } = await import('sharp');
  const { mkdirSync } = await import('node:fs');
  const [name, ...list] = process.argv.slice(2);
  const a = openAtlas(name);
  const ids = list.flatMap((s) => {
    const [from, to = from] = s === 'cuoi' ? [a.labels.length - 1] : s.split('-').map(Number);
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
  const Z = 4, [w, h] = a.grid, W = 190, H = h * Z + 44, cols = Math.min(6, ids.length);
  const esc = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  const tiles = await Promise.all(ids.map(async (id, k) => {
    const px = a.cell(id), left = (k % cols) * W + 8, top = Math.floor(k / cols) * H + 4;
    let clear = 0;
    for (let i = 3; i < px.length; i += 4) clear += px[i] < 128 ? 1 : 0;
    const label = Buffer.from(`<svg width="${W}" height="36"><g font-family="Microsoft YaHei, sans-serif" fill="#fff"><text y="14" font-size="13">${id} · ${esc(a.labels[id].replace('.dds', ''))}</text><text y="31" font-size="11" fill="#9cf">${place(id, a.grid, a.labels.length)} · trong ${Math.round((clear / (w * h)) * 100)}%</text></g></svg>`);
    return [{ input: await sharp(px, { raw: { width: w, height: h, channels: 4 } }).resize(w * Z, h * Z, { kernel: 'nearest' }).png().toBuffer(), left, top }, { input: label, left, top: top + h * Z + 2 }];
  }));
  mkdirSync(DATA + 'anh', { recursive: true });
  const out = `${DATA}anh/${name}.png`;
  await sharp({ create: { width: W * cols, height: H * Math.ceil(ids.length / cols), channels: 3, background: '#803060' } }).composite(tiles.flat()).png().toFile(out);
  console.log(out, a.width, a.height, a.format);
  a.close();
}
