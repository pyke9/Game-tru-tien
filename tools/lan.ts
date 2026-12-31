import { createServer } from 'node:http';
import { BlockList } from 'node:net';
import { networkInterfaces } from 'node:os';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { build } from 'vite';
import Database from 'better-sqlite3';
import { startServer } from '../server/server';
import { createLogger } from '../server/logger';
import { DEFAULT_PORT } from '../shared/constants';
import { monsterV2 } from './monsterV2';

const host = process.argv[2];
const dataDir = resolve('server-data/lan');
const gm = process.argv.includes('--gm');
// Không cho tài khoản đăng ký đầu tiên nhận quyền quản trị trên LAN trống.
if (gm) {
  const db = new Database(resolve(dataDir, 'game.db'), { readonly: true });
  try {
    if (!db.prepare('SELECT 1 FROM accounts WHERE admin = 1').get())
      throw Error('Cần cấp quyền quản trị cho một tài khoản LAN trước khi bật --gm.');
  } finally {
    db.close();
  }
}
const nic = Object.values(networkInterfaces()).flat().find(n => n?.address === host && n.family === 'IPv4' && !n.internal);
if (!nic?.cidr || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))
  throw Error('Chọn địa chỉ LAN của máy, ví dụ npm run lan -- 192.168.1.10');
const allowed = new BlockList();
allowed.addSubnet(host, Number(nic.cidr.split('/')[1]));
const origin = 'http://' + host + ':' + DEFAULT_PORT;
const dir = resolve('dist/lan');
const models = resolve('reference/reports/TruTienJade15/pair-v2');
const files = new Map<string, string>();
function assets(folder: string, prefix: string, suffix: string) {
  if (!existsSync(folder)) return [];
  const names = readdirSync(folder).filter(f => f.endsWith(suffix) && /^[a-z0-9_-]+\.(glb|png)$/.test(f));
  for (const f of names) files.set('/jade-local/v2/' + prefix + f, resolve(folder, f));
  return names.map(f => f.slice(0, -suffix.length));
}
const parts = assets(models, '', '.glb');
const icons = assets(resolve(models, 'icon'), 'icon/', '.png');
const beasts = monsterV2();
for (const [url, file] of beasts.files) files.set(url, file);
await build({
  configFile: resolve('client/vite.config.ts'),
  define: { __JADE_V2__: JSON.stringify(parts), __JADE_ICONS__: JSON.stringify(icons), __QUAI_V2__: JSON.stringify(beasts.list) },
  build: { outDir: dir, sourcemap: false },
});
for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || (f.name.endsWith('.html') && f.name !== 'index.html')) continue;
  const full = resolve(f.parentPath, f.name);
  files.set(full.slice(dir.length).replaceAll('\\', '/'), full);
}
const mime: Record<string,string> = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif',
  '.glb':'model/gltf-binary', '.json':'application/json', '.wasm':'application/wasm',
};
const server = createServer((req,res) => {
  const path = req.url?.split('?')[0] ?? '';
  const file = files.get(path === '/' ? '/index.html' : path);
  if (!file || !['HEAD','GET'].includes(req.method ?? '') || 'http://' + req.headers.host !== origin) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
  res.setHeader('Cache-Control','no-cache');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => { res.statusCode=404; res.end(); }).pipe(res);
});
server.prependListener('connection', socket => {
  if (!socket.remoteAddress || !allowed.check(socket.remoteAddress)) socket.destroy();
});
server.on('upgrade', (req,socket) => {
  if (req.headers.origin !== origin || 'http://' + req.headers.host !== origin || req.url !== '/') socket.destroy();
});
const log = createLogger({file: resolve('logs/lan.log')});
const game = await startServer({port: DEFAULT_PORT, dev:gm, dataDir, log, newBeasts: Object.keys(beasts.list), lan:{server,host}});
log.info('LAN ' + origin + ' (' + nic.cidr + ') — ' + parts.length + ' GLB, ' + icons.length + ' PNG, ' + beasts.files.size + ' quái');
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  await game.close();
  log.close();
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
