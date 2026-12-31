import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { creditsHtml } from '../tools/creditsPage';

const md = readFileSync('CREDITS.md', 'utf8');
it('trang ghi công giữ đủ mọi file, tác giả và giấy phép trong CREDITS.md', () => {
  const html = creditsHtml(md);
  expect(html).toContain('CC BY 4.0');
  for (const url of new Set(md.match(/https:\/\/[^\s,)|*`]+/g))) expect(html, url).toContain(`href="${url}"`);
  for (const f of readdirSync('client/public/models').filter((f) => f.endsWith('.glb'))) expect(html, f).toContain(f.replace(/\.[0-9a-f]{10}(?=\.)/, ''));
});
it('chữ lạ trong bảng không thành thẻ HTML', () => {
  expect(creditsHtml('| a |\n|---|\n| <img src=x> |')).toContain('<td>&lt;img src=x&gt;</td>');
});
