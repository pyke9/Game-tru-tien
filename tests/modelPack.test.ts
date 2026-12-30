import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { IMAGE_TINTS } from '../client/src/entities/imageTints';

const DIR = 'client/public/models';
const files = readdirSync(DIR).filter((f) => f.endsWith('.glb'));
const json = (f: string) => { const b = readFileSync(`${DIR}/${f}`); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };

describe('model đã nén', () => {
  it('mọi file đã qua tools/models/pack.mjs, ảnh tách riêng đều có mặt', () => {
    const used = new Set<string>();
    for (const f of files) {
      const j = json(f);
      expect(j.asset.generator, f).toMatch(/packed$/);
      for (const im of j.images ?? []) if (im.uri) { used.add(im.uri.slice(4)); expect(existsSync(`${DIR}/${im.uri}`), `${f}: ${im.uri}`).toBe(true); }
    }
    expect(readdirSync(`${DIR}/anh`).sort()).toEqual([...used].sort());
  });
  // Mốc 40 MB đặt khi có 58 sinh vật. Phần K thêm một loài, một boss, lò rèn và hai bộ trang phục (khoảng 2,3 MB).
  it('cả bộ không quá 44 MB', () => {
    const all = [...files.map((f) => `${DIR}/${f}`), ...readdirSync(`${DIR}/anh`).map((f) => `${DIR}/anh/${f}`)];
    expect(all.reduce((n, f) => n + statSync(f).size, 0) / 1048576).toBeLessThan(44);
  });
  it('mỗi ảnh chung có màu thay thế khi tải lỗi (tools/models/tints.mjs)', () => {
    expect(Object.keys(IMAGE_TINTS).sort()).toEqual(readdirSync(`${DIR}/anh`).sort());
  });
});
