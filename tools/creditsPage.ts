import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s: string) => esc(s)
  .replace(/https?:\/\/[^\s,)]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/`([^`]+)`/g, '<code>$1</code>');

/** CREDITS.md thành một trang HTML đứng riêng. Chỉ hiểu tiêu đề, bảng và đoạn văn, đủ cho file ấy. */
export function creditsHtml(md: string): string {
  const out: string[] = [];
  let table = false;
  for (const line of md.replace(/\r/g, '').split('\n')) {
    const row = /^\|(.*)\|\s*$/.exec(line);
    if (!row && table) { out.push('</table>'); table = false; }
    if (row) {
      if (/^[\s|:-]+$/.test(row[1])) continue;
      const tag = table ? 'td' : 'th';
      if (!table) out.push('<table>');
      table = true;
      out.push('<tr>' + row[1].split('|').map((c) => `<${tag}>${inline(c.trim())}</${tag}>`).join('') + '</tr>');
    } else if (/^#+ /.test(line)) {
      const n = Math.min(3, line.indexOf(' '));
      out.push(`<h${n}>${inline(line.replace(/^#+ /, ''))}</h${n}>`);
    } else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (table) out.push('</table>');
  return `<!DOCTYPE html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Nguồn mô hình · Vân Tiêu Lục</title>
<style>body{margin:0 auto;max-width:1100px;padding:24px;background:#12161d;color:#e6e2d6;font:16px/1.55 "Segoe UI",sans-serif;overflow-wrap:anywhere}a{color:#9fd0ff}h1,h2,h3{color:#f0d58c}table{border-collapse:collapse;width:100%}td,th{border:1px solid #3a4250;padding:6px 8px;text-align:left;vertical-align:top}</style>
${out.join('\n')}</html>\n`;
}

/** Giấy phép CC BY đòi ghi tên tác giả đi kèm bản phát hành: mọi bản build đều có /credits.html. */
export function creditsPage(): Plugin {
  const page = () => creditsHtml(readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8'));
  return {
    name: 'credits-page',
    configureServer(server) {
      server.middlewares.use('/credits.html', (_req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(page()); });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'credits.html', source: page() });
    },
  };
}
