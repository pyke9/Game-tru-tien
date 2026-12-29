import { expect, it } from 'vitest';
import { dharmaDays, formScore, gaugeSeconds, simulateForms } from '../server/balancePath';
import { FORMS } from '../shared/path';

it('pháp tướng nào cũng hơn không dùng, không pháp tướng nào thắng áp đảo', () => {
  const rows = simulateForms(8);
  for (const a of FORMS) {
    expect(formScore(rows, a.id, null), a.id).toBeGreaterThan(0.55);
    for (const b of FORMS) if (a !== b) expect(formScore(rows, a.id, b.id), a.id + '/' + b.id).toBeGreaterThan(0.25);
  }
}, 60_000);

it('khí thế đầy sau một hai phút đánh, viên mãn là việc của nhiều tuần', () => {
  const sec = gaugeSeconds();
  expect(sec).toBeGreaterThan(30);
  expect(sec).toBeLessThan(120);
  expect(dharmaDays(true)).toBeGreaterThan(14);
  expect(dharmaDays(false)).toBeLessThan(40);
}, 60_000);
