import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { hashFiles, assetCatalog } from '../tools/assetCatalog';
// @ts-expect-error công cụ viết bằng JS thuần
import { release as run } from '../tools/release.mjs';
import { versioned, type AssetCatalog } from '../client/src/assetCatalog';

type Step = (kind: string, file: string) => void;
const release = run as (o: { from: string; to: string; keep?: number; step?: Step }) => { id: string; copied: number; same: number; removed: number; kept: string[] };

let dir = '';
beforeEach(() => (dir = mkdtempSync(path.join(tmpdir(), 'vtl-cat-'))));
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.resetModules();
});
const put = (f: string, s: string) => (mkdirSync(path.dirname(`${dir}/${f}`), { recursive: true }), writeFileSync(`${dir}/${f}`, s));
const files = (d: string) => readdirSync(`${dir}/${d}`, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(`${dir}/${d}`, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
const catalogOf = (d: string): AssetCatalog => JSON.parse(/id="asset-catalog">(.*?)<\/script>/s.exec(readFileSync(`${dir}/${d}/index.html`, 'utf8'))![1]);
/** Build thật bằng Vite một trang tí hon có áo, kiếm và một ảnh chung. */
async function make(out: string, robe: string) {
  put('app/index.html', '<!doctype html><html><head></head><body><script type="module" src="/main.js"></script></body></html>');
  put('app/main.js', 'console.log("game")');
  put('app/public/models/ao.glb', robe);
  put('app/public/models/kiem.glb', 'kiếm');
  put('app/public/models/anh/0123456789ab.webp', 'ảnh');
  await build({ configFile: false, root: `${dir}/app`, logLevel: 'error', plugins: [assetCatalog()], build: { outDir: `${dir}/${out}`, emptyOutDir: true } });
}
/** Trang đang phục vụ mở được: mọi file nó hỏi đều có mặt và đúng nội dung. */
function opens(d: string): string {
  const { files: list } = catalogOf(d);
  for (const [f, h] of Object.entries(list)) {
    const at = `${dir}/${d}${versioned(f, h)}`;
    expect(createHash('sha256').update(readFileSync(at)).digest('hex').slice(0, 10), at).toBe(h);
  }
  for (const [, js] of readFileSync(`${dir}/${d}/index.html`, 'utf8').matchAll(/src="(\/[^"]+)"/g)) expect(existsSync(`${dir}/${d}${js}`), js).toBe(true);
  return readFileSync(`${dir}/${d}${versioned('/models/ao.glb', list['/models/ao.glb'])}`, 'utf8');
}

describe('danh mục phiên bản tài nguyên (I6)', () => {
  it('đổi một áo chỉ đổi tên file áo và trang HTML, mã game giữ nguyên', async () => {
    await make('a', 'áo cũ');
    await make('b', 'áo mới');
    const [a, b] = [files('a'), files('b')], fresh = b.filter((f) => !a.includes(f));
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toMatch(/^models\/ao\.[0-9a-f]{10}\.glb$/);
    expect(a).toContain('models/anh/0123456789ab.webp');
    expect(Object.keys(catalogOf('b').files)).toEqual(['/models/ao.glb', '/models/kiem.glb']);
  }, 30_000);

  it('phát hành bị ngắt ở bất kỳ bước nào thì trang vẫn mở được, chạy lại thì xong', async () => {
    await make('a', 'áo cũ');
    await make('b', 'áo mới');
    release({ from: `${dir}/a`, to: `${dir}/goc` });
    const steps: string[] = [];
    cpSync(`${dir}/goc`, `${dir}/dem`, { recursive: true });
    const full = release({ from: `${dir}/b`, to: `${dir}/dem`, step: (k) => steps.push(k) });
    expect(full).toMatchObject({ copied: 1, removed: 0 });
    expect(steps).toEqual(['sổ', 'chép', 'trang', 'sổ']);
    for (let stop = 0; stop < steps.length; stop++) {
      cpSync(`${dir}/goc`, `${dir}/n${stop}`, { recursive: true });
      let n = 0;
      expect(() => release({ from: `${dir}/b`, to: `${dir}/n${stop}`, step: () => { if (n++ === stop) throw new Error('mất điện'); } })).toThrow('mất điện');
      expect(opens(`n${stop}`)).toBe(stop < 3 ? 'áo cũ' : 'áo mới');
      release({ from: `${dir}/b`, to: `${dir}/n${stop}` });
      expect(opens(`n${stop}`)).toBe('áo mới');
      // Trang mở từ trước vẫn tải được áo cũ.
      expect(files(`n${stop}`).filter((f) => f.startsWith('models/ao.'))).toHaveLength(2);
    }
  }, 30_000);

  it('nhiều lần ngắt liên tiếp không đẩy mất bản đang phục vụ; bản quá cũ được dọn, file lạ để yên', () => {
    const page = (v: number) => (put(`v${v}/index.html`, `trang ${v}`), put(`v${v}/a.${v}.js`, `mã ${v}`), `${dir}/v${v}`);
    const to = `${dir}/live`, has = (v: number) => existsSync(`${to}/a.${v}.js`);
    release({ from: page(1), to, keep: 2 });
    put('live/ghi-chu.txt', 'của người dùng');
    for (const v of [2, 3, 4]) expect(() => release({ from: page(v), to, keep: 2, step: (k) => { if (k === 'trang') throw new Error('ngắt'); } })).toThrow();
    expect(readFileSync(`${to}/index.html`, 'utf8')).toBe('trang 1');
    const r = release({ from: page(5), to, keep: 2 });
    expect([1, 2, 3, 4, 5].filter(has)).toEqual([1, 5]);
    expect(r.removed).toBe(3);
    release({ from: page(6), to, keep: 2 });
    expect([1, 5, 6].filter(has)).toEqual([5, 6]);
    expect(readFileSync(`${to}/ghi-chu.txt`, 'utf8')).toBe('của người dùng');
    // Phát hành lại đúng bản đang có thì không chép gì.
    expect(release({ from: page(6), to, keep: 2 })).toMatchObject({ copied: 0, removed: 0 });
  });

  it('từ chối thư mục lồng nhau, thiếu bản build, hoặc cùng tên khác ruột', () => {
    put('x/index.html', 'x');
    put('x/a.js', 'một');
    put('y/a.js', 'hai');
    expect(() => release({ from: `${dir}/x`, to: `${dir}/x/live` })).toThrow('lồng nhau');
    expect(() => release({ from: `${dir}/y`, to: `${dir}/z` })).toThrow('build trước');
    expect(() => release({ from: `${dir}/x`, to: `${dir}/y` })).toThrow('nội dung khác');
    expect(readFileSync(`${dir}/y/a.js`, 'utf8')).toBe('hai');
  });

  it('trong game: hỏi đúng tên có mã, dùng cache sẵn có, tải lại khi bản trong cache hỏng', async () => {
    const asked: [string, string | undefined][] = [];
    vi.stubGlobal('document', { getElementById: () => ({ textContent: JSON.stringify({ files: { '/models/ao.glb': '00112233aa' }, tints: { 'a.webp': 5 } }) }) });
    vi.stubGlobal('fetch', async (u: string, o: RequestInit) => (asked.push([u, o.cache]), new Response('<!doctype html> trang lạc vào cache')));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { loadModel } = await import('../client/src/entities/modelFetch');
    const { assetUrl, imageTint } = await import('../client/src/assetCatalog');
    await expect(loadModel('/models/ao.glb')).rejects.toThrow('GLB');
    expect(asked).toEqual([['/models/ao.00112233aa.glb', 'force-cache'], ['/models/ao.00112233aa.glb', 'reload']]);
    expect([assetUrl('/models/la.glb'), imageTint('a.webp'), imageTint('b.webp')]).toEqual(['/models/la.glb', 5, 0x808080]);
  });

  it('mọi file trong client/public có trong danh mục hoặc đã mang mã trong tên', () => {
    const { files: list, all } = hashFiles('client/public');
    const bare = all.filter((f) => !(f in list));
    expect(bare.length).toBe(readdirSync('client/public/models/anh').length);
    expect(bare.every((f) => f.startsWith('/models/anh/'))).toBe(true);
    expect(new Set(Object.entries(list).map(([f, h]) => versioned(f, h))).size).toBe(Object.keys(list).length);
  });
});
