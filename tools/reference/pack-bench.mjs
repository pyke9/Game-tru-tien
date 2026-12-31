// I5: so file rời có cache với gói theo vùng, cùng Chrome và cùng mạng giả lập.
// Dùng: node tools/reference/pack-bench.mjs [Mbps=20] [trễ ms=40]. Không ghi gì vào client/, không làm gói cho game.
// Ba lượt trên cùng một cache: lần đầu, vào lại, vào lại sau khi thay áo nam. Mỗi lượt đi quảng trường → Khe Lôi Xà → Thạch Cốc.
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const [mbps, delay] = [Number(process.argv[2] ?? 20), Number(process.argv[3] ?? 40)];
const DIR = 'client/public/models/';
// Danh sách ghi từ game thật ngày 31/12/2026, nhân vật nam Lăng Tiêu mặc áo Vân Lộ. File của mình đứng trước.
const SELF = ['dong_tac_nguoi', 'nam_lang_tieu', 'kiem', 'trang_phuc_nam', 'kiem_bo'];
const PETS = ['van_ma', 'ngoc_loc', 'tu_lan', 'tuyet_tho', 'linh_ho', 'thanh_dieu'];
const REGIONS = {
  quang_truong: ['de_ren', 'van_hac', 'han_thiet', 'ba_to', 'ngoc_thao', 'ly_tuan_son', 'thanh_y', 'da_tru', 'thanh_lang', 'moc_linh', ...PETS],
  khe_loi_xa: ['loi_xa', 'nham_lang', 'ngan_ti_chu', 'thach_khoi', 'xa_vuong', 'nham_giac_vuong', 'van_lang', 'thanh_lang', 'moc_linh', 'hac_lang', 'hong_tru', 'vo_cuc_vuong', 'hac_phong_vuong', 'suong_lang', 'da_tru', ...PETS],
  thach_coc: ['thach_khoi', 'ngan_ti_chu', 'nham_lang', 'thanh_lang', 'loi_xa', 'da_tru', 'nham_giac_vuong', 'xa_vuong', 'moc_linh', 'van_lang', 'hac_lang', 'ca_canh', ...PETS],
};
const CHANGED = 'trang_phuc_nam.glb';

const disk = new Map(), read = (f) => disk.get(f) ?? disk.set(f, readFileSync(DIR + f)).get(f);
const imagesOf = (glb) => { const b = read(glb), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); return [...new Set((j.images ?? []).flatMap((i) => i.uri ?? []))]; };
const withImages = (ids) => [...new Set(ids.flatMap((id) => [`${id}.glb`, ...imagesOf(`${id}.glb`)]))];
const self = withImages(SELF), need = Object.fromEntries(Object.entries(REGIONS).map(([r, ids]) => [r, [...new Set([...self, ...withImages(ids)])]]));

/** Nội dung file ở phiên bản `v`: bản 2 đổi một byte cuối của áo, dung lượng giữ nguyên. */
const content = (f, v) => { const b = read(f); if (v < 2 || f !== CHANGED) return b; const c = Buffer.from(b); c[c.length - 1] ^= 1; return c; };
const served = new Map(), publish = (name, body) => { const url = `/f/${createHash('sha1').update(body).digest('hex').slice(0, 10)}/${name}`; served.set(url, body); return url; };
const pack = (name, files, v) => publish(name, Buffer.concat(files.map((f) => content(f, v))));
/** Mỗi vùng cần tải các URL nào, và bao nhiêu byte đầu của gói đủ để thấy nhân vật mình. */
const LAYOUTS = {
  roi: (r, v) => ({ kind: 'roi', glb: need[r].filter((f) => f.endsWith('.glb')).map((f) => ({ url: publish(f, content(f, v)), self: self.includes(f), img: imagesOf(f).map((i) => publish(i.slice(4), content(i, v))) })) }),
  goi_vung: (r, v) => ({ kind: 'goi', packs: [pack(r, need[r], v)], self: self.reduce((n, f) => n + read(f).length, 0) }),
  goi_chung_va_vung: (r, v) => {
    const common = need.quang_truong.filter((f) => need.khe_loi_xa.includes(f) && need.thach_coc.includes(f));
    return { kind: 'goi', packs: [pack('chung', common, v), pack(r, need[r].filter((f) => !common.includes(f)), v)], self: self.reduce((n, f) => n + read(f).length, 0) };
  },
};

const page = async (plan) => {
  const t0 = performance.now(), get = async (u, on) => { const r = await fetch(u, { cache: 'force-cache' }); if (!r.ok) throw Error(u); let n = 0; const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) return; n += value.length; on?.(n); } };
  let mine = 0;
  if (plan.kind === 'goi') await Promise.all(plan.packs.map((u, i) => get(u, (n) => { if (!i && !mine && n >= plan.self) mine = performance.now() - t0; })));
  else {
    // Như game: 6 việc cùng lúc, của mình xong mới tới người khác, ảnh hỏi sau khi có GLB và ảnh chung chỉ hỏi một lần.
    const once = new Map(), img = (u) => once.get(u) ?? once.set(u, get(u)).get(u);
    const run = async (list) => { const q = [...list]; await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = q.shift());) { await get(f.url); await Promise.all(f.img.map(img)); } })); };
    await run(plan.glb.filter((f) => f.self)); mine = performance.now() - t0; await run(plan.glb.filter((f) => !f.self));
  }
  return { mine: Math.round(mine), all: Math.round(performance.now() - t0) };
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function bench(layout) {
  const wire = { bytes: 0, asks: 0 }, http = createServer((q, a) => {
    if (q.url === '/') return a.setHeader('Content-Type', 'text/html').end('<!doctype html>');
    const body = served.get(q.url); if (!body) return a.writeHead(404).end();
    wire.bytes += body.length; wire.asks++; a.writeHead(200, { 'Content-Length': body.length, 'Cache-Control': 'public, max-age=31536000, immutable' }).end(body);
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  const profile = mkdtempSync(join(tmpdir(), 'vtl-pack-')), site = `http://127.0.0.1:${http.address().port}/`;
  const chrome = spawn(process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=0', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const out = [];
  try {
    let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* chưa mở xong */ } }
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => ws.on('open', r));
    const wait = new Map(); let id = 0; ws.on('message', (m) => { const d = JSON.parse(m); wait.get(d.id)?.(d); wait.delete(d.id); });
    const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    await send('Network.enable'); await send('Network.emulateNetworkConditions', { offline: false, latency: delay, downloadThroughput: mbps * 125000, uploadThroughput: 1e6 });
    for (const [visit, v] of [['lần đầu', 1], ['vào lại', 1], ['sau khi thay áo', 2]]) {
      await send('Page.navigate', { url: site }); await sleep(500);
      for (const r of Object.keys(REGIONS)) {
        wire.bytes = wire.asks = 0;
        const res = await send('Runtime.evaluate', { expression: `(${page})(${JSON.stringify(LAYOUTS[layout](r, v))})`, awaitPromise: true, returnByValue: true });
        if (res.result.exceptionDetails) throw Error(JSON.stringify(res.result.exceptionDetails.exception));
        out.push({ layout, visit, r, MB: +(wire.bytes / 1e6).toFixed(2), asks: wire.asks, ...res.result.result.value });
      }
    }
    await send('Browser.close');
  } finally {
    chrome.kill(); http.close(); http.closeAllConnections(); await sleep(500);
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome còn giữ file tạm */ }
  }
  return out;
}

const rows = (await Promise.all(Object.keys(LAYOUTS).map(bench))).flat();
console.log(`${mbps} Mbps, trễ ${delay} ms. MB = 1.000.000 byte nội dung máy chủ gửi; thời gian là giây.`);
console.table(rows.map(({ mine, all, ...x }) => ({ ...x, 'thấy mình': +(mine / 1000).toFixed(2), 'đủ vùng': +(all / 1000).toFixed(2) })));
const sum = {}; for (const x of rows) { const k = `${x.layout} · ${x.visit}`, t = (sum[k] ??= { MB: 0, asks: 0, giây: 0 }); t.MB = +(t.MB + x.MB).toFixed(2); t.asks += x.asks; t.giây = +(t.giây + x.all / 1000).toFixed(2); }
console.table(sum);
