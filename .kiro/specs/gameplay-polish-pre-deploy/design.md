# Thiết kế: Hoàn thiện gameplay trước khi chạy thử

## Overview

Tài liệu này thiết kế 8 nhóm việc trong `requirements.md` để đưa "Vân Tiêu Lục" từ bản
nội bộ (12 cấp, 6 vùng quái, chưa cơ chế phái, chưa đồ rơi đất, chưa hình phạt PK, chưa
tự chạy tới mục tiêu, chưa va chạm cây) lên trạng thái chạy thử được với người chơi thật.

Nguyên tắc xuyên suốt dự án vẫn giữ: **server nắm quyền quyết định mọi thứ**, `shared/`
chứa hàm thuần (logic + hằng số) mà cả client và server cùng import để kết quả luôn khớp
nhau, và mọi tính năng mới phải có kiểm thử tự động (`vitest`) đi qua WebSocket thật giống
các milestone trước.

Phạm vi được chia thành các hệ thống độc lập, có thể làm và kiểm thử riêng từng phần:

1. **Nội dung cấp 13–60**: thêm zone, quái, nhiệm vụ, trang bị, công thức — chủ yếu là dữ liệu trong `shared/data/`.
2. **Sect_Resource + Deployable**: cơ chế riêng từng phái, tính hoàn toàn trên server.
3. **Summon**: thực thể chiến đấu thật thay cho kỹ năng tạm (U Minh Hỏa, Đoạn Hầu).
4. **Ground_Drop**: đồ rơi dưới đất thay vì thẳng vào túi.
5. **Karma/PK**: sát khí, rơi đồ khi chết với karma cao.
6. **Balance_Table + công cụ kiểm tra cân bằng**: tập trung hằng số, thêm kiểm thử tự động và CLI.
7. **Auto_Approach**: tự chạy tới tầm đánh/kỹ năng/NPC.
8. **Collider cho cây và va chạm camera**: mở rộng hệ va chạm đã có sang vật thể ngoài quảng trường.

Bổ sung lần 2 (Yêu cầu 9–13) thêm bốn nhóm lối chơi và một nhóm lưu trữ, vẫn theo đúng mẫu
"mỗi hệ thống một class, World điều phối":

9. **World_Boss**: boss thế giới theo `Server_Time`, nhiều người cùng đánh, chia thưởng theo `Contribution`.
10. **Daily_Quest + Achievement/Title**: nhiệm vụ ngày làm mới theo `Daily_Reset`, thành tựu dài hạn và danh hiệu.
11. **Mount + Spirit_Pet**: thú cưỡi tăng tốc chạy và linh thú đi theo cộng chỉ số, có cấp/kinh nghiệm riêng.
12. **Dao_Path + Skill_System**: chọn Đạo ở cấp 31, dùng `Skill_Point` nâng `Skill_Level`, đổi Đạo bằng Tẩy Tủy Đan.
13. **Lưu trữ mở rộng**: lưu an toàn mọi trạng thái mới, nạp nhân vật cũ không cần sửa tay, thêm một `Schema_Migration`.

### Vì sao không cần kiến trúc mới

Hệ thống hiện tại (`World` → `CombatSystem`, `MonsterManager`, `ItemSystem`, `PartySystem` v.v.,
mỗi hệ thống implement một interface nhỏ như `GameServices`, `CombatWorld`) đã đúng mẫu "mỗi
hệ thống một class, World điều phối". Thiết kế này thêm các hệ thống mới theo đúng mẫu đó
(`SummonManager`, `DeployableManager`, `LootSystem`, `KarmaSystem`, `AutoApproach`) thay vì
tái cấu trúc `World`.

## Architecture

```mermaid
flowchart TB
    subgraph Server
        World["World (điều phối, tick 30 Hz)"]
        Combat["CombatSystem"]
        Monsters["MonsterManager"]
        Items["ItemSystem"]
        Loot["LootSystem (mới)"]
        Summons["SummonManager (mới)"]
        Deployables["DeployableManager (mới)"]
        Karma["KarmaSystem (mới)"]
        Approach["AutoApproachSystem (mới)"]
        Balance["shared/balance.ts (mới, dữ liệu)"]
    end
    subgraph Shared["shared/ (hàm thuần, import cả hai bên)"]
        Structures["structures.ts (+ colliders cây)"]
        SectRes["sectResource.ts (mới)"]
        Data["data/*.ts (zones, monsters, quests, items, recipes, skills)"]
    end
    subgraph Client
        GameTs["game.ts"]
        HUD["ui/hud.ts (+ Sect_Resource, Karma màu tên)"]
        FxTree["world/vegetation.ts (đọc vị trí cây từ shared)"]
        CamCtl["cameraController.ts (+ né Collider)"]
    end

    World --> Combat & Monsters & Items & Loot & Summons & Deployables & Karma & Approach
    Combat --> SectRes
    Deployables --> SectRes
    Monsters --> Structures
    World -- snapshot JSON --> GameTs
    GameTs --> HUD & FxTree & CamCtl
    FxTree -. "cùng nguồn dữ liệu cây" .-> Structures
```

Dữ liệu cây dùng **một nguồn seed duy nhất** (`shared/world/treeColliders.ts`, phần dưới) để
client dựng hình và server dựng Collider ra cùng một danh sách vị trí/bán kính — tránh lệch
giữa hình vẽ và va chạm (yêu cầu 8.3).

## Components and Interfaces

### 1. Nội dung cấp 13–60

Không cần hệ thống mới; mở rộng dữ liệu hiện có theo cùng khuôn dạng:

- `shared/data/monsters.ts`: thêm ≥14 `MonsterDef` mới và ≥8 `SpawnZone` mới (tổng ≥15 zone),
  cộng ≥4 thủ lĩnh (`boss: true`) — mỗi cảnh giới từ Trúc Cơ trở đi có ít nhất một thủ lĩnh
  riêng (yêu cầu 1.3). Mỗi quái mới dùng `shape` sẵn có (`boar | wolf | spirit | golem`) với
  `color` khác để làm biến thể, hoặc thêm `shape` mới nếu `monsterModel.ts` hỗ trợ.
- `shared/data/quests.ts`: thêm ≥31 `QuestDef` (hiện có 9, cần ≥40) phủ cấp 13–60, dùng
  `requires` để xích chuỗi, và quy tắc "nhiệm vụ cuối Zone mở nhiệm vụ đầu Zone kế" được thực
  hiện bằng cách đặt `requires` của nhiệm vụ đầu Zone N+1 trỏ tới nhiệm vụ cuối Zone N.
- `shared/data/items.ts`: thêm trang bị bậc 4–6 (mẫu đã có bậc 1–3 theo `level`/`sectId`),
  và nguyên liệu/đan dược tương ứng.
- `shared/data/recipes.ts`: công thức cho các vật phẩm mới.
- `shared/data/skills.ts`: thêm mốc mở khóa `unlockLevel` 21–60 cho mỗi phái (hiện dừng ở 20).
- `shared/progression.ts`: `expToNext` giữ nguyên công thức, chỉ cần đảm bảo tổng kinh nghiệm
  tới cấp 60 khớp mục tiêu thời gian chơi (xem Balance_Table).
- Kiểm thử dữ liệu (giống `tests/shared.test.ts` hiện có) mở rộng: xác nhận mọi `SpawnZone`
  mới nằm trên cạn và ngoài Collider (dùng `groundHeight` + `collidersFor` import từ `shared`).
- `MAX_LEVEL` dừng cộng kinh nghiệm (yêu cầu 1.6): `World.grantExp` đã có `if (p.level >= MAX_LEVEL) return;`
  — chỉ cần thêm hiển thị "Đạt cấp tối đa" ở HUD khi `level >= MAX_LEVEL`.

### 2. Sect_Resource và Deployable

**`shared/data/sects.ts`** thêm trường khai báo tài nguyên cho mỗi phái:

```ts
export interface SectResourceDef {
  name: string;           // "Kiếm Ý", "Phật Lực", "Hồn Lực", "Huyết Khí", "Linh Phù", "Thủy Ý"
  max: number;
  /** Lượng tăng mỗi lần một kỹ năng "generate" trúng đòn. */
  perGenerate: number;
  /** Tốc độ giảm mỗi giây khi ngoài giao tranh (yêu cầu 2.5). */
  decayPerSecOutOfCombat: number;
  maxDeployables: number;  // yêu cầu 2.7 — 0 nếu phái không có Deployable
}
// SectDef thêm: resource: SectResourceDef;
```

**`shared/data/skills.ts`** mở rộng `EffectDef` (trong `shared/combat.ts`) với hai loại mới:

```ts
| { type: 'resource_gen'; amount: number }
| { type: 'resource_cost'; amount: number; thenBonus?: EffectDef }   // tiêu hao + hiệu ứng tăng cường
| { type: 'deploy'; radius: number; tickSec: number; duration: number; effect: EffectDef }
```

`EffectDef` hiện đã là discriminated union mở (`type: 'damage' | 'heal' | ...`), nên đây là
cách mở rộng nhất quán với code hiện tại, không cần sửa cấu trúc `SkillDef`.

**Server — `server/sectResource.ts`** (mới, một class nhỏ như các hệ thống khác):

```ts
export class SectResourceSystem {
  // Map<playerId, number> — giá trị hiện tại; đọc/ghi qua PlayerSession.record (lưu Save_Data).
  add(p: PlayerSession, amount: number): void;        // clamp theo resource.max (2.2)
  trySpend(p: PlayerSession, amount: number): boolean; // false nếu không đủ (2.3/2.4)
  update(dt: number, players: Iterable<PlayerSession>): void; // decay ngoài giao tranh (2.5)
}
```

`CombatSystem.useSkill` gọi `trySpend` trước khi áp dụng hiệu ứng kỹ năng có `resource_cost`;
nếu `trySpend` trả `false`, trả lỗi `"Không đủ {tên tài nguyên}."` giống các lỗi hiện có
(`return 'Kỹ năng không hợp lệ.'` pattern trong `useSkill`).

**Server — `server/deployables.ts`** (mới, theo mẫu `MonsterManager`):

```ts
export interface Deployable {
  readonly id: number;
  ownerId: number;
  x: number; z: number;
  radius: number;
  effect: EffectDef;
  tickSec: number;
  nextTickAt: number;   // tick
  expireAt: number;     // tick
}
export class DeployableManager {
  place(owner: PlayerSession, x: number, z: number, def: ...): void; // xoá cũ nhất nếu đạt giới hạn (2.8)
  update(tick: number, combat: CombatSystem, units: Iterable<Unit>): void; // áp hiệu ứng theo nhịp (2.6)
  removeAllOf(ownerId: number): void; // logout/chết (2.9)
}
```

Id của Deployable dùng một dải số riêng (giống `MONSTER_ID_BASE`), ví dụ `DEPLOYABLE_ID_BASE`,
để client phân biệt khi cần chọn làm mục tiêu hiệu ứng (không phải Unit nên không vào bảng
thù hận).

**Giao thức** (`shared/protocol.ts`): thêm vào `SelfCombat` trường `resource: { name: string; value: number; max: number }`
để HUD vẽ thanh tài nguyên (2.11), và một tuple nhẹ cho Deployable trong `snap`:

```ts
export type DeployableTuple = [number, number, number, number, number]; // id, x, z, radius, ticksLeft
// ServerMessage 'snap' thêm: dp?: DeployableTuple[]
```

**Lưu trữ**: `Sect_Resource` lưu trong `CharacterRecord` (field mới `sectRes: number`), khôi
phục khi nạp — giống cách `record.gold`/`record.enh` đã làm (2.13). Áp decay một lần theo thời
gian ngoại tuyến khi nạp nhân vật, tương tự cách HP/MP được xử lý khi vào game.

### 3. Summon thật (Chiêu Hồn, Phân Thân)

Thay `um_u_minh_hoa` và `ha_doan_hau` bằng kỹ năng triệu hồi thật. `EffectDef` thêm:

```ts
| { type: 'summon'; summonId: string; durationSec: number; maxAlive: number }
```

**`shared/data/summons.ts`** (mới) định nghĩa `SummonDef` (tên, hình dạng, hệ số chỉ số suy
từ chủ — giống cách `MonsterDef` suy chỉ số theo cấp trong `monsterStats`):

```ts
export interface SummonDef {
  id: string;        // 'hon_ma' (U Minh), 'phan_than' (Huyết Ảnh)
  name: string;
  statMul: { hp: number; atk: number; def: number }; // nhân với chỉ số chủ
  attackRange: number;
  moveSpeed: number;
  followDistance: number;   // quay về khi > 30 m (yêu cầu 3.4)
}
```

**Server — `server/summons.ts`** (mới), implement `Unit` giống `Monster` để tái dùng toàn bộ
`CombatSystem` (đánh, nhận sát thương, chết) mà không cần nhánh code mới trong combat:

```ts
export class Summon implements Unit {
  readonly kind = 'monster' as const;   // dùng lại luật thù địch Monster↔Player (isHostile) — xem dưới
  readonly ownerId: number;
  // ... Vec3, stats, statuses giống Monster
}
export class SummonManager {
  spawn(owner: PlayerSession, def: SummonDef, durationSec: number): Summon | null; // giới hạn maxAlive (3.3)
  update(tick: number, world: CombatWorld): void; // theo chủ, đánh mục tiêu chủ hoặc kẻ đang đánh chủ (3.4)
  removeAllOf(ownerId: number): void; // chết/thoát/về chọn nhân vật (3.6)
  onExpire(tick: number): void; // hết giờ thì xoá + sự kiện biến mất (3.5)
}
```

Vấn đề cần giải quyết riêng: luật thù địch hiện tại (`isHostile` trong `server/units.ts`) chỉ
biết `kind: 'player' | 'monster'`. Summon thuộc về một Player nhưng phải:
- Thù địch với Monster (3.1, 3.2 ngầm định — "tấn công mục tiêu của chủ").
- **Không** tự động thù địch với mọi Player khác — phải theo đúng luật PK của chủ (3.9, 3.10).

Giải pháp: thêm `ownerId?: number` vào interface `Unit` (mặc định `undefined` cho Player/Monster
thật), và sửa `isHostile`/`playersHostile` thành một hàm hợp nhất:

```ts
// server/units.ts
export function isHostile(a: Unit, b: Unit): boolean {
  const pa = effectiveSide(a); // chủ thật sự: Summon → chủ, Player/Monster → chính nó
  const pb = effectiveSide(b);
  if (pa === pb) return false;
  if (pa.kind === 'monster' || pb.kind === 'monster') return true; // quái luôn thù với phe người
  return playersHostile(pa, pb); // luật PK hiện có, không đổi
}
```

Việc này thoả 3.9 (safe zone, luật thù địch áp dụng cho Summon giống chủ) và 3.10 (Summon
của A không đánh được B nếu luật PK cấm A đánh B) mà **không sửa** `playersHostile` trong
`shared/combat.ts` (giữ nguyên để không phá vỡ test hiện có).

**Kinh nghiệm/đồ rơi khi Summon hạ quái (3.8)**: `World.onKill` hiện đã duyệt `ids` (người gây
sát thương) để tính exp. Sửa điểm duy nhất: khi `killer` là `Summon`, quy về `ownerId` trước khi
thêm vào tập earners — không cần sửa logic exp/loot nào khác.

**Client**: `Summon` hiển thị bằng `MonsterModel` có sẵn (tái dùng model, có thể đổi màu/hào
quang nhẹ) kèm tên `"<Tên summon> của <tên chủ>"` (3.11). Đưa vào snapshot bằng cách tái dùng
`MonsterTuple` với id nằm trong một dải riêng `SUMMON_ID_BASE` (phân biệt với quái thật để
client không lẫn khi chọn mục tiêu), vẫn theo đúng bán kính AOI 200 m như đơn vị khác (3.12).

### 4. Ground_Drop (đồ rơi dưới đất)

**`shared/loot.ts`** (mới) định nghĩa kiểu dữ liệu thuần và luật nhìn thấy/nhặt được — để
client và server dùng chung công thức "ai được nhặt lúc nào":

```ts
export interface GroundDrop {
  readonly id: number;
  x: number; z: number;
  item: { id: string; n: number } | { gold: number };
  createdAtTick: number;
  ownerIds: number[];       // người có quyền nhặt ưu tiên (4.2); rỗng sau PICKUP_PRIORITY_SEC
  questOnly: number[];      // chỉ các id này thấy/nhặt được (4.9); rỗng = ai cũng được
}
export const PICKUP_PRIORITY_SEC = 30; // 4.2/4.3
export const DROP_LIFETIME_SEC = 120;  // 4.4
export const PICKUP_RANGE = 4;         // 4.5
export function canSee(d: GroundDrop, playerId: number): boolean {
  return d.questOnly.length === 0 || d.questOnly.includes(playerId);
}
export function canPickup(d: GroundDrop, playerId: number, nowTick: number, createdTick: number): boolean {
  if (!canSee(d, playerId)) return false;
  return d.ownerIds.length === 0 || d.ownerIds.includes(playerId) || nowTick - createdTick > secToTicks(PICKUP_PRIORITY_SEC);
}
```

**`server/loot.ts`** (đổi tên/mở rộng từ phần `dropLoot` hiện có trong `server/items.ts`,
tách thành `LootSystem` riêng vì giờ có vòng đời + tick riêng):

```ts
export class LootSystem {
  readonly drops = new Map<number, GroundDrop>();
  dropFromMonster(m: Monster, participants: PlayerSession[]): void; // 4.1, 4.2, 4.7 (chia theo tổ đội), 4.8 (vàng), 4.9 (vật phẩm nhiệm vụ)
  tryPickup(p: PlayerSession, dropId: number): void;                // 4.5, 4.6 (túi đầy giữ nguyên), 4.11 (atomic: xoá khỏi map ngay khi chuyển thành công)
  update(tick: number): void;                                       // 4.4 xoá hết hạn
  near(p: Vec3, radius: number): GroundDrop[];                      // 4.12 AOI 60 m
}
```

**Tính nguyên tử khi hai người nhặt cùng tick (4.11)**: `tryPickup` xử lý tuần tự trong
`World.step()` (đơn luồng Node.js, không có race condition thật), chỉ cần đảm bảo thao tác đầu
tiên xoá `drops.delete(dropId)` trước khi xử lý yêu cầu thứ hai trong cùng tick — vì server xử
lý input theo hàng đợi tuần tự đã có sẵn (`ClientMessage` xử lý từng message), điều kiện này tự
nhiên đúng mà không cần khoá thêm.

**Giao thức**: `ClientMessage` thêm `{ t: 'pickup'; id: number }`. `ServerMessage` 'snap' thêm
`gd?: GroundDropTuple[]` (dạng `[id, x, z, itemId|0 nếu vàng, n, rarity]`) lọc theo
`canSee` + bán kính 60 m mỗi người nhận (4.12).

**Thay đổi so với code cũ**: `ItemSystem.dropLoot` và `ItemSystem.give` khi quái chết không
còn gọi `give` thẳng vào túi — chuyển sang `LootSystem.dropFromMonster` tạo `GroundDrop`. Nhiệm
vụ "thu thập" (collect) và nhặt NPC-give khác (ví dụ phần thưởng nhiệm vụ) **không đổi**, vẫn
dùng `ItemSystem.give` thẳng — yêu cầu 4 chỉ nói tới đồ quái rơi.

**Hệ số rơi đồ (đã có trong mã, ghi nhận vào thiết kế)**: `shared/data/loot.ts` đã tập trung hệ
số rơi vào `GOLD_DROP_MULT = 2`, `ITEM_DROP_MULT = 2`, `QUEST_DROP_MULT = 1.3` cùng hai hàm
thuần `dropChance(entry)` (nhân hệ số theo loại dòng, chặn trần 100%) và `goldRange(table)`
(nhân hệ số cho khoảng vàng); bảng `LOOT` giữ **tỉ lệ gốc**. Mọi đường sinh đồ mới
(`LootSystem.dropFromMonster` cho quái thường, và đồ rơi World_Boss ở Yêu cầu 9.14) **phải đi
qua `dropChance`/`goldRange`** thay vì đọc thẳng `entry.chance` / `table.gold`, để chỉnh tỉ lệ
rơi chỉ ở một chỗ. Các hệ số này thuộc phạm vi Balance_Table của Yêu cầu 6: `shared/balance.ts`
tham chiếu (hoặc re-export) chúng và `validateBalanceData()` kiểm tra chúng là số hữu hạn > 0.

**Chết không mất đồ (4.13/4.14)**: không đổi gì — túi/trang bị vốn đã không bị xoá khi chết
(xem code `kill()` trong `server/combat.ts`, chỉ đặt `alive=false`). `GroundDrop` không lưu
vào `Save_Data` và bị xoá khỏi bộ nhớ khi server tắt — không cần việc thêm.

### 5. Karma / hình phạt PK

**`shared/karma.ts`** (mới), thuần theo mẫu `combat.ts`:

```ts
export const KARMA_THRESHOLDS = { yellow: 1, orange: 30, red: 60 } as const; // giá trị cụ thể vào Balance_Table
export function karmaColor(karma: number): 'none' | 'yellow' | 'orange' | 'red';
export function isRedKarma(karma: number): boolean;
export function karmaDecayPerSec(): number; // 1 điểm / 60 giây (5.2) → trả 1/60
```

**`server/karma.ts`** (mới) — `KarmaSystem`:

```ts
export class KarmaSystem {
  onKill(killer: PlayerSession, victim: PlayerSession, wasMutualPk: boolean): void;
  // 5.1: cộng karma nếu victim là Innocent_Player (ngoài safe zone, !victim.pk hoặc !wasMutualPk) và killer không đang ở karma>0 là nạn nhân trong luật 5.6
  // 5.6: không cộng karma cho killer nếu *victim* đang karma>0 (killer đang "diệt trừ kẻ ác")
  // 5.7: wasMutualPk (cả hai bật PK và cả hai đã chủ động đánh nhau) → victim không tính Innocent_Player
  decayTick(players: Iterable<PlayerSession>, secPerTick: number): void; // 5.2
  onDeath(victim: PlayerSession, byPlayer: PlayerSession | null): void;  // 5.4 rơi đồ + 5.5 trừ exp nếu victim karma đỏ
  canEnterSafeZone(p: PlayerSession): boolean; // 5.8
  logKarmaEvent / logPkDrop(...): void;         // 5.10, ghi qua server/logger.ts có sẵn
}
```

**Chống lặp hình phạt (5.11)**: `KarmaSystem` giữ `Map<string, number>` khoá là
`` `${killerId}:${victimId}` `` → tick lần gần nhất; từ chối cộng karma nếu
`tick - last < secToTicks(600)`.

**Tích hợp**: `World.onKill` (khi cả `killer` và `victim` là Player) gọi
`karma.onKill(...)` trước khi gọi logic rơi đồ hiện có của `kill()`; `combat.kill()` gọi thêm
hook rơi đồ PK (5.4) thông qua callback đã tồn tại kiểu `onKill` truyền vào `CombatSystem`
(xem constructor hiện tại nhận callback từ `World`).

**An toàn khi vào quảng trường (5.8)**: `World.step()` (vòng di chuyển) đã gọi
`resolveCollisions`/kiểm tra vị trí mỗi tick; thêm kiểm tra: nếu `karma` đỏ và vị trí mới nằm
trong `inSafeZone`, đẩy lại vị trí cũ (giống cách Collider đẩy ra) và báo `notice`.

**Lưu trữ (5.9)**: thêm `karma: number` vào `CharacterRecord`, khôi phục khi nạp.

### 6. Balance_Table và kiểm tra cân bằng

**`shared/balance.ts`** (mới) tập trung mọi hằng số hiện rải rác (ví dụ hệ số trong
`expToNext`, `PVP_DAMAGE_FACTOR`, tỉ lệ cường hóa trong `shared/forge.ts`, giá vật phẩm trong
`shared/data/items.ts`) thành các bảng có cấu trúc, với kiểm tra dữ liệu (6.9):

```ts
export interface LevelTargetSec { realmId: string; minSec: number; maxSec: number; } // 6.2
export const EXP_TIME_TARGETS: readonly LevelTargetSec[] = [...];
export const KARMA_BALANCE = { expLossPct: number; goldDropPct: number; karmaPerKill: number };
export const DPS_BALANCE_TOLERANCE = 0.25; // 6.7
export function validateBalanceData(): string[]; // trả danh sách lỗi: âm, NaN, không tăng dần — 6.9
```

Các hằng số đang nằm trong `shared/forge.ts`, `shared/combat.ts`, `shared/data/items.ts` (giá
mua/bán) **không di chuyển bắt buộc toàn bộ** — yêu cầu 6.1 chỉ đòi "đọc từ shared thay vì mã
hóa trong logic", điều này **đã đúng** với kiến trúc hiện tại (không có hằng số cân bằng nào
hard-code trong `server/*.ts`). Việc cần làm thêm là: (a) thêm các hằng số mới cho Karma/Loot
mô tả ở trên vào `shared/balance.ts` thay vì rải trong `karma.ts`/`loot.ts`, và (b) viết
`validateBalanceData()` chạy trong một test (`tests/balance.test.ts`) để thoả 6.9.

**Công cụ CLI (6.8)**: `server/balanceCli.ts` (mới, chạy bằng `tsx`/`ts-node` giống
`server/adminCli.ts` đã có mẫu) in bảng kinh nghiệm theo cấp, thời gian ước tính (dựa
`expToNext` + giả định tốc độ cày đặt trong `balance.ts`), và chi phí cường hóa kỳ vọng
(dùng công thức đã có trong `shared/forge.ts`, chỉ in ra chứ không đổi logic).

**Kiểm thử DPS theo cấp (6.6, 6.7)**: `tests/balance.test.ts` mô phỏng chiến đấu thuần (gọi
trực tiếp `rollDamage`/`characterStats`, không cần WebSocket) giữa mỗi phái và một quái mẫu ở
cấp 10/20/30/40/50/60, tính số đòn trung bình để hạ quái và để quái hạ người chơi, so với
khoảng khai báo trong `balance.ts`; và so DPS trung bình mỗi phái với DPS trung bình 6 phái,
lệch phải ≤ `DPS_BALANCE_TOLERANCE`.

**Giữ dữ liệu nhân vật khi đổi số liệu (6.10)**: không cần cơ chế migrate — `CombatStats`
luôn tính lại từ `level` + `eq` (hàm thuần `computeStats`/`characterStats`), không lưu số đã
tính; `Save_Data` chỉ lưu `level`, `exp`, `bag`, `eq`, `enh` — đổi hằng số cân bằng không đụng
tới các trường này.

### 7. Auto_Approach (tự chạy tới mục tiêu)

**`server/autoApproach.ts`** (mới):

```ts
export interface ApproachState {
  targetId: number;
  kind: 'attack' | 'skill' | 'talk';
  skillId?: string;          // nếu kind === 'skill'
  range: number;             // tầm cần tới
  startedTick: number;
  stuckSinceTick: number | null;
}
export class AutoApproachSystem {
  start(p: PlayerSession, state: ApproachState): void;
  cancel(p: PlayerSession, reason?: string): void;     // 7.4, 7.6, 7.7, 7.8, 7.12
  update(tick: number, world: CombatWorld): void;       // mỗi tick: di chuyển hoặc huỷ + hành động khi tới tầm
}
```

**Di chuyển dùng chung mô phỏng (7.3)**: `AutoApproachSystem.update` không tự viết công thức
di chuyển mới — nó tính hướng `(dx, dz)` về phía mục tiêu rồi tạo một `MoveInput` tổng hợp
(`{ seq, dx: hướng, dz: hướng, ... }`) và gọi đúng hàm xử lý input di chuyển mà `World` đã dùng
cho input thật từ client (hàm `applyMoveInput` hiện có trong `shared/movement.ts`/`server/world.ts`).
Điều này tự động thừa hưởng tốc độ, va chạm Collider, và không đi bộ lên dốc quá đứng.

**Huỷ khi có input thật (7.4)**: `World` khi nhận `{ t: 'input' }` từ chính người chơi đang có
`ApproachState` thì gọi `cancel` trước khi áp input đó — một điểm chèn duy nhất trong handler
`input` hiện có.

**Choáng/trói tạm dừng (7.5)**: `update` kiểm tra `hasStatus(p, 'stun') || hasStatus(p, 'root')`
(đã có sẵn trong `server/units.ts`) — nếu có thì bỏ qua tick di chuyển nhưng không huỷ
`ApproachState`.

**Hết đường trong 5 giây (7.8)**: theo dõi quãng đường di chuyển được mỗi giây; nếu dưới một
ngưỡng nhỏ (ví dụ < 0.3 m tổng trong 5 giây, do kẹt Collider) liên tục thì `cancel` kèm thông
báo "Không tới được mục tiêu".

**Ngự kiếm (7.12)**: `update` kiểm tra `p.flying()`; nếu đang bay và mục tiêu là đơn vị mặt đất,
từ chối `start` ngay từ đầu, không tạo `ApproachState`.

**Tích hợp đầu vào**: `World` xử lý `{ t: 'skill' }`/`{ t: 'auto' }`/`{ t: 'talk' }` hiện tại gọi
thẳng `CombatSystem.useSkill`/`setAuto`/`ItemSystem` đối thoại; sửa thành: nếu ngoài tầm
(`!combat.inRange(...)`), gọi `approach.start(...)` thay vì trả lỗi ngay, rồi khi `update` phát
hiện đã vào tầm thì tự gọi lại đúng hành động đó.

**Client (7.9, 7.11)**: `game.ts` — nhấp phải lên kẻ địch ngoài tầm gửi `{ t: 'auto', d: id }`
như hiện tại (server tự quyết định có cần Auto_Approach hay không, client không đổi nhiều);
thêm animation chạy khi `FLAG_MOVING` bật (đã có cờ) và vẽ một đường/mũi tên nhẹ tới mục tiêu khi
server báo đang approach (thêm cờ `FLAG_APPROACHING` dùng bit còn trống trong `MoveState`/snapshot
hoặc thêm vào `SelfCombat`).

**Click trái chỉ chọn mục tiêu (7.9)**: đã đúng theo ghi chú hiện trạng trong requirements —
chỉ cần xác nhận không đổi hành vi này khi thêm Auto_Approach cho click phải.

### 8. Collider cho cây, công trình ngoài quảng trường, và camera

**Nguồn dữ liệu chung** (`shared/world/vegetationLayout.ts`, mới — tách phần tính vị trí cây
thuần túy ra khỏi `client/src/world/vegetation.ts` hiện tại để `shared/` dùng được):

```ts
export interface TreeSpot { species: 'pine' | 'broad' | 'maple' | 'bamboo' | 'rock'; x: number; z: number; scale: number; }
export function computeVegetationSpots(hf: Heightfield): Record<TreeSpot['species'], TreeSpot[]>;
// Hàm thuần, seed cố định (mulberry32(777) — đã dùng trong vegetation.ts), chỉ phụ thuộc Heightfield.
```

`client/src/world/vegetation.ts` đổi sang gọi `computeVegetationSpots` thay vì tự tính spots
nội bộ (refactor tối thiểu, giữ nguyên phần dựng hình `THREE.Mesh`). Đây là thay đổi **bắt
buộc** để thoả yêu cầu 8.3 ("Game_Client lấy vị trí và bán kính cây từ cùng nguồn dữ liệu sinh
ra Collider của Game_Server") — nếu không tách, client và server sẽ tính hai lần với nguy cơ
lệch (dù cùng seed) khi một bên sửa thứ tự `rand()` call mà bên kia không sửa theo.

**`shared/structures.ts`** mở rộng `buildColliders` (hoặc thêm hàm `buildVegetationColliders`
gọi từ `collidersFor`) để thêm một `Collider` hình tròn cho mỗi `TreeSpot` có `species` thuộc
nhóm "thân cứng" (`pine`, `bamboo`, `rock`; `broad`/`maple`/`bush`/`blossom` có thể bỏ qua nếu
thiết kế coi là không chắn đường — cần xác nhận, xem "Design Decisions" bên dưới), bán kính
theo `scale` của loài (8.2). Không thuộc quảng trường nên không có `floor: true`.

**Ngân sách tick (8.5)**: `resolveCollisions` hiện duyệt toàn bộ `collidersFor(hf)` mỗi lần gọi,
đã có early-exit bằng `reach` (bounding check) nên về cơ bản là O(số collider gần vị trí). Với
~1700 cây thông + nhiều loài khác trải trên bản đồ 1 km², cần **chia ô lưới không gian**
(spatial hash) để tránh quét tuyến tính qua hàng nghìn Collider mỗi người mỗi tick:

```ts
// shared/structures.ts — thêm bên cạnh buildColliders
interface ColliderGrid { cellSize: number; cells: Map<string, Collider[]>; }
function buildGrid(list: Collider[]): ColliderGrid; // cellSize ~ 10 m
function nearbyColliders(grid: ColliderGrid, x: number, z: number, reach: number): Collider[];
```

`resolveCollisions`/`floorAt` chuyển sang duyệt `nearbyColliders` thay vì toàn bộ danh sách.
Đây là thay đổi cần thiết để đạt ngân sách 0,5 ms/Player/tick ở 100 Player — không khả thi
nếu vẫn quét tuyến tính hàng nghìn Collider cho mỗi người mỗi tick.

**Quái và Collider (8.6, 8.7, 8.8)**: `Monster.stepToward` (di chuyển thẳng tới mục tiêu, ghi
chú "đi đường thẳng, không né vật cản") gọi thêm `resolveCollisions` sau khi tính `x, z` mới —
cùng hàm Player dùng, nên quái tự động bị đẩy ra khỏi Collider. Spawn/respawn point (`spawnInZone`,
`onKilled`) kiểm tra `collidersFor` trước khi chốt vị trí, thử lại tối đa N lần nếu trúng
Collider. "Kẹt > 3 giây" (8.8): theo dõi quãng đường quái di chuyển được trong 3 giây gần nhất
trong `Monster.update`, nếu dưới ngưỡng nhỏ thì đổi hướng ngẫu nhiên hoặc gọi hàm quay-về-spawn
đã có sẵn (trạng thái `evade`/`leash` hiện tại).

**Camera (8.9, 8.10, 8.12)**: `client/src/cameraController.ts` hiện chỉ chặn chui đất/nước.
Thêm bước: mỗi frame, raycast từ điểm nhìn (vai nhân vật) tới vị trí camera mong muốn, dùng
`collidersFor` (import từ `shared/structures.ts`, đã dùng `Heightfield` phía client) để test
giao cắt hình trụ/hộp theo chiều cao (`bottom`/`top`), kéo camera lại điểm giao gần nhất, tối
thiểu 1,5 m. Làm mờ vật cản (8.10): giảm `opacity` (material `transparent`) của mesh cây/công
trình nằm giữa camera và nhân vật khi đã ở khoảng cách tối thiểu — cần một cách tra ngược từ
`Collider`/`TreeSpot` sang `THREE.Object3D` tương ứng (map theo `tag`/chỉ số, dựng khi tạo
`InstancedMesh` cây).

**Bay/ngự kiếm qua Collider (8.11)**: `resolveCollisions`/`blocks` hiện đã có khái niệm
`bottom`/`top`/`floor` — hàm `blocks(c, feetY)` đã kiểm tra `feetY < c.top && feetY + BODY_HEIGHT > c.bottom`,
nghĩa là khi bay đủ cao (`feetY >= c.top`) đã **tự động** không bị chặn, và hàm `floorAt` đã
dùng để đáp lên mặt có `floor: true`. Thêm Collider cho cây **không có `floor: true`** nên
không ảnh hưởng đáp xuống — chỉ cần xác nhận bằng kiểm thử rằng bay qua đỉnh cây (feetY > top)
không bị đẩy.

## Data Models

### Mở rộng `CharacterRecord` (lưu SQLite, cột `data` JSON — xem `server/characterStore.ts`)

```ts
interface CharacterRecord {
  // ...trường hiện có (level, exp, gold, bag, eq, enh, quests, ...)
  sectRes: number;     // Sect_Resource hiện tại (mục 2)
  karma: number;       // mục 5
}
```

Trường mới có giá trị mặc định (`0`) khi đọc file cũ thiếu trường — theo đúng mẫu
`sanitizeBag`/`sanitizeEnhance` đã dùng cho các trường thêm ở Milestone 5 ("Nhân vật tạo trước
M3 tự được bổ sung khi nạp").

### Các kiểu dữ liệu mới trong `shared/`

| File | Kiểu chính | Mục đích |
|---|---|---|
| `shared/data/summons.ts` | `SummonDef` | Định nghĩa Chiêu Hồn, Phân Thân |
| `shared/loot.ts` | `GroundDrop`, hàm `canSee`/`canPickup` | Luật đồ rơi dùng chung client/server |
| `shared/karma.ts` | hằng số ngưỡng, hàm màu | Luật Karma dùng chung |
| `shared/balance.ts` | `EXP_TIME_TARGETS`, `KARMA_BALANCE`, `DPS_BALANCE_TOLERANCE`, `validateBalanceData` | Tập trung số liệu cân bằng |
| `shared/world/vegetationLayout.ts` | `TreeSpot`, `computeVegetationSpots` | Nguồn chung vị trí cây cho hình vẽ + Collider |

### Giao thức (bổ sung `shared/protocol.ts`)

```ts
// Client → Server
| { t: 'pickup'; id: number }

// Server → Client (mở rộng 'snap')
dp?: DeployableTuple[];   // Deployable đang hoạt động trong tầm nhìn
gd?: GroundDropTuple[];   // Ground_Drop trong 60 m
// SelfCombat thêm:
resource?: { name: string; value: number; max: number };
approaching?: boolean;    // đang Auto_Approach, để vẽ chỉ dẫn (7.11)
```

`PROTOCOL_VERSION` (hiện là 5) tăng khi các trường này được thêm, theo đúng quy ước đã dùng ở
Milestone 7/8 mỗi khi đổi giao thức. Vì Yêu cầu 1–8 và 9–13 phát hành cùng một bản cập nhật,
chỉ tăng **một lần** lên **6** cho toàn bộ các trường giao thức mới (của cả hai phần) — xem mục
"Giao thức (Yêu cầu 9–13)" bên dưới để biết danh sách trường còn lại.

## Correctness Properties

*Một property (tính chất) là đặc điểm hoặc hành vi phải đúng trong mọi lần hệ thống chạy hợp
lệ — nói cách khác, một phát biểu hình thức về việc hệ thống phải làm gì. Property là cầu nối
giữa đặc tả cho người đọc và các đảm bảo đúng đắn mà máy kiểm chứng được.*


Sau khi phân tích từng tiêu chí chấp nhận (prework), các property trùng lặp hoặc là hệ quả
trực tiếp của nhau đã được gộp — ví dụ "đạt giới hạn thì xoá Deployable cũ nhất" (2.8) là cách
duy nhất để giữ bất biến "không vượt giới hạn" (2.7), nên gộp làm một; luật thù địch Summon
(3.9) và luật PK cấm đánh (3.10) gộp vì PK chỉ là một trường hợp riêng của luật thù địch; các
điều kiện huỷ Auto_Approach (7.6, 7.7) gộp thành một property về "tập điều kiện dừng"; các mốc
approach-rồi-hành-động (7.1, 7.2, 7.10) gộp thành một property tham số hoá theo loại hành động;
Collider cây chặn Player/Monster (8.1, 8.4, 8.7) gộp thành một bất biến hình học chung; góc quay
camera cụ thể (8.9) là trường hợp riêng của property tổng quát hơn theo mọi góc/zoom (8.12).

### Property 1: Hết cấp thì kinh nghiệm không tăng thêm

*Với mọi* lượng kinh nghiệm cộng thêm và mọi người chơi đang ở `MAX_LEVEL`, kinh nghiệm của
người chơi sau khi cộng bằng kinh nghiệm trước khi cộng.

**Validates: Requirements 1.6**

### Property 2: Vùng sinh quái luôn trên cạn và ngoài Collider

*Với mọi* `SpawnZone` trong `SPAWN_ZONES` (kể cả zone mới thêm cho cấp 13–60), tâm vùng nằm
trên mặt đất khô (không thấp hơn `WATER_LEVEL`) và không nằm trong bất kỳ `Collider` nào.

**Validates: Requirements 1.10**

### Property 3: Sect_Resource luôn trong [0, max]

*Với mọi* phái và mọi chuỗi thao tác bất kỳ (cộng do kỹ năng, trừ do kỹ năng, giảm do ngoài
giao tranh) áp liên tiếp lên Sect_Resource của một người chơi, giá trị tài nguyên tại mọi thời
điểm luôn nằm trong khoảng từ 0 đến `max` khai báo của phái đó.

**Validates: Requirements 2.1, 2.2, 2.5**

### Property 4: Kỹ năng tiêu hao tài nguyên trừ đúng lượng hoặc bị từ chối

*Với mọi* giá trị Sect_Resource hiện tại và mọi kỹ năng có hiệu ứng tiêu hao: nếu giá trị hiện
tại đủ lượng cần, dùng kỹ năng trừ đúng lượng khai báo và áp hiệu ứng tăng cường; nếu không đủ,
kỹ năng bị từ chối, giá trị tài nguyên không đổi, và thông báo trả về có chứa tên tài nguyên
của phái đó.

**Validates: Requirements 2.3, 2.4**

### Property 5: Số Deployable của một người chơi không vượt giới hạn phái

*Với mọi* chuỗi lệnh đặt Deployable liên tiếp của một người chơi, số Deployable đang tồn tại
thuộc người chơi đó không bao giờ vượt quá `maxDeployables` khai báo trong dữ liệu phái; khi
đạt giới hạn, đặt thêm một cái mới sẽ xoá đúng Deployable cũ nhất của người chơi đó trước.

**Validates: Requirements 2.7, 2.8**

### Property 6: Deployable áp hiệu ứng đúng cho mọi đơn vị trong bán kính mỗi nhịp

*Với mọi* Deployable đang hoạt động và mọi tập đơn vị ở các vị trí bất kỳ, tại mỗi thời điểm
nhịp (`tickSec`), hiệu ứng được áp lên chính xác tập đơn vị có khoảng cách tới Deployable nhỏ
hơn hoặc bằng bán kính, và không áp lên đơn vị nào ngoài bán kính đó.

**Validates: Requirements 2.6**

### Property 7: Thoát game hoặc chết xoá sạch Deployable của người chơi

*Với mọi* người chơi đang có từ 0 đến N Deployable, sau khi người chơi đó thoát game hoặc chết,
số Deployable còn lại thuộc về người chơi đó bằng 0.

**Validates: Requirements 2.9**

### Property 8: Bán kính hiển thị Deployable khớp bán kính tác dụng

*Với mọi* Deployable, giá trị bán kính gửi cho client để vẽ hiệu ứng hình ảnh bằng chính xác
bán kính dùng để tính tác dụng lên đơn vị ở server.

**Validates: Requirements 2.11**

### Property 9: Mô tả kỹ năng khớp giá trị tính toán thực tế

*Với mọi* `SkillDef` có hiệu ứng liên quan Sect_Resource, chuỗi mô tả kỹ năng gửi cho client
chứa đúng các con số (lượng cộng/trừ, hệ số tăng cường) được dùng trong `effects` của kỹ năng
đó.

**Validates: Requirements 2.12**

### Property 10: Sect_Resource được khôi phục đúng sau khi trừ hao ngoại tuyến

*Với mọi* giá trị Sect_Resource đã lưu và mọi khoảng thời gian ngoại tuyến, giá trị sau khi nạp
lại nhân vật bằng `max(0, giá trị đã lưu − tốc độ giảm × thời gian ngoại tuyến)`.

**Validates: Requirements 2.13**

### Property 11: Summon được tạo với chỉ số suy đúng công thức từ chủ

*Với mọi* `SummonDef` (Chiêu Hồn, Phân Thân) và mọi chỉ số/cấp hợp lệ của người chơi triệu hồi,
chỉ số của Summon tạo ra bằng chỉ số của chủ nhân nhân với hệ số khai báo trong `statMul` của
loại Summon đó.

**Validates: Requirements 3.1, 3.2**

### Property 12: Số Summon đồng thời của một người chơi không vượt giới hạn kỹ năng

*Với mọi* chuỗi lệnh triệu hồi liên tiếp của một người chơi, số Summon còn sống thuộc về người
chơi đó không bao giờ vượt quá `maxAlive` khai báo trong kỹ năng triệu hồi.

**Validates: Requirements 3.3**

### Property 13: Summon luôn ở trong tầm theo chủ và chỉ đánh mục tiêu hợp lệ

*Với mọi* vị trí chủ và Summon qua nhiều tick cập nhật liên tiếp, khoảng cách giữa Summon và
chủ của nó, sau khi hệ thống cập nhật xong, không vượt quá 30 m; và mục tiêu mà Summon đang
tấn công (nếu có) luôn thuộc tập {mục tiêu hiện tại của chủ, đơn vị đang gây sát thương lên
chủ}.

**Validates: Requirements 3.4**

### Property 14: Summon biến mất đúng khi hết thời gian tồn tại

*Với mọi* Summon được tạo với thời lượng tồn tại cho trước, tại thời điểm vượt quá thời lượng
đó, Summon không còn trong danh sách Summon đang quản lý và một sự kiện biến mất đã được phát
cho client.

**Validates: Requirements 3.5**

### Property 15: Chủ chết, thoát game hoặc về chọn nhân vật xoá sạch Summon của chủ

*Với mọi* người chơi đang có từ 0 đến N Summon, sau khi người chơi đó chết, thoát game, hoặc về
màn hình chọn nhân vật, số Summon còn lại thuộc về người chơi đó bằng 0.

**Validates: Requirements 3.6**

### Property 16: Summon bị diệt không tạo kinh nghiệm hay đồ rơi

*Với mọi* Summon bị tiêu diệt bởi bất kỳ nguồn sát thương nào, không có kinh nghiệm nào được
cộng cho bất kỳ người chơi nào và không có Ground_Drop nào được tạo ra do cái chết đó (ngoài
việc phát sự kiện chết cho client).

**Validates: Requirements 3.7**

### Property 17: Summon hạ quái tính kinh nghiệm và đồ rơi giống hệt chủ tự hạ

*Với mọi* quái bị Summon của người chơi A hạ gục, kinh nghiệm, tiến độ nhiệm vụ và đồ rơi mà A
nhận được giống hệt kết quả khi chính A (cùng cấp, cùng chỉ số) tự tay hạ gục con quái đó.

**Validates: Requirements 3.8**

### Property 18: Luật thù địch và vùng an toàn của Summon trùng khớp với chủ

*Với mọi* Summon của người chơi A và mọi đơn vị B bất kỳ (Player hoặc Monster), kết quả xác
định thù địch giữa Summon và B bằng kết quả xác định thù địch giữa A và B; theo hệ quả, nếu
luật PK hiện tại từ chối đòn đánh của A lên B, đòn đánh của Summon thuộc A lên B cũng bị từ
chối, và Summon được coi như đứng trong/ngoài vùng an toàn giống vị trí tương ứng của nó.

**Validates: Requirements 3.9, 3.10**

### Property 19: Summon tuân theo cùng bán kính hiển thị (AOI) như đơn vị khác

*Với mọi* khoảng cách giữa một người chơi đang xem và một Summon, Summon xuất hiện trong
snapshot gửi cho người chơi đó khi và chỉ khi khoảng cách đó nhỏ hơn hoặc bằng `AOI_RADIUS`,
đúng như quy tắc áp dụng cho Player và Monster.

**Validates: Requirements 3.12**

### Property 20: Tên hiển thị của Summon chứa tên Summon và tên chủ

*Với mọi* tên Summon và tên chủ nhân bất kỳ, chuỗi tên hiển thị cho client chứa cả tên Summon
và tên chủ.

**Validates: Requirements 3.11**

### Property 21: Số Ground_Drop tạo ra khớp số mục rơi ra từ quái

*Với mọi* bảng rơi đồ và kết quả tung xúc xắc rơi đồ của một con quái, số `GroundDrop` được tạo
ra tại vị trí quái chết bằng đúng số mục vật phẩm/vàng mà bảng rơi đồ xác định cho lần đó.

**Validates: Requirements 4.1**

### Property 22: Quyền nhặt trước thay đổi đúng thời điểm 30 giây

*Với mọi* `GroundDrop` và mọi người chơi, trong vòng 30 giây kể từ lúc tạo, `canPickup` trả về
true cho người chơi đó khi và chỉ khi người chơi đó nằm trong `ownerIds`; sau khi 30 giây trôi
qua, `canPickup` trả về true cho mọi người chơi có thể thấy vật phẩm đó (không bị giới hạn bởi
`ownerIds` nữa).

**Validates: Requirements 4.2, 4.3**

### Property 23: Ground_Drop tự xoá đúng sau 120 giây

*Với mọi* `GroundDrop` được tạo ra, tại thời điểm vượt quá 120 giây kể từ lúc tạo, nó không còn
trong danh sách `GroundDrop` đang quản lý của server.

**Validates: Requirements 4.4**

### Property 24: Nhặt đồ bảo toàn tổng số lượng vật phẩm giữa túi và mặt đất

*Với mọi* trạng thái túi (đủ chỗ hoặc không) và mọi `GroundDrop` hợp lệ trong tầm 4 m: nếu túi
đủ chỗ, vật phẩm chuyển hết vào túi và `GroundDrop` biến mất; nếu túi không đủ chỗ, `GroundDrop`
giữ nguyên trên đất, túi không đổi, và người chơi nhận thông báo "Túi đầy". Trong cả hai trường
hợp, tổng số lượng của vật phẩm đó (trong túi cộng trên đất) trước và sau thao tác nhặt là bằng
nhau.

**Validates: Requirements 4.5, 4.6**

### Property 25: Quyền nhặt theo tổ đội luôn là tập con hợp lệ các thành viên gần

*Với mọi* tổ đội và vị trí các thành viên khi một con quái chết, `ownerIds` của `GroundDrop`
tạo ra chỉ chứa những thành viên đang trong bán kính 100 m quanh vị trí quái chết, không bao
giờ chứa thành viên ở xa hơn.

**Validates: Requirements 4.7**

### Property 26: Vàng rơi chia đều và bảo toàn tổng số cho tổ đội trong 100 m

*Với mọi* tổng lượng vàng rơi ra và mọi tập thành viên tổ đội trong bán kính 100 m, tổng vàng
được cộng thẳng vào các thành viên đó bằng đúng tổng lượng vàng rơi ra (chia đều, phần dư nếu
có được phân phối theo quy tắc cố định chứ không bị mất).

**Validates: Requirements 4.8**

### Property 27: Vật phẩm nhiệm vụ chỉ hiển thị và nhặt được bởi người cần

*Với mọi* `GroundDrop` thuộc loại vật phẩm nhiệm vụ và mọi người chơi, `canSee`/`canPickup` trả
về true khi và chỉ khi người chơi đó có mặt trong danh sách `questOnly` của `GroundDrop` đó.

**Validates: Requirements 4.9**

### Property 28: Mỗi Ground_Drop chỉ được nhặt thành công đúng một lần

*Với mọi* `GroundDrop` và mọi cặp yêu cầu nhặt gửi tới trong cùng một tick mô phỏng (xử lý tuần
tự), đúng một yêu cầu thành công (vật phẩm chuyển vào túi, `GroundDrop` bị xoá) và yêu cầu còn
lại thất bại vì `GroundDrop` không còn tồn tại.

**Validates: Requirements 4.11**

### Property 29: Ground_Drop chỉ được gửi trong bán kính 60 m

*Với mọi* khoảng cách giữa người chơi và một `GroundDrop`, nó xuất hiện trong snapshot gửi cho
người chơi đó khi và chỉ khi khoảng cách đó nhỏ hơn hoặc bằng 60 m (và thoả điều kiện nhìn thấy
của Property 27).

**Validates: Requirements 4.12**

### Property 30: Chết do quái giữ nguyên túi và trang bị

*Với mọi* trạng thái túi và trang bị trước khi một người chơi chết do Monster, trạng thái túi
và trang bị ngay sau khi chết giống hệt trạng thái trước đó.

**Validates: Requirements 4.13**

### Property 31: Karma cộng đúng khi giết Innocent_Player ngoài vùng an toàn

*Với mọi* cặp người chơi (kẻ giết, nạn nhân) thoả điều kiện nạn nhân là `Innocent_Player` và
cái chết xảy ra ngoài vùng an toàn, Karma của kẻ giết sau đó bằng Karma trước đó cộng với giá
trị khai báo trong `Balance_Table`.

**Validates: Requirements 5.1**

### Property 32: Karma giảm dần theo thời gian trực tuyến, không dưới 0

*Với mọi* giá trị Karma ban đầu và mọi khoảng thời gian trực tuyến, Karma mới bằng
`max(0, Karma cũ − floor(thời gian trực tuyến / 60))`.

**Validates: Requirements 5.2**

### Property 33: Màu hiển thị tên khớp đúng ngưỡng Karma

*Với mọi* giá trị Karma, màu trả về bởi hàm xác định màu tên là: không màu nếu Karma ≤ 0, vàng
nếu nằm trong ngưỡng vàng, cam nếu nằm trong ngưỡng cam, đỏ nếu đạt ngưỡng đỏ trở lên — đúng
theo các ngưỡng khai báo, không lệch ở biên.

**Validates: Requirements 5.3**

### Property 34: Chết với Karma đỏ làm rơi đúng số lượng vật phẩm và tỉ lệ vàng khai báo

*Với mọi* túi đồ ngẫu nhiên (có cả vật phẩm thường, đang mặc, và vật phẩm nhiệm vụ) của một
người chơi có Karma ở ngưỡng đỏ trở lên, khi người chơi đó chết do một người chơi khác: số vật
phẩm chưa mặc và không phải vật phẩm nhiệm vụ bị rơi thành `GroundDrop` không vượt quá 2; không
vật phẩm nào đang mặc hoặc thuộc vật phẩm nhiệm vụ bị rơi; và lượng vàng rơi ra bằng đúng tỉ lệ
khai báo trong `Balance_Table` nhân với vàng hiện có.

**Validates: Requirements 5.4**

### Property 35: Trừ kinh nghiệm khi chết với Karma đỏ không làm giảm cấp

*Với mọi* mức kinh nghiệm và cấp hiện tại của người chơi có Karma đỏ khi chết, kinh nghiệm sau
khi trừ theo tỉ lệ khai báo không bao giờ thấp hơn ngưỡng kinh nghiệm tối thiểu của cấp hiện
tại (cấp không bị giảm).

**Validates: Requirements 5.5**

### Property 36: Giết người đang có Karma dương không cộng thêm Karma cho kẻ giết

*Với mọi* cặp (kẻ giết, nạn nhân) mà nạn nhân có Karma lớn hơn 0 tại thời điểm chết, Karma của
kẻ giết sau khi giết bằng Karma trước khi giết (không đổi do sự kiện này).

**Validates: Requirements 5.6**

### Property 37: PK song phương chủ động loại trừ điều kiện Innocent_Player

*Với mọi* cặp người chơi mà cả hai đều đang bật chế độ PK và cả hai đã chủ động giao tranh với
nhau trước khi một bên chết, hàm xác định `Innocent_Player` trả về false cho nạn nhân trong
tình huống đó (không cộng Karma theo Property 31).

**Validates: Requirements 5.7**

### Property 38: Karma đỏ bị chặn vào vùng an toàn

*Với mọi* người chơi có Karma ở ngưỡng đỏ trở lên cố di chuyển vào vùng an toàn quảng trường,
vị trí sau khi xử lý di chuyển không nằm trong vùng an toàn.

**Validates: Requirements 5.8**

### Property 39: Karma được khôi phục đúng giá trị đã lưu

*Với mọi* giá trị Karma đã lưu vào Save_Data, giá trị đọc lại ngay sau khi nạp nhân vật (không
có thời gian ngoại tuyến trôi qua) bằng chính xác giá trị đã lưu.

**Validates: Requirements 5.9**

### Property 40: Không lặp cộng Karma cho cùng một cặp trong 10 phút

*Với mọi* cặp (kẻ giết, nạn nhân) và mọi chuỗi các lần giết lẫn nhau xảy ra trong vòng 10 phút
kể từ lần cộng Karma gần nhất giữa hai người đó, chỉ lần đầu tiên trong cửa sổ đó cộng Karma;
các lần giết tiếp theo trong cùng cửa sổ 10 phút không làm Karma của kẻ giết thay đổi thêm.

**Validates: Requirements 5.11**

### Property 41: Thời gian lên cấp ước tính nằm trong khoảng mục tiêu mỗi cảnh giới

*Với mọi* cảnh giới khai báo trong `EXP_TIME_TARGETS`, tổng thời gian ước tính (dựa trên
`expToNext` và tốc độ cày giả định của Balance_Table) để đi hết các cấp trong cảnh giới đó nằm
trong khoảng `[minSec, maxSec]` đã khai báo cho cảnh giới đó, với sai số cho phép ±20%.

**Validates: Requirements 6.2**

### Property 42: Kinh nghiệm nhiệm vụ một Zone đạt tối thiểu 60% yêu cầu qua Zone kế

*Với mọi* `SpawnZone`, tổng kinh nghiệm ước tính từ việc hoàn thành toàn bộ nhiệm vụ gắn với
Zone đó lớn hơn hoặc bằng 60% lượng kinh nghiệm cần để lên cấp tối thiểu của Zone kế tiếp.

**Validates: Requirements 6.3**

### Property 43: Giá bán không bao giờ vượt giá mua

*Với mọi* `ItemDef` có cả giá mua và giá bán, giá bán nhỏ hơn hoặc bằng giá mua.

**Validates: Requirements 6.4**

### Property 44: Số đòn để hạ quái và bị quái hạ nằm trong khoảng khai báo mỗi phái, mỗi mốc cấp

*Với mọi* phái trong 6 phái và mọi mốc cấp trong {10, 20, 30, 40, 50, 60}, khi mô phỏng chiến
đấu giữa nhân vật phái đó và quái đồng cấp đại diện bằng `rollDamage`, số đòn trung bình để hạ
quái và số đòn trung bình để quái hạ nhân vật đều nằm trong khoảng khai báo trong
`Balance_Table` cho mốc cấp và phái đó.

**Validates: Requirements 6.6**

### Property 45: DPS trung bình mỗi phái không lệch quá 25% so với trung bình 6 phái

*Với mọi* mốc cấp trong {10, 20, 30, 40, 50, 60} và mọi phái trong 6 phái, độ lệch tương đối
giữa DPS trung bình của phái đó và DPS trung bình của cả 6 phái ở cùng cấp không vượt quá
`DPS_BALANCE_TOLERANCE` (25%).

**Validates: Requirements 6.7**

### Property 46: Dữ liệu cân bằng không hợp lệ luôn bị phát hiện

*Với mọi* bảng số liệu cân bằng (hợp lệ hoặc bị chèn lỗi ngẫu nhiên gồm giá trị âm, không phải
số hữu hạn, hoặc không tăng dần theo cấp ở bảng yêu cầu tăng dần), `validateBalanceData` trả về
danh sách lỗi rỗng khi và chỉ khi dữ liệu không vi phạm bất kỳ ràng buộc nào trong số đó.

**Validates: Requirements 6.9**

### Property 47: Thay đổi số liệu cân bằng không làm đổi dữ liệu nhân vật đã lưu

*Với mọi* `CharacterRecord` đã lưu và mọi bộ hằng số `Balance_Table` khác nhau đang hiệu lực
khi đọc lại, cấp, túi đồ và trang bị đọc ra từ `CharacterRecord` đó không đổi.

**Validates: Requirements 6.10**

### Property 48: Auto_Approach bắt đầu đúng khi hành động mong muốn ngoài tầm

*Với mọi* loại hành động (đánh thường, dùng kỹ năng, nói chuyện NPC) và mọi khoảng cách lớn hơn
tầm yêu cầu của hành động đó, gửi lệnh tương ứng sẽ tạo một `ApproachState` với đúng mục tiêu,
loại hành động và tầm cần tới; khi mô phỏng đủ số tick để vào đúng tầm đó, hành động gốc (đánh
thường/kỹ năng nếu đủ điều kiện hồi chiêu và linh lực/mở hội thoại) được thực hiện tự động và
`ApproachState` kết thúc.

**Validates: Requirements 7.1, 7.2, 7.10**

### Property 49: Auto_Approach di chuyển giống hệt input di chuyển thật

*Với mọi* vị trí người chơi và mục tiêu, quãng đường đi được trong một tick khi `AutoApproachSystem`
điều khiển di chuyển về phía mục tiêu bằng quãng đường đi được khi người chơi tự gửi input di
chuyển theo cùng hướng, dùng cùng hàm mô phỏng di chuyển (`applyMoveInput`).

**Validates: Requirements 7.3**

### Property 50: Auto_Approach bị huỷ đúng khi gặp bất kỳ điều kiện dừng nào

*Với mọi* `ApproachState` đang chạy, nó bị huỷ ngay khi xảy ra bất kỳ điều kiện nào trong tập:
người chơi gửi input di chuyển thật (7.4); mục tiêu chết, biến mất hoặc vượt quá 200 m (7.6);
hoặc người chơi vào vùng an toàn trong khi mục tiêu là địch không đánh được tại đó, trong
trường hợp này chuyển sang đánh thường thay vì chỉ huỷ (7.7). Ngoài các điều kiện này,
`ApproachState` không tự huỷ.

**Validates: Requirements 7.4, 7.6, 7.7**

### Property 51: Choáng hoặc trói tạm dừng Auto_Approach mà không huỷ

*Với mọi* `ApproachState` đang chạy, trong khoảng thời gian người chơi bị choáng hoặc bị trói,
vị trí người chơi do Auto_Approach gây ra không đổi (không di chuyển) nhưng `ApproachState` vẫn
tồn tại; ngay khi hiệu ứng kết thúc, việc di chuyển về phía mục tiêu tiếp tục.

**Validates: Requirements 7.5**

### Property 52: Kẹt đường quá 5 giây huỷ Auto_Approach với đúng thông báo

*Với mọi* tình huống không có đường đi khả thi tới tầm mục tiêu (bị chướng ngại bao vây), nếu
quãng đường di chuyển được trong 5 giây liên tục dưới ngưỡng phát hiện kẹt, `ApproachState` bị
huỷ và người chơi nhận thông báo "Không tới được mục tiêu".

**Validates: Requirements 7.8**

### Property 53: Đang ngự kiếm luôn từ chối Auto_Approach tới địch mặt đất

*Với mọi* người chơi đang bay (ngự kiếm) và mọi mục tiêu là đơn vị đứng trên mặt đất, gọi
`AutoApproachSystem.start` luôn trả về từ chối (không tạo `ApproachState`) và người chơi nhận
được thông báo tương ứng.

**Validates: Requirements 7.12**

### Property 54: Không ai nằm trong Collider sau khi giải quyết va chạm

*Với mọi* vị trí xuất phát (kể cả nằm trong hoặc chạm biên một hay nhiều Collider, bao gồm
Collider công trình quảng trường và Collider cây/vật cứng mới) của Player hoặc Monster, sau khi
`resolveCollisions` xử lý, vị trí kết quả không nằm trong bất kỳ Collider nào đang chặn ở độ cao
chân hiện tại, và hướng dịch chuyển luôn theo pháp tuyến của bề mặt bị chạm (trượt dọc vật thể
chứ không bị đẩy ngược lại hướng đi ban đầu).

**Validates: Requirements 8.1, 8.4, 8.7**

### Property 55: Collider cây sinh ra đúng một-một với TreeSpot thân cứng

*Với mọi* `TreeSpot` thuộc nhóm loài thân cứng (thông, trúc, đá lớn) trả về bởi
`computeVegetationSpots`, có đúng một `Collider` hình tròn tương ứng với tâm trùng vị trí cây và
bán kính tỉ lệ thuận với `scale` của cây đó.

**Validates: Requirements 8.2**

### Property 56: Client và server tính vị trí cây giống hệt nhau

*Với mọi* `Heightfield` (seed địa hình), gọi `computeVegetationSpots` nhiều lần hoặc từ hai nơi
gọi khác nhau (mô phỏng client và server) trên cùng `Heightfield` luôn trả về cùng một danh sách
vị trí, loài và tỉ lệ — hàm xác định (deterministic) tuyệt đối.

**Validates: Requirements 8.3**

### Property 57: Quái bị kẹt quá 3 giây luôn thoát khỏi bế tắc

*Với mọi* tình huống Monster bị Collider chặn hoàn toàn đường tới mục tiêu, nếu quãng đường di
chuyển được trong 3 giây liên tục dưới ngưỡng phát hiện kẹt, Monster đổi hướng di chuyển hoặc
bắt đầu quay về điểm sinh ngay sau đó — không bao giờ đứng yên vô thời hạn.

**Validates: Requirements 8.8**

### Property 58: Monster không spawn hoặc respawn trong Collider

*Với mọi* lần sinh hoặc hồi sinh Monster tại một `SpawnZone`, vị trí được chọn không nằm trong
bất kỳ `Collider` nào.

**Validates: Requirements 8.6**

### Property 59: Camera không bao giờ nằm trong Collider, ở mọi góc và mức zoom

*Với mọi* góc xoay camera, mức zoom, và cấu hình Collider xung quanh người chơi, sau khi
`cameraController` điều chỉnh vị trí camera theo tia nhìn, camera luôn nằm ngoài mọi Collider và
cách điểm nhìn tối thiểu 1,5 m; nếu tia nhìn bị Collider cắt, camera được kéo về ngay trước điểm
cắt gần nhất (không xa hơn khoảng cách mong muốn ban đầu).

**Validates: Requirements 8.9, 8.12**

### Property 60: Vật cản giữa camera và nhân vật được làm mờ đúng khi che khuất ở khoảng cách tối thiểu

*Với mọi* tình huống camera đã ở khoảng cách tối thiểu 1,5 m mà Collider vẫn còn che giữa camera
và điểm nhìn, vật thể (cây/công trình) tương ứng với Collider đó được giảm độ đục (opacity);
khi không còn che khuất, độ đục trở lại bình thường.

**Validates: Requirements 8.10**

### Property 61: Bay đủ cao luôn vượt qua Collider, đáp đúng trên mặt có floor

*Với mọi* `Collider` và mọi độ cao chân (`feetY`), `blocks(collider, feetY)` trả về false khi
`feetY` từ `collider.top` trở lên (bay/ngự kiếm qua trên); với mọi `Collider` có `floor: true`,
`floorAt` trả về đúng `top` của nó làm mặt đứng được khi `feetY` nằm trong khoảng `STEP_UP` phía
dưới `top`.

**Validates: Requirements 8.11**


## Error Handling

Theo đúng mẫu lỗi hiện có trong `server/combat.ts` (`useSkill` trả `string | null` là lý do lỗi)
và `server/items.ts` (`notify(p, text, 'fail')`), mọi lỗi mới đều trả về qua kênh đã có, không
thêm cơ chế lỗi mới:

- **Sect_Resource không đủ** (2.4): `useSkill` trả chuỗi lỗi `"Không đủ {tên tài nguyên}."` thay
  vì ném ngoại lệ — client hiển thị bằng `combatUi.flashMessage` đã có.
- **Deployable/Summon vượt giới hạn**: không phải lỗi cho người chơi — xử lý âm thầm bằng cách
  xoá cái cũ nhất (2.8) hoặc từ chối tạo thêm (3.3) kèm `notify` ngắn, không chặn hành động.
- **Nhặt đồ khi túi đầy** (4.6): dùng lại thông báo `"Túi đầy, không nhặt được..."` đã có trong
  `ItemSystem.give`, không ném lỗi — `GroundDrop` giữ nguyên để thử lại sau khi dọn túi.
- **Tranh chấp nhặt đồ cùng tick** (4.11): yêu cầu thứ hai thất bại âm thầm (giống tìm vật
  không tồn tại), không coi là lỗi hệ thống vì đây là hành vi dự kiến khi tranh chấp.
  Xử lý tuần tự vốn có của `World.step()` đảm bảo không có race condition thật (Node.js đơn
  luồng) — không cần cơ chế khoá bổ sung.
  Bất biến cần giữ: **tổng số lượng vật phẩm không được tăng lên** do tranh chấp (Property 24
  mở rộng sang trường hợp 2 yêu cầu đồng thời).
- **Auto_Approach không tới được mục tiêu** (7.8): `AutoApproachSystem.cancel` gửi `notice` với
  thông báo cố định "Không tới được mục tiêu.", không phải lỗi giao thức.
- **Kỹ năng Auto_Approach-rồi-tung nhưng hết hồi chiêu/mana khi vào tầm** (7.2): khi vào đúng
  tầm, hệ thống gọi lại chính xác luồng kiểm tra hiện có của `useSkill`; nếu `useSkill` trả lỗi
  tại thời điểm đó, lỗi được gửi như bình thường, không coi là lỗi của Auto_Approach — approach
  vẫn coi là hoàn thành vì mục tiêu "vào tầm" đã đạt.
- **Dữ liệu cân bằng không hợp lệ** (6.9): `validateBalanceData()` không ném ngoại lệ khi server
  khởi động — nó là hàm thuần trả về danh sách lỗi, được gọi trong một bài kiểm thử
  (`tests/balance.test.ts`) làm cho CI đỏ nếu có lỗi dữ liệu, tránh để lỗi cân bằng lọt vào bản
  chạy thử.
- **Server khởi động lại giữa lúc ghi Save_Data**: không có thay đổi — các trường mới
  (`sectRes`, `karma`) đi theo đúng cơ chế sao lưu file hỏng đã làm ở Milestone 5
  (`server/characterStore.ts`), không cần cơ chế an toàn riêng.

## Testing Strategy

**Cách tiếp cận**: giữ nguyên hai tầng kiểm thử đã dùng xuyên suốt dự án —
`tests/*.test.ts` chạy bằng `vitest`, phần lớn test chiến đấu/xã hội hiện có nối qua WebSocket
thật tới một `World` chạy trong tiến trình test (xem `tests/helpers.ts`). Việc này tiếp tục
được dùng cho các tính năng có tương tác nhiều hệ thống (Summon, Deployable, Ground_Drop, Karma,
Auto_Approach), vì chúng cần `World.step()` thật để kiểm tra hành vi theo tick.

**Thư viện property-based testing**: dự án dùng TypeScript + Vitest; chọn
[`fast-check`](https://fast-check.dev/) (thư viện PBT phổ biến nhất cho TypeScript/JavaScript,
tích hợp thẳng với Vitest qua `fc.assert(fc.property(...))`), **không tự viết bộ sinh dữ liệu
ngẫu nhiên từ đầu**. Mỗi property ở trên tương ứng với đúng một bài kiểm thử `fast-check`,
chạy tối thiểu 100 lần lặp (`{ numRuns: 100 }`), có tag tham chiếu property trong chú thích:

```ts
// Feature: gameplay-polish-pre-deploy, Property 3: Sect_Resource luôn trong [0, max]
test('sect resource stays within [0, max]', () => {
  fc.assert(
    fc.property(fc.constantFrom(...SECTS), fc.array(resourceOpArb, { minLength: 1, maxLength: 50 }), (sect, ops) => {
      // ...áp lần lượt ops lên SectResourceSystem, kiểm tra 0 <= value <= sect.resource.max sau mỗi bước
    }),
    { numRuns: 100 },
  );
});
```

**Phân nhóm theo file** (mỗi hệ thống một file test mới, theo đúng mẫu `tests/forge.test.ts`,
`tests/guild.test.ts` đã có):

| File | Phủ Property | Cách kiểm |
|---|---|---|
| `tests/sectResource.test.ts` | 3, 4, 6, 7, 8, 9, 10 | Property test thuần (không cần WebSocket) cho `SectResourceSystem`/`DeployableManager`; vài ví dụ qua WebSocket cho tích hợp kỹ năng thật. |
| `tests/summons.test.ts` | 11–20 | Property test cho `SummonManager`/`isHostile` mới; ví dụ qua WebSocket cho việc dùng kỹ năng Chiêu Hồn/Phân Thân thật tạo Summon chiến đấu được. |
| `tests/loot.test.ts` | 21–29 | Property test thuần cho `canSee`/`canPickup`/chia tổ đội; ví dụ qua WebSocket cho giết quái → nhặt đồ → túi đúng. |
| `tests/karma.test.ts` | 31–40 | Property test thuần cho `shared/karma.ts`; ví dụ qua WebSocket cho một cặp PK thật dẫn tới rơi đồ. |
| `tests/balance.test.ts` | 2, 41–47 | Property test + kiểm tra dữ liệu tĩnh (ví dụ) cho `shared/balance.ts`, `shared/data/*`. |
| `tests/autoApproach.test.ts` | 48–53 | Property test cho `AutoApproachSystem` chạy trực tiếp trên `World` (không cần WebSocket vì cần kiểm soát tick chính xác); có thể thêm 1-2 ví dụ WebSocket cho luồng người dùng thật. |
| `tests/colliders.test.ts` | 54–61 | Mở rộng `tests/shared.test.ts` hiện có: property test thuần cho `shared/structures.ts` (giờ gồm cả Collider cây) và `shared/world/vegetationLayout.ts`. |

**Unit test (ví dụ cụ thể)** — dùng cho các tiêu chí được prework đánh giá là `example`, không
phù hợp PBT:

- Đếm/kiểm tra cấu hình dữ liệu tĩnh: số Zone ≥ 8 với ≥2 mỗi cảnh giới (1.1), ≥14 Monster mới
  (1.2), thủ lĩnh mỗi cảnh giới từ Trúc Cơ (1.3), ≥40 nhiệm vụ (1.4), đồ thị nhiệm vụ liên thông
  qua `requires` giữa các Zone kế tiếp (1.5), trang bị bậc 4–6 đủ ô/phái (1.7), công thức mới
  (1.8), mốc mở kỹ năng 21–60 (1.9), bảng cường hoá đủ +1 đến +10 mọi bậc (6.5).
- Click trái chỉ chọn mục tiêu, không tự di chuyển (7.9) — test DOM/sự kiện client đơn giản.
- Ghi log Karma/rơi đồ PK đúng tham số (5.10) — mock `server/logger.ts`, kiểm tra lời gọi.

**Không kiểm bằng test tự động** (đã nêu lý do trong prework), cần kiểm thủ công/qua review khi
triển khai:

- Hiệu năng client ≥30fps đồ hoạ Thấp (1.11) — đo bằng trình duyệt thật.
- Server-authoritative tuyệt đối cho hiệu ứng Sect_Resource/Deployable (2.10) — review code,
  không có đường dẫn nào trong giao thức hiện tại cho phép client gửi giá trị ảnh hưởng kết quả.
- Không lưu Ground_Drop khi thoát game (4.14, nửa sau trùng Property 30) — review schema
  `CharacterRecord` không có trường Ground_Drop.
- Đọc hằng số cân bằng từ `shared/` thay vì hard-code (6.1) — review code, tiếp tục theo đúng
  kiến trúc đã có.
- Công cụ CLI in bảng cân bằng (6.8) — smoke test "chạy không lỗi" là đủ, không cần property.
- Ngân sách tick va chạm 0,5 ms/Player/tick ở 100 Player (8.5) — đo bằng benchmark thủ công
  (`console.time` quanh `resolveCollisions` với N người giả lập), không phải property đúng-sai.
- Animation chạy + hiển thị đường dẫn Auto_Approach (7.11) — kiểm bằng mắt trong trình duyệt,
  giống cách các milestone trước xác nhận hiệu ứng hình ảnh.
- Luật PK giữa cùng tổ đội/bang không đổi (5.12) — đã phủ bởi test hồi quy hiện có của
  `playersHostile`, không cần thêm.

**Cân bằng unit test vs property test**: theo đúng nguyên tắc của dự án — property test lo phần
"đúng với mọi input", unit test lo các mốc cụ thể (ví dụ: đúng 9 nhiệm vụ cũ cộng nhiệm vụ mới
phải ≥ 40) và các điểm tích hợp giữa hệ thống mới với `World` (ví dụ một bài test WebSocket đầy
đủ cho "giết quái bằng Summon → đồng đội trong tổ đội nhận chia kinh nghiệm và đồ rơi đúng tổ
đội" kết hợp cả Summon lẫn Loot System thật).

---

# Mở rộng lần 2: Boss thế giới, nhiệm vụ ngày, thú cưỡi/linh thú, Đạo & kỹ năng, lưu trữ (Yêu cầu 9–13)

Phần này nối tiếp thiết kế Yêu cầu 1–8 ở trên, **không thay đổi** các hệ thống đã mô tả. Bốn
nhóm lối chơi mới (9–12) và nhóm lưu trữ (13) đều theo đúng mẫu "mỗi hệ thống một class nhỏ,
`World` điều phối, logic thuần nằm trong `shared/`, kiểm thử tự động qua `vitest` + `fast-check`".

## Architecture (bổ sung)

```mermaid
flowchart TB
    subgraph Server2["Server (bổ sung)"]
        World2["World (tick 30 Hz + nhịp Server_Time)"]
        Clock["ServerClock (mới) — Server_Time, Daily_Reset, Boss_Schedule"]
        Boss["BossSystem (mới)"]
        Daily["DailySystem (mới)"]
        Ach["AchievementSystem (mới)"]
        Mounts["MountSystem (mới)"]
        Pets["SpiritPetSystem (mới)"]
        Skills2["SkillSystem (mới) — Dao_Path, Skill_Level"]
        ServerState["ServerStateStore (mới, bảng SQLite)"]
    end
    subgraph Shared2["shared/ (bổ sung, hàm thuần)"]
        BossData["data/worldBosses.ts (Boss_Schedule)"]
        DailyData["data/dailyQuests.ts"]
        AchData["data/achievements.ts"]
        MountData["data/mounts.ts, data/spiritPets.ts"]
        DaoData["data/sects.ts (+ Dao_Path), data/skills.ts (slot 6–8, scaling)"]
        SkillCalc["skillScaling.ts (hệ số/hồi chiêu theo Skill_Level)"]
        TimeCalc["serverTime.ts (mốc lịch thuần theo múi giờ)"]
    end

    Clock --> Boss & Daily
    World2 --> Boss & Daily & Ach & Mounts & Pets & Skills2
    Boss --> BossData
    Boss -. "Contribution từ Summon" .-> Summons
    Boss --> Loot
    Skills2 --> SkillCalc & DaoData
    Mounts --> MountData
    Pets --> MountData
    World2 -- lưu per-character --> CharStore["CharacterStore (+trường mới)"]
    Boss -- lưu toàn server --> ServerState
```

Điểm tích hợp chính với các hệ thống đã có:

- **`ServerClock`**: một đồng hồ duy nhất cấp `Server_Time` (theo múi giờ cấu hình, mặc định
  `Asia/Ho_Chi_Minh`). `World.step()` gọi `clock.tick(nowMs)` mỗi vòng; `ServerClock` phát các
  sự kiện mốc (`onBossCue`, `onBossSpawn`, `onDailyReset`) cho `BossSystem`/`DailySystem`. Các
  hàm tính mốc thuần (cho và trả `Date`/epoch) nằm ở `shared/serverTime.ts` để kiểm thử được mà
  không cần đồng hồ thật.
- **`BossSystem`** tái dùng `Monster`/`MonsterManager` để World_Boss là một `Monster` đặc biệt
  (`boss: true`, cờ `worldBoss`) nên combat/aggro/snapshot dùng lại nguyên vẹn; nó chỉ thêm theo
  dõi `Contribution`, leash 40 m, chia thưởng qua `LootSystem` (Yêu cầu 9.14 dùng
  `dropChance`/`goldRange` như mục 4).
- **`SkillSystem`** chen vào đúng chỗ `CombatSystem.useSkill` đọc `SkillDef`: trước khi áp hiệu
  ứng, nhân hệ số theo `Skill_Level` (hàm thuần `shared/skillScaling.ts`) và kiểm tra kỹ năng Đạo
  có thuộc `Dao_Path` đã chọn không.
- **`SpiritPetSystem`** cộng chỉ số vào `computeStats` qua một nguồn bonus phụ (giống cách trang
  bị cộng `StatBonus`), nên không cần nhánh mới trong công thức chiến đấu.

## Components and Interfaces (Yêu cầu 9–13)

### 9. World_Boss (`server/boss.ts`, `shared/serverTime.ts`, `shared/data/worldBosses.ts`)

**`shared/serverTime.ts`** (thuần, kiểm thử được):

```ts
export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';
/** Các mốc xuất hiện kế tiếp (epoch ms) của một mục lịch, tính từ "now" theo múi giờ. */
export function nextBossSpawns(now: number, times: string[], tz: string): number[];
/** Mốc Daily_Reset gần nhất đã qua trước "now" (epoch ms). */
export function lastDailyReset(now: number, hhmm: string, tz: string): number;
/** "now" có nằm trong [spawn, spawn+durationSec) của một mốc nào không, trả mốc spawn nếu có. */
export function activeBossWindow(now: number, times: string[], durationSec: number, tz: string): number | null;
```

**`shared/data/worldBosses.ts`** khai báo `Boss_Schedule` (Yêu cầu 9.1, 9.2):

```ts
export interface WorldBossDef {
  id: string;
  monsterId: string;      // trỏ tới MonsterDef (boss: true) trong data/monsters.ts
  realmId: string;        // cảnh giới → cấp tối thiểu nhận thưởng
  zoneId: string;
  spawn: { x: number; z: number };
  level: number;          // 15 | 30 | 45 | 60
  times: string[];        // ['12:00','19:00'] theo Server_Time
  rewardTiers: BossRewardTier[]; // 3 bậc: [1..3], [4..10], còn lại
}
export const BOSS_DURATION_SEC = 1800;      // 30 phút (9.6)
export const BOSS_CUE_OFFSETS_SEC = [600, 300, 60]; // 10/5/1 phút (9.3)
export const BOSS_LEASH_M = 40;             // 9.19
export const BOSS_CONTRIB_MIN_PCT = 0.005;  // 0,5% HP tối đa (9.12)
export const BOSS_CONTRIB_DROP_SEC = 60;    // 9.18
export const BOSS_CONTRIB_FAR_M = 100;      // 9.18
export const BOSS_REWARD_DAILY_CAP = 2;     // 9.15
export const BOSS_OVERLEVEL_GOLD_ONLY = 10; // 9.17
```

**`server/boss.ts`** — `BossSystem` (theo mẫu `MonsterManager`):

```ts
export interface Contribution { dmg: number; healEff: number; dmgTaken: number; lastTick: number; }
export class BossSystem {
  private active = new Map<string, { bossId: string; monster: Monster; spawnMs: number; contrib: Map<number, Contribution>; }>();
  update(nowMs: number, tick: number, world: CombatWorld): void; // cue/spawn/despawn/leash/contrib-decay
  addContribution(bossId: string, playerId: number, kind: 'dmg'|'healEff'|'dmgTaken', amount: number, tick: number): void; // 9.8, 9.9
  onBossKilled(bossId: string, tick: number): void; // 9.11–9.14: xếp hạng, lọc ngưỡng/cấp, chia thưởng độc lập
  restoreAfterRestart(nowMs: number): void;          // 9.7: dựng lại boss với thời gian còn lại nếu chưa bị hạ
}
```

Luồng đóng góp (Yêu cầu 9.8/9.9): `CombatSystem` khi áp sát thương/hồi máu lên một đơn vị là
World_Boss (hoặc do boss gây lên Player) gọi `boss.addContribution(...)`; sát thương của `Summon`
quy về `ownerId` (đã có cơ chế quy chủ ở mục 3). `effectiveHeal` = phần hồi thực sự bù HP đã mất
(không tính overheal) để tránh lạm dụng (9.8). Xếp hạng và chia thưởng độc lập người kết liễu và
tổ đội (9.11, 9.13): sắp `contrib` giảm dần, lọc `dmg-weight` theo công thức
`dmg*1 + healEff*1 + dmgTaken*0.5`, loại ai dưới `BOSS_CONTRIB_MIN_PCT` (9.12) và ai dưới cấp tối
thiểu cảnh giới (9.16); ai trên cấp boss > 10 chỉ nhận vàng (9.17); ai đã đạt `BOSS_REWARD_DAILY_CAP`
trong ngày (đọc từ `Save_Data`) bị bỏ qua kèm thông báo (9.15). Thưởng vật phẩm tạo `GroundDrop`
riêng từng người qua `LootSystem` với `questOnly=[playerId]` để chỉ người đó thấy/nhặt (9.14).

Leash (9.19): mỗi tick nếu `dist(monster, spawn) > BOSS_LEASH_M` thì kéo về `spawn`, **giữ nguyên
HP và Contribution**. Rớt đóng góp (9.18): `addContribution` cập nhật `lastTick`; mỗi tick xoá
entry nếu `tick-lastTick > 60s` hoặc người chơi cách boss > 100 m.

**Giao thức/Client (9.20, 9.21)**: xem mục "Giao thức (Yêu cầu 9–13)". HUD boss (thanh máu lớn +
bảng xếp hạng 10 hạng + hạng của mình) và lịch boss trong ngày đọc từ dữ liệu server gửi; vẽ lại
bằng DOM như các cửa sổ HUD hiện có, không có logic quyết định phía client.

### 10. Daily_Quest, Achievement, Title (`server/daily.ts`, `server/achievement.ts`)

**`shared/data/dailyQuests.ts`** và **`shared/data/achievements.ts`** khai báo dữ liệu thuần:

```ts
export type DailyGoal =
  | { kind: 'kill'; monsterId: string; count: number }
  | { kind: 'collect'; itemId: string; count: number }
  | { kind: 'worldboss'; count: number }     // tham gia hạ boss với Contribution đủ điều kiện
  | { kind: 'pvp'; count: number };
export interface DailyQuestDef { id: string; realmId: string; goal: DailyGoal; }
export const DAILY_RESET = '05:00';  // 10.2
export const DAILY_COUNT = 5;        // 10.2
export const DAILY_MIN_LEVEL = 10;   // 10.2

export interface AchievementDef {
  id: string;
  group: 'level'|'kills'|'enhance'|'guild'|'worldboss'|'quest'|'daily';
  threshold: number;
  reward?: { items?: {id:string;n:number}[]; gold?: number };
  titleId?: string;   // Title mở kèm, nếu có
}
```

**`server/daily.ts`** — `DailySystem`:

```ts
export class DailySystem {
  onServerReset(nowMs: number): void;                 // 10.2: cấp 5 Daily_Quest mới cho người online, xoá cái cũ
  ensureForPlayer(p: PlayerSession, nowMs: number): void; // 10.3: nạp sau reset mà chưa có danh sách ngày đó
  onKill(p: PlayerSession, monsterId: string): void;  // tiến độ kill
  onCollect(p: PlayerSession, itemId: string): void;  // tiến độ collect
  onBossReward(p: PlayerSession): void;               // tiến độ worldboss
  onPvpWin(killer: PlayerSession, victim: PlayerSession, tick: number): void; // 10.6/10.7 (dedup 10 phút)
  private complete(p: PlayerSession, def: DailyQuestDef): void; // 10.8 thưởng; 10.9 rương đủ 5; 10.10 túi đầy → GroundDrop
}
```

PvP win (10.6/10.7): tính 1 khi giết Player **không phải Innocent_Player** hoặc đối thủ trong
guild war; chống lặp dùng chung bản đồ cặp 10 phút của `KarmaSystem` (mục 5) để một nạn nhân chỉ
tính một lần/10 phút. Thưởng tràn túi (10.10) tạo `GroundDrop` của riêng người đó tại chỗ đứng
(tái dùng `LootSystem` với `questOnly=[playerId]`).

**`server/achievement.ts`** — `AchievementSystem`:

```ts
export class AchievementSystem {
  check(p: PlayerSession, event: AchEvent): void;      // 10.12 đạt ngưỡng → cấp 1 lần, thưởng, mở Title
  reconcileOnLoad(p: PlayerSession): void;             // 10.13 cấp bù theo trạng thái hiện có (cấp, enhance, guild)
  setTitle(p: PlayerSession, titleId: string | null): void; // 10.14–10.16 bật/tắt, từ chối Title chưa mở
}
```

Title chỉ hiển thị, không cộng chỉ số (10.17); gửi kèm `pinfo`/snapshot trong 200 m (10.14, 10.18).
Mọi tiến độ tính từ sự kiện server (10.20), không nhận số liệu client.

### 11. Mount và Spirit_Pet (`server/mount.ts`, `server/spiritPet.ts`)

**`shared/data/mounts.ts` / `shared/data/spiritPets.ts`**:

```ts
export type Rarity = 'common' | 'rare' | 'legendary';
export interface MountDef { id: string; name: string; rarity: Rarity; speedBonusPct: number; model: string; }
export const MOUNT_SPEED = { common: 0.40, rare: 0.60, legendary: 0.80 } as const; // 11.5
export const MOUNT_MIN_LEVEL = 10, MOUNT_CAST_SEC = 1.5, MOUNT_REMOUNT_CD_SEC = 3, MOUNT_OUT_OF_COMBAT_SEC = 6;

export interface SpiritPetDef {
  id: string; name: string; model: string;
  statPerLevel: StatBonus;      // cộng theo cấp linh thú (11.14)
  support: { effect: EffectDef; cooldownSec: number; trigger: 'owner_hp_below'; value: number }; // 11.15
}
export const PET_MIN_LEVEL = 15, PET_CARRY_MAX = 10, PET_EXP_SHARE = 0.20; // 11.12, 11.17
export function petExpToNext(level: number): number { return Math.round(50 * Math.pow(level, 1.8)); } // 11.18
```

**`server/mount.ts`** — `MountSystem`: `requestMount` kiểm tra điều kiện (cấp ≥10, ngoài giao
tranh 6 s, không ngự kiếm, không dưới nước, không chết/khống chế — 11.3/11.4), vận công 1,5 s rồi
đặt trạng thái cưỡi; `onDamaged/onSkill/onAttack/onFly/onWater/onStun` buộc xuống ngay trong tick
(11.6) và chặn lên lại 3 s nếu bị buộc xuống do sát thương/khống chế (11.7). Tốc chạy cộng thêm áp
qua **cùng** `applyMoveInput` của `shared/movement.ts` bằng cách nhân hệ số `moveSpeed` (11.5, 11.9
giữ nguyên tốc ngự kiếm).

**`server/spiritPet.ts`** — `SpiritPetSystem`: chọn linh thú đi theo (cất con trước — 11.11), giới
hạn 1 theo + 10 kho (11.12/11.13), cộng chỉ số vào `computeStats` qua nguồn bonus phụ (11.14), kích
hoạt kỹ năng hỗ trợ theo điều kiện + hồi chiêu ≥30 s (11.15), giữ linh thú ngoài chiến đấu — không
target/không sát thương/không thù hận (11.16), cộng 20% kinh nghiệm chủ không trừ của chủ và lên
cấp tối đa = cấp chủ ≤60 (11.17–11.19), cất khi chủ chết và cho theo lại khi hồi sinh (11.20).

### 12. Dao_Path và Skill_System (`server/skillSystem.ts`, `shared/skillScaling.ts`)

**`shared/data/sects.ts`** thêm `daoPaths` cho mỗi phái (Yêu cầu 12.1, theo
`docs/design/01-mon-phai.md`):

```ts
export interface DaoPathDef { id: string; name: string; skillIds: [string, string, string]; } // ô 6,7,8; ô 8 = tuyệt kỹ
// SectDef thêm: daoPaths: [DaoPathDef, DaoPathDef, DaoPathDef];
```

**`shared/data/skills.ts`** mở rộng: `SkillDef.slot` nhận thêm 6/7/8, thêm `daoId?: string` cho kỹ
năng Đạo và `unlockLevel` 31/38/46 (12.2). `SkillDef` giữ **hệ số gốc**; hệ số thực tế theo cấp do
`shared/skillScaling.ts` tính:

```ts
export const SKILL_LEVEL_MAX = 10;
export function maxSkillLevel(charLevel: number): number { return Math.min(10, Math.ceil(charLevel / 6)); } // 12.9
export function skillCoefMul(skillLevel: number): number { return 1 + 0.04 * (skillLevel - 1); }            // 12.10
export function skillCooldownMul(skillLevel: number): number {                                              // 12.11
  return 1 - 0.05 * [4, 7, 10].filter((m) => skillLevel >= m).length; // tối đa −15%
}
export function skillUpgradeCost(newLevel: number, charLevel: number): number { return 20 * newLevel * charLevel; } // 12.8
export function skillResetCost(charLevel: number, times: number): number { return times === 0 ? 0 : 200 * charLevel; } // 12.16
```

**`server/skillSystem.ts`** — `SkillSystem`:

```ts
export class SkillSystem {
  chooseDao(p: PlayerSession, daoId: string): string | null;   // 12.3/12.4
  upgrade(p: PlayerSession, skillId: string): string | null;   // 12.8/12.9
  switchDao(p: PlayerSession, daoId: string): string | null;   // 12.15 (dùng 1 Tay_Tuy_Dan), 12.17/12.18
  resetPoints(p: PlayerSession): string | null;                // 12.16/12.17
  effective(p: PlayerSession, skill: SkillDef): { coef: number; cooldown: number }; // dùng trong useSkill
  grantPointOnLevel(p: PlayerSession): void;                   // 12.6 (1 điểm mỗi cấp từ 2→60)
}
```

Bất biến trung tâm (12.19): `skillPointsUnspent + Σ(skillLevel-1 của mọi kỹ năng đã mở) === charLevel - 1`
sau **mọi** thao tác. `SkillSystem` kiểm tra bất biến này sau mỗi thao tác (và test property hóa nó).
Giữ nguyên theo `Skill_Level`: thời lượng khống chế, linh lực tiêu hao, lượng Sect_Resource, giới
hạn Deployable/Summon (12.12) — `skillScaling` chỉ nhân các hiệu ứng `damage/heal/shield/dot/hot`.
Đổi Đạo/đặt lại xoá Deployable + Summon do kỹ năng Đạo cũ tạo (12.18) qua
`DeployableManager.removeAllOf`/`SummonManager.removeAllOf` lọc theo nguồn kỹ năng.

**Client (12.20)**: cửa sổ kỹ năng hiển thị 3 Dao_Path, kỹ năng mở/chưa mở kèm cấp mở, `Skill_Level`,
`Skill_Point` còn lại, chi phí nâng; thanh phím tắt mở rộng **8 ô** (ô 0 đánh thường ẩn, ô 1–5 cơ
bản, ô 6–8 kỹ năng Đạo đã chọn). Đây là mở rộng `client/src/ui/hud.ts` hiện chỉ dựng 6 ô.

### 13. Lưu trữ mở rộng (`server/characterStore.ts`, `server/db.ts`, `server/serverState.ts`)

- `CharacterRecord` thêm các trường mới (xem Data Models) với giá trị mặc định khi thiếu (13.4),
  theo đúng mẫu `migrateRecord` hiện có.
- Trạng thái toàn server (mốc boss đã spawn/hạ/rời trong ngày) lưu bảng SQLite mới qua một
  `Schema_Migration` số 4 (13.2) — `server/serverState.ts` bọc đọc/ghi bảng này.
- `migrateRecord` loại id không còn trong `shared/data/` (13.5): bỏ Daily_Quest/Achievement/Title/
  Mount/Spirit_Pet/Dao/kỹ năng lạ, hoàn `Skill_Point` cho kỹ năng bị loại, ghi log cảnh báo.
- Sửa `Skill_Level` ngoài [1,10] hoặc bất biến 12.19 sai → đặt lại Skill_Point miễn phí + log (13.6).
- Mọi yêu cầu client mới kiểm tra quyền sở hữu id và dùng giới hạn tần suất input hiện có (13.8).

## Data Models (Yêu cầu 9–13)

### Mở rộng `CharacterRecord`

```ts
interface CharacterRecord {
  // ...trường hiện có + sectRes, karma (Yêu cầu 1–8)
  daily: { date: string; quests: { id: string; progress: number; done: boolean }[]; chestClaimed: boolean }; // 10
  achievements: string[];        // id đã đạt (10)
  title: string | null;          // Title đang bật (10)
  mounts: string[];              // Mount sở hữu (11)
  pets: { id: string; level: number; exp: number }[];  // kho linh thú ≤10 (11)
  activePet: string | null;      // linh thú đang theo (11)
  dao: string | null;            // Dao_Path đã chọn (12)
  skillLevels: Record<string, number>; // Skill_Level theo id kỹ năng đã mở (12)
  skillPoints: number;           // Skill_Point chưa tiêu (12)
  skillResets: number;           // số lần đã đặt lại (12.16)
  bossRewards: { date: string; count: number }; // số lần nhận thưởng boss trong ngày (9.15)
}
```

Tất cả trường mới có mặc định rỗng/0 khi file cũ thiếu (13.4); `skillPoints` mặc định = `level-1`,
`skillLevels` = 1 cho mọi kỹ năng đã mở theo cấp.

### Bảng SQLite mới (Schema_Migration #4)

```sql
CREATE TABLE server_state (
  key   TEXT PRIMARY KEY,   -- ví dụ 'boss:<bossId>:<spawnMs>'
  value TEXT NOT NULL        -- JSON: { state: 'spawned'|'killed'|'left', at }
);
```

`server/db.ts` thêm phần tử thứ 4 vào mảng `MIGRATIONS` (chỉ **thêm**, không sửa bước cũ — đúng
quy tắc file). Vì `MIGRATIONS.length` thành 4, cơ chế sao lưu `game.db.before-v4-...` chạy tự động
trước khi nâng cấp, giữ nguyên accounts/characters/guilds/guild_wars (13.3).

### Dữ liệu `shared/` mới

| File | Kiểu chính | Mục đích |
|---|---|---|
| `shared/serverTime.ts` | hàm mốc lịch thuần | Server_Time, Daily_Reset, cửa sổ boss (9, 10, 13.10) |
| `shared/data/worldBosses.ts` | `WorldBossDef`, hằng số boss | Boss_Schedule (9) |
| `shared/data/dailyQuests.ts` | `DailyQuestDef`, `DailyGoal` | Daily_Quest (10) |
| `shared/data/achievements.ts` | `AchievementDef` | Achievement + Title (10) |
| `shared/data/mounts.ts` | `MountDef` | Mount (11) |
| `shared/data/spiritPets.ts` | `SpiritPetDef`, `petExpToNext` | Spirit_Pet (11) |
| `shared/skillScaling.ts` | hàm hệ số/hồi chiêu/chi phí | Skill_Level (12) |
| `shared/data/sects.ts` (+`daoPaths`), `shared/data/skills.ts` (slot 6–8) | `DaoPathDef` | Dao_Path (12) |

## Giao thức (Yêu cầu 9–13, bổ sung `shared/protocol.ts`)

```ts
// Client → Server
| { t: 'mount'; id: string } | { t: 'dismount' }
| { t: 'pet'; id: string | null }           // chọn/cất linh thú
| { t: 'title'; id: string | null }         // bật/tắt Title
| { t: 'dao'; id: string }                   // chọn Dao_Path
| { t: 'skillup'; id: string }               // nâng Skill_Level
| { t: 'daoswitch'; id: string }             // đổi Đạo bằng Tẩy Tủy Đan
| { t: 'skillreset' }
| { t: 'claimBoss'; bossId: string }         // (nếu thưởng cần xác nhận; mặc định tự phát)

// Server → Client (mở rộng 'snap' và thông tin người chơi)
boss?: { id: string; name: string; hp: number; maxHp: number; top: [number, number][]; myRank: number | null }; // 9.20
bossSchedule?: { id: string; name: string; zone: string; nextMs: number }[]; // 9.21
// pinfo / unit tuple thêm: title?: string; mount?: string; pet?: string;
// SelfCombat thêm: skillPoints, dao, skillLevels, daily (tiến độ), achievements đã đạt
```

Các trường này nằm trong lần tăng `PROTOCOL_VERSION` → **6** (chung với Yêu cầu 1–8).

## Correctness Properties (Yêu cầu 9–13)

Tiếp nối đánh số từ Property 61 ở trên. Sau prework, các property là hệ quả trực tiếp của nhau
đã được gộp: toàn bộ luật chia thưởng boss (9.11/9.12/9.13/9.16/9.17) gộp thành một property tham
số hóa theo thứ hạng và chênh cấp; tập điều kiện lên Mount (11.3/11.4) gộp làm một; tập điều kiện
từ chối chọn/đổi Đạo và dọn dẹp Deployable/Summon (12.5/12.17/12.18) gộp làm một; ba quy tắc
Title (10.14/10.15/10.16) gộp thành một bất biến trạng thái Title; bất biến điểm kỹ năng (12.19)
giữ riêng vì nó là bất biến trung tâm được mọi thao tác khác tham chiếu.

### Property 62: Thông báo boss phát đúng mốc 10/5/1 phút

*Với mọi* thời điểm `now` và mục Boss_Schedule, hệ thống phát đúng một thông báo tại mỗi mốc
`spawn − {600, 300, 60}` giây và đúng một thông báo lúc `spawn`, không phát trùng và không bỏ sót.

**Validates: Requirements 9.3**

### Property 63: Mỗi mục lịch chỉ có tối đa một World_Boss sống

*Với mọi* chuỗi tick thời gian đi qua nhiều mốc xuất hiện của cùng một mục Boss_Schedule, số
World_Boss đang sống thuộc mục đó không bao giờ vượt quá 1 (mốc kế bị bỏ qua nếu boss cũ còn sống).

**Validates: Requirements 9.5**

### Property 64: World_Boss hết 30 phút chưa bị hạ thì biến mất, không thưởng

*Với mọi* thời điểm xuất hiện và mọi `now` vượt quá `spawn + BOSS_DURATION_SEC`, nếu boss chưa bị
hạ thì nó không còn trong danh sách active và không có phần thưởng nào được phát.

**Validates: Requirements 9.6**

### Property 65: Dựng lại sau khởi động chỉ trong cửa sổ còn hiệu lực

*Với mọi* `now`, việc dựng lại World_Boss sau khởi động tạo boss khi và chỉ khi `now` nằm trong
`[spawn, spawn + BOSS_DURATION_SEC)` của một mốc và mục đó chưa bị hạ; thời gian tồn tại còn lại
bằng `spawn + BOSS_DURATION_SEC − now`.

**Validates: Requirements 9.7**

### Property 66: Contribution bằng tổng có trọng số, hồi máu chỉ tính phần hữu hiệu

*Với mọi* chuỗi sự kiện đóng góp (sát thương, hồi máu, chịu sát thương) của một Player lên một
World_Boss, điểm Contribution của Player bằng `Σdmg·1 + ΣhealEff·1 + ΣdmgTaken·0,5`, trong đó mỗi
`healEff` không vượt quá lượng HP thực sự đã mất của mục tiêu tại thời điểm hồi.

**Validates: Requirements 9.8**

### Property 67: Sát thương của Summon cộng vào Contribution của chủ

*Với mọi* sát thương do Summon của Player A gây lên World_Boss, lượng đó được cộng vào Contribution
của A và không tạo Contribution cho bản thân Summon.

**Validates: Requirements 9.9**

### Property 68: Chia thưởng boss theo thứ hạng và chênh cấp, độc lập người kết liễu và tổ đội

*Với mọi* bảng `(playerId, contribution, level)` khi một World_Boss bị hạ, tập người được thưởng
đúng bằng những người có Contribution ≥ `BOSS_CONTRIB_MIN_PCT × maxHp` và cấp ≥ cấp tối thiểu của
cảnh giới boss; bậc thưởng mỗi người được xác định bởi thứ hạng Contribution (hạng 1–3, 4–10, còn
lại); người có cấp cao hơn cấp boss quá 10 chỉ nhận phần vàng; kết quả này không phụ thuộc vào ai
ra đòn kết liễu hay thuộc tổ đội nào.

**Validates: Requirements 9.11, 9.12, 9.13, 9.16, 9.17**

### Property 69: Thưởng vật phẩm boss là Ground_Drop riêng từng người và đi qua hàm tỉ lệ chung

*Với mọi* người chơi đủ điều kiện nhận thưởng, hệ thống tạo các `GroundDrop` với `questOnly` chỉ
chứa đúng người đó (không ai khác thấy/nhặt được), và tỉ lệ vật phẩm cùng khoảng vàng được tính
qua `dropChance`/`goldRange` chứ không đọc thẳng `entry.chance`/`table.gold`.

**Validates: Requirements 9.14**

### Property 70: Giới hạn 2 lần nhận thưởng boss mỗi ngày

*Với mọi* chuỗi World_Boss bị hạ trong cùng một ngày (theo Daily_Reset), số lần một Player được
phát thưởng không vượt quá `BOSS_REWARD_DAILY_CAP` (2); lần thứ ba trở đi không phát và gửi thông
báo đã đạt giới hạn.

**Validates: Requirements 9.15**

### Property 71: Contribution bị xoá khi rời trận quá 60 giây hoặc xa quá 100 m

*Với mọi* Player có Contribution và mọi thời điểm cập nhật, entry Contribution của Player bị xoá
khi và chỉ khi quá 60 giây không phát sinh đóng góp mới hoặc khoảng cách tới boss vượt 100 m.

**Validates: Requirements 9.18**

### Property 72: Kéo boss quá 40 m thì về chỗ, giữ nguyên HP và Contribution

*Với mọi* vị trí World_Boss sau một tick, nếu khoảng cách tới điểm xuất hiện vượt 40 m thì sau xử
lý leash khoảng cách trở về ≤ 40 m, đồng thời HP hiện tại và toàn bộ bảng Contribution không đổi
do thao tác leash.

**Validates: Requirements 9.19**

### Property 73: Daily_Reset cấp đúng 5 nhiệm vụ theo cảnh giới cho Player đủ cấp

*Với mọi* Player có cấp ≥ 10 và cảnh giới hiện tại, sau Daily_Reset Player nhận đúng 5 Daily_Quest
lấy từ bộ nhiệm vụ của cảnh giới đó và mọi Daily_Quest chưa hoàn thành của ngày trước bị xoá;
Player dưới cấp 10 không nhận nhiệm vụ nào.

**Validates: Requirements 10.2**

### Property 74: Danh sách Daily_Quest ổn định theo ngày khi nạp nhân vật

*Với mọi* thời điểm nạp nhân vật sau một Daily_Reset, Player có đúng một danh sách Daily_Quest ứng
với ngày hiện tại — nạp lại nhiều lần trong cùng ngày không cấp danh sách mới.

**Validates: Requirements 10.3**

### Property 75: Mỗi Daily_Quest hoàn thành tối đa một lần mỗi ngày

*Với mọi* chuỗi sự kiện tiến độ trong một ngày, số lần một Daily_Quest được tính hoàn thành (phát
thưởng) không vượt quá 1.

**Validates: Requirements 10.4**

### Property 76: Thắng PvP tính một lần mỗi nạn nhân trong 10 phút, loại trừ Innocent_Player

*Với mọi* chuỗi lần giết của một Player, Daily_Quest PvP chỉ tính 1 cho mỗi nạn nhân trong cửa sổ
10 phút, và không tính khi nạn nhân là Innocent_Player.

**Validates: Requirements 10.6, 10.7**

### Property 77: Thưởng Daily_Quest đúng công thức kinh nghiệm và vàng

*Với mọi* cấp Player khi hoàn thành một Daily_Quest, kinh nghiệm thưởng bằng `round(0,08 × expToNext(cấp))`
và vàng thưởng bằng `50 × cấp`.

**Validates: Requirements 10.8**

### Property 78: Thưởng khi túi đầy trở thành Ground_Drop riêng, không mất vật phẩm

*Với mọi* trạng thái túi và vật phẩm thưởng của Daily_Quest hoặc Achievement: nếu túi đủ chỗ vật
phẩm vào túi, nếu không đủ chỗ hệ thống tạo `GroundDrop` của riêng Player tại chỗ đứng kèm thông
báo "Túi đầy"; trong cả hai trường hợp tổng số lượng vật phẩm thưởng không bị mất.

**Validates: Requirements 10.10**

### Property 79: Achievement cấp đúng một lần và mở Title kèm theo

*Với mọi* chuỗi tiến độ vượt qua ngưỡng một Achievement, Achievement đó được cấp đúng một lần,
phần thưởng phát một lần, và Title kèm theo (nếu có) được thêm vào tập Title đã mở.

**Validates: Requirements 10.12**

### Property 80: Cấp bù Achievement khi nạp theo trạng thái hiện có, không trùng

*Với mọi* trạng thái nhân vật khi nạp (cấp, mốc cường hóa trang bị đang mặc, bang hội), tập
Achievement được cấp bù đúng bằng tập Achievement mà trạng thái đó đã đủ điều kiện và chưa có
trước đó, không cấp trùng Achievement đã có.

**Validates: Requirements 10.13**

### Property 81: Title đang bật luôn hợp lệ và tối đa một

*Với mọi* chuỗi thao tác bật/tắt Title, Title đang bật của Player luôn thuộc tập Title đã mở hoặc
là rỗng (null), và không bao giờ có quá một Title bật cùng lúc; yêu cầu bật Title chưa mở bị từ
chối và không đổi trạng thái.

**Validates: Requirements 10.14, 10.15, 10.16**

### Property 82: Title không ảnh hưởng chỉ số chiến đấu

*Với mọi* Title được bật, `CombatStats` tính ra bằng đúng `CombatStats` khi không bật Title nào.

**Validates: Requirements 10.17**

### Property 83: Lên Mount thành công khi và chỉ khi thỏa toàn bộ điều kiện

*Với mọi* trạng thái Player, yêu cầu lên một Mount đang sở hữu được chấp nhận (sau 1,5 giây vận
công) khi và chỉ khi Player đạt cấp 10, ngoài giao tranh ít nhất 6 giây, không đang ngự kiếm,
không ở dưới nước, không chết và không bị khống chế; ngược lại yêu cầu bị từ chối kèm lý do.

**Validates: Requirements 11.3, 11.4**

### Property 84: Tốc chạy khi cưỡi theo độ hiếm, ngự kiếm không cộng tốc Mount

*Với mọi* Mount và trạng thái di chuyển, trong khi cưỡi trên mặt đất tốc chạy của Player bằng tốc
cơ bản nhân `(1 + speedBonusPct)` theo độ hiếm (40%/60%/80%); trong khi ngự kiếm tốc độ bằng tốc
ngự kiếm hiện có, không cộng tốc Mount.

**Validates: Requirements 11.5, 11.9**

### Property 85: Buộc xuống Mount tức thì và chặn lên lại 3 giây khi bị ép xuống

*Với mọi* sự kiện (nhận sát thương, dùng kỹ năng, đánh thường, bắt đầu ngự kiếm, xuống nước, bị
khống chế) trong khi đang cưỡi, Player rời Mount ngay trong tick đó; nếu bị ép xuống do sát thương
hoặc khống chế thì mọi yêu cầu lên Mount trong 3 giây kế tiếp đều bị từ chối.

**Validates: Requirements 11.6, 11.7**

### Property 86: Giới hạn linh thú đi theo và trong kho

*Với mọi* chuỗi thao tác nhận và chọn linh thú, số linh thú đi theo luôn ≤ 1 và số linh thú trong
kho luôn ≤ 10; khi kho đã đủ 10 mà nhận thêm, linh thú mới được giữ ở dạng vật phẩm trong túi kèm
thông báo kho đầy.

**Validates: Requirements 11.12, 11.13**

### Property 87: Linh thú cộng chỉ số theo cấp của nó

*Với mọi* linh thú đang đi theo và cấp của nó, `CombatStats` của chủ bằng chỉ số khi không có linh
thú cộng với `statPerLevel × petLevel`.

**Validates: Requirements 11.14**

### Property 88: Kinh nghiệm linh thú bằng 20% của chủ, trần theo cấp chủ và 60

*Với mọi* lượng kinh nghiệm chủ nhận từ quái hoặc nhiệm vụ, linh thú đang đi theo nhận thêm đúng
20% lượng đó (không trừ của chủ); cấp linh thú tăng theo `petExpToNext` nhưng không bao giờ vượt
`min(cấp chủ, 60)`, và ngừng nhận kinh nghiệm khi đã bằng cấp chủ.

**Validates: Requirements 11.17, 11.18, 11.19**

### Property 89: Linh thú luôn đứng ngoài chiến đấu

*Với mọi* trạng thái trận đấu, linh thú đang đi theo không bao giờ xuất hiện trong bảng thù hận
của bất kỳ đơn vị nào, không nhận sát thương và không gây sát thương.

**Validates: Requirements 11.16**

### Property 90: Chọn Dao_Path thành công khi và chỉ khi đủ điều kiện

*Với mọi* trạng thái Player và `Dao_Path` yêu cầu, `chooseDao` thành công khi và chỉ khi Player đạt
cấp 31, chưa có Dao_Path, và Dao_Path thuộc môn phái của Player; ngược lại bị từ chối kèm lý do.

**Validates: Requirements 12.3, 12.4**

### Property 91: Tổng Skill_Point nhận bằng số cấp đã lên

*Với mọi* chuỗi lên cấp từ cấp 1 tới cấp L, tổng số Skill_Point được cộng bằng `L − 1` (1 điểm mỗi
cấp từ 2 đến 60), tức ở cấp 60 là 59.

**Validates: Requirements 12.6**

### Property 92: Nâng Skill_Level trừ đúng chi phí và tôn trọng trần cấp

*Với mọi* trạng thái kỹ năng, `upgrade` thành công khi và chỉ khi còn đủ Skill_Point và vàng, kỹ
năng đã mở và không phải đánh thường (ô 0), và `Skill_Level` hiện tại nhỏ hơn `min(10, ceil(cấp/6))`;
khi thành công, trừ đúng 1 Skill_Point và `20 × Skill_Level_mới × cấp` vàng rồi tăng 1 cấp.

**Validates: Requirements 12.8, 12.9**

### Property 93: Hệ số hiệu ứng tỉ lệ đúng theo Skill_Level

*Với mọi* hệ số gốc và `Skill_Level`, hệ số thực tế dùng trong tính sát thương, hồi máu, khiên, sát
thương theo thời gian và hồi máu theo thời gian bằng `hệ số gốc × (1 + 0,04 × (Skill_Level − 1))`.

**Validates: Requirements 12.10**

### Property 94: Hồi chiêu giảm theo mốc Skill_Level 4/7/10

*Với mọi* `Skill_Level`, hồi chiêu thực tế bằng hồi chiêu gốc nhân `(1 − 0,05 × số mốc trong {4,7,10}
mà Skill_Level đạt tới)`, tức giảm tối đa 15% ở cấp 10.

**Validates: Requirements 12.11**

### Property 95: Các giá trị không theo Skill_Level giữ nguyên

*Với mọi* `Skill_Level`, thời lượng khống chế, linh lực tiêu hao, lượng Sect_Resource tạo ra hoặc
tiêu hao, giới hạn Deployable và giới hạn Summon của kỹ năng đều bằng giá trị gốc, không bị nhân
theo cấp.

**Validates: Requirements 12.12**

### Property 96: Đổi Đạo hoàn đúng điểm Đạo cũ và đặt kỹ năng Đạo mới về cấp 1

*Với mọi* trạng thái kỹ năng Đạo, sau khi đổi sang một Dao_Path khác bằng một Tẩy Tủy Đan, số
Skill_Point được hoàn bằng tổng `(Skill_Level − 1)` của các kỹ năng Đạo cũ, mọi kỹ năng Đạo mới đã
đủ cấp được đặt `Skill_Level = 1`, và bất biến Skill_Point (Property 98) vẫn giữ.

**Validates: Requirements 12.15**

### Property 97: Đặt lại Skill_Point đưa mọi kỹ năng về cấp 1 với chi phí đúng

*Với mọi* trạng thái kỹ năng và số lần đã đặt lại trước đó, thao tác đặt lại đưa mọi kỹ năng đã mở
về `Skill_Level = 1`, hoàn toàn bộ Skill_Point đã tiêu, và thu `0` vàng ở lần đầu, `200 × cấp` vàng
ở các lần sau.

**Validates: Requirements 12.16**

### Property 98: Bất biến Skill_Point đúng sau mọi thao tác

*Với mọi* chuỗi thao tác bất kỳ gồm lên cấp, chọn Đạo, nâng kỹ năng, đổi Đạo và đặt lại, tại mọi
thời điểm `Skill_Point chưa tiêu + Σ(Skill_Level − 1 của mọi kỹ năng đã mở) = cấp nhân vật − 1`.

**Validates: Requirements 12.19**

### Property 99: Kỹ năng Đạo bị chặn đúng và đổi/đặt lại tuân điều kiện kèm dọn dẹp

*Với mọi* trạng thái Player: dùng một kỹ năng Đạo bị từ chối khi kỹ năng không thuộc Dao_Path đã
chọn hoặc chưa đủ cấp mở; yêu cầu đổi Đạo hoặc đặt lại Skill_Point bị từ chối khi đang giao tranh
trong 6 giây gần nhất, đang vận công, hoặc thiếu chi phí; và khi đổi Đạo/đặt lại được thực hiện,
mọi Deployable và Summon do kỹ năng Đạo cũ tạo ra đều bị xoá.

**Validates: Requirements 12.5, 12.17, 12.18**

### Property 100: Nạp nhân vật thiếu trường mới sinh đúng giá trị mặc định

*Với mọi* `CharacterRecord` thiếu một phần các trường mới, sau khi nạp nhân vật có: không
Daily_Quest đang làm, không Achievement, không Title, không Mount, không Spirit_Pet, không Dao_Path,
`Skill_Level = 1` cho mọi kỹ năng đã mở theo cấp, và `Skill_Point = cấp − 1`.

**Validates: Requirements 13.4**

### Property 101: Nạp loại id không còn tồn tại và hoàn điểm giữ bất biến

*Với mọi* `CharacterRecord` chứa id Daily_Quest/Achievement/Title/Mount/Spirit_Pet/Dao_Path hoặc kỹ
năng không còn trong `shared/data/`, sau khi nạp các mục đó bị loại, Skill_Point đã tiêu cho kỹ
năng bị loại được hoàn, và bất biến Skill_Point (Property 98) vẫn đúng.

**Validates: Requirements 13.5**

### Property 102: Nạp sửa Skill_Level/bất biến sai bằng đặt lại miễn phí

*Với mọi* `CharacterRecord` có `Skill_Level` ngoài khoảng [1, 10] hoặc tổng Skill_Point sai bất biến
12.19, sau khi nạp mọi `Skill_Level` thuộc [1, 10] và bất biến Skill_Point đúng (do đặt lại miễn
phí).

**Validates: Requirements 13.6**

### Property 103: Lưu rồi nạp lại cho trạng thái tương đương (khứ hồi)

*Với mọi* `CharacterRecord` hợp lệ, nạp lại từ dữ liệu đã lưu cho một bản ghi tương đương bản ghi
trước khi lưu ở mọi trường dữ liệu bền vững.

**Validates: Requirements 13.7**

### Property 104: Kiểm thử dữ liệu phát hiện mọi vi phạm trong dữ liệu mới

*Với mọi* tập dữ liệu mới (hợp lệ hoặc bị chèn lỗi gồm id trùng, tham chiếu không tồn tại, hoặc số
âm/không hữu hạn), hàm kiểm thử dữ liệu trả về danh sách lỗi rỗng khi và chỉ khi dữ liệu không vi
phạm bất kỳ ràng buộc nào trong số đó.

**Validates: Requirements 13.9**

### Property 105: Mốc lịch tính đúng theo múi giờ cấu hình

*Với mọi* thời điểm `now` và múi giờ cấu hình, các mốc Boss_Schedule và Daily_Reset do
`shared/serverTime.ts` tính ra khớp với chuyển đổi múi giờ (ví dụ mặc định `Asia/Ho_Chi_Minh`),
độc lập với múi giờ hệ điều hành của máy chủ.

**Validates: Requirements 13.10**

## Error Handling (Yêu cầu 9–13)

Vẫn dùng đúng kênh lỗi hiện có (`string | null` làm lý do, `notify`/`sys`), không thêm cơ chế mới:

- **Lên Mount không hợp lệ** (11.4): `MountSystem.requestMount` trả chuỗi lý do cụ thể ("Đang giao
  tranh", "Đang ở dưới nước"...), client hiển thị bằng thông báo thường.
- **Chọn/đổi Đạo, nâng/đặt lại kỹ năng không hợp lệ** (12.4, 12.9, 12.17): các hàm `SkillSystem`
  trả chuỗi lý do; không ném ngoại lệ. Kỹ năng Đạo dùng sai (12.5) đi qua đúng luồng lỗi của
  `useSkill` như kỹ năng chưa mở.
- **Thưởng khi túi đầy** (10.10): tái dùng thông báo "Túi đầy" và tạo `GroundDrop` riêng, không coi
  là lỗi.
- **Yêu cầu id không tồn tại hoặc không thuộc Player** (13.8): từ chối âm thầm như thao tác lên
  vật phẩm không tồn tại hiện tại, áp giới hạn tần suất input đã có.
- **Giới hạn thưởng boss trong ngày** (9.15): không phải lỗi — gửi thông báo đã đạt giới hạn.
- **Dữ liệu mới không hợp lệ** (13.9): hàm kiểm thử dữ liệu thuần trả danh sách lỗi, chạy trong
  `vitest` làm CI đỏ nếu có lỗi; không ném lúc server khởi động.
- **Dữ liệu nhân vật hỏng khi nạp** (13.5, 13.6): `migrateRecord` tự sửa (loại id lạ, đặt lại điểm
  kỹ năng miễn phí) và ghi log cảnh báo kèm id nhân vật, không chặn việc nạp — đúng mẫu "bổ sung
  trường thiếu" đã dùng ở Milestone 5.
- **Schema_Migration #4** (13.2, 13.3): chạy trong giao dịch có kiểm tra `foreign_key_check` và sao
  lưu `game.db.before-v4-...` tự động như cơ chế hiện có trong `server/db.ts`; chỉ **thêm** bước
  mới, không sửa bước cũ đã phát hành.

## Testing Strategy (Yêu cầu 9–13)

Giữ nguyên hai tầng kiểm thử (`vitest` + `fast-check`, có WebSocket thật cho tích hợp). Mỗi property
62–105 là đúng một bài `fast-check` với `{ numRuns: 100 }`, tag
`// Feature: gameplay-polish-pre-deploy, Property N: ...`.

| File test (mới) | Phủ Property | Cách kiểm |
|---|---|---|
| `tests/boss.test.ts` | 62–72 | Property thuần cho `shared/serverTime.ts` (cue/cửa sổ/leash/contribution/chia thưởng); 1–2 ví dụ qua `World` thật cho vòng đời boss và phát thưởng Ground_Drop. |
| `tests/daily.test.ts` | 73–78 | Property thuần cho chọn danh sách/đếm/dedup PvP/công thức thưởng; ví dụ qua `World` cho hoàn thành đủ 5 và rương ngày. |
| `tests/achievement.test.ts` | 79–82 | Property thuần cho cấp một lần/reconcile/Title; xác nhận `computeStats` độc lập Title. |
| `tests/mountPet.test.ts` | 83–89 | Property thuần cho điều kiện Mount, tốc độ, buộc xuống, giới hạn/kinh nghiệm/chỉ số linh thú; ví dụ qua `World` cho pet ngoài chiến đấu. |
| `tests/skillSystem.test.ts` | 90–99 | Property thuần cho `shared/skillScaling.ts` và `SkillSystem` (chi phí, hệ số, hồi chiêu, gating Đạo, dọn dẹp Deployable/Summon). |
| `tests/skillInvariant.test.ts` | 98 | Property riêng cho bất biến Skill_Point qua chuỗi thao tác ngẫu nhiên (lên cấp/chọn Đạo/nâng/đổi/đặt lại). |
| `tests/storage.test.ts` | 100–105 | Property thuần cho `migrateRecord` mở rộng (mặc định, loại id lạ, sửa cấp kỹ năng, khứ hồi) và `validateData`; ví dụ cho Schema_Migration #4 trên db tạm. |

**Unit test (ví dụ cụ thể)** cho tiêu chí phân loại `EXAMPLE`: cấu trúc Boss_Schedule 4 boss/cấp
15/30/45/60 (9.2), ≥30 Achievement đủ nhóm (10.11), 3 Dao_Path × 3 kỹ năng mỗi phái với mốc mở
31/38/46 và ô 8 là tuyệt kỹ (12.1, 12.2), mô tả kỹ năng khớp hệ số theo `Skill_Level` (12.14).

**Không kiểm bằng test tự động** (kiểm thủ công/review): HUD boss + bảng xếp hạng + lịch boss (9.20,
9.21), cửa sổ Daily/Achievement/Mount/Pet/kỹ năng (10.19, 11.22, 12.20), model Mount/Spirit_Pet và
danh hiệu trên bảng tên (10.18, 11.10, 11.21), server-authoritative tuyệt đối cho tiến độ (10.20) —
review code xác nhận không có đường client gửi số liệu quyết định; sao lưu db trước migration (13.3)
— review + smoke test chạy migration trên bản sao.
