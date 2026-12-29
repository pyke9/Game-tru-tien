/** Hằng số dùng chung giữa client và server. Đổi ở đây là đổi cả hai phía. */

// 7: spec visual-character-npc-overhaul chạy trước spec lối chơi nên nhảy thẳng 5 → 7 (bỏ qua 6).
// Spec lối chơi (gameplay-polish-pre-deploy) thêm trường dưới phiên bản 7, không tăng thêm.
export const PROTOCOL_VERSION = 11;
export const DEFAULT_PORT = 7777;

/** Mô phỏng bước cố định: client dự đoán và server tính cùng một bước. */
export const SIM_HZ = 30;
export const SIM_DT = 1 / SIM_HZ;
/** Server gửi snapshot mỗi N tick (30 / 2 = 15 lần/giây). */
export const SNAPSHOT_EVERY_TICKS = 2;
/** Client hiển thị người chơi khác trễ N tick so với server để nội suy mượt. */
export const INTERP_DELAY_TICKS = 4;

// ---- Thế giới ----
export const WORLD_SIZE = 1024; // mét, tâm tại (0, 0)
export const TERRAIN_RES = 512; // số ô lưới mỗi cạnh (mỗi ô 2 m)
export const TERRAIN_SEED = 20261210;
export const WATER_LEVEL = 2;
export const SPAWN_PLATEAU_HEIGHT = 10;
export const SPAWN_PLATEAU_RADIUS = 35;
/** Bán kính sàn đá quảng trường (không mọc cỏ / cây / đá trong này). */
export const PLAZA_RADIUS = 31;

// ---- Di chuyển ----
export const GRAVITY = 24;
export const JUMP_SPEED = 9;
/** Độ sâu đứng trong nước (mặt đất "ảo" dưới mặt nước). */
export const SWIM_DEPTH = 1.3;
export const SWIM_SPEED_FACTOR = 0.55;
/** Độ dốc tối đa đi bộ lên được (tan góc, 1.2 ≈ 50°). Dốc hơn phải ngự kiếm. */
export const MAX_WALK_SLOPE = 1.2;
/** Khoảng bám đất khi đi xuống dốc, tránh nhân vật nảy lên khỏi mặt đất. */
export const STEP_DOWN = 0.6;
/** Bậc cao nhất bước lên được không cần nhảy (nền, bậc thang công trình). */
export const STEP_UP = 0.6;

// ---- Ngự kiếm ----
export const FLY_SPEED = 16;
export const FLY_VERTICAL_SPEED = 9;
export const FLY_MIN_CLEARANCE = 0.6;
export const FLY_TAKEOFF_LIFT = 1.5;
export const FLY_CEILING = 280;

// ---- Chống gian lận đầu vào ----
/** Mỗi tick server cấp 1 lượt xử lý input; tích tối đa N lượt để chịu được mạng giật. */
export const INPUT_TOKENS_MAX = 4;
/** Không nhận input trong khoảng này thì server tự mô phỏng đứng yên (rơi, đáp đất). */
export const IDLE_STEP_AFTER_MS = 250;
export const MAX_MESSAGE_BYTES = 4096;
