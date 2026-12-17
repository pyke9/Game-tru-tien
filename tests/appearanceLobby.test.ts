/** Appearance ở Lobby và lưu trữ (task 2.8; Yêu cầu 1.5–1.9, 1.13, 1.14, 16.5, 16.6). */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decodeAppearance, defaultAppearance, encodeAppearance, type Appearance } from '../shared/appearance';
import { migrateRecord } from '../server/characterStore';
import type { Logger } from '../server/logger';
import { startTestServer, testAp, type TestEnv } from './helpers';

let env: TestEnv | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const custom: Appearance = { gender: 'female', face: 3, hair: 5, hairColor: 7, skin: 2, eye: 9, height: 104, build: 95 };

/** Logger ghi lại các cảnh báo để kiểm tra. */
function recordingLogger(): { log: Logger; warns: { msg: string; data?: unknown }[] } {
  const warns: { msg: string; data?: unknown }[] = [];
  const log: Logger = {
    debug: () => {},
    info: () => {},
    warn: (msg, data) => void warns.push({ msg, data }),
    error: () => {},
    child: () => log,
    close: () => {},
  };
  return { log, warns };
}

describe('Lobby kiểm tra Appearance khi tạo nhân vật', () => {
  it('từ chối Appearance thiếu, sai định dạng hoặc ngoài Appearance_Catalog; lưu và gửi lại Appearance hợp lệ', async () => {
    env = await startTestServer();
    const { c } = await env.login('ngoai_hinh', 'register');
    const tryCreate = async (ap: unknown) => {
      c.send({ t: 'char_create', name: 'Tiên Tử', sectId: 'bich_thuy', ap });
      return c.waitFor('lobby_error');
    };

    const missing = await tryCreate(undefined);
    expect(missing.code).toBe('bad_appearance');
    expect(missing.message).toContain('định dạng');
    expect((await tryCreate('!!!')).code).toBe('bad_appearance');

    const badHair = await tryCreate(encodeAppearance({ ...custom, hair: 12 }));
    expect(badHair.code).toBe('bad_appearance');
    expect(badHair.message).toBe('Kiểu tóc không hợp lệ.');
    expect((await tryCreate(encodeAppearance({ ...custom, skin: 15 }))).message).toBe('Màu da không hợp lệ.');

    // Tên sai được kiểm trước Appearance
    c.send({ t: 'char_create', name: 'x', sectId: 'bich_thuy', ap: 'sai' });
    expect((await c.waitFor('lobby_error')).code).toBe('bad_name');

    c.send({ t: 'char_create', name: 'Tiên Tử', sectId: 'bich_thuy', ap: encodeAppearance(custom) });
    const [ch] = (await c.waitFor('chars')).chars;
    expect(decodeAppearance(ch.ap)).toEqual(custom);

    // Danh sách đọc từ cơ sở dữ liệu ở phiên đăng nhập mới, roster và pjoin mang `ap`
    const { c: again, ok } = await env.login('ngoai_hinh');
    expect(decodeAppearance(ok.chars[0].ap)).toEqual(custom);
    again.send({ t: 'play', id: ok.chars[0].id });
    const w = await again.waitFor('welcome');
    expect(decodeAppearance(w.character.ap)).toEqual(custom);

    const { c: other, w: wo } = await env.join('Người Xem', 'u_minh');
    expect(decodeAppearance(wo.roster.find((p) => p.name === 'Tiên Tử')!.ap)).toEqual(custom);
    expect(decodeAppearance(wo.character.ap)).toEqual(defaultAppearance('u_minh'));
    expect((await again.waitFor('pjoin')).player.ap).toBe(testAp('u_minh'));
    other.close();
  });
});

describe('migrateRecord gán Default_Appearance', () => {
  it('nhân vật cũ thiếu Appearance: dùng mặc định của phái, không cảnh báo', () => {
    const { log, warns } = recordingLogger();
    const r = migrateRecord({ id: 5, name: 'Cũ', sectId: 'u_minh' }, log);
    expect(r.ap).toEqual(defaultAppearance('u_minh'));
    expect(warns).toEqual([]);
  });

  it('Appearance không hợp lệ: dùng mặc định của phái và cảnh báo kèm id nhân vật', () => {
    const { log, warns } = recordingLogger();
    const r = migrateRecord({ id: 42, name: 'Hỏng', sectId: 'bich_thuy', ap: { ...custom, eye: 99 } }, log);
    expect(r.ap).toEqual(defaultAppearance('bich_thuy'));
    expect(warns.length).toBe(1);
    expect(warns[0].msg).toContain('42');
  });

  it('Appearance hợp lệ được giữ nguyên', () => {
    const { log, warns } = recordingLogger();
    expect(migrateRecord({ id: 1, name: 'Tốt', sectId: 'lang_tieu', ap: custom }, log).ap).toEqual(custom);
    expect(warns).toEqual([]);
  });
});

describe('mô phỏng server không phụ thuộc Appearance (1.13)', () => {
  it('world.ts, combat.ts và shared/movement.ts không import shared/appearance', () => {
    const root = path.resolve(__dirname, '..');
    for (const f of ['server/world.ts', 'server/combat.ts', 'shared/movement.ts']) {
      const src = fs.readFileSync(path.join(root, f), 'utf8');
      expect(src, f).not.toMatch(/from\s+['"][^'"]*appearance['"]/);
    }
  });
});
