import { signatureFx, skillFxDef } from './factory';

export const U_MINH_FX = [
  skillFxDef('um_basic'),
  skillFxDef('um_u_hon'),
  skillFxDef('um_thuc_cot'),
  // Mọi thứ bị hút ngược vào người, sáng lên ở cuối.
  signatureFx('um_hap_huyet', [
    ['groundRing', 0, 0x9be36a, { from: 1, to: 0.08, width: 0.09, ease: 'pull', n: 3, gap: 0.22, life: 0.8 }],
    ['motes', 54, 0x9be36a, { dir: 'in', radius: 1, delay: 0.1, life: 0.9, size: 0.3 }],
    ['motes', 18, 0x0c140c, { dir: 'in', radius: 0.8, life: 1, size: 0.8, dark: true }],
    ['glint', 0, 0xc8ff9a, { size: 2.6, delay: 1.05, life: 0.35 }],
  ]),
  skillFxDef('um_quy_anh'),
  skillFxDef('um_chieu_hon'),
] as const;
