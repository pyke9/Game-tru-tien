import {
  FLY_CEILING,
  FLY_MIN_CLEARANCE,
  FLY_SPEED,
  FLY_TAKEOFF_LIFT,
  FLY_VERTICAL_SPEED,
  GRAVITY,
  JUMP_SPEED,
  MAX_WALK_SLOPE,
  SIM_DT,
  STEP_DOWN,
  SWIM_DEPTH,
  SWIM_SPEED_FACTOR,
  WATER_LEVEL,
  WORLD_SIZE,
} from './constants';
import { clamp } from './rng';
import { floorAt, resolveCollisions } from './structures';
import type { Heightfield } from './terrain';

/**
 * Mô phỏng di chuyển dùng chung. Server chạy hàm này để quyết định vị trí thật;
 * client chạy cùng hàm để dự đoán, rồi đối chiếu với kết quả server.
 * Hàm phải tất định: không dùng Math.random, Date hay trạng thái ngoài.
 */

export interface MoveState {
  x: number;
  y: number;
  z: number;
  vy: number;
  /** Hướng nhân vật quay mặt, radian, 0 = nhìn về +Z. */
  yaw: number;
  flying: boolean;
  grounded: boolean;
}

export interface MoveInput {
  seq: number;
  /** Sang phải (+1) / trái (-1), theo hướng camera. */
  mx: number;
  /** Tiến (+1) / lùi (-1), theo hướng camera. */
  mz: number;
  /** Góc quay camera quanh trục Y, radian. */
  camYaw: number;
  jump: boolean;
  up: boolean;
  down: boolean;
  /** Trạng thái ngự kiếm người chơi muốn (không phải phím bấm từng lần). */
  fly: boolean;
}

export interface MoveParams {
  /** Tốc chạy đã nhân hệ số buff/làm chậm. */
  runSpeed: number;
  mountSpeed?: number;
  canFly: boolean;
  /** Bị choáng, trói chân hoặc đã chết: không tự di chuyển được (vẫn rơi theo trọng lực). */
  rooted?: boolean;
}

export function spawnState(hf: Heightfield, x: number, z: number): MoveState {
  return { x, y: groundHeight(hf, x, z), z, vy: 0, yaw: 0, flying: false, grounded: true };
}

/** Mặt đứng được: địa hình, hoặc đáy "ảo" dưới mặt nước để lội/bơi. */
export function groundHeight(hf: Heightfield, x: number, z: number): number {
  return Math.max(hf.heightAt(x, z), WATER_LEVEL - SWIM_DEPTH);
}

/** Mặt đứng dưới chân khi đang ở độ cao `feetY`: địa hình / đáy nước, hoặc nền công trình bước lên được. */
export function surfaceHeight(hf: Heightfield, x: number, z: number, feetY: number): number {
  return Math.max(groundHeight(hf, x, z), floorAt(hf, x, z, feetY));
}

export function isInWater(hf: Heightfield, s: MoveState): boolean {
  return !s.flying && hf.heightAt(s.x, s.z) < WATER_LEVEL - SWIM_DEPTH + 0.05 && s.y <= WATER_LEVEL - SWIM_DEPTH + 0.1;
}

/** Kiểm tra và chuẩn hóa input nhận từ mạng. Trả null nếu sai định dạng. */
export function sanitizeInput(raw: unknown): MoveInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (!num(r.seq) || !Number.isInteger(r.seq) || (r.seq as number) < 0) return null;
  if (!num(r.mx) || !num(r.mz) || !num(r.camYaw)) return null;
  return {
    seq: r.seq as number,
    mx: clamp(r.mx as number, -1, 1),
    mz: clamp(r.mz as number, -1, 1),
    camYaw: (r.camYaw as number) % (Math.PI * 2),
    jump: r.jump === true,
    up: r.up === true,
    down: r.down === true,
    fly: r.fly === true,
  };
}

const LIMIT = WORLD_SIZE / 2 - 5;

export function stepMovement(s: MoveState, inp: MoveInput, p: MoveParams, hf: Heightfield, dt = SIM_DT): MoveState {
  const n: MoveState = { ...s };
  if (p.rooted) inp = { ...inp, mx: 0, mz: 0, jump: false, up: false, down: false, fly: s.flying };

  // Hướng di chuyển trong mặt phẳng XZ theo góc camera.
  let mx = inp.mx;
  let mz = inp.mz;
  const len = Math.hypot(mx, mz);
  if (len > 1) {
    mx /= len;
    mz /= len;
  }
  const sin = Math.sin(inp.camYaw);
  const cos = Math.cos(inp.camYaw);
  const dirX = -sin * mz + cos * mx;
  const dirZ = -cos * mz - sin * mx;

  // Lên / xuống kiếm.
  const wantFly = inp.fly && p.canFly;
  if (wantFly && !n.flying) {
    n.flying = true;
    n.grounded = false;
    n.vy = 0;
    n.y += FLY_TAKEOFF_LIFT;
  } else if (!wantFly && n.flying) {
    n.flying = false;
    n.vy = 0;
  }

  const speed = n.flying ? FLY_SPEED : p.runSpeed * (isInWater(hf, n) ? SWIM_SPEED_FACTOR : n.grounded ? (p.mountSpeed ?? 1) : 1);
  let nx = clamp(n.x + dirX * speed * dt, -LIMIT, LIMIT);
  let nz = clamp(n.z + dirZ * speed * dt, -LIMIT, LIMIT);

  // Đi bộ không leo được vách quá dốc: thử trượt theo từng trục trước khi chặn hẳn.
  if (!n.flying && n.grounded) {
    const tooSteep = (tx: number, tz: number) => {
      const dist = Math.hypot(tx - n.x, tz - n.z);
      if (dist < 1e-6) return false;
      // Bước lên nền / bậc công trình: không xét độ dốc địa hình bên dưới.
      if (floorAt(hf, tx, tz, n.y) >= groundHeight(hf, tx, tz)) return false;
      return (groundHeight(hf, tx, tz) - groundHeight(hf, n.x, n.z)) / dist > MAX_WALK_SLOPE;
    };
    if (tooSteep(nx, nz)) {
      if (!tooSteep(nx, n.z)) nz = n.z;
      else if (!tooSteep(n.x, nz)) nx = n.x;
      else {
        nx = n.x;
        nz = n.z;
      }
    }
  }

  // Tường, cột, lan can của công trình: đẩy ra, trượt dọc theo mặt.
  const pushed = resolveCollisions(hf, nx, nz, n.y);
  nx = clamp(pushed.x, -LIMIT, LIMIT);
  nz = clamp(pushed.z, -LIMIT, LIMIT);

  if (len > 0.01) n.yaw = Math.atan2(dirX, dirZ);
  n.x = nx;
  n.z = nz;
  const g = surfaceHeight(hf, n.x, n.z, n.y);

  if (n.flying) {
    const v = (inp.up ? 1 : 0) - (inp.down ? 1 : 0);
    n.y += v * FLY_VERTICAL_SPEED * dt;
    const minY = g + FLY_MIN_CLEARANCE;
    if (n.y <= minY) {
      n.y = minY;
      // Hạ xuống chạm đất thì tự thu kiếm.
      if (inp.down) {
        n.flying = false;
        n.grounded = true;
        n.y = g;
      }
    }
    n.y = Math.min(n.y, FLY_CEILING);
  } else {
    if (n.grounded && inp.jump) {
      n.vy = JUMP_SPEED;
      n.grounded = false;
    }
    const wasGrounded = n.grounded;
    n.vy -= GRAVITY * dt;
    n.y += n.vy * dt;
    if (n.y <= g) {
      n.y = g;
      n.vy = 0;
      n.grounded = true;
    } else if (wasGrounded && n.vy <= 0 && n.y - g < STEP_DOWN) {
      n.y = g;
      n.vy = 0;
      n.grounded = true;
    } else {
      n.grounded = false;
    }
  }
  return n;
}
