import { signatureFx, skillFxDef } from './factory';

export const THIEN_CO_FX = [
  skillFxDef('tc_basic'),
  skillFxDef('tc_hoa_phu'),
  // Bát giác khép lại, tám cột mọc lần lượt theo vòng.
  signatureFx('tc_khon_tran', [
    ['groundRing', 0, 0xc4a4ff, { on: 'target', sides: 8, from: 1.25, to: 1, width: 0.07, spin: 0.8, ease: 'snap', life: 1.4 }],
    ['beam', 0, 0xb08aff, { on: 'target', kind: 'light', dir: 'up', order: 'ring', n: 8, radius: 0.92, height: 3.2, width: 0.09, step: 0.07, life: 0.9 }],
    ['groundRing', 0, 0xb08aff, { on: 'target', sides: 8, from: 0.55, to: 0.5, width: 0.06, spin: -1.2, delay: 0.2, life: 1.1 }],
    ['motes', 24, 0xd8c8ff, { on: 'target', dir: 'up', radius: 0.8, delay: 0.3, life: 0.9, size: 0.14 }],
  ]),
  skillFxDef('tc_me_tran'),
  skillFxDef('tc_don_phu'),
  skillFxDef('tc_pha_tran'),
] as const;
