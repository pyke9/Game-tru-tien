// Ghi màu trung bình của từng ảnh dùng chung vào client/src/entities/imageTints.ts. Ảnh tải lỗi thì model dùng ô màu này thay cho màu trắng.
// Dùng: node tools/models/tints.mjs. Chạy lại sau pack.mjs khi thư mục `anh` đổi.
import { readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const DIR = 'client/public/models/anh';
const rows = await Promise.all(readdirSync(DIR).sort().map(async (f) => {
  // Bỏ phần trong suốt của ảnh tóc, lông: màu ẩn ở đó không ai thấy.
  const { data } = await sharp(`${DIR}/${f}`).resize(64, 64, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0]; let w = 0;
  for (let i = 0; i < data.length; i += 4) { const a = data[i + 3]; w += a; for (let k = 0; k < 3; k++) sum[k] += data[i + k] * a; }
  return `  '${f}': 0x${sum.map((v) => Math.round(v / Math.max(1, w)).toString(16).padStart(2, '0')).join('')},`;
}));
writeFileSync('client/src/entities/imageTints.ts', `/** Màu trung bình của ảnh dùng chung. File sinh ra bằng tools/models/tints.mjs, không sửa tay. */\nexport const IMAGE_TINTS: Readonly<Record<string, number>> = {\n${rows.join('\n')}\n};\n`);
console.log(rows.length, 'ảnh');
