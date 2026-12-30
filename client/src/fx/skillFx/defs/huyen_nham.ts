import { signatureFx, skillFxDef } from './factory';

export const HUYEN_NHAM_FX = [
  skillFxDef('hn_basic'),
  skillFxDef('hn_hang_ma'),
  // Chuông trùm xuống, ấn vuông dội ra hai nhịp nặng và chậm.
  signatureFx('hn_hong_chung', [
    ['bell', 0, 0xffd070, { life: 1.1 }],
    ['groundRing', 0, 0xffd070, { sides: 4, from: 0.15, to: 0.75, width: 0.1, life: 0.5 }],
    ['groundRing', 0, 0xffe2a0, { sides: 4, from: 0.3, to: 1, width: 0.12, delay: 0.42, life: 0.6 }],
    ['motes', 26, 0x8a7458, { dir: 'out', radius: 0.9, delay: 0.42, life: 0.7, size: 0.7, dark: true }],
    ['glint', 0, 0xffe2a0, { size: 3, y: 1.6 }],
  ]),
  skillFxDef('hn_kim_cang'),
  skillFxDef('hn_thiet_bo'),
  skillFxDef('hn_dinh_than'),
] as const;
