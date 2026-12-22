import { it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

it('keeps server and shared combat independent of client FX', () => {
  const paths = readdirSync('server', { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.ts')).map(f => join('server',f));
  for (const file of [...paths,'shared/combat.ts']) {
    expect(readFileSync(file,'utf8'), file).not.toMatch(/(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"][^'"]*client\/src\/fx/);
  }
});
