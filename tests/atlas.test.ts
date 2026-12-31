import { describe, expect, it } from 'vitest';
// @ts-expect-error công cụ nghiên cứu viết bằng JS
import { header, place, region } from '../tools/reference/atlas.mjs';

/** DDS nhỏ: DXT1 (mỗi khối một màu) hoặc BGR32. */
function dds(w: number, h: number, format: 'DXT1' | 'BGR32') {
  const b = Buffer.alloc(128);
  b.write('DDS ');
  b.writeUInt32LE(124, 4);
  b.writeUInt32LE(h, 12);
  b.writeUInt32LE(w, 16);
  if (format === 'DXT1') b.write('DXT1', 84);
  else [[80, 0x41], [88, 32], [92, 0xff0000], [96, 0xff00], [100, 0xff]].forEach(([o, v]) => b.writeUInt32LE(v, o));
  if (format === 'BGR32') {
    const px = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([3, y, x, 200], (y * w + x) * 4);
    return Buffer.concat([b, px]);
  }
  const blocks = Buffer.alloc((w / 4) * (h / 4) * 8);
  // Sắc đỏ tăng theo cột khối, xanh dương theo hàng khối.
  for (let y = 0; y < h / 4; y++) for (let x = 0; x < w / 4; x++) blocks.writeUInt16LE((x << 11) | y, (y * (w / 4) + x) * 8);
  return Buffer.concat([b, blocks]);
}
const reader = (b: Buffer) => (o: number, n: number) => b.subarray(o, o + n);

describe('Đọc bảng ảnh lớn ngoại tuyến', () => {
  it('ô tính theo hàng từ trên xuống, chỉ số ngoài bảng báo lỗi', () => {
    const grid = [36, 36, 82, 227];
    expect([0, 226, 227, 444, 18565].map((i) => place(i, grid, 18566))).toEqual([[0, 0], [8136, 0], [0, 36], [7812, 36], [178 * 36, 81 * 36]]);
    for (const i of [-1, 18566, 1.5, NaN]) expect(() => place(i, grid, 18566)).toThrow(RangeError);
    expect(() => place(4, [16, 16, 2, 2], 9)).toThrow(RangeError);
  });
  it('lấy đúng vùng ở cả ảnh nén và không nén', () => {
    const z = dds(32, 16, 'DXT1'), hz = header(z, z.length);
    const a = region(reader(z), hz, 8, 4, 8, 8);
    expect(a.length).toBe(8 * 8 * 4);
    const red = (k: number) => Math.round((k * 255) / 31);
    expect([...a.subarray(0, 4)]).toEqual([red(2), 0, red(1), 255]);
    expect([...a.subarray((4 * 8 + 4) * 4, (4 * 8 + 4) * 4 + 3)]).toEqual([red(3), 0, red(2)]);
    const r = dds(10, 6, 'BGR32'), b = region(reader(r), header(r, r.length), 3, 2, 5, 3);
    expect([...b.subarray(0, 4)]).toEqual([3, 2, 3, 200]);
    expect([...b.subarray((2 * 5 + 4) * 4, (2 * 5 + 4) * 4 + 4)]).toEqual([7, 4, 3, 200]);
    expect(() => region(reader(z), hz, 2, 0, 4, 4)).toThrow('4 × 4');
    expect(() => region(reader(z), hz, 28, 0, 8, 4)).toThrow(RangeError);
  });
  it('từ chối file cụt, quá lớn và định dạng lạ trước khi cấp phát', () => {
    const b = dds(32, 16, 'DXT1');
    expect(() => header(b, b.length - 1)).toThrow('Thiếu dữ liệu');
    expect(() => header(b.subarray(0, 60), 60)).toThrow('Đầu DDS');
    const big = Buffer.from(b);
    big.writeUInt32LE(20000, 16);
    expect(() => header(big, 1e9)).toThrow('giới hạn');
    const odd = Buffer.from(b);
    odd.write('DX10', 84);
    expect(() => header(odd, odd.length)).toThrow('chưa hỗ trợ');
  });
});
