// Chụp bộ V2 thành một tấm ảnh: node --no-warnings tools/reference/v2-bench.mjs <tên ảnh> '{"mode":"tiers","sect":"lang_tieu","sex":"male","body":"nam"}'
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
const [name, json] = process.argv.slice(2), dir = 'reference/reports/TruTienJade15/pair-v2/';
const job = { ...JSON.parse(json), have: readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) };
const js = (await build({ entryPoints: ['tools/reference/v2-entry.mjs'], bundle: true, write: false, format: 'esm' })).outputFiles[0].contents;
let finish, fail;
const done = new Promise((ok, no) => { finish = ok; fail = no; });
const http = createServer(async (req, res) => {
  if (req.url === '/result') {
    let data = '';
    for await (const c of req) data += c;
    res.end('ok');
    const m = JSON.parse(data);
    return m.error ? fail(Error(m.error)) : finish(m);
  }
  if (req.url === '/') return res.end(`<body><script>window.JOB=${JSON.stringify(job)};window.onerror=(m,u,l)=>fetch('/result',{method:'POST',body:JSON.stringify({error:m+' @ '+l})})</script><script type="module" src="/app.js"></script>`);
  if (req.url === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end(js); }
  if (!/^\/[a-z_0-9-]+\.glb$/.test(req.url) || !existsSync(dir + req.url.slice(1))) { res.writeHead(404); return res.end(); }
  res.end(readFileSync(dir + req.url.slice(1)));
});
await new Promise((r) => http.listen(0, '127.0.0.1', r));
const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--no-first-run', '--disable-background-networking', `--user-data-dir=${mkdtempSync(tmpdir() + '/vtl-v2-')}`, `http://127.0.0.1:${http.address().port}/`], { windowsHide: true, stdio: 'ignore' });
chrome.on('error', fail);
const timer = setTimeout(() => fail(Error('quá 60 giây')), 60000);
try {
  const { shots, W, H } = await done, cols = job.cols ?? Math.min(9, shots.length);
  const tiles = shots.flatMap(([tag, url], i) => {
    const left = (i % cols) * W, top = Math.floor(i / cols) * H;
    return [{ input: Buffer.from(url.split(',')[1], 'base64'), left, top }, { input: Buffer.from(`<svg width="${W}" height="22"><text x="5" y="16" font-size="15" fill="#fff" stroke="#000" stroke-width=".4">${tag}</text></svg>`), left, top }];
  });
  mkdirSync(dir + 'anh', { recursive: true });
  await sharp({ create: { width: W * cols, height: H * Math.ceil(shots.length / cols), channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 88 }).toFile(`${dir}anh/${name}.jpg`);
} finally { clearTimeout(timer); chrome.kill(); http.close(); http.closeAllConnections(); }
