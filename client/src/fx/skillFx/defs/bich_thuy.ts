import { signatureFx, skillFxDef } from './factory';

export const BICH_THUY_FX = [
  skillFxDef('bt_basic'),
  skillFxDef('bt_thanh_am'),
  skillFxDef('bt_xuan_phong'),
  // Ba gợn nước lan đều và chậm, sen nở ở giữa.
  signatureFx('bt_luu_thuy', [
    ['groundRing', 0, 0x7dffd8, { from: 0.1, to: 1, width: 0.05, ease: 'flow', n: 3, gap: 0.3, life: 1.1 }],
    ['lotus', 0, 0x7dffd8, { radius: 0.3 }],
    ['motes', 44, 0xbdfff0, { dir: 'up', radius: 0.7, delay: 0.15, life: 1, size: 0.18 }],
  ]),
  skillFxDef('bt_tinh_thuy'),
  skillFxDef('bt_thuy_kinh'),
] as const;
