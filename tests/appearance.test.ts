import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_BYTES,
  appearanceError,
  decodeAppearance,
  defaultAppearance,
  encodeAppearance,
  randomAppearance,
  sanitizeAppearance,
  villagerAppearance,
  type Appearance,
} from '../shared/appearance';
import {
  EYE_COLORS,
  FACES,
  GENDERS,
  HAIRS,
  HAIR_COLORS,
  SECT_DEFAULTS,
  SKIN_COLORS,
  signatureHair,
} from '../shared/data/appearance';
import { SECTS } from '../shared/data/sects';
import { mulberry32 } from '../shared/rng';
import { NPC_LOOKS, SECT_LOOKS } from '../client/src/entities/characterLooks';
import { resolveLook } from '../client/src/entities/lookResolver';
import { changeSect, cycle, initCreator, randomize, setParam } from '../client/src/ui/creatorState';

const sample: Appearance = { gender: 'female', face: 7, hair: 9, hairColor: 15, skin: 9, eye: 11, height: 108, build: 115 };
const minAp: Appearance = { gender: 'male', face: 0, hair: 0, hairColor: 0, skin: 0, eye: 0, height: 92, build: 85 };

/** Đếm byte của chuỗi base64url không đệm. */
const byteLen = (s: string) => Math.floor((s.length * 6) / 8);

describe('Appearance_Catalog', () => {
  it('declares the catalog sizes from the numbers table', () => {
    expect(GENDERS).toEqual(['male', 'female']);
    for (const g of GENDERS) {
      expect(FACES[g]).toHaveLength(8);
      expect(HAIRS[g]).toHaveLength(10);
      expect(new Set(HAIRS[g].map((h) => h.id)).size).toBe(10);
    }
    expect(HAIR_COLORS).toHaveLength(16);
    expect(SKIN_COLORS).toHaveLength(10);
    expect(EYE_COLORS).toHaveLength(12);
  });

  it('has a default for every sect: Bích Thủy female, others male, colors in the palettes', () => {
    for (const s of SECTS) {
      const d = SECT_DEFAULTS[s.id];
      expect(d, s.id).toBeDefined();
      expect(d.gender).toBe(s.id === 'bich_thuy' ? 'female' : 'male');
      expect(HAIR_COLORS).toContain(d.hairColor);
      expect(SKIN_COLORS).toContain(d.skin);
      expect(EYE_COLORS).toContain(d.eye);
      expect(HAIRS[d.gender][d.hair].sectSignature).toBe(s.id);
      for (const g of GENDERS) expect(signatureHair(g, s.id)).toBeGreaterThanOrEqual(0);
      const ap = defaultAppearance(s.id);
      expect(appearanceError(ap)).toBeNull();
      expect(ap.height).toBe(100);
    }
  });
});

describe('Appearance_Codec', () => {
  it('round-trips boundary and sample appearances in 5 bytes', () => {
    for (const a of [sample, minAp, ...SECTS.map((s) => defaultAppearance(s.id))]) {
      const s = encodeAppearance(a);
      expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(byteLen(s)).toBe(APPEARANCE_BYTES);
      expect(decodeAppearance(s)).toEqual(a);
    }
  });

  it('round-trips random appearances', () => {
    const rng = mulberry32(42);
    for (let i = 0; i < 200; i++) {
      const a = randomAppearance(rng);
      expect(appearanceError(a)).toBeNull();
      expect(decodeAppearance(encodeAppearance(a))).toEqual(a);
    }
  });

  it('rejects malformed strings without throwing', () => {
    const good = encodeAppearance(sample);
    for (const bad of [undefined, null, 12, {}, '', 'abc', good + 'A', good.slice(0, 6), '!!!!!!!', 'AAAAAAA']) {
      expect(decodeAppearance(bad)).toBeNull();
    }
  });

  it('decodes out-of-range packed values so appearanceError can name the field', () => {
    const decoded = decodeAppearance(encodeAppearance({ ...minAp, hair: 12 }));
    expect(decoded).not.toBeNull();
    expect(appearanceError(decoded)).toBe('hair');
  });
});

describe('appearanceError / sanitizeAppearance / villagerAppearance', () => {
  it('names the first invalid field', () => {
    expect(appearanceError(null)).toBe('format');
    expect(appearanceError({ ...sample, gender: 'x' })).toBe('gender');
    expect(appearanceError({ ...sample, skin: 10 })).toBe('skin');
    expect(appearanceError({ ...sample, height: 100.5 })).toBe('height');
    expect(appearanceError({ ...sample, build: 84 })).toBe('build');
    expect(appearanceError(sample)).toBeNull();
  });

  it('keeps valid data and replaces missing or invalid with the sect default', () => {
    expect(sanitizeAppearance(sample, 'u_minh')).toEqual({ ap: sample, replaced: null });
    expect(sanitizeAppearance(encodeAppearance(sample), 'u_minh')).toEqual({ ap: sample, replaced: null });
    expect(sanitizeAppearance(undefined, 'u_minh')).toEqual({ ap: defaultAppearance('u_minh'), replaced: 'missing' });
    expect(sanitizeAppearance({ ...sample, eye: 99 }, 'bich_thuy')).toEqual({
      ap: defaultAppearance('bich_thuy'),
      replaced: 'invalid',
    });
  });

  it('gives deterministic, valid villager appearances', () => {
    for (const id of ['villager_1', 'villager_2', 'ba_ban_ca']) {
      const a = villagerAppearance(id);
      expect(appearanceError(a)).toBeNull();
      expect(villagerAppearance(id)).toEqual(a);
    }
  });
});

describe('resolveLook', () => {
  it('matches SECT_LOOKS for each sect default appearance', () => {
    for (const s of SECTS) {
      const look = resolveLook(s, defaultAppearance(s.id));
      expect({ ...look }).toMatchObject({ ...SECT_LOOKS[s.id] });
      expect(look.height).toBe(1);
      expect(look.gender).toBe(SECT_DEFAULTS[s.id].gender);
    }
  });

  it('takes body, hair and colors from the appearance and keeps the sect outfit', () => {
    const look = resolveLook({ id: 'huyen_nham' }, sample);
    expect(look).toMatchObject({
      gender: 'female',
      face: 7,
      hair: HAIRS.female[9].shape,
      hairColor: HAIR_COLORS[15],
      skin: SKIN_COLORS[9],
      eye: EYE_COLORS[11],
      height: 1.08,
      build: 1.15,
      lips: FACES.female[7].lips,
      weapon: SECT_LOOKS.huyen_nham.weapon,
      motif: SECT_LOOKS.huyen_nham.motif,
      extras: SECT_LOOKS.huyen_nham.extras,
    });
  });

  it('uses the NPC outfit when a style is given and drops the beard for women', () => {
    const look = resolveLook({ id: 'lang_tieu' }, sample, 'elder');
    expect(look.weapon).toBe(NPC_LOOKS.elder.weapon);
    expect(look.extras).not.toContain('beard');
    expect(NPC_LOOKS.elder.extras).toContain('beard');
  });

  it('is deterministic and does not share mutable arrays with the tables', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const a = randomAppearance(rng);
      const s = SECTS[i % SECTS.length];
      const l1 = resolveLook(s, a);
      expect(resolveLook(s, a)).toEqual(l1);
      expect(l1.extras).not.toBe(SECT_LOOKS[s.id].extras);
    }
  });
});

describe('creatorState', () => {
  it('starts from the sect default with hair not touched', () => {
    expect(initCreator('bich_thuy')).toEqual({ sectId: 'bich_thuy', ap: defaultAppearance('bich_thuy'), hairTouched: false });
  });

  it('setParam changes one field, clamps into the catalog, and marks hair as touched', () => {
    const s = initCreator('lang_tieu');
    const a = setParam(s, 'eye', 4);
    expect(a.ap).toEqual({ ...s.ap, eye: 4 });
    expect(a.hairTouched).toBe(false);
    expect(s.ap.eye).not.toBe(4); // không sửa trạng thái cũ
    expect(setParam(s, 'height', 200).ap.height).toBe(108);
    expect(setParam(s, 'build', 10).ap.build).toBe(85);
    expect(setParam(s, 'hairColor', -3).ap.hairColor).toBe(0);
    const h = setParam(s, 'hair', 7);
    expect(h.ap.hair).toBe(7);
    expect(h.hairTouched).toBe(true);
    expect(appearanceError(setParam(s, 'skin', 99).ap)).toBeNull();
  });

  it('switching gender keeps the sect signature hair until hair is chosen', () => {
    const s = initCreator('huyen_nham');
    const f = setParam(s, 'gender', 'female');
    expect(f.ap.gender).toBe('female');
    expect(f.ap.hair).toBe(signatureHair('female', 'huyen_nham'));
    const touched = setParam(setParam(s, 'hair', 8), 'gender', 'female');
    expect(touched.ap.hair).toBe(8);
  });

  it('changeSect keeps every parameter and swaps hair only when untouched', () => {
    const s = setParam(setParam(initCreator('lang_tieu'), 'skin', 9), 'height', 95);
    const moved = changeSect(s, 'u_minh');
    expect(moved.sectId).toBe('u_minh');
    expect(moved.ap).toEqual({ ...s.ap, hair: signatureHair(s.ap.gender, 'u_minh') });
    const chosen = setParam(s, 'hair', 9);
    expect(changeSect(chosen, 'u_minh').ap).toEqual(chosen.ap);
    expect(changeSect(chosen, 'u_minh').hairTouched).toBe(true);
  });

  it('randomize yields a valid catalog appearance and keeps the sect', () => {
    const rng = mulberry32(3);
    let s = initCreator('thien_co');
    for (let i = 0; i < 100; i++) {
      s = randomize(s, rng);
      expect(appearanceError(s.ap)).toBeNull();
      expect(s.sectId).toBe('thien_co');
    }
    expect(randomize(s, mulberry32(9)).ap).toEqual(randomAppearance(mulberry32(9)));
  });

  it('cycle wraps both ways', () => {
    expect(cycle(0, -1, 8)).toBe(7);
    expect(cycle(7, 1, 8)).toBe(0);
    expect(cycle(3, 1, 10)).toBe(4);
  });
});
