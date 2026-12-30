import type { MonsterSpecial } from './monsters';

/** Vùng quét của đuôi: từ sau lưng, vòng qua một bên sườn rồi tới trước mặt. Bên sườn còn lại an toàn. */
const TAIL = { shape: 'cone', angle: 3.7, radius: 7.4 } as const;
const SIDE = 1.42;

/**
 * Xà Vương (N8): hai đòn, hai cách né. Mổ thẳng thì bước ngang; quét đuôi thì bước ngang không đủ, phải sang đúng bên đuôi rụt về.
 * Thoát xác xong nó quét ngược bên, chỗ an toàn đổi sang sườn kia. Mọi số cân bằng của trận nằm ở đây.
 */
export const SERPENT_KING = {
  id: 'xa_vuong',
  breakAt: 0.5,
  label: 'Thoát xác',
  rest: 2.4,
  shift: { name: 'Thoát Xác', shape: 'circle', radius: 6, windup: 2.2, cooldown: 0, coef: 0.9, pose: 'Shift' } as MonsterSpecial,
  moves: [
    [
      { name: 'Quét Đuôi', ...TAIL, windup: 1.5, cooldown: 9, coef: 1.3, pose: 'Sweep', turn: SIDE },
      { name: 'Vương Mổ', shape: 'line', width: 2.2, radius: 6.1, windup: 1.2, cooldown: 5, coef: 1.35, pose: 'Slam' },
    ],
    [
      { name: 'Quét Nghịch', ...TAIL, windup: 1.35, cooldown: 7, coef: 1.35, pose: 'SweepR', turn: -SIDE },
      { name: 'Vương Mổ', shape: 'line', width: 2.2, radius: 6.1, windup: 1, cooldown: 4, coef: 1.35, pose: 'Slam' },
    ],
  ] as readonly (readonly MonsterSpecial[])[],
} as const;
