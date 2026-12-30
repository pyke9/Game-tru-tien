// node tools/reference/clip-sheet.mjs <file.glb> <ô JSON> <ảnh ra.png> <số cột>. Cần biến CHROME trỏ tới Chrome.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [file, cells, out, cols] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), 'clip-'));
const js = (await build({ entryPoints: [fileURLToPath(new URL('clip-view.mjs', import.meta.url))], bundle: true, write: false, format: 'esm' })).outputFiles[0].text;
const page = join(dir, 'a.html'), rows = Math.ceil(JSON.parse(cells).length / cols);
writeFileSync(page, `<meta charset=utf8><body><script>var GLB="${readFileSync(file).toString('base64')}",COLS=${cols},CELLS=${JSON.stringify(cells).replaceAll('<', '\\u003c')}</script><script type=module>${js.replaceAll('</script', '<\\/script')}</script>`);
spawnSync(process.env.CHROME, ['--headless=new', '--no-first-run', `--user-data-dir=${join(dir, 'p')}`, '--enable-unsafe-swiftshader', '--hide-scrollbars', `--window-size=1800,${Math.round(1800 / cols * .75) * rows}`, '--virtual-time-budget=9000', `--screenshot=${resolve(out)}`, pathToFileURL(page).href], { timeout: 60000 });
rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
