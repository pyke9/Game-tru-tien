import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { CATALOG_ID, isPinned, versioned, type AssetCatalog } from '../client/src/assetCatalog';
import { IMAGE_TINTS } from '../client/src/entities/imageTints';

/** Mã nội dung của mọi file trong thư mục công khai. Ảnh `anh/<mã>` đã mang mã trong tên nên không cần ghi. */
export function hashFiles(dir: string): { files: Record<string, string>; all: string[] } {
  const all = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => '/' + path.relative(dir, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
  const files: Record<string, string> = {};
  for (const f of all) if (!isPinned(f)) files[f] = createHash('sha256').update(readFileSync(dir + f)).digest('hex').slice(0, 10);
  return { files, all };
}

/**
 * Build: chép `client/public` với tên có mã nội dung, ghi danh mục vào từng trang HTML.
 * Danh mục nằm trong HTML chứ không nằm trong JS: đổi một model thì mã game giữ nguyên tên và không phải tải lại.
 */
export function assetCatalog(): Plugin {
  let dir = '', out = '', build = false, found: ReturnType<typeof hashFiles> = { files: {}, all: [] };
  return {
    name: 'asset-catalog',
    config: (_, { command }) => (command === 'build' ? { build: { copyPublicDir: false } } : undefined),
    configResolved(c) {
      dir = c.publicDir;
      out = path.resolve(c.root, c.build.outDir);
      build = c.command === 'build';
    },
    buildStart() {
      if (build) found = hashFiles(dir);
    },
    transformIndexHtml() {
      const data: AssetCatalog = { files: found.files, tints: IMAGE_TINTS };
      return [{ tag: 'script', attrs: { type: 'application/json', id: CATALOG_ID }, children: JSON.stringify(data).replaceAll('<', '\\u003c'), injectTo: 'head' }];
    },
    writeBundle() {
      for (const f of found.all) {
        const to = out + (f in found.files ? versioned(f, found.files[f]) : f);
        mkdirSync(path.dirname(to), { recursive: true });
        copyFileSync(dir + f, to);
      }
    },
  };
}
