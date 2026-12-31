// Bản phác họa yêu thú của Tố Lam: vẽ nét mực từ chính model trong game. Dùng: CHROME=<đường dẫn Chrome> node tools/models/beast-sketch.mjs [id]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';
import * as L from './lib.mjs';

const POSES = {
  da_tru: { clip: 'Forage', at: 0.82, yaw: 0.95, pitch: 0.12, near: 1.2, gain: 7, tint: '#6b4a34' },
  nham_lang: { clip: 'Idle', at: 0.3, yaw: 0.9, pitch: 0.1, near: 1.2, gain: 4.5, tint: '#6d6350' },
  loi_xa: { clip: 'Slam', at: 0.42, yaw: 0.8, pitch: 0.2, near: 1.15, gain: 1.3, tint: '#2c6f72' },
};
const OUT = 'client/public/sketches';
mkdirSync(OUT, { recursive: true });
const js = (await build({ entryPoints: [fileURLToPath(new URL('sketch-view.mjs', import.meta.url))], bundle: true, write: false, format: 'esm' })).outputFiles[0].text;
for (const [id, pose] of Object.entries(POSES)) {
  if (process.argv[2] && process.argv[2] !== id) continue;
  const dir = mkdtempSync(join(tmpdir(), 'phac-hoa-')), page = join(dir, 'a.html'), png = join(dir, 'a.png');
  // Ảnh dùng chung nằm ngoài file GLB: nhúng lại để trang mở được từ ổ đĩa.
  await L.io.write(join(dir, 'a.glb'), await L.io.read(`client/public/models/${id}.glb`));
  writeFileSync(page, `<meta charset=utf8><body><script>var GLB="${readFileSync(join(dir, 'a.glb')).toString('base64')}",POSE=${JSON.stringify(pose)}</script><script type=module>${js.replaceAll('</script', '<\\/script')}</script>`);
  for (let i = 0; i < 4; i++) {
    spawnSync(process.env.CHROME, ['--headless=new', '--no-first-run', `--user-data-dir=${join(dir, 'p')}`, '--enable-unsafe-swiftshader', '--hide-scrollbars', '--window-size=1280,840', '--virtual-time-budget=9000', `--screenshot=${png}`, pathToFileURL(page).href], { timeout: 40000 });
    if (statSync(png).size > 60000) break;
  }
  const file = `${OUT}/${id}.webp`;
  await sharp(png).resize(640, 420).webp({ quality: 82 }).toFile(file);
  console.log(file, Math.round(statSync(file).size / 1024) + ' KB');
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
