import { signatureFx, skillFxDef } from './factory';

export const LANG_TIEU_FX = [
  skillFxDef('lt_basic'),
  skillFxDef('lt_luu_van'),
  skillFxDef('lt_phi_kiem'),
  skillFxDef('lt_kiem_khi'),
  skillFxDef('lt_lang_khong'),
  // Kiếm rơi thẳng từ trời, dồn dập rồi một nhát lớn chốt lại.
  signatureFx('lt_van_kiem', [
    ['beam', 0, 0xa8d4ff, { on: 'target', kind: 'blade', dir: 'down', order: 'scatter', n: 11, radius: 0.75, height: 14, width: 0.13, step: 0.045, life: 0.7 }],
    ['beam', 0, 0xa8d4ff, { on: 'target', kind: 'blade', dir: 'down', n: 1, height: 16, width: 0.3, delay: 0.5, life: 0.8 }],
    ['groundRing', 0, 0xa8d4ff, { on: 'target', from: 0.2, to: 1.3, width: 0.05, delay: 0.78, life: 0.4 }],
    ['motes', 40, 0xd6ecff, { on: 'target', dir: 'out', radius: 1.3, delay: 0.78, life: 0.45, size: 0.16 }],
    ['glint', 0, 0xd6ecff, { on: 'target', size: 3, y: 0.6, delay: 0.76 }],
  ]),
] as const;
