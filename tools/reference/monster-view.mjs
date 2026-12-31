// Ảnh quái dựng bằng lớp của game: node --no-warnings tools/reference/monster-view.mjs <tên ảnh> '<JSON>'
// JSON: { rows: [{ id, v2? }], shots: [{ view, dist?, anim?, at? }], per?: số hàng mỗi ảnh }. Bỏ trống `rows` thì chụp mọi ID đang có.
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

const [name, json = '{}'] = process.argv.slice(2), dir = 'reference/reports/TruTienJade15/monster-v2/', glb = `${dir}glb/`;
const five = [{ view: 'truoc' }, { view: 'nghieng' }, { view: 'bong' }, { view: 'choi', dist: 5 }, { view: 'choi', dist: 15 }];
const job = { rows: [], shots: five, W: 360, H: 270, per: 12, assets: existsSync(`${glb}assets.json`) ? JSON.parse(readFileSync(`${glb}assets.json`, 'utf8')) : {}, ...JSON.parse(json) };
const js = (await build({ entryPoints: ['tools/reference/monster-entry.ts'], bundle: true, write: false, format: 'esm', target: 'es2022' })).outputFiles[0].contents;
let finish, fail;
const done = new Promise((ok, no) => { finish = ok; fail = no; });
const http = createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/result') {
    let data = '';
    for await (const c of req) data += c;
    res.end('ok');
    const m = JSON.parse(data);
    return m.error ? fail(Error(m.error)) : finish(m);
  }
  if (url === '/') return res.end(`<body><script>window.JOB=${JSON.stringify(job)};window.onerror=(m,u,l)=>fetch('/result',{method:'POST',body:JSON.stringify({error:m+' @ '+l})})</script><script type="module" src="/app.js"></script>`);
  if (url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(js); }
  const file = /^\/v2\/[a-z_0-9-]+\.glb$/.test(url) ? glb + url.slice(4) : /^\/models\/[\w./-]+$/.test(url) && !url.includes('..') ? `client/public${url}` : '';
  if (!file || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.end(readFileSync(file));
});
await new Promise((r) => http.listen(0, '127.0.0.1', r));
const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--no-first-run', '--disable-background-networking', `--user-data-dir=${mkdtempSync(tmpdir() + '/vtl-quai-')}`, `http://127.0.0.1:${http.address().port}/`], { windowsHide: true, stdio: 'ignore' });
chrome.on('error', fail);
const timer = setTimeout(() => fail(Error('quá 90 giây')), 90000);
try {
  const { shots, W, H, cols } = await done, page = cols * job.per;
  mkdirSync(`${dir}anh`, { recursive: true });
  for (let k = 0; k * page < shots.length; k++) {
    const part = shots.slice(k * page, (k + 1) * page), tiles = part.flatMap(([tag, url], i) => {
      const left = (i % cols) * W, top = Math.floor(i / cols) * H;
      return [{ input: Buffer.from(url.split(',')[1], 'base64'), left, top }, { input: Buffer.from(`<svg width="${W}" height="24"><text x="6" y="17" font-size="16" font-family="Segoe UI" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">${tag}</text></svg>`), left, top }];
    });
    const out = `${dir}anh/${name}${shots.length > page ? `-${k + 1}` : ''}.jpg`;
    await sharp({ create: { width: W * cols, height: H * Math.ceil(part.length / cols), channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 86 }).toFile(out);
    console.log(out);
  }
} finally { clearTimeout(timer); chrome.kill(); http.close(); http.closeAllConnections(); }
