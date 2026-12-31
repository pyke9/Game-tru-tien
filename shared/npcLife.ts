import { BANTERS, BANTER_PAIR, LINE_GAP, lineMs } from './data/npcBanter';
import { ALERT_BY, ALERT_SHOUTS } from './data/npcAlert';
import { BOSS_SCHEDULE } from './data/worldBosses';
import { getNpc, npcYaw, type NpcDef } from './data/npcs';

/**
 * Sinh hoạt của NPC. Server quyết định từng chặng đi và gửi cho mọi client; client tự tính vị trí theo giờ server,
 * nên vào lúc nào hay kết nối lại cũng thấy cùng một chỗ. Mọi nơi cần tọa độ NPC phải hỏi chỗ đứng thật, không dùng `def.x`, `def.z`.
 */

/** Tốc độ đi bộ của NPC (m/s). */
export const NPC_WALK = 1.3;
/** Chạy tránh mưa, chạy về chốt khi có báo động. */
export const NPC_HURRY = 3.2;

/** Một chặng: đi thẳng từ (x0, z0) lúc `at` tới (x1, z1); hai đầu trùng nhau là đứng yên. */
/** `v`: tốc độ riêng của chặng (m/s), bỏ trống là đi bộ. */
export interface NpcLeg { x0: number; z0: number; x1: number; z1: number; at: number; v?: number }
export interface NpcSpot { x: number; z: number; moving: boolean; yaw: number }

/** Tin gửi client. NPC không có trong `legs` thì đứng ở chỗ ghi trong `NPCS`. */
export interface NpcLifeView {
  legs: Record<string, NpcLeg>;
  /** Hai NPC đang trò chuyện: đoạn nào, bắt đầu lúc nào. Người vào sau nghe tiếp từ câu đang nói. */
  talk?: { id: number; at: number } | null;
  /** Boss thế giới vừa xuất hiện, Lý Tuần Sơn đang báo động từ lúc `at`. */
  alert?: { boss: string; at: number } | null;
}
export const NO_LIFE: NpcLifeView = { legs: {} };

export interface Post { x: number; z: number; /** Nhìn về đâu khi đứng; bỏ trống là quay vào giữa quảng trường. */ face?: readonly [number, number]; /** Giây đứng lại. */ stay: number }
/** Vòng tuần tra: chỗ đầu là chỗ quen thuộc ghi trong `NPCS`. */
export const PATROLS: Readonly<Record<string, readonly [Post, Post]>> = {
  // Từ chốt phía tây tới chỗ Tố Lam vẽ bản đồ.
  ly_tuan_son: [{ x: -21, z: 7, stay: 45 }, { x: -14.9, z: -8.1, face: [-12, -9], stay: 30 }],
};

/** Chỗ trú mưa: dưới mái bên của cổng tam quan phía tây. Bản đồ giấy không chịu được nước. */
export const SHELTERS: Readonly<Record<string, { x: number; z: number }>> = { to_lam: { x: -32.5, z: -4.55 } };

export const legTime = (l: NpcLeg): number => (Math.hypot(l.x1 - l.x0, l.z1 - l.z0) / (l.v ?? NPC_WALK)) * 1000;
const postOf = (def: Pick<NpcDef, 'id'>, x: number, z: number) => PATROLS[def.id]?.find((p) => Math.hypot(p.x - x, p.z - z) < 0.3);

/** Chỗ đứng của NPC lúc `now` (ms, giờ server). */
export function npcSpot(view: NpcLifeView, def: NpcDef, now: number): NpcSpot {
  const l = view.legs[def.id];
  if (!l) return { x: def.x, z: def.z, moving: false, yaw: npcYaw(def) };
  const len = legTime(l), k = len > 0 ? Math.min(1, Math.max(0, (now - l.at) / len)) : 1;
  const x = l.x0 + (l.x1 - l.x0) * k, z = l.z0 + (l.z1 - l.z0) * k;
  if (k < 1) return { x, z, moving: true, yaw: Math.atan2(l.x1 - l.x0, l.z1 - l.z0) };
  const face = postOf(def, x, z)?.face;
  return { x, z, moving: false, yaw: face ? Math.atan2(face[0] - x, face[1] - z) : npcYaw({ ...def, x, z }) };
}

export const isNpc = (id: unknown): id is string => typeof id === 'string' && !!getNpc(id);

export interface BanterNow { who: string; other: string; text: string; /** Thứ tự câu trong đoạn. */ line: number; /** Đang nói; false là khoảng lặng sau câu. */ speaking: boolean }
/** Câu đang nói giữa hai NPC lúc `now`; hết đoạn thì null, không phát lại. */
export function banterAt(view: NpcLifeView, now: number): BanterNow | null {
  const lines = view.talk && BANTERS[view.talk.id];
  if (!view.talk || !lines) return null;
  let t = now - view.talk.at;
  if (t < 0) return null;
  for (let i = 0; i < lines.length; i++) {
    const { who, text } = lines[i], ms = lineMs(text);
    if (t < ms + LINE_GAP) return { who, other: BANTER_PAIR.find((x) => x !== who)!, text, line: i, speaking: t < ms };
    t -= ms + LINE_GAP;
  }
  return null;
}

/** Lời báo động đang hô lúc `now`; giữa hai lần hô thì null. */
export function alertAt(view: NpcLifeView, now: number): { who: string; text: string } | null {
  const boss = view.alert && BOSS_SCHEDULE.find((b) => b.id === view.alert!.boss);
  if (!view.alert || !boss) return null;
  const t = now - view.alert.at, s = ALERT_SHOUTS.find((x) => t >= x.at && t < x.at + x.ms);
  return s ? { who: ALERT_BY, text: s.text(boss.name, boss.zone, boss.level) } : null;
}
