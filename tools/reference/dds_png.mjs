// Đổi nhiều DDS sang PNG trong một lần chạy: node tools/reference/dds_png.mjs a.dds b.dds … (ghi a.png cạnh file gốc).
import { readFileSync, renameSync } from 'node:fs';
import sharp from 'sharp';
import { parse, rgba } from './dds.mjs';
for (const file of process.argv.slice(2)) {
  const { format, levels: [level] } = parse(readFileSync(file));
  const png = file.replace(/\.dds$/, '.png');
  const data = rgba(level, format);
  let solid = true;
  for (let i = 3; i < data.length && solid; i += 4) solid = data[i] > 250;
  const image = sharp(data, { raw: { width: level.width, height: level.height, channels: 4 } });
  // Ảnh không có chỗ trong suốt thì bỏ kênh alpha, để vật liệu đặc và viền vũ khí bọc được.
  await (solid ? image.removeAlpha() : image).png().toFile(png + '.tmp');
  renameSync(png + '.tmp', png);
}
