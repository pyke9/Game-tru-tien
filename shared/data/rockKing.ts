import type { MonsterSpecial } from './monsters';

/**
 * Nham Giác Vương: trận hai pha. Mọi số cân bằng của trận nằm ở đây.
 * Pha một mọi vùng nguy hiểm ở phía đầu nó. Giáp vỡ thì nó đổi thế đứng và quay lưng quét đuôi: chỗ an toàn chuyển sang phía đầu.
 */
export const ROCK_KING = {
  id: 'nham_giac_vuong',
  /** Còn chừng này sinh lực thì vỡ giáp, vào pha hai. */
  breakAt: 0.55,
  /** Chữ hiện trên khung trận khi giáp đã vỡ. */
  label: 'Vỡ giáp',
  /** Giây nghỉ giữa hai chiêu, để người chơi có nhịp phản công. */
  rest: 2.6,
  /** Vỡ giáp: đá văng quanh thân. */
  shift: { name: 'Nứt Giáp', shape: 'circle', radius: 6.5, windup: 2.2, cooldown: 0, coef: 0.9, pose: 'Shift' } as MonsterSpecial,
  /** Xếp theo thứ tự ưu tiên trong từng pha. */
  moves: [
    [
      { name: 'Húc Vách', shape: 'line', width: 3.2, radius: 11, windup: 1.2, cooldown: 11, coef: 1.25 },
      { name: 'Giậm Sườn', shape: 'cone', angle: 2.1, radius: 7.5, windup: 1.3, cooldown: 8, coef: 1.3, pose: 'Slam' },
    ],
    [
      { name: 'Quật Chùy', shape: 'cone', angle: 3.5, radius: 8, windup: 1.35, cooldown: 7, coef: 1.35, pose: 'Sweep', turn: Math.PI },
      { name: 'Giậm Sườn', shape: 'cone', angle: 2.1, radius: 8, windup: 1.2, cooldown: 7, coef: 1.3, pose: 'Slam' },
      { name: 'Húc Vách', shape: 'line', width: 3.2, radius: 13, windup: 1, cooldown: 11, coef: 1.25 },
    ],
  ] as readonly (readonly MonsterSpecial[])[],
} as const;
