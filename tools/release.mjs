// Đưa bản build vào thư mục đang phục vụ mà không làm hỏng bản cũ, kể cả khi bị ngắt giữa chừng.
// Dùng: node tools/release.mjs [từ=dist/client] [tới=dist/live] [số bản giữ=3]
// Thứ tự: ghi sổ → chép file mới (tên có mã nội dung, không đè lên file cũ) → đổi trang HTML, index.html sau cùng → dọn file của bản quá cũ.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BOOK = '.releases.json';
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
const list = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
/** Ghi cạnh rồi đổi tên: người xem không bao giờ gặp file mới chép được một nửa. */
const swap = (to, write) => { mkdirSync(path.dirname(to), { recursive: true }); write(`${to}.tmp`); renameSync(`${to}.tmp`, to); };

/** `step(việc, file)` chạy trước mỗi thao tác; kiểm thử ném lỗi ở đây để giả bị ngắt. */
export function release({ from, to, keep = 3, step = () => {} }) {
  const [src, dst] = [path.resolve(from), path.resolve(to)], inside = (a, b) => (a + path.sep).startsWith(b + path.sep);
  if (inside(src, dst) || inside(dst, src)) throw new Error('hai thư mục không được lồng nhau');
  if (!existsSync(`${src}/index.html`)) throw new Error(`không thấy ${from}/index.html, hãy build trước`);
  if (!(keep >= 1)) throw new Error('phải giữ ít nhất một bản');
  const all = list(src), isPage = (f) => f.endsWith('.html'), files = all.filter((f) => !isPage(f));
  const pages = Object.fromEntries(all.filter(isPage).map((f) => [f, hash(`${src}/${f}`)]));
  const id = createHash('sha256').update(JSON.stringify([files, pages])).digest('hex').slice(0, 10);

  const book = existsSync(`${dst}/${BOOK}`) ? JSON.parse(readFileSync(`${dst}/${BOOK}`, 'utf8')) : [];
  const past = book.filter((r) => r.id !== id);
  // Bản đang phục vụ đứng ngay sau bản mới: người đang chơi còn dùng nó, dù giữa hai bản có nhiều lần phát hành bị ngắt.
  const live = past.filter((r) => Object.entries(r.pages).some(([f, h]) => existsSync(`${dst}/${f}`) && hash(`${dst}/${f}`) === h));
  const next = [{ id, at: new Date().toISOString(), pages, files }, ...live, ...past.filter((r) => !live.includes(r))];
  const save = (rows) => swap(`${dst}/${BOOK}`, (t) => writeFileSync(t, JSON.stringify(rows)));

  step('sổ', BOOK); save(next);
  let copied = 0;
  for (const f of files) {
    const at = `${dst}/${f}`;
    if (existsSync(at)) { if (hash(at) !== hash(`${src}/${f}`)) throw new Error(`${f} đã có với nội dung khác; tên file phải đổi theo nội dung`); continue; }
    step('chép', f); swap(at, (t) => copyFileSync(`${src}/${f}`, t)); copied++;
  }
  for (const f of Object.keys(pages).sort((a, b) => (a === 'index.html') - (b === 'index.html'))) { step('trang', f); swap(`${dst}/${f}`, (t) => copyFileSync(`${src}/${f}`, t)); }

  const kept = next.slice(0, keep), used = new Set(kept.flatMap((r) => r.files));
  // Chỉ xóa file có tên trong sổ; file lạ trong thư mục thì để yên.
  const old = [...new Set(next.filter((r) => !kept.includes(r)).flatMap((r) => r.files))].filter((f) => !used.has(f) && existsSync(`${dst}/${f}`));
  for (const f of old) { step('xóa', f); rmSync(`${dst}/${f}`); }
  step('sổ', BOOK); save(kept);
  return { id, copied, same: files.length - copied, removed: old.length, kept: kept.map((r) => r.id) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [from = 'dist/client', to = 'dist/live', keep = '3'] = process.argv.slice(2), r = release({ from, to, keep: Number(keep) });
  console.log(`Bản ${r.id}: chép ${r.copied} file mới, ${r.same} file giữ nguyên, dọn ${r.removed} file cũ. Đang giữ ${r.kept.length} bản.`);
}
