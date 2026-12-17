/**
 * Bộ sinh dữ liệu (fast-check arbitraries) dùng chung giữa các file test.
 *
 * Quy ước:
 * - Bộ sinh dùng chéo nhóm (ví dụ `appearanceArb`, `weatherStateArb`) khai báo
 *   và `export` tại file này để mọi file test import cùng một định nghĩa.
 * - Bộ sinh chỉ một nhóm dùng thì khai báo ở đầu file test của nhóm đó,
 *   không đưa vào đây.
 * - Không tự viết bộ sinh ngẫu nhiên; luôn ghép từ các combinator của fast-check.
 * - Mỗi property test chạy tối thiểu 100 lần lặp (`{ numRuns: 100 }`) và có tag
 *   `// Feature: <tên spec>, Property N: ...`.
 *
 * Bộ sinh sẽ thêm ở các task sau:
 * - `appearanceArb`  (visual-character-npc-overhaul, task 2.2)
 * - `weatherStateArb` (visual-character-npc-overhaul, task 5.16)
 */
import fc from 'fast-check';

/** Số lần lặp tối thiểu cho mỗi property test. */
export const PBT_RUNS = 100;

/** Cấu hình mặc định truyền vào `fc.assert(prop, PBT_PARAMS)`. */
export const PBT_PARAMS = { numRuns: PBT_RUNS } as const;

/** Kiểu bộ sinh, xuất lại để file test khai báo kiểu mà không cần import thêm. */
export type Arb<T> = fc.Arbitrary<T>;
