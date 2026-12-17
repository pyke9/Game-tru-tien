# Thiết kế: Nâng cấp hình ảnh, nhân vật và NPC

## Overview

Tài liệu này thiết kế Yêu cầu 1 đến 18 trong `requirements.md`, giữ đúng thứ tự ưu tiên người dùng đã chốt:

1. **Nhân vật và kỹ năng (ưu tiên 1, Yêu cầu 1 đến 4 và 18)**: Appearance chọn khi tạo nhân vật, Expression và mắt xoay, Near_Shadow, trang bị hiện trên người và lay theo Wind_Field, vũ khí cường hóa phát sáng, Anim_Blender, Hit_Feedback, tư thế chờ theo phái, thủ thế, Look_At, Foot_IK, động tác lên/xuống Mount và ngự kiếm; hiệu ứng kỹ năng chia 5 Fx_Phase do Skill_Fx_Player phát theo sự kiện server, Ground_Decal, Telegraph của quái và boss, hiển thị Sect_Resource, Fx_Budget.
2. **Thế giới (ưu tiên 2, Yêu cầu 5 đến 9)**: Game_Clock và Weather_State do server quyết định, địa hình 5 lớp, đá trang trí và Trail_Network, nước phản chiếu và thác, Structure_Set cho từng Zone, god rays và độ sâu trường ảnh.
3. **NPC (ưu tiên 3, Yêu cầu 10 đến 13)**: NPC_Schedule, Dialogue_Tree, Storage_Keeper, Teleporter, Join_Request trong Guild_Window (phím G), 12 kiểu NPC.
4. **Ràng buộc chung (Yêu cầu 14 đến 17)**: asset tự làm, ngân sách hiệu năng và LOD, Schema_Migration #5 và `PROTOCOL_VERSION` = 7, Showroom.

Nguyên tắc của dự án giữ nguyên:

- **Server nắm quyền quyết định.** Appearance được kiểm tra ở Lobby, Weather_State và vị trí NPC do server tính, mọi yêu cầu kho đồ, dịch chuyển, hội thoại và Join_Request đều kiểm tra lại trên server.
- **`shared/` chứa hàm thuần** mà client và server cùng import: Appearance_Codec, Game_Clock, Weather_State, trọng số Terrain_Layer, Trail_Network, vị trí đá, Structure_Set và Collider, mô phỏng NPC, luật hội thoại, luật kho đồ, luật dịch chuyển, luật Join_Request. Nhờ vậy hai phía cho cùng kết quả và kiểm thử chạy được trong `vitest` không cần trình duyệt.
- **Phần hình ảnh thuần client** (shader, hạt, hậu kỳ) tách lớp tính toán thuần (ví dụ `skyState(hours, weather)`, `glowTier(e)`, `assignLod(...)`) khỏi lớp Three.js, để phần tính toán có kiểm thử tự động còn phần vẽ kiểm bằng Showroom.

### Phụ thuộc vào spec `gameplay-polish-pre-deploy`

Spec này chạy sau spec lối chơi. Nó đọc các thứ sau mà spec lối chơi tạo ra, không tự tạo lại:

| Thứ cần | Nguồn | Dùng ở |
|---|---|---|
| Danh sách Zone (id, cấp tối thiểu, tâm, lối vào) | Yêu cầu 1 spec lối chơi. Thiết kế này gọi là `ZONES: ZoneDef[]` trong `shared/data/zones.ts`; nếu spec lối chơi đặt tên khác thì chỉ đổi chỗ import | Climate_Table, Structure_Set, Trail_Network, Waypoint, chi phí dịch chuyển |
| `shared/serverTime.ts` (múi giờ, `DEFAULT_TZ`) | Yêu cầu 13.10 spec lối chơi | Game_Clock |
| Collider cây, `shared/world/vegetationLayout.ts`, va chạm camera | Yêu cầu 8 spec lối chơi | đá trang trí, Structure_Set, camera |
| Karma, ngưỡng đỏ (`shared/karma.ts`) | Yêu cầu 5 spec lối chơi | từ chối dịch chuyển (12.12) |
| Mount, Spirit_Pet, Summon | Yêu cầu 3, 11 spec lối chơi | tư thế cưỡi (1.16), dịch chuyển (12.14) |
| Auto_Approach | Yêu cầu 7.10 spec lối chơi | bấm tên NPC trong bảng nhiệm vụ (10.13) |
| Schema_Migration #4, `PROTOCOL_VERSION` = 6 | Yêu cầu 13 spec lối chơi | spec này thêm #5 và 7 |
| Sect_Resource (giá trị, tối đa, tiêu hao của kỹ năng), Deployable (bán kính, thời gian tồn tại), Summon | Yêu cầu 2, 3 spec lối chơi | hiển thị Sect_Resource (18.19 đến 18.21), Skill_Fx_Def của Summon và Deployable (18.1, 18.16) |
| Dao_Path (3 Đạo × 6 phái, kỹ năng ô 6 đến 8), Skill_Level 1 đến 10 | Yêu cầu 12 spec lối chơi | biến thể hiệu ứng (18.11, 18.17, 18.18) |
| Boss thế giới | Yêu cầu boss thế giới spec lối chơi | Telegraph 1,5 giây (18.12) |

### Quyết định thiết kế chính

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Cách lưu Appearance | Lưu dạng chỉ số nguyên trong `CharacterRecord.ap`, gửi qua mạng dạng chuỗi base64url của 5 byte | Chỉ số nguyên cho khứ hồi chính xác (1.11); 5 byte nhỏ hơn giới hạn 16 byte (1.10) |
| Gửi Appearance | Nằm trong `CharacterInfo` (roster và `pjoin`), không nằm trong `PlayerTuple` của snapshot | Đáp ứng 1.9; roster hiện đã gửi một lần cho mọi người |
| Gửi hình trang bị | Tin `pvis` riêng, gửi khi một Player vào AOI 200 m của người xem và khi đổi trang bị | Đáp ứng 2.3, 3.1 mà không làm to snapshot |
| Thời tiết tất định | Ranh giới đợt `k·30 phút + jitter(k)`, `jitter ∈ [-5, 5]` phút, loại thời tiết rút từ Climate_Table bằng `hash2(zoneSeed, k)` | Mỗi đợt dài đúng 20 đến 40 phút, tra trong O(1), khởi động lại cho cùng kết quả (5.8) |
| Mô phỏng NPC | Vị trí là hàm của Game_Clock trên tuyến đường dựng sẵn khi khởi động; chỉ trạng thái "đứng yên vì nói chuyện" là có nhớ | Tất định (10.3), rẻ (10.15: tối đa 1 ms mỗi tick) |
| NPC giao nhiệm vụ ở làng | Không có. NPC làng chỉ có Dialogue_Tree cốt truyện, đặt Story_Flag và mở dịch vụ dịch chuyển. Kiểm thử dữ liệu chặn hành động nhận/trả nhiệm vụ ở NPC ngoài vùng an toàn | 10.8 yêu cầu NPC nhiệm vụ trong vùng an toàn; vùng an toàn hiện chỉ là quảng trường (`inSafeZone`), mở rộng nó sẽ đổi luật PK của spec lối chơi. Có thể đổi nếu người dùng muốn làng là vùng an toàn |
| Xin gia nhập bang | Trong Guild_Window (phím G), không qua NPC. Lập bang vẫn ở NPC Vân Hạc | Theo thay đổi người dùng đã duyệt (12.15 đến 12.22) |
| Kho đồ | Bảng `account_storage`, ghi cùng giao dịch với `characters.data` | 12.7: dừng đột ngột không nhân đôi hay mất đồ |
| Hậu kỳ mới | God rays dạng mờ xuyên tâm trên mặt nạ che khuất ở 1/4 độ phân giải; độ sâu trường ảnh dạng mờ theo độ sâu ở 1/2 độ phân giải, bảng tên vẽ sau | Vừa ngân sách 4 ms (9.7), dùng `EffectComposer` sẵn có |
| Phản chiếu nước | `Reflector` phẳng của Three.js (`three/examples/jsm/objects/Reflector.js`) ở 1/2 độ phân giải, chỉ ở Cao | Có sẵn trong thư viện đang dùng, không cần asset (14.1) |
| Expression | Mặt vẽ canvas như hiện tại, thêm atlas 6 ô nét mặt (mắt, lông mày, miệng) mỗi khuôn mặt; con ngươi là lưới riêng xoay trong hốc mắt | Đổi nét bằng đổi `uv offset`, không dựng lại lưới; atlas đi qua `RefCache` nên chỉ vẽ 1 lần mỗi khuôn mặt (14.6) |
| Near_Shadow | Một `DirectionalLight` thứ hai chỉ chiếu layer `NEAR_SHADOW`, camera bóng 20 m bám Player, map 2048, chỉ ở Cao | Không cần thêm thư viện cascade; nhân vật xa vẫn dùng bóng chung; giới hạn 1,5 ms đo trong Debug_Panel (1.22) |
| Wind_Field | Hàm thuần `windAt(serverMs, weather)` trong `shared/wind.ts`, hướng là nhiễu 1 chiều theo phút | Mọi client cùng kết quả (2.12); server không dùng |
| Mô tả hiệu ứng kỹ năng | Skill_Fx_Def là dữ liệu chỉ ở client (`client/src/fx/skillFx/*.ts`), tham chiếu bộ dựng có tên trong `FxManager` | Server không cần biết hình ảnh (18.27); kiểm thử dữ liệu import được vì file thuần, không import Three.js |
| Đồng bộ pha | Dùng lại sự kiện `cast`, `use`, `int`, `hit` hiện có, thêm `l` (Skill_Level) vào `use` và tâm vùng vào `cast`; pha trúng neo theo `scheduleImpact` của Yêu cầu 4 | Không thêm vòng gửi nhận; kỹ năng tức thời vẫn có `use` và `hit` cùng tick nên lịch 150 ms của 4.4 áp được cho cả vật bay (18.9) |
| Dự đoán lấy đà | Chỉ phần hình của Player người chơi, chỉ kỹ năng tức thời, hủy sau 300 ms | Bỏ cảm giác trễ mạng ở pha lấy đà mà không cho client quyết định kết quả (18.7, 18.8) |
| Chiêu đặc biệt của quái | Server tách `monsterSpecial` thành hai bước: phát Telegraph, rồi nổ sau 1,0 giây (boss 1,5 giây) | Đây là thay đổi lối chơi duy nhất của spec, cần để né được (18.12 đến 18.14) |
| Fx_Budget | Một bộ phân bổ thuần `allocateFx` chạy mỗi khung, chia hạt theo nhóm ưu tiên trước khi `ParticlePool.emit` | Ngân sách cố định giữ FPS khi đông người (18.24, 18.29) |

## Architecture

```mermaid
flowchart TB
    subgraph Shared["shared/ (hàm thuần, client và server cùng import)"]
        AppCat["data/appearance.ts<br/>Appearance_Catalog"]
        Codec["appearance.ts<br/>Appearance_Codec, validate, default"]
        VisCat["data/visuals.ts<br/>Visual_Catalog"]
        Glow["glow.ts (glowTier)"]
        Clock["gameClock.ts<br/>Game_Clock, weatherAt"]
        Climate["data/climate.ts<br/>Climate_Table"]
        Layers["world/terrainLayers.ts"]
        Trails["world/trails.ts<br/>Trail_Network"]
        Rocks["world/rockLayout.ts"]
        Sets["world/structureSets.ts<br/>Structure_Set"]
        Struct["structures.ts<br/>(+ đá, Structure_Set, cờ roof)"]
        Falls["data/waterfalls.ts"]
        Sched["data/npcSchedules.ts"]
        NpcSim["npcSim.ts"]
        Dlg["data/dialogues.ts + dialogue.ts"]
        Store["storage.ts (luật kho đồ)"]
        Tele["data/waypoints.ts + teleport.ts"]
        Join["guild.ts (+ luật Join_Request)"]
        Wind["wind.ts (Wind_Field)"]
        Tg["telegraph.ts (hình dạng, trúng lúc nổ)"]
    end
    subgraph Server
        Lobby["Lobby (kiểm Appearance)"]
        World["World (tick 30 Hz)"]
        Env["EnvironmentSystem (mới)"]
        Npc["NpcSystem (mới)"]
        DlgSys["DialogueSystem (mới)"]
        StoreSys["StorageSystem (mới)"]
        TeleSys["TeleportSystem (mới)"]
        Guild["GuildSystem (+ Join_Request)"]
        DB["db.ts (Schema_Migration #5)"]
    end
    subgraph Client
        Login["ui/login.ts (Character_Creator)"]
        Avatar["entities/avatar.ts"]
        Model["CharacterModel + Anim_Blender<br/>+ Equipment_Visual + Enhance_Glow"]
        HitFb["fx/hitFeedback.ts (mới)"]
        Sky["world/sky.ts (Sky_Renderer)"]
        Weather["world/weather.ts (mới)"]
        Terrain["world/terrain.ts"]
        Water["world/water.ts (mới)"]
        Arch["world/structureView.ts (mới)"]
        Post["world/postfx.ts"]
        NpcView["entities/npcView.ts"]
        DlgUi["ui/dialogueUi.ts (mới)"]
        GuildUi["ui/guildUi.ts (+ danh sách bang, đơn)"]
        Lod["entities/lod.ts (mới)"]
        Motion["entities/motion/*<br/>idle, stance, lookAt, footIk, expression, transitions"]
        SkillFx["fx/skillFx/* (Skill_Fx_Def)<br/>+ fx/skillFxPlayer.ts"]
        Decal["fx/groundDecal.ts (mới)"]
        Budget["fx/fxBudget.ts (mới)"]
        Fx["fx/effects.ts (FxManager, bộ dựng)"]
        Audio["audio/audio.ts (+ phaseCue, giới hạn giọng)"]
    end

    Lobby --> Codec
    World --> Env & Npc & DlgSys & StoreSys & TeleSys & Guild
    Env --> Clock & Climate
    Npc --> NpcSim & Sched & Trails
    DlgSys --> Dlg
    StoreSys --> Store
    TeleSys --> Tele
    Guild --> Join
    StoreSys & Guild & Lobby --> DB
    Struct --> Rocks & Sets

    World -- "snap (+ns NPC), pvis, env, dlg, storage, tele, guild_list" --> Avatar
    Login --> Codec & Model
    Avatar --> Model & Lod
    Model --> VisCat & Glow & AppCat
    Sky & Weather --> Clock
    Terrain --> Layers & Trails & Rocks
    Arch -. "cùng dữ liệu Collider" .-> Sets
    NpcView --> Model
    GuildUi --> Join
    Model --> Motion & Wind
    World -- "ev: cast(+x,z) / use(+l) / int / hit / tg / tgx, pres" --> SkillFx
    SkillFx --> Fx & Decal & Audio & Model
    Fx --> Budget
    World --> Tg
```

**Luồng dữ liệu chính:**

- **Tạo nhân vật**: Character_Creator dựng Appearance, `encodeAppearance` → `char_create { name, sectId, ap }` → Lobby `decodeAppearance` + `appearanceError` → lưu `record.ap`.
- **Vào game**: `welcome` mang `env` (Server_Time, độ dài ngày, Weather_State mọi Zone), roster mang `ap` của từng người. Khi một Player khác vào AOI 200 m, server gửi `pvis` (mã hình trang bị và cấp cường hóa vũ khí).
- **Mỗi tick**: `EnvironmentSystem.update` so Weather_State mới với cũ, đổi thì phát `weather` cho mọi người. `NpcSystem.update` tính vị trí NPC; snapshot thêm `ns` cho NPC trong 200 m.
- **Kỹ năng**: server phát `cast`/`use`/`int`/`hit` như hiện tại (thêm `l`, tâm vùng). `game.onEvent` chuyển cho `SkillFxPlayer` thay vì gọi thẳng `fx.playSkill`. Quái dùng chiêu đặc biệt: server phát `tg`, sau thời gian báo trước mới tính trúng và phát `use` + `hit`, hoặc phát `tgx` khi hủy.
- **Hành động NPC**: mọi yêu cầu có `npc` đi qua `NpcSystem.inRange(p, npcId)` (thay `ItemSystem.npcInRange` đang dùng tọa độ cố định), sau đó tới hệ thống tương ứng.

## Components and Interfaces

### 1. Appearance (Yêu cầu 1)

**`shared/data/appearance.ts`** (Appearance_Catalog, dữ liệu):

```ts
export type Gender = 'male' | 'female';
export const GENDERS: readonly Gender[] = ['male', 'female'];

export interface FaceDef { id: string; eyeShape: number; brow: number; jaw: number; soft: boolean; lips?: number }
export interface HairDef {
  id: string;
  shape: HairShape;           // mở rộng kiểu Hair trong characterLooks.ts lên 20 hình
  /** Kiểu đặc trưng của môn phái (đầu trọc Huyền Nham, mũ trùm U Minh...). */
  sectSignature?: string;
  /** Cách xử lý khi đội mũ (1.17): 'tuck' = thay bằng bản thu gọn, 'hide' = ẩn hẳn. */
  underHat: 'tuck' | 'hide';
}

export const FACES: Record<Gender, readonly FaceDef[]>;       // 8 mỗi giới tính
export const HAIRS: Record<Gender, readonly HairDef[]>;       // 10 mỗi giới tính
export const HAIR_COLORS: readonly number[];                  // 16, gồm mọi hairColor trong SECT_LOOKS
export const SKIN_COLORS: readonly number[];                  // 10, gồm mọi skin trong SECT_LOOKS
export const EYE_COLORS: readonly number[];                   // 12, gồm mọi eye trong SECT_LOOKS
export const HEIGHT_RANGE = { min: 92, max: 108 } as const;   // phần trăm, bước 1 (= 0,01)
export const BUILD_RANGE  = { min: 85, max: 115 } as const;   // phần trăm, bước 1
/** Ngoại hình mặc định của từng phái (1.15, Bảng con số): giới tính, chỉ số tóc, màu theo SECT_LOOKS. */
export const SECT_DEFAULTS: Record<string, { gender: Gender; face: number; hair: number }>;
```

**`shared/appearance.ts`** (Appearance_Codec và kiểm tra, thuần):

```ts
export interface Appearance {
  gender: Gender;
  face: number;      // chỉ số trong FACES[gender]
  hair: number;      // chỉ số trong HAIRS[gender]
  hairColor: number; // chỉ số trong HAIR_COLORS
  skin: number;      // chỉ số trong SKIN_COLORS
  eye: number;       // chỉ số trong EYE_COLORS
  height: number;    // 92..108
  build: number;     // 85..115
}
export const APPEARANCE_CODEC_VERSION = 1;
/** 5 byte: [version, rồi 30 bit gói: gender 1, face 3, hair 4, hairColor 4, skin 4, eye 4, height-92 5, build-85 5] → base64url. */
export function encodeAppearance(a: Appearance): string;
/** Trả null nếu chuỗi sai định dạng, sai phiên bản hoặc độ dài byte khác 5. Không kiểm tra miền giá trị. */
export function decodeAppearance(s: unknown): Appearance | null;
/** Tên tham số đầu tiên sai miền (ví dụ 'hair'), hoặc null nếu hợp lệ. Kiểm tra số nguyên, trong khoảng. */
export function appearanceError(a: unknown): keyof Appearance | 'format' | null;
export function defaultAppearance(sectId: string): Appearance;
export function randomAppearance(rng: () => number): Appearance;
/** Dùng khi nạp Save_Data: hợp lệ thì giữ, không thì Default_Appearance. Trả kèm cờ để ghi log (1.14, 16.6). */
export function sanitizeAppearance(raw: unknown, sectId: string): { ap: Appearance; replaced: 'missing' | 'invalid' | null };
```

Vì mỗi trường gói bằng số bit đủ cho cả giá trị ngoài miền (ví dụ tóc 4 bit cho 0 đến 15 nhưng chỉ có 10 kiểu), `decodeAppearance` có thể trả giá trị ngoài miền. Lobby luôn gọi `appearanceError` sau khi giải mã (1.5, 1.6).

**Lobby (`server/lobby.ts`)**: `char_create` thêm trường `ap: string`. Thứ tự kiểm tra: tên → phái → `decodeAppearance` (null → `lobby_error { code: 'bad_appearance', message: 'Ngoại hình không hợp lệ (định dạng).' }`) → `appearanceError` (khác null → `message` nêu tên tham số tiếng Việt, ví dụ "Kiểu tóc không hợp lệ.") → `store.create(..., ap)`. Thiếu `ap` coi là lỗi định dạng (1.6). `CharSummary` thêm `ap` để màn chọn nhân vật dựng đúng hình.

**Character_Creator (`client/src/ui/login.ts`)**: thêm cột tham số (ô chọn giới tính, khuôn mặt, kiểu tóc; bảng màu tóc, da, mắt; thanh trượt chiều cao, vóc dáng), nút "Ngẫu nhiên" và khung xem trước. Khung xem trước là một `WebGLRenderer` nhỏ riêng (không dùng renderer của game vì game chưa chạy ở sảnh), xoay bằng kéo chuột. Trạng thái tách thành reducer thuần để kiểm thử:

```ts
// client/src/ui/creatorState.ts (thuần, không DOM)
export interface CreatorState { sectId: string; ap: Appearance; hairTouched: boolean }
export function setParam(s: CreatorState, k: keyof Appearance, v: number | Gender): CreatorState; // hair → hairTouched = true
export function changeSect(s: CreatorState, sectId: string): CreatorState; // 1.4: giữ ap, đặt hair theo phái mới nếu !hairTouched
export function randomize(s: CreatorState, rng: () => number): CreatorState; // 1.3
```

Khi đổi giới tính, `face` và `hair` giữ chỉ số (cả hai giới đều 8 mặt, 10 tóc nên chỉ số luôn hợp lệ). Mỗi lần đổi tham số, khung xem trước gọi `model.setAppearance(ap)`; chỉ dựng lại phần đầu (mặt, tóc) hoặc chỉ đổi `scale` thân (chiều cao, vóc dáng), không dựng lại cả model. Texture mặt dùng `TextureCache` (mục 14) nên đổi qua lại không vẽ lại canvas. Mục tiêu 100 ms (1.2) đo trong Showroom.

**Dựng hình (`client/src/entities/lookResolver.ts`, thuần, mới)**:

```ts
/** Ghép Look cuối cùng từ phái + Appearance (+ kiểu NPC). Cùng đầu vào cho cùng Look (1.12). */
export function resolveLook(sect: SectDef, ap: Appearance, npc?: NpcStyle): Look;
```

`Look` thêm các trường `gender`, `face`, `height` (hệ số 0,92 đến 1,08), giữ các trường cũ. `build` lấy từ `ap.build / 100`. `resolveLook(sect, defaultAppearance(sect.id))` cho đúng `hair`, `hairColor`, `skin`, `eye`, `build` của `SECT_LOOKS[sect.id]` (1.15).

**Chiều cao, vóc dáng và va chạm (1.13)**: `CharacterModel` đặt `body.scale.set(build, height, build)` cho phần hình. Server không đọc `ap` trong mô phỏng: `BODY_RADIUS`, `BODY_HEIGHT`, tầm đánh và tốc độ giữ nguyên. Chỉ `server/lobby.ts` và `server/characterStore.ts` import `shared/appearance.ts`; kiểm thử tĩnh khẳng định `server/world.ts`, `server/combat.ts`, `shared/movement.ts` không import nó.

**Tư thế cưỡi (1.16)**: hàm thuần `seatPose(heightScale, buildScale, mount: MountSeat)` trong `client/src/entities/ridePose.ts` trả độ cao hông và góc đùi, gối để bàn chân chạm `mount.stirrup`. Chân giải bằng IK hai khớp (đùi, cẳng chân) với chiều dài nhân `heightScale`; `MountSeat` (độ cao yên, vị trí bàn đạp) khai báo trong dữ liệu Mount của spec lối chơi.

**Tóc và mũ (1.17)**: khi ô mũ có hình, `HairDef.underHat` chọn bản tóc thu gọn (búi thấp, đuôi ngắn nằm dưới vành mũ) hoặc ẩn tóc. Mỗi mũ trong Visual_Catalog khai báo `hatClear` (bán kính trong của mũ); bản tóc `tuck` có bán kính ngoài nhỏ hơn mọi `hatClear`. Kiểm thử dữ liệu duyệt mọi cặp (tóc, mũ). Mặt dựng trên khối đầu riêng, tóc dựng cách mặt trước một khoảng `FACE_CLEAR = 0.01` m theo hình bao của đầu.

**Expression và mắt (1.18, 1.19)**:

```ts
// client/src/entities/motion/expression.ts (thuần)
export type Expression = 'neutral' | 'blink' | 'pain' | 'shout' | 'focus' | 'down';
export const EXPRESSION_PRIORITY: Record<Expression, number>; // down 5 > pain 4 > shout 3 > focus 2 > blink 1 > neutral 0
export interface ExprLayer { e: Expression; until: number /* giây, Infinity = tới khi gỡ */ }
/** Chọn nét đang hiện: layer chưa hết hạn có ưu tiên cao nhất; không có thì 'neutral'. */
export function activeExpression(layers: readonly ExprLayer[], now: number): Expression;
/** Lịch chớp mắt tất định theo seed (4.18): trả mốc bắt đầu và độ dài của lần chớp thứ k. */
export function blinkAt(seed: number, k: number): { start: number; dur: number }; // khoảng 2–6 s, dur 0,12–0,18 s
```

`faceTexture` trong `characterTextures.ts` đổi thành `faceAtlas(face, gender, skin, eye)`: canvas 6 ô (một ô mỗi Expression), vẽ mắt, lông mày, miệng trong khung `FACE_RECT` của khuôn mặt. Shader mặt chọn ô bằng uniform `uExpr`. Con ngươi là hai đĩa nhỏ (`CircleGeometry`) nằm trên mặt cầu hốc mắt, xoay quanh tâm hốc mắt tối đa 15° (1.19, 4.17). Kiểm thử dữ liệu duyệt mọi (giới tính, khuôn mặt, Expression) khẳng định hộp bao mắt, lông mày, miệng nằm trong `FACE_RECT`; hộp `FACE_RECT` đặt dưới mép tóc thấp nhất của mọi kiểu tóc và mép mũ thấp nhất (`hatBrim`) nên không bị che xuyên (1.18).

**Near_Shadow (1.20 đến 1.22)**:

```ts
// client/src/world/nearShadow.ts
export const NEAR_SHADOW = { mapSize: 2048, extent: 20, radius: 15, layer: 3 } as const;
/** Thuần: những nhân vật nào được bật layer bóng gần (≤ 15 m quanh camera, chỉ ở Cao). */
export function nearShadowSet(dists: readonly number[], q: GfxQuality): boolean[];
export class NearShadow { update(camTarget: THREE.Vector3, sunDir: THREE.Vector3): void; setQuality(q: GfxQuality): void }
```

Ở Cao, `NearShadow` tự vẽ một bản đồ độ sâu 2048 × 2048 (`WebGLRenderTarget` + `MeshDepthMaterial`) từ hướng mặt trời của `skyState`, camera trực giao 20 × 20 m bám Player, chỉ vẽ layer 3. Mesh của nhân vật trong `nearShadowSet` bật layer 3. Vật liệu nhân vật và địa hình (chèn qua `onBeforeCompile`) lấy mẫu bản đồ này với PCF 3×3 rồi lấy `min` với hệ số bóng chung trước khi nhân vào ánh sáng trực tiếp của mặt trời. Vì vậy tay đổ lên thân, tóc và mũ đổ lên mặt (bóng tự đổ), và tổng ánh sáng không đổi so với khi tắt Near_Shadow ở chỗ không có bóng. Không thêm đèn thứ hai. Ở Thấp không có đèn thứ hai; bóng chung 1024 giữ nguyên và `blobShadow` (một `Mesh` đĩa mờ dùng chung một vật liệu, `InstancedMesh`) đặt dưới chân Character_Model nằm ngoài vùng bóng chung (1.21). Ngân sách 1,5 ms (1.22) đo bằng `EXT_disjoint_timer_query_webgl2` như 9.7.

### 2. Equipment_Visual (Yêu cầu 2)

**`shared/data/visuals.ts`** (Visual_Catalog):

```ts
export type VisualSlot = 'weapon' | 'head' | 'body' | 'feet';
export type Material = 'cloth' | 'leather' | 'metal' | 'jade' | 'bone' | 'wood';
export interface VisualDef {
  id: string;               // ví dụ 'w_lang_tieu_t4', 'b_t2', 'b_thach_tam'
  slot: VisualSlot;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  shape: string;            // tên hàm dựng trong characterParts.ts (ví dụ 'swordBroad', 'robeLayered')
  material: Material;
  palette: [number, number, number];  // chính, phụ, điểm nhấn
  sectId?: string;          // bắt buộc với vũ khí (2.2)
  weaponKind?: 'sword' | 'staff' | 'talisman' | 'fan' | 'banner' | 'daggers';
  hatClear?: number;        // mũ (1.17)
}
export const VISUALS: readonly VisualDef[];
/** id vật phẩm → id hình. Món hiếm có tên riêng trỏ tới hình riêng hoặc biến thể màu (Bảng con số). */
export const ITEM_VISUALS: Record<string, string>;
/** 2.8: không có mục → hình bậc gần nhất cùng ô (cùng phái với vũ khí); trả cờ `fallback` để client ghi log. */
export function visualFor(itemId: string, slot: VisualSlot, sectId: string): { vis: VisualDef; fallback: boolean };
/** Bậc của vật phẩm từ `level` (1→1, 6→2, 12→3, bậc 4–6 theo mốc cấp của spec lối chơi). */
export function tierOf(item: ItemDef): number;
```

**Tin gửi (2.3, 3.1)**: `GearVis = { w: string | null; h: string | null; b: string | null; f: string | null; ring: 0 | 1; e: number }` (id hình, nhẫn `epic` hay không, cấp cường hóa vũ khí). `World` thêm `visOf(p)` và:

- `ItemSystem.equip`/`unequip` và `ForgeSystem.enhance` (khi đổi `enh.weapon`) gọi `world.broadcastVis(p)`: gửi `{ t: 'pvis', id, v }` cho mọi phiên trong `AOI_RADIUS` (200 m).
- Mỗi phiên giữ `seenVis: Set<number>`. Khi dựng snapshot, Player mới vào AOI mà chưa có trong `seenVis` được gửi `pvis` trước snapshot; Player rời AOI bị xóa khỏi tập. Như vậy người ở xa không nhận `pvis` thừa, người mới tới gần luôn có hình đúng.

**Character_Model**: thêm `setGear(v: GearVis)`. Hàm này so với `GearVis` cũ bằng `diffGear(old, new): VisualSlot[]` (thuần) và chỉ thay nhóm mesh của ô đã đổi (2.4). Phần hình mới dựng qua `BuildQueue` (mục 15); khi xong mới gỡ phần cũ, nên không có khung hình trống. Ô trống (2.5): áo phái từ `fabricTexture(sect.color, ...)` như hiện tại, giày vải, vũ khí bậc 1 của phái cất sau lưng (`mountBack`). Áo và mũ có hai biến thể lưới theo `gender` và được `body.scale` co giãn theo chiều cao, vóc dáng (2.6). Nhẫn `epic` (2.7): một `Sprite` sáng nhỏ gắn ở `armR.end`.

**Chỉ số độc lập hình (2.10)**: `characterStats` trong `shared/inventory.ts` không đổi và không import `visuals.ts`.

**Wind_Field (2.11 đến 2.13)**:

```ts
// shared/wind.ts (thuần)
export const WIND_STRENGTH: Record<WeatherKind, number> = { clear: 0.2, cloudy: 0.4, rain: 0.7, snow: 0.5, fog: 0.1 };
export const MAX_WIND_TURN_PER_MIN = (30 * Math.PI) / 180;
export interface Wind { dirX: number; dirZ: number; strength: number /* [0, 1] */ }
/** Hướng: góc = nhiễu giá trị 1 chiều theo phút Server_Time (hash2(zoneSeed, phút)) nội suy smoothstep,
 *  biên độ chênh giữa hai phút ≤ 30°. Sức gió = WIND_STRENGTH[kind] · (0,6 + 0,4 · intensity). */
export function windAt(serverMs: number, w: WeatherState, zoneSeed: number): Wind;
export const SHELTER_WIND = 0.2;
```

Client cộng thêm một dao động nhỏ (`gust`) theo `sin` của thời gian để vải không đứng im, nhưng hướng và sức chính lấy từ `windAt`, nên mọi client giống nhau (2.12). Khi Weather_State đổi, sức gió trộn theo `weatherBlend` 30 s. `Ribbon` (dải lụa, vạt áo) và `deformSkirt` hiện có nhận thêm lực `wind · strength` và quán tính từ vận tốc `root` (đã có vận tốc nội suy trong `Avatar`). Tóc dài, tua mũ, chuông, bùa, cờ hồn dùng chuỗi xương con lắc 3 đến 5 đốt (`pendulumChain`) cùng lực đó (2.11). Nhân vật đứng dưới mái (`isSheltered` của 5.15) nhân sức gió với `SHELTER_WIND` (2.13).

**Chống xuyên (2.14)**: mỗi `CharacterModel` khai báo `BODY_COLLIDERS`: viên nang cho thân, hai đùi, hai cẳng chân, cầu cho đầu, gắn theo xương; khi cưỡi thêm viên nang thân Mount từ `MountSeat`. Sau mỗi bước mô phỏng, mọi đỉnh điều khiển của `Ribbon`, `deformSkirt` và `pendulumChain` bị đẩy ra ngoài các khối này bằng hàm thuần `pushOut(p, colliders)` trong `client/src/entities/clothCollide.ts`. Mức giản lược (2.15) bỏ mô phỏng, đặt góc lay `a = strength · A · sin(ωt + phase)` với `A` theo loại phụ kiện, không gọi `pushOut`.

### 3. Enhance_Glow (Yêu cầu 3)

**`shared/glow.ts`**:

```ts
export type GlowTier = 0 | 1 | 2 | 3;
/** 0: +0..+3, 1: +4..+6 (viền nhẹ), 2: +7..+9 (phát sáng + hạt), 3: +10 (hào quang + vệt vung). */
export function glowTier(e: number): GlowTier;
export interface GlowParams { rim: number; emissive: number; particles: number; aura: boolean; trail: boolean }
/** Tham số theo bậc và chất lượng (3.7): Thấp giữ rim/emissive, nhân hạt với 0,45, tắt trail. */
export function glowParams(tier: GlowTier, quality: 'high' | 'low', lod: 'full' | 'reduced' | 'proxy'): GlowParams;
```

Màu phát sáng khai báo ở `SectDef.glow` (thêm vào `shared/data/sects.ts`). Ở bậc 2 trở lên `emissive` vượt ngưỡng bloom hiện tại của `UnrealBloomPass` (`threshold` trong `postfx.ts`), nên Cao tự có bloom (3.3). Hạt bay dùng `Points` chung một vật liệu cho mọi vũ khí; vệt vung (bậc 3) dùng lại kiểu dải `swordTrail` đã có trong `CharacterModel`, bật trong pha ra đòn. `setStealth(true)` hiện đã chỉnh độ mờ mọi vật liệu; nhóm Enhance_Glow nằm trong `root` nên ẩn cùng (3.6). Khi `pvis.e` đổi sang bậc mới, `setGlow` đổi ngay trong khung hình nhận tin (3.5). `forge` result có `to` mới; nếu `glowTier(to) > glowTier(from)` thì `forgeUi.ts` và `CharacterModel` phát hiệu ứng lên cấp và âm thanh `audio.play('glowUp')` (3.8).

**Vũ khí ở mọi vị trí (3.9)**: nhóm Enhance_Glow là con của nhóm mesh vũ khí, không phải con của tay. Khi vũ khí chuyển giữa `handR`, `mountBack` và vị trí vật ngự dưới chân (`flyMount`), cả nhóm đi theo nên mốc giữ nguyên. Hạt bay dùng tọa độ thế giới của vũ khí mỗi khung.

**Bùng sáng khi phóng (3.10)**:

```ts
// shared/glow.ts
/** Hệ số nhân emissive tại t giây kể từ đầu pha phóng: 1,5 tại t = 0, giảm tuyến tính về 1 tại 0,3 s. */
export function releaseFlash(t: number): number;
```

`SkillFxPlayer` gọi `model.flashGlow()` khi vào pha phóng; `CharacterModel` nhân `emissive` của Enhance_Glow với `releaseFlash`.

### 4. Anim_Blender và Hit_Feedback (Yêu cầu 4)

**Anim_Blender (`client/src/entities/animBlender.ts`, thuần, mới)**:

```ts
export type AnimState = 'idle' | 'run' | 'jump' | 'fall' | 'fly' | 'ride' | 'cast' | 'attack' | 'hit' | 'dead' | 'npcWork' | 'npcSit' | 'npcSleep';
/** Thời lượng trộn theo cặp, mặc định 0,18 s, mọi giá trị trong [0,12; 0,25] (4.1). */
export const BLEND_TIME: Partial<Record<AnimState, Partial<Record<AnimState, number>>>>;
export const MAX_JOINT_STEP = (15 * Math.PI) / 180; // mỗi 1/60 s (4.2)
export class AnimBlender {
  /** Chụp tư thế hiện tại làm điểm bắt đầu, đặt thời lượng theo BLEND_TIME. */
  setState(next: AnimState): void;
  /** target = tư thế đích của trạng thái mới tính khung này. Trả tư thế đã trộn và giới hạn tốc độ khớp. */
  step(target: Pose, dt: number): Pose;
  /** Dịch chuyển tức thời do server (snap > 4 m): bỏ trộn, nhảy thẳng tới target (ngoại lệ của 4.2). */
  snap(target: Pose): void;
}
```

`step` làm hai việc: trộn `from → target` theo `smoothstep(t / dur)`, rồi giới hạn mỗi khớp đổi tối đa `MAX_JOINT_STEP · dt · 60`. Bước giới hạn bảo đảm 4.2 cả khi tư thế đích nhảy (ví dụ đổi hướng đòn). `CharacterModel.update` hiện tự nội suy `cur → tgt`; phần này chuyển sang `AnimBlender`. Kiểu `Pose` hiện có được xuất ra để dùng chung.

**Pha đòn đánh (4.3, 4.4, 4.5)**:

```ts
// client/src/entities/attackTiming.ts (thuần)
export interface AttackPhases { windup: number; strike: number; recover: number } // windup ∈ [0,08; 0,15]
export const ATTACK_PHASES: Record<WeaponKind | 'npc', AttackPhases>;
/** Nhận 'hit' của server lúc đòn đang chạy ở thời điểm `elapsed`: trả độ trễ hiển thị ≤ 0,15 s
 *  và hệ số tăng tốc để điểm cuối pha ra đòn rơi đúng lúc hiển thị. */
export function scheduleImpact(elapsed: number, ph: AttackPhases, maxDelay = 0.15): { delay: number; timeScale: number };
```

`playAttack()` bắt đầu pha lấy đà khi nhận sự kiện `use`. Khi nhận `hit`, `game.ts` hỏi `scheduleImpact` rồi hẹn hiển thị số sát thương và hiệu ứng sau `delay`; model tua nhanh phần còn lại của pha lấy đà và pha ra đòn bằng `timeScale`. Nếu đòn đã qua khung trúng (hit tới muộn), `delay = 0`. Server không đổi gì: thời điểm tính sát thương, hồi chiêu, `GLOBAL_COOLDOWN` giữ nguyên (4.5).

**Hit_Feedback (`client/src/fx/hitFeedback.ts`, mới)**:

```ts
export interface HitFeedbackPlan { stopMs: 0 | 50 | 80; shake: { amp: number; dur: number } | null; knock: boolean }
/** Thuần: quyết định phản hồi cho một sự kiện 'hit' (4.6, 4.7, 4.8). */
export function planHitFeedback(ev: { s: number; d: number; a: number; h: HitKind; c?: 1; p?: 1 }, selfId: number, selfMaxHp: number, shakeOn: boolean): HitFeedbackPlan;
/** Thuần: độ lệch camera tại thời điểm t; |offset| ≤ amp ≤ 0,15 m, = 0 khi t ≥ dur (≤ 0,25 s). */
export function shakeOffset(t: number, amp: number, dur: number, seed: number): { x: number; y: number; z: number };
/** Thuần: độ đẩy thân trên theo thời gian: ≤ 0,1 m, về 0 tại 0,2 s (4.10). */
export function knockOffset(t: number): number;
export class HitFeedback { apply(plan: HitFeedbackPlan, models: HitReceiver[]): void; update(dt: number): number /* dt thực cho model */ }
```

Luật `planHitFeedback`: dừng hình chỉ khi `ev.s === selfId || ev.d === selfId` và `h === 'dmg'` và không phải sát thương theo thời gian (`p`), 80 ms nếu `c` (bạo kích) còn lại 50 ms. Rung khi bật "Rung camera" và (`ev.s === selfId && c`) hoặc (`ev.d === selfId && a ≥ 0,1 · selfMaxHp`), biên độ `min(0,15, 0,06 + 0,09 · a / selfMaxHp)`, thời lượng 0,25 s. Dừng hình áp lên model của người đánh và người nhận bằng cách cho `update(dt)` của hai model đó nhận `dt = 0` trong `stopMs`. Đẩy lùi (4.10) dịch nhóm `chest` (thân trên) theo hướng từ người đánh tới người nhận; `root.position` vẫn lấy từ snapshot.

Lựa chọn "Rung camera" thêm vào `client/src/ui/settingsUi.ts`, lưu `localStorage` khóa `vtl.shake` (mặc định bật) (4.8, 4.9). `OrbitCamera.update` cộng `shakeOffset` vào vị trí camera sau bước né Collider.

**Bước chân và dốc (4.11, 4.12)**: nhịp chạy hiện là `phase += dt * hằng số`. Đổi thành `phase += speed * dt / strideLen(heightScale)` với `strideLen = 2 · legLen · sin(swingAmp)`, nên chân chạm đất đứng yên tương đối mặt đất (trượt ≤ 0,05 m mỗi bước). Hàm thuần `footSlip(speed, heightScale, dt)` trong `client/src/entities/gait.ts` tính độ trượt mô phỏng để kiểm thử. Dốc: lấy pháp tuyến từ `Heightfield` dưới chân (client đã có `hf`), nghiêng thân `lean += slopeAlong · 0,5` (tối đa 15°) và cộng độ cao đất dưới từng bàn chân vào góc gối bằng IK hai khớp.

**Áp cho mọi loại (4.13)**: `MonsterModel` và NPC dùng chung `HitReceiver` (mục 14). NPC dùng `ATTACK_PHASES.npc` cho động tác làm việc.

**Tầng chuyển động bổ sung (4.14 đến 4.25)**. `CharacterModel.update` tính tư thế theo thứ tự cố định, mỗi tầng là một hàm thuần nhận `Pose` và trả `Pose`, rồi `AnimBlender.step` giới hạn tốc độ khớp ở cuối:

```mermaid
flowchart LR
    A["Tư thế gốc theo AnimState<br/>(idle phái / stance / run / ride / fly...)"] --> B["Động tác chờ ngẫu nhiên<br/>idleFidget"]
    B --> C["Clip kỹ năng<br/>(Skill_Fx_Def.body)"]
    C --> D["Quay thân trên<br/>torsoTwist"]
    D --> E["Look_At đầu + mắt"]
    E --> F["Foot_IK + hạ hông"]
    F --> G["Hit knock (4.10)"]
    G --> H["AnimBlender.step<br/>giới hạn 15°/khung"]
```

```ts
// client/src/entities/motion/idle.ts (thuần)
export interface IdleSet { base: PoseFn; fidgets: readonly { id: string; dur: number; pose: PoseFn }[] } // ≥ 3 fidget mỗi phái
export const SECT_IDLE: Record<string, IdleSet>;           // 6 phái (4.14)
export const NPC_IDLE: Record<NpcStyle, PoseFn>;          // 12 kiểu NPC
/** Lịch động tác chờ (4.15): sau mỗi khoảng 8–15 s đứng yên (rút từ seed id + số lần), chọn fidget thứ i. */
export function nextFidget(seed: number, k: number, count: number): { wait: number; index: number };

// client/src/entities/motion/stance.ts (thuần)
export const STANCE_HOLD = 6;           // giây sau đòn cuối (4.16)
export const SHEATHE_TIME = 0.4;
export type WeaponHold = 'hand' | 'back' | 'fly';
/** Trạng thái thủ thế từ thời điểm đòn cuối và cờ giao tranh. */
export function stanceAt(now: number, lastCombatAt: number, inCombat: boolean): { stance: boolean; sheathing: number /* 0..1 */ };

// client/src/entities/motion/lookAt.ts (thuần)
export const LOOK = { headYaw: 70, headPitch: 30, eye: 15, maxSpeed: 240, targetRange: 15, idleRange: 4 } as const; // độ, °/s, m
/** Chọn điểm nhìn theo ưu tiên (4.17): mục tiêu ≤ 15 m → NPC đang hội thoại → Player gần nhất ≤ 4 m → null. */
export function pickLookTarget(c: LookCandidates): Vec3 | null;
/** Góc đầu và mắt cần đạt (đã kẹp giới hạn); ngoài giới hạn ngang thì trả về (0, 0) = nhìn thẳng. */
export function lookAngles(forwardYaw: number, from: Vec3, to: Vec3 | null): { headYaw: number; headPitch: number; eyeYaw: number; eyePitch: number };
/** Bước quay giới hạn tốc độ 240°/s. */
export function stepAngle(cur: number, target: number, dt: number, maxDegPerSec: number): number;

// client/src/entities/motion/torso.ts (thuần)
export const TORSO_MAX = (60 * Math.PI) / 180;
export const HIP_FOLLOW_TIME = 0.15;
/** Chia góc lệch tới mục tiêu cho thân trên (≤ 60°) và hông (phần dư, đuổi theo trong 0,15 s) (4.20). */
export function torsoTwist(bodyYaw: number, targetYaw: number, hipOffset: number, dt: number): { chest: number; hip: number };

// client/src/entities/motion/footIk.ts (thuần)
export const FOOT_IK = { tolerance: 0.03, maxPelvisDrop: 0.35, maxStep: 0.5 } as const;
/** Giải IK hai khớp: đầu vào độ cao mặt đỡ dưới mỗi bàn chân, chiều dài đùi/cẳng (nhân heightScale). */
export function solveFeet(i: FootIkInput): { pelvisDrop: number; left: LegAngles | null; right: LegAngles | null };
/** Thuần: vị trí bàn chân suy từ góc chân (forward kinematics), dùng trong kiểm thử. */
export function footPosition(hip: Vec3, a: LegAngles, thigh: number, shin: number): Vec3;

// client/src/entities/motion/transitions.ts (thuần)
export const MOUNT_ON = 0.6, MOUNT_OFF = 0.5, MOUNT_OFF_FAST = 0.2, FLY_ON = 0.4, FLY_OFF = 0.4;
export type Transition = 'mountOn' | 'mountOff' | 'mountOffFast' | 'flyOn' | 'flyOff';
/** Chọn loại chuyển cảnh từ trạng thái cũ/mới; mountOffFast khi xuống do server ép (bị đánh rơi, dịch chuyển). */
export function pickTransition(prev: RideState, next: RideState, forced: boolean): Transition | null;
/** Tiến độ chuyển cảnh [0, 1] tại t; vị trí vật ngự nội suy lưng → chân theo đường cong Bezier. */
export function transitionProgress(tr: Transition, t: number): number;
```

- **Idle và fidget (4.14, 4.15)**: mỗi phái một `base` (Lăng Tiêu đứng chéo chân tay kiếm sau lưng, Huyền Nham chống trượng chắp tay...). `nextFidget` dùng `mulberry32(hash(id, k))`. Có input di chuyển, `skill`, hoặc `inCombat` thì `AnimBlender.setState` về `idle`/`run`/`stance` với `BLEND_TIME` có sẵn, fidget bị bỏ.
- **Thủ thế (4.16)**: `lastCombatAt` lấy từ thời điểm `use` hoặc `hit` cuối liên quan nhân vật (client đã nhận các sự kiện này). Hết 6 s, vũ khí chạy clip cất 0,4 s rồi chuyển `WeaponHold` sang `back`.
- **Look_At (4.17)**: áp lên xương `neck`/`head` và hai con ngươi (1.19). Ứng viên: `Game.target`, NPC trong `NpcDialog` đang mở, `Avatar` gần nhất. Với nhân vật khác (không phải người chơi), mục tiêu lấy từ `d` của `use` cuối trong 6 s.
- **Expression (4.18, 4.19)**: `SkillFxPlayer` và `HitFeedback` đẩy `ExprLayer` vào model: `pain` 0,4 s khi `hit` dmg; `shout` khi kỹ năng có `slot` 5 hoặc 8 từ đầu pha lấy đà tới hết pha phóng; `focus` suốt `cast`; `down` khi `dead`.
- **Quay thân (4.20)**: chỉ đổi góc xương `spine`/`chest` và hông trong phần hình; `root.rotation.y` vẫn lấy theo yaw của snapshot (người khác) hoặc của điều khiển (mình).
- **Foot_IK (4.21)**: độ cao mặt đỡ dưới mỗi bàn chân là `max(hf.heightAt(x, z), floorTop(x, z))` với `floorTop` truy Collider cờ `floor` trong `shared/structures.ts` (bậc thang, sàn). Chỉ chân ở pha chạm đất (theo `phase` của dáng chạy) được IK; chân chênh hơn 0,5 m so với hông chuẩn bị bỏ IK. Phần này mở rộng phần dốc của 4.12.
- **Lên/xuống Mount và ngự kiếm (4.22 đến 4.24)**: khi trạng thái cưỡi hoặc ngự kiếm trong snapshot đổi, `pickTransition` chọn clip; `root.position` vẫn theo snapshot ngay từ khung đầu, clip chỉ dịch hông và chân trong không gian cục bộ, nên server không bị chậm (4.24). Với ngự kiếm, vật ngự của phái (kiếm, trượng, quạt, cờ, bùa, đao) là chính mesh vũ khí, đổi `WeaponHold` sang `fly` và bay theo Bezier lưng → chân. Chân trong `mountOn` giải bằng `seatPose` (1.16) ở cuối clip, giữa clip kẹp ngoài viên nang Mount (2.14).
- **LOD (4.25)**: `reduced` bỏ các tầng `idleFidget`, `lookAt`, `footIk`, `expression`, giữ tư thế gốc, thủ thế và chuyển cảnh.

### 18. Hiệu ứng kỹ năng chỉn chu (Yêu cầu 18)

Mục này đặt ngay sau mục 4 vì cùng nhóm ưu tiên 1. Nó thay đường gọi `fx.playSkill(...)` một lần trong `game.onEvent` bằng `SkillFxPlayer` phát hiệu ứng theo pha, và tái dùng các bộ dựng đã có trong `FxManager` (`swordQi`, `flyingSword`, `swordRain`, `bell`, `palmStamp`, `talisman`, `lightning`, `soundWave`, `ghostWisp`, `soulCircle`, `runeCircle`, `ParticlePool`...).

**Skill_Fx_Def (`client/src/fx/skillFx/types.ts`, thuần, không import Three.js)**:

```ts
export type FxPhase = 'windup' | 'release' | 'travel' | 'impact' | 'linger';
export const PHASE_ORDER: readonly FxPhase[] = ['windup', 'release', 'travel', 'impact', 'linger'];
export const PHASE_LIMITS = {
  windupInstant: [0.08, 0.15], release: [0.05, 0.15], linger: [0.3, 1.5], travelMaxLate: 0.15, // giây
} as const;

/** Tên bộ dựng đăng ký trong FX_BUILDERS (client/src/fx/builders.ts). */
export type BuilderId = string;
export interface FxLayer { builder: BuilderId; params?: Record<string, number | string | boolean>; particles: number /* hạt ở bậc 1, Cao */; color?: 'sect' | 'dao' | number; light?: boolean; distort?: boolean }
export interface PhaseDef {
  dur?: number;               // windup (kỹ năng tức thời), release, linger; travel tính theo tốc độ
  layers: readonly FxLayer[];
  body?: BodyClipId;          // animation cơ thể của pha (18.3, 18.4)
  sound?: SoundCueId;         // âm thanh tổng hợp của pha (18.26)
}
export interface SkillFxDef {
  id: string;                 // = id kỹ năng / 'summon:<id>:<đòn>' / 'deploy:<id>' / 'mon:<monsterId>:special'
  phases: Partial<Record<FxPhase, PhaseDef>>;
  travel?: { speed: number; arc: number; homing: true };   // có vật bay (18.9)
  impactVariants?: Partial<Record<ImpactKind, readonly FxLayer[]>>; // ghi đè lớp trúng mặc định (18.10)
  dao?: Record<string /* daoId */, { color: number; swap?: Partial<Record<FxPhase, readonly FxLayer[]>> }>; // 18.17
  tier10?: readonly FxLayer[];                              // lớp phụ ở Skill_Level 10 (18.11)
  decal?: { shape: 'circle' | 'cone' | 'line'; radiusFrom: 'skill' | 'deployable'; angle?: number; width?: number }; // 18.16
}
export type ImpactKind = 'normal' | 'crit' | 'absorb' | 'miss' | 'immune' | 'heal';
```

Dữ liệu chia file: `client/src/fx/skillFx/defs/<sectId>.ts` (6 kỹ năng mỗi phái và 9 kỹ năng Đạo của 3 Dao_Path), `summons.ts`, `deployables.ts`, `monsters.ts` (mỗi quái có `special` và mỗi boss), gộp trong `SKILL_FX: Record<string, SkillFxDef>`. Ví dụ Lăng Tiêu: `lt_luu_van` dùng `body: 'slash3'` và 3 lớp `swordQi` lệch góc ở pha phóng; `lt_phi_kiem` có `travel { speed: 90 }` với `flyingSword`; `lt_kiem_khi` dùng `body: 'spin'`, `swordRing` và decal tròn 5 m; `lt_van_kiem` dùng `body: 'raiseThrust'`, pha lấy đà có `shout`, pha trúng `swordRain` cộng `shockwave`. Bộ dựng mới cần thêm vào `FxManager`: `chargeGather` (hạt tụ về tay), `fizzle` (tan khi bị ngắt), `critFlare` (tia sáng chữ thập), `shieldShatter`, `missStreak`, `immuneRing`, `resourceAura` (theo phái), `decal` (mục dưới).

**Bộ dựng (`client/src/fx/builders.ts`)**: `FX_BUILDERS: Record<BuilderId, (fx: FxManager, ctx: FxCtx, layer: FxLayer, scale: FxScale) => FxHandle>`. Mỗi hàm bọc một phương thức của `FxManager`; `FxHandle` có `stop(fade: number)` để pha vận công tan khi `int` (18.5). `FxScale = { particles: number; size: number; alpha: number; light: boolean; distort: boolean }` do `fxScale(...)` tính (mục Fx_Budget).

**Lịch pha (`client/src/fx/skillFx/timeline.ts`, thuần)**:

```ts
export interface TimelineInput {
  def: SkillFxDef; castTime: number;   // từ SkillDef
  cast: boolean;                       // đã nhận 'cast' trước 'use'
  predictedAt: number | null;          // thời điểm bắt đầu lấy đà dự đoán (18.7)
  useAt: number;                       // thời điểm nhận 'use'
  hitAt: number | null;                // thời điểm nhận 'hit' đầu tiên (cùng tick với 'use' khi tức thời)
  distance: number;                    // tới mục tiêu hiển thị (vật bay)
}
export interface Timeline { windup: [number, number] | null; release: [number, number]; travel: [number, number] | null; impact: number; lingerEnd: number }
/** Xếp pha liên tiếp không chồng; impact = thời điểm hiển thị số sát thương theo scheduleImpact (4.4), luôn ≤ hitAt + 0,15. */
export function planTimeline(i: TimelineInput): Timeline;
```

Luật của `planTimeline`:
- Vận công (`cast` có): `windup = [castStart, castStart + castTime]` lặp clip vận công (18.4); khi `use` đến, bỏ lấy đà và vào pha phóng (18.6).
- Tức thời: `windup` dài `def.phases.windup.dur` trong [0,08; 0,15], bắt đầu tại `predictedAt ?? useAt`. Nếu đã dự đoán thì phần lấy đà còn lại thường đã gần hết khi `use` tới.
- Pha phóng và pha bay được nén bằng hệ số `timeScale` của `scheduleImpact` (mở rộng nhận tổng `release + travel`) sao cho `impact ≤ hitAt + 0,15` (18.6, 18.9). Vật bay có thời gian bay tự nhiên `distance / speed`; nếu dài hơn phần còn lại thì tăng tốc độ hiển thị. Vật bay bám `PosFn` của mục tiêu (`homing`).
- Kỹ năng nhiều đòn (`hits: 3`): mỗi `hit` có pha trúng riêng neo theo `scheduleImpact` của chính nó.
- `lingerEnd = impact + linger.dur` (Deployable: tới khi server xóa Deployable).

```mermaid
sequenceDiagram
    participant K as Bàn phím
    participant C as Game_Client (SkillFxPlayer)
    participant S as Game_Server
    K->>C: bấm kỹ năng tức thời
    C->>C: dự đoán: bắt đầu windup (≤150 ms)
    C->>S: { t: 'skill', sk, d }
    S-->>C: ev use { s, sk, d, l } + hit { s, d, a, h, c }
    C->>C: planTimeline: release (+ travel) nén để impact ≤ hit + 150 ms
    C->>C: impact: số sát thương + biến thể trúng + âm thanh
    C->>C: linger 0,3–1,5 s
    Note over C: không có use trong 300 ms → hủy dự đoán, trộn 0,15 s
```

**Dự đoán lấy đà (18.7, 18.8)**: `Game.useSkill` gọi `SkillFxPlayer.predict(sk)` khi `predictable(sk, me)` đúng: `castTime === 0`, hồi chiêu và hồi chiêu chung ở client đã hết, `mp ≥ mpCost`, không bị khống chế. Hàm thuần `predictionOutcome(pressAt, useAt | null, rejectedAt | null, now)` trả `'pending' | 'confirmed' | 'cancel'`; `cancel` khi quá 300 ms không có `use` hoặc có `notice` từ chối. Khi hủy, `AnimBlender.setState` về trạng thái trước với thời lượng 0,15 s, mọi `FxHandle` của pha lấy đà `stop(0.15)`, không phát âm pha phóng.

**Biến thể trúng (18.10)**:

```ts
/** Thuần: loại hiệu ứng trúng từ sự kiện hit. */
export function impactKind(h: HitKind, crit: boolean): ImpactKind; // dmg+c → crit, dmg → normal, absorb, miss, immune, heal
export const CRIT_SCALE = 1.5;
```

`crit` dùng lớp trúng của kỹ năng nhân kích thước `CRIT_SCALE` cộng `critFlare` và âm `impact_crit` (cao hơn một quãng); `absorb` dùng `shieldShatter` trên vỏ khiên hiện có (`fx.shield`) với màu khiên; `miss` dùng `missStreak` và bỏ `flashHit`; `immune` dùng `immuneRing`; `heal` dùng `healLotus`/`heal`. `impactVariants` của từng kỹ năng ghi đè lớp mặc định.

**Skill_Level và Dao_Path (18.11, 18.17, 18.18)**:

```ts
export type LevelTier = 0 | 1 | 2 | 3;
export function levelTier(l: number): LevelTier;          // 1–3 → 0, 4–6 → 1, 7–9 → 2, 10 → 3
export const TIER_PARTICLES = [1, 1.15, 1.3, 1.5] as const;
export const TIER_SIZE = [1, 1.07, 1.14, 1.2] as const;
/** Ghép lớp cuối cùng của một pha: lớp gốc → thay theo Dao_Path → thêm tier10 nếu bậc 3. Kích thước decal không nhân TIER_SIZE. */
export function resolvePhase(def: SkillFxDef, phase: FxPhase, l: number, dao: string | null): readonly FxLayer[];
```

`use` thêm trường `l` (Skill_Level; thiếu thì 1). `GearVis` thêm `dao: string | null`, gửi trong `pvis` khi vào AOI và khi Skill_System đổi Dao_Path (dùng `broadcastVis` sẵn có). Đánh thường và kỹ năng ô 1 đến 5 có `dao[daoId].color` và tối thiểu một lớp trong `swap`; kỹ năng Đạo ô 6 đến 8 chỉ thuộc một Dao_Path nên dùng lớp riêng (18.17).

**Ground_Decal (`client/src/fx/groundDecal.ts`)** (18.15, 18.16):

```ts
// thuần
export type DecalShape = { kind: 'circle'; r: number } | { kind: 'cone'; r: number; angle: number } | { kind: 'line'; len: number; width: number };
/** Lưới decal: lưới phẳng trong hình bao của shape, mỗi đỉnh y = heightAt(x, z) + 0,04 (bám địa hình); trả cả hình bao để kiểm thử. */
export function decalVertices(shape: DecalShape, cx: number, cz: number, yaw: number, heightAt: (x: number, z: number) => number, step: number): { pos: Float32Array; bounds: Box2 };
/** Độ lấp đầy [0, 1]: tuyến tính từ startMs tới atMs, = 1 khi now ≥ atMs. */
export function decalFill(nowMs: number, startMs: number, atMs: number): number;
export function decalColor(hostile: boolean, sectColor: number): number; // hostile → 0xff5a2a
```

Shader decal vẽ viền rõ, phần trong mờ, và vòng lấp từ tâm ra theo `uFill`. `depthWrite = false`, `polygonOffset`, vẽ sau địa hình. Decal kỹ năng của Player: tâm lấy từ `cast.x/z` (kỹ năng vận công) hoặc vị trí mục tiêu/bản thân lúc `use`; bán kính lấy thẳng từ `SkillDef.radius` hoặc bán kính Deployable của spec lối chơi, không nhân `TIER_SIZE` (18.11, 18.16).

**Telegraph trên server (18.12 đến 18.14)**:

```ts
// shared/telegraph.ts (thuần, server và client cùng import)
export type TgShape = 'circle' | 'cone' | 'line';
export interface TelegraphDef { shape: TgShape; r: number; angle?: number; width?: number; windup?: number }
export const TG_WINDUP = { monster: 1.0, boss: 1.5 } as const;
export function telegraphWindup(def: MonsterDef): number;   // def.special.windup ?? (def.boss ? 1.5 : 1.0)
/** Điểm (có bán kính thân) nằm trong vùng: circle theo khoảng cách, cone thêm góc, line theo hình chữ nhật xoay yaw. */
export function inTelegraph(t: TelegraphDef, cx: number, cz: number, yaw: number, px: number, pz: number, bodyR: number): boolean;
```

`MonsterDef.special` thêm `shape` (mặc định `circle` với `radius` hiện có) và `windup` tùy chọn. `server/combat.ts`: `monsterSpecial(m)` không gây sát thương ngay mà đặt `m.pendingSpecial = { atTick, cx, cz, yaw }` và phát `{ k: 'tg', s, sk: 'mon_special', x, z, yaw, sh, r, a?, w?, at }` với `at` là Server_Time ms. Trong `World.step`, quái có `pendingSpecial` bỏ qua di chuyển và đòn thường (18.13). Tới `atTick`, server duyệt `unitsNear` và gọi `strike` cho Player có `inTelegraph(...)` đúng tại vị trí lúc đó, rồi phát `use` như cũ (18.12). Nếu quái chết hoặc nhận trạng thái `stun` trước `atTick`, xóa `pendingSpecial` và phát `{ k: 'tgx', s }` (18.14). Client nhận `tg`: dựng Ground_Decal với `decalFill(serverNow(), recvServerMs, at)`, dùng đồng hồ đồng bộ của 5.3 nên sai số chủ yếu là độ lệch đồng hồ (thường dưới 100 ms), và cho `MonsterModel` phát clip tụ lực (`charge`) dài đúng thời gian còn lại (18.15).

**Sect_Resource (18.19 đến 18.21)**:

```ts
// shared/sectResourceVis.ts (thuần)
export type ResourceLevel = 0 | 1 | 2 | 3;   // 0, (0; 50%), [50%; 100%), đầy
export function resourceLevel(v: number, max: number): ResourceLevel;
/** Bộ giới hạn gửi: chỉ gửi khi mức đổi, tối thiểu 500 ms giữa hai lần gửi của cùng Player; mức đổi trong lúc chờ được gửi khi hết 500 ms. */
export class ResourceVisThrottle { update(id: number, lv: ResourceLevel, nowMs: number): ResourceLevel | null; flush(nowMs: number): [number, ResourceLevel][] }
```

Server gửi `{ t: 'pres', id, lv }` cho phiên trong AOI 200 m qua `ResourceVisThrottle` (18.21); người chơi tự thấy giá trị chính xác của mình qua kênh của spec lối chơi. `SECT_RESOURCE_FX: Record<sectId, { levels: [FxLayer[], FxLayer[], FxLayer[], FxLayer[]]; spend: FxLayer[] }>`: Kiếm Ý là 1 đến 3 thanh kiếm khí lơ lửng sau lưng, Phật Lực là vầng sáng sau đầu đậm dần, các phái còn lại theo chủ đề tài nguyên (lửa hồn, huyết khí, bùa bay, giọt nước xoay). Khi kỹ năng tiêu Sect_Resource được `use`, `SkillFxPlayer` phát `spend` trên người và gọi `ResourceBar.spend()` cùng khung (18.19, 18.20). `client/src/ui/resourceBar.ts` (mới) vẽ thanh theo kiểu phái, nhấp sáng khi đầy, hiện phần sắp tiêu khi trỏ chuột vào ô kỹ năng có tiêu hao.

**Đọc rõ khi đông người (18.22, 18.23)**:

```ts
export type FxRelation = 'self' | 'targetsSelf' | 'party' | 'other';
export type OthersFx = 'full' | 'reduced' | 'minimal';
/** Hệ số độ sáng và độ đục; decal/Telegraph thù địch chứa Player người chơi luôn 1. */
export function fxAlpha(rel: FxRelation, setting: OthersFx, hostileDecalCoversSelf: boolean): number;
// full: 1 mọi người; reduced: self/targetsSelf 1, party 0,6, other 0,35; minimal: như reduced nhưng other 0,15 và hạt = 0
```

`rel` tính từ `ev.s === selfId` (self), `ev.d === selfId` hoặc decal chứa vị trí mình (targetsSelf), `partyIds` (party). Lựa chọn lưu khóa `vtl.othersFx` trong `settingsUi.ts`, mặc định `reduced`.

**Fx_Budget (18.24, 18.25)**:

```ts
// client/src/fx/fxBudget.ts (thuần)
export const FX_BUDGET = { high: { total: 6000, perUse: 400, lights: 4 }, low: { total: 2500, perUse: 150, lights: 0 }, reservedSelf: 0.4, lowParticleScale: 0.45 } as const;
export interface FxRequest { id: number; rel: FxRelation; dist: number; particles: number; wantsLight: boolean }
/** Cấp hạt và đèn cho các yêu cầu đang sống: mỗi yêu cầu ≤ perUse; tổng ≤ total;
 *  self + targetsSelf được dùng tới toàn bộ ngân sách và luôn được tối thiểu 40% nếu cần;
 *  phần còn lại chia cho party rồi other, cắt từ người ở xa nhất trước. */
export function allocateFx(reqs: readonly FxRequest[], q: GfxQuality): Map<number, { particles: number; light: boolean }>;
export function fxScale(tier: LevelTier, q: GfxQuality, alpha: number): FxScale; // Thấp: hạt × 0,45, light = false, distort = false
```

`SkillFxPlayer` gọi `allocateFx` mỗi khung trên các hiệu ứng đang sống trước khi `ParticlePool.emit`. Ở Thấp, `fxScale` nhân hạt 0,45 và tắt đèn động, méo không gian (lớp có `distort` bị bỏ); decal, Telegraph và lớp chính (lớp đầu tiên của mỗi pha) luôn giữ (18.25). Debug_Panel hiện thêm số hạt kỹ năng, số đèn động và số giọng âm thanh.

**Âm thanh theo pha (18.26)**: `audio.ts` thêm `cue(id: SoundCueId, opts: { vol: number; pan: number; priority: 0 | 1 | 2 | 3 })` tổng hợp bằng Web Audio (bộ dao động, tiếng ồn lọc, bao âm ADSR) như các âm hiện có, và `VoicePool` 24 giọng:

```ts
// client/src/audio/voices.ts (thuần)
export const MAX_VOICES = 24;
/** Chọn giọng bị cắt khi đầy: ưu tiên thấp nhất (other < party < targetsSelf < self), cùng ưu tiên thì giọng cũ nhất; trả null nếu giọng mới có ưu tiên thấp hơn mọi giọng đang phát. */
export function pickVoiceToSteal(active: readonly { priority: number; startedAt: number }[], incoming: number): number | null;
export function skillVolume(dist: number, rel: FxRelation): number; // 0 khi dist ≥ 60, giảm theo (1 - d/60)², other và party × 0,5
```

Âm của mỗi pha phát trong cùng lần gọi `SkillFxPlayer.update` khi pha bắt đầu, lên lịch bằng `AudioContext.currentTime` nên lệch dưới 20 ms.

**Server giữ nguyên luật (18.27)**: `SkillFxDef` chỉ ở `client/`; kiểm thử tĩnh khẳng định `server/` và `shared/combat.ts` không import `client/src/fx`. Chỉ `monsterSpecial` đổi (Telegraph), có kiểm thử riêng.

**Benchmark và Showroom (18.29, 18.30)**: Benchmark_Scene thêm 20 Avatar tung lần lượt kỹ năng diện rộng của phái mình mỗi 1,5 giây, dùng chung đường `SkillFxPlayer` với sự kiện giả. Showroom thêm bảng "Kỹ năng": chọn phái → kỹ năng (kể cả Đạo, Summon, Deployable, chiêu quái), nút phát cả chuỗi hoặc từng Fx_Phase, tua tới pha kế, tốc độ 1 / 0,25 / 0,1 (nhân `dt` của `FxManager` và model), thanh Skill_Level 1 đến 10, chọn Dao_Path, chọn `ImpactKind`, chọn mức Sect_Resource, nút "20 người" và nhãn số hạt hiện tại.

### 5. Game_Clock và Weather_State (Yêu cầu 5)

**`shared/gameClock.ts`** (thuần):

```ts
export const DEFAULT_DAY_MINUTES = 120;
/** Giờ game [0, 24). Tính theo giờ địa phương của tz để khi dayMinutes = 1440 thì trùng giờ thật. */
export function gameHours(serverMs: number, dayMinutes: number, tz: string): number;
export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';
/** 04–05 dawn, 05–18 day, 18–19 dusk, 19–04 night (5.4). */
export function dayPhase(hours: number): DayPhase;

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'fog' | 'snow';
export interface WeatherState { zoneId: string; kind: WeatherKind; intensity: number /* [0,3;1] */; startMs: number; endMs: number }
export const WEATHER_SLOT_MS = 30 * 60_000;
export const WEATHER_JITTER_MS = 5 * 60_000;
/** Ranh giới đợt thứ k của Zone: k·30 phút + jitter ∈ [-5, 5] phút từ hash2(zoneSeed, k). */
export function weatherBoundary(zoneSeed: number, k: number): number;
/** Weather_State tại serverMs (5.7, 5.8, 5.9): tìm k sao cho boundary(k) ≤ t < boundary(k+1), rút loại theo Climate_Table. */
export function weatherAt(zoneId: string, serverMs: number, worldSeed: number): WeatherState;
```

`weatherBoundary` tăng ngặt vì `30 - 5 - 5 = 20 > 0`, nên mỗi đợt dài trong [20, 40] phút. Loại thời tiết rút bằng `hash2(zoneSeed, k)` theo tỉ lệ trong Climate_Table; loại `snow` có tỉ lệ 0 khi Zone không cho tuyết (5.9). Đợt kế tiếp được rút lại nếu trùng loại đợt trước quá 2 lần liên tiếp, để tránh mưa kéo dài cả giờ (rút lại vẫn tất định).

**`shared/data/climate.ts`**: `CLIMATES: Record<zoneId, { weights: Record<WeatherKind, number>; snow: boolean; caveLight?: number }>`. Tuyết cho phép khi Zone khai báo `cold` hoặc độ cao trung bình vùng trên 105 m (tính trong kiểm thử dữ liệu).

**`server/environment.ts`** (`EnvironmentSystem`, mới):

```ts
export class EnvironmentSystem {
  constructor(private w: EnvWorld, cfg: { dayMinutes: number; tz: string; worldSeed: number });
  snapshot(nowMs: number): EnvView;             // gửi trong welcome (5.2)
  update(nowMs: number): void;                  // mỗi giây: Zone nào đổi Weather_State → broadcast { t: 'weather', w } (5.10)
}
export interface EnvView { serverMs: number; dayMinutes: number; tz: string; weather: WeatherState[] }
```

Cấu hình `dayMinutes` đọc từ biến môi trường `VTL_DAY_MINUTES` (mặc định 120), cùng chỗ với cấu hình hiện có trong `server/index.ts`. 5.16: không hệ thống chiến đấu, di chuyển nào import `gameClock.ts`; chỉ `EnvironmentSystem` và `NpcSystem`.

**Đồng bộ giờ (5.3)**: `pong` thêm `ms` (Server_Time). Client giữ `offset = serverMs + rtt/2 - Date.now()` theo trung vị 5 lần ping gần nhất (ping hiện đã chạy định kỳ trong `net.ts`). Độ lệch sau bù thường dưới 100 ms, xa dưới giới hạn 2 giây. Debug_Panel hiển thị Game_Clock, Weather_State của Zone hiện tại và `offset` (5.18).

**Sky_Renderer (`client/src/world/sky.ts`)**: `SUN_DIR` hằng đổi thành trạng thái tính mỗi khung:

```ts
// client/src/world/skyState.ts (thuần)
export interface SkyState { sunDir: Vec3; moonDir: Vec3; sunIntensity: number; ambient: number; top: number; horizon: number; fog: number; fogDensity: number; stars: number; nightLights: boolean }
export function skyState(hours: number, w: { kind: WeatherKind; intensity: number }): SkyState;
export const MIN_NIGHT_RATIO = 0.25;
```

Mặt trời quay quanh trục nghiêng theo `hours`; giữa các mốc pha, màu trời nội suy liên tục giữa bảng màu `SKY_DAY`, `SKY_DUSK`, `SKY_NIGHT` (bảng `SKY` hiện có thành `SKY_DAY`). Tổng ánh sáng `sunIntensity + ambient` ban đêm giữ tối thiểu 25% ban ngày bằng ánh trăng và `HemisphereLight` (5.5). `nightLights = dayPhase !== 'day'` bật vật liệu phát sáng của đèn lồng, cửa sổ, đỉnh hương trong `architecture.ts` và `structureView.ts` (5.6). Sương mù: `fogDensity` tính để tầm nhìn (khoảng cách sương đạt 95%) là `lerp(120, 60, intensity)` m khi thời tiết là `fog` (5.13). `Environment.update` nhận thêm `sky: SkyState`. Vòm trời thêm sao (điểm sáng trên shader vòm, độ sáng theo `stars`) và đĩa trăng.

**Weather_Renderer (`client/src/world/weather.ts`, mới)**:

```ts
export class WeatherRenderer {
  setTarget(w: WeatherState): void;          // trộn từ trạng thái hiện tại sang mới trong 30 s (5.11)
  update(dt: number, cam: THREE.Vector3, sheltered: boolean, quality: GfxQuality): void;
}
/** Thuần: hệ số trộn tại thời điểm t kể từ lúc đổi: 0 → 1 tuyến tính trong 30 s. */
export function weatherBlend(t: number): number;
/** Thuần: số hạt theo chất lượng; Thấp ≤ 30% Cao (5.17). */
export function particleBudget(kind: WeatherKind, intensity: number, quality: GfxQuality): number;
```

Mưa: một `LineSegments` dạng vệt quanh camera (hộp 40 m bao camera, cuộn theo thời gian trong shader), vệt nước mặt đất là bản đồ ướt trộn vào shader địa hình (tối màu, tăng độ bóng) chỉ ở Cao, vòng gợn trên mặt nước là ô texture gợn trong shader nước, âm thanh mưa là tiếng ồn lọc tạo bằng Web Audio trong `audio.ts` (5.12). Tuyết: `Points` quanh camera, và uniform `uSnowCover` tăng trọng số lớp tuyết trên mặt phẳng (5.14). Khi Player đổi Zone, `setTarget(weatherOf(newZone))` cũng trộn 30 s (5.11). Mái che (5.15): `isSheltered(x, y, z)` trong `shared/structures.ts` trả true nếu có Collider cờ `roof` chứa (x, z) và nằm cao hơn y, hoặc điểm nằm trong Structure_Set dạng động. Khi sheltered, hạt trong hộp bao mái bị ẩn bằng uniform hộp loại trừ.

### 6. Terrain_Layer, đá trang trí, Trail_Network (Yêu cầu 6)

**`shared/world/terrainLayers.ts`** (thuần, là bản gốc của công thức shader):

```ts
export type LayerId = 'grass' | 'dirt' | 'rock' | 'sand' | 'snow';
export const LAYERS: readonly LayerId[];
export const ROCK_SLOPE_DEG = 35; export const SAND_ABOVE_WATER = 1.4; export const SNOW_HEIGHT = 105; export const SNOW_MAX_SLOPE_DEG = 45;
/** Trọng số 5 lớp, tổng = 1 (6.1, 6.3). trail ∈ [0,1] từ trailMask. */
export function layerWeights(h: number, slopeDeg: number, trail: number, snowCover = 0): Record<LayerId, number>;
/** Thấp (6.9): giữ 3 trọng số lớn nhất, chuẩn hóa lại. */
export function topLayers(w: Record<LayerId, number>, k: number): Record<LayerId, number>;
```

`client/src/world/terrain.ts` chuyển màu theo đỉnh sang shader tính trọng số theo điểm ảnh (cùng công thức, viết lại bằng GLSL trong `GLSL_LAYERS`). Mỗi lớp có texture tự sinh bằng canvas khi khởi động (512×512, nhiễu fbm nhiều tần số; đá có vân nứt, cát có gợn, tuyết có lấm tấm). Chống lặp ở 50 m bằng lấy mẫu hai tỉ lệ (1 lần mỗi 4 m và 1 lần mỗi 37 m) trộn với nhiễu thấp tần (6.2). Thấp dùng macro `LAYER_TOPK 3` (6.9). Kiểm thử đối chiếu một bảng 50 điểm mẫu giữa bản TS và kết quả đọc lại từ shader trong Showroom là kiểm thủ công; kiểm thử tự động chạy trên bản TS.

**`shared/world/trails.ts`** (Trail_Network):

```ts
export interface Trail { id: string; zoneId: string | null; width: number /* 3..5 */; pts: [number, number][] }
export const TRAILS: readonly Trail[];   // gồm 5 đường ROADS hiện có (giữ nguyên tọa độ) + đường mới tới lối vào mỗi Zone (6.4, 6.5)
export function trailMask(x: number, z: number): number; // 0..1, viền chuyển dần 1,5 m
export function nearestTrailPoint(x: number, z: number): { x: number; z: number; d: number };
```

`client/src/world/shared.ts` giữ `roadMask` làm bí danh gọi `trailMask` để `grass.ts`, `vegetation.ts`, `isGrassAllowed` không phải đổi (6.5). Đường mới vạch bằng một công cụ chạy một lần (`server/tools/planTrails.ts`) dùng `findPath` trong `shared/pathfinding.ts` với chi phí phạt dốc, rồi giản lược điểm và ghi tay vào `trails.ts`. Dữ liệu cố định trong mã nên client và server không phải chạy tìm đường lúc khởi động.

**`shared/world/rockLayout.ts`**:

```ts
export interface RockSpot { x: number; z: number; kind: number /* 0..5, ≥6 kiểu */; scale: number; rot: number; height: number }
/** Tất định từ TERRAIN_SEED (6.6): bỏ chỗ trailMask > 0, trong PLAZA_RADIUS + 4, nước sâu, Structure_Set. */
export function computeRockSpots(hf: Heightfield): RockSpot[];
export const ROCK_COLLIDE_HEIGHT = 1.2;
```

`collidersFor(hf)` trong `shared/structures.ts` thêm Collider tròn cho mọi `RockSpot` có `height > 1.2` (6.7), theo đúng cách spec lối chơi thêm Collider cây. Client dựng đá bằng `InstancedMesh` cho từng kiểu (6 lưới, `displace` có sẵn trong `world/shared.ts`).

### 7. Nước và thác (Yêu cầu 7)

**`client/src/world/water.ts`** (mới, tách `createWater` từ `terrain.ts`):

- Cao: `Reflector` phẳng tại `WATER_LEVEL`, render target `0,5 ×` kích thước màn hình, lớp camera phản chiếu gồm địa hình, Structure_Set, nhân vật (layer 0) và vòm trời; bỏ cỏ, hạt, bảng tên. Shader nước hiện có đọc texture phản chiếu thay cho màu trời, lệch UV theo pháp tuyến sóng (7.1). Thấp: giữ đúng shader Fresnel màu trời hiện có (7.2).
- Uniform màu trời, hướng mặt trời và mặt trăng lấy từ `SkyState`, độ nhám tăng khi mưa (7.3).
- Gợn quanh Player đang lội (7.4): tối đa 8 vòng gợn gần camera truyền qua mảng uniform `uRipples[8]` (x, z, thời điểm bắt đầu), phát khi `isInWater` đúng và Player di chuyển.

**`shared/data/waterfalls.ts`**:

```ts
export interface WaterfallDef { id: string; top: { x: number; y: number; z: number }; bottom: { x: number; y: number; z: number }; width: number }
export const WATERFALLS: readonly WaterfallDef[]; // ≥ 3, đặt ở vách dốc cạnh nước (7.5)
```

Dựng mỗi thác (7.6): dải lưới cong theo vách, texture dòng chảy tự sinh cuộn theo `uTime`, đĩa bọt ở chân, `Points` bụi nước. Âm thanh (7.7): `waterfallGain(d) = d ≥ 60 ? 0 : (1 - d/60)²` (thuần, trong `client/src/audio/spatial.ts`), nguồn là tiếng ồn lọc dải thấp trong `audio.ts`. Server không dùng thác trong mô phỏng; luật lội nước theo `WATER_LEVEL` không đổi (7.8).

### 8. Structure_Set (Yêu cầu 8)

**`shared/world/structureSets.ts`**:

```ts
export type SetKind = 'village' | 'cave' | 'temple';
export interface StyleDef { id: string; wall: number; roof: number; column: number; stone: number; columnShape: 'round' | 'square' | 'carved' }
export type Piece =
  | { k: 'wall'; x: number; z: number; w: number; d: number; h: number; rot: number }
  | { k: 'column'; x: number; z: number; r: number; h: number }
  | { k: 'roof'; x: number; z: number; w: number; d: number; y: number; h: number; rot: number; low: boolean }
  | { k: 'step'; x: number; z: number; w: number; d: number; top: number; rot: number }
  | { k: 'caveWall'; x: number; z: number; r: number; h: number }
  | { k: 'prop'; x: number; z: number; kind: string; rot: number }; // không va chạm (đèn, chậu, xe)
export interface StructureSetDef {
  id: string; zoneId: string; kind: SetKind; style: string;
  x: number; z: number; rot: number;
  entrance: { x: number; z: number };
  pieces: Piece[];             // tọa độ cục bộ
  waypoint?: { id: string; x: number; z: number };  // làng (8.9)
  villagers?: string[];        // id NPC dân làng, ≥ 3 với làng (8.9)
  caveLight?: { color: number; intensity: number }; // động (8.8)
}
export const STYLES: readonly StyleDef[];
export const STRUCTURE_SETS: readonly StructureSetDef[]; // ≥ 1 mỗi Zone; ≥ 2 làng, 2 động, 2 đền (8.1)
/** Hình bao thế giới của một mảnh: dùng cho cả Collider và kiểm thử khớp hình (8.4). */
export function pieceBounds(set: StructureSetDef, p: Piece, hf: Heightfield): Bounds | null;
export function structureColliders(set: StructureSetDef, hf: Heightfield): Collider[]; // 8.3
export function insideCave(x: number, z: number): StructureSetDef | null;
```

`collidersFor` gộp `structureColliders` của mọi Structure_Set. `wall`, `column`, `caveWall`, `roof` có `low` thành Collider chặn; `step` và sàn thành Collider cờ `floor` (cờ đã có); `roof` có thêm cờ mới `roof` cho 5.15. Collider hộp hiện có hỗ trợ góc xoay (`rot`) như cổng tam quan.

**`client/src/world/structureView.ts`** (mới) dựng từ cùng `pieces` và cùng `pieceBounds`: kích thước lưới chính bằng hình bao (8.4), phần trang trí (mái cong `curvedRoof`, đầu cột) không vượt hình bao quá 0,1 m. Gộp lưới theo `style` bằng `mergeColored` (đã có) thành một lưới mỗi phong cách mỗi Structure_Set, và `InstancedMesh` cho cột, đèn (8.10). Camera bị che dùng cơ chế va chạm camera của spec lối chơi, vì Collider mới nằm chung trong `collidersFor` (8.7). Trong động (8.8), `skyState` được nhân hệ số `caveDim` (ánh mặt trời 0,15, sương ngoài trời tắt) và thêm `PointLight` theo `caveLight`, trộn 1 giây khi ra vào.

### 9. Post_Pipeline (Yêu cầu 9)

`client/src/world/postfx.ts` giữ thứ tự: `RenderPass` → `UnrealBloomPass` → **`GodRaysPass` (mới)** → **`DepthBlurPass` (mới)** → pass chỉnh màu và vignette hiện có (9.1).

- **GodRaysPass**: vẽ mặt nạ che khuất ở 1/4 độ phân giải (nguồn sáng trắng, mọi vật đen, dùng `scene.overrideMaterial` màu đen và đĩa mặt trời hoặc trăng trắng), rồi mờ xuyên tâm 32 mẫu từ vị trí màn hình của nguồn sáng, cộng vào ảnh. Bật khi nguồn sáng trong khung hoặc cách mép tối đa 20% chiều rộng (`godRayVisible(ndc)` thuần) (9.2). Cường độ nhân `1 - intensity · (kind === 'rain' || kind === 'fog' ? 0,8 : 0)` (9.3).
- **DepthBlurPass**: đọc `depthTexture` của render target chính, hệ số mờ `coc = smoothstep(40, 90, viewDist)`, mờ tách hai chiều ở 1/2 độ phân giải (9.4). Bảng tên (`nameTag.ts`), Ground_Drop và vòng mục tiêu đặt ở layer 2 và vẽ sau pass này bằng một `RenderPass` phủ (`clear: false`), nên luôn rõ nét.
- **Bật/tắt riêng (9.5, 9.6)**: `settingsUi.ts` thêm ba ô; lưu `localStorage` khóa `vtl.fx` dạng `{ bloom, rays, dof }`. Hàm thuần `effectiveFx(quality, toggles)` trả tất cả false khi `quality === 'low'`.
- **Ngân sách (9.7)**: đo bằng `EXT_disjoint_timer_query_webgl2` trong Debug_Panel khi trình duyệt hỗ trợ, và bằng Benchmark_Scene trên máy tham chiếu.

### 10. NPC_Schedule và NpcSystem (Yêu cầu 10)

**`shared/data/npcs.ts`** thêm trường cho `NpcDef` (giữ `x`, `z` làm điểm gốc):

```ts
export type NpcService = 'shop' | 'forge' | 'craft' | 'storage' | 'teleport' | 'guildCreate';
export interface NpcDef {
  // ...trường hiện có (id, name, title, x, z, robe, trim, greeting, shop, forge)
  style: NpcStyle;              // 12 kiểu (mục 13)
  services?: NpcService[];      // dẫn xuất được từ shop/forge cũ; thêm storage, teleport, guildCreate (Vân Hạc)
  villager?: boolean;           // dân làng không tên riêng (13.3)
  ap?: Appearance;              // NPC có tên: Appearance khai báo tay
  props?: string[];             // đạo cụ (13.2)
}
```

**`shared/data/npcSchedules.ts`**:

```ts
export type NpcActivity = 'stand' | 'stroll' | 'work' | 'sit' | 'sleep';
export interface ScheduleSlot { from: number /* phút game 0..1439 */; to: number; place: { x: number; z: number; yaw: number }; activity: NpcActivity; strollRadius?: number }
export const NPC_SCHEDULES: Record<string /* npcId */, ScheduleSlot[]>; // tối đa 30 NPC có lịch (10.15)
```

**`shared/npcSim.ts`** (thuần):

```ts
export interface NpcRoute { slots: ScheduleSlot[]; legs: Pt[][] }  // legs[i]: đường từ chỗ của slot i-1 sang slot i
/** Dựng một lần khi khởi động: đường giữa các chỗ bằng Trail_Network rồi findPath (10.2). Tất định. */
export function buildRoute(npcId: string, hf: Heightfield): NpcRoute;
/** Vị trí, hướng, hoạt động tại phút game m (10.3). Đi bộ 1,6 m/s quy đổi sang phút game. */
export function npcPoseAt(route: NpcRoute, minute: number, dayMinutes: number): { x: number; z: number; yaw: number; activity: NpcActivity };
export const NPC_WALK_SPEED = 1.6;
```

Đầu mỗi khung giờ, NPC đi dọc `legs[i]` với 1,6 m/s Server_Time (quy đổi: 1 phút game = `dayMinutes / 1440` phút thật). `stroll` đi vòng quanh `place` theo đường cong tham số hóa bằng `hash2(npcId, slot)`, bán kính `strollRadius`, kiểm `walkablePoint` khi dựng. Đường từ `findPath` đã tránh Collider, nên NPC "chịu Collider như Player" (10.2) mà không cần mô phỏng va chạm từng tick.

**`server/npcs.ts`** (`NpcSystem`, mới):

```ts
export class NpcSystem {
  constructor(private w: NpcWorld, hf: Heightfield, env: EnvironmentSystem);
  update(nowMs: number, tick: number): void;      // ≤ 1 ms cho mọi NPC (10.15)
  pose(npcId: string): NpcPose;                   // vị trí hiện tại
  inRange(p: PlayerSession, npcId: unknown): NpcDef | null; // 10.5: thay ItemSystem.npcInRange
  hold(npcId: string, p: PlayerSession, tick: number): void; // 10.6, 10.11
  tuples(center: Pt, radius: number): NpcTuple[]; // 10.4
}
```

`ItemSystem.npcInRange` chuyển sang gọi `NpcSystem.inRange`, nên mọi chỗ đang gọi (`buy`, `sell`, `talk`, `qaccept`, `qturnin`, `enhance`, `craft`, `guild_create`) tự dùng vị trí mới (10.5). Trạng thái giữ: `held: Map<npcId, { pos, yaw, faceId, until }>`. Khi một Player mở hội thoại (`talk` hoặc `dlg`) trong 6 m, `until = tick + 60 s` và NPC đứng tại vị trí hiện tại, quay về phía Player (10.6); NPC đang ngủ chuyển sang `stand` (10.11). Hết `until` (10.7), NPC đi về điểm `npcPoseAt` hiện tại bằng một `findPath` ngắn rồi trở lại hàm tất định. Đây là chỗ duy nhất có trạng thái nhớ, và nó không được lưu, nên sau khi server khởi động lại NPC về đúng vị trí tất định (10.3).

NPC có dịch vụ (10.9) chỉ có một khung giờ `work` cả ngày tại vị trí cố định. NPC giao hoặc trả nhiệm vụ (10.8) có mọi `place` và `legs` trong 25 m quanh `(x, z)` và trong `inSafeZone`; kiểm thử 10.14 duyệt 1440 phút.

**Client**: `NpcView` nhận `NpcTuple` trong snapshot, nội suy vị trí như `Avatar`, đặt `AnimState` theo hoạt động (10.10). Bảng theo dõi nhiệm vụ (`questUi.ts`) đọc vị trí từ `NpcView` thay cho `def.x/z` (10.12); bấm tên NPC gửi yêu cầu Auto_Approach của spec lối chơi với mục tiêu NPC (10.13).

### 11. Dialogue_Tree và DialogueSystem (Yêu cầu 11)

**`shared/data/dialogues.ts`**:

```ts
export type Cond =
  | { k: 'level'; min?: number; max?: number } | { k: 'sect'; in: string[] } | { k: 'faction'; in: string[] }
  | { k: 'quest'; id: string; state: 'none' | 'active' | 'done' } | { k: 'flag'; id: string; set: boolean }
  | { k: 'hours'; from: number; to: number };
export type Action =
  | { k: 'goto'; node: string } | { k: 'accept'; quest: string } | { k: 'turnin'; quest: string }
  | { k: 'service'; svc: NpcService } | { k: 'flag'; id: string } | { k: 'end' };
export interface Choice { id: string; text: string; cond?: Cond[]; act: Action[] }
export interface DNode { id: string; speaker?: string; text: string; choices: Choice[] /* ≤ 6 */; end?: boolean }
export interface DialogueTree { id: string; npc: string; start: string; priority: number; cond?: Cond[]; nodes: Record<string, DNode> }
export const DIALOGUES: readonly DialogueTree[];   // ≥ 12 cây cốt truyện, mỗi cây ≥ 3 tầng (11.2)
export const STORY_FLAGS: readonly string[];       // danh sách cờ hợp lệ (16.6)
export const TYPE_SPEED_CPS = 40;                  // chữ mỗi giây (11.10)
```

**`shared/dialogue.ts`** (thuần, client và server cùng dùng):

```ts
export interface DlgCtx { level: number; sectId: string; faction: string | null; quests: QuestLog; flags: ReadonlySet<string>; hours: number }
export function condsHold(c: Cond[] | undefined, ctx: DlgCtx): boolean;
export function treeFor(npcId: string, ctx: DlgCtx): DialogueTree | null;    // cây ưu tiên cao nhất thỏa điều kiện (11.3)
export function visibleChoices(node: DNode, ctx: DlgCtx): Choice[];
/** Lý do từ chối hoặc null (11.5, 11.6). */
export function choiceError(npcId: string, treeId: unknown, nodeId: unknown, choiceId: unknown, ctx: DlgCtx, distToNpc: number): string | null;
/** Kiểm tra tĩnh (11.8): tham chiếu nút, tới được từ start, nút không kết thúc có lựa chọn, id nhiệm vụ/NPC/cờ tồn tại. */
export function validateDialogues(trees: readonly DialogueTree[]): string[];
```

Client tự duyệt nút bằng `goto` (dữ liệu chung, không cần hỏi server) và chỉ gửi `{ t: 'dlg', npc, tree, node, choice }` khi lựa chọn có hành động khác `goto`, `end` (11.4). Mỗi nút có một lựa chọn ẩn "Tạm biệt" (`end`) do `visibleChoices` tự thêm, nên 11.9 luôn đúng với nút không kết thúc trừ khi dữ liệu sai; kiểm thử 11.9 vẫn chạy để bắt dữ liệu sai.

**`server/dialogue.ts`** (`DialogueSystem`):

```ts
export class DialogueSystem {
  choose(p: PlayerSession, msg: { npc: unknown; tree: unknown; node: unknown; choice: unknown }): void;
}
```

`choose` dựng `DlgCtx` từ trạng thái server, gọi `choiceError` (khoảng cách lấy từ `NpcSystem.pose`), sai thì `notify(p, lý do, 'fail')` và dừng (11.6). Đúng thì áp từng hành động: `accept`/`turnin` gọi `QuestSystem.accept`/`turnIn` hiện có (vẫn tự kiểm điều kiện), `service` trả `{ t: 'dlg_svc', npc, svc }` để client mở cửa sổ dịch vụ, `flag` thêm vào `record.flags` rồi `persist` (11.7). Đóng hội thoại giữa chừng không gửi gì, cờ đã đặt vẫn còn, mở lại bắt đầu từ `start` (11.11).

**Client `client/src/ui/dialogueUi.ts`** (mới, thay phần thân của `NpcDialog` trong `questUi.ts`): hiện lời thoại từng chữ theo `TYPE_SPEED_CPS`, bấm để hiện hết, tên và chức danh NPC, khung chân dung (11.10). Chân dung là ảnh chụp một lần từ `CharacterModel` của NPC bằng render target 128×128, lưu trong `TextureCache`. Nút nhận/trả nhiệm vụ và nút dịch vụ hiện có giữ ở cuối danh sách lựa chọn (11.3).

### 12. Storage_Keeper, Teleporter, Join_Request (Yêu cầu 12)

**Luật kho đồ (`shared/storage.ts`, thuần)**:

```ts
export const STORAGE_SIZE = 60;
export type Storage = (ItemStack | null)[];
export function emptyStorage(): Storage;
/** Cất ô `bagSlot` vào kho; gộp chồng theo addItem (12.3). Trả trạng thái mới hoặc lý do từ chối (12.5). Không sửa đầu vào. */
export function deposit(bag: Bag, st: Storage, bagSlot: number): { bag: Bag; st: Storage } | { error: string };
export function withdraw(bag: Bag, st: Storage, stSlot: number): { bag: Bag; st: Storage } | { error: string };
export function serializeStorage(st: Storage): string;
export function parseStorage(raw: string): Storage; // dùng sanitize giống sanitizeBag
```

Gộp chồng giữ cấp cường hóa: hai ô chỉ gộp khi cùng `id` và cùng `e`, như `addItem` hiện làm với túi. `deposit` từ chối vật phẩm `kind === 'quest'` và khi kho không còn chỗ cho toàn bộ số lượng (không cất một phần, để bất biến đơn giản).

**`server/storage.ts`** (`StorageSystem`):

```ts
export class StorageSystem {
  open(p: PlayerSession, npc: unknown): void;                // 12.2: kiểm NpcSystem.inRange + dịch vụ 'storage'
  deposit(p: PlayerSession, npc: unknown, slot: unknown): void;
  withdraw(p: PlayerSession, npc: unknown, slot: unknown): void;
}
```

Kiểm tra theo thứ tự: NPC có dịch vụ kho và trong 6 m, không đang giao dịch (`p.trade`), ô hợp lệ, rồi gọi hàm thuần (12.5). Ghi (12.7): `db.transaction(() => { characters.saveSync(p.record); storageStore.saveSync(p.accountId, st); })()`. `CharacterStore` thêm `saveSync` dùng chung câu lệnh với đường lưu hiện có. Vì `World.accountInGame` đã chặn hai nhân vật cùng tài khoản vào thế giới, kho của một tài khoản chỉ có một phiên sửa tại một thời điểm; kho nạp khi mở lần đầu trong phiên và giữ trong bộ nhớ tới khi thoát.

**Waypoint và Teleporter**:

```ts
// shared/data/waypoints.ts
export interface WaypointDef { id: string; zoneId: string | null /* null = quảng trường */; x: number; z: number; safe: boolean }
export const WAYPOINTS: readonly WaypointDef[];   // 'plaza' + 1 mỗi Zone; Waypoint làng lấy từ StructureSetDef.waypoint
export const WAYPOINT_UNLOCK_RADIUS = 15;
// shared/teleport.ts
export const TELEPORT_CAST_SEC = 3; export const TELEPORT_COMBAT_SEC = 6;
export function teleportCost(dest: WaypointDef): number;  // 0 nếu quảng trường, không thì 10 × cấp tối thiểu Zone
export interface TeleCtx { unlocked: ReadonlySet<string>; gold: number; lastCombatMs: number; nowMs: number; flying: boolean; trading: boolean; dead: boolean; cc: boolean; karmaRed: boolean }
export function teleportError(dest: WaypointDef | undefined, ctx: TeleCtx): string | null; // 12.11, 12.12
```

**`server/teleport.ts`** (`TeleportSystem`): mỗi giây kiểm Waypoint trong 15 m của mỗi Player, mở mới thì thêm vào `record.waypoints`, `persist`, `notify` (12.9). `request(p, npc, dest)`: `NpcSystem.inRange` + dịch vụ `teleport`, `teleportError`, trừ vàng, bắt đầu vận công 3 giây bằng cơ chế `cast` hiện có của `CombatSystem` (để HUD hiện thanh vận công và 'int' hủy). Hủy (12.13) khi: input di chuyển khác 0, nhận sát thương (`CombatSystem` gọi `tele.interrupt`), bị khống chế; khi hủy hoàn đủ số vàng đã trừ. Xong (12.14): gọi `MountSystem.dismount`, đặt vị trí qua đường đặt vị trí của server (giống hồi sinh, đánh dấu `snap` để client và Anim_Blender không trộn), dời Summon và Spirit_Pet tới cạnh đích, `broadcast` vị trí.

**Join_Request trong Guild_Window (12.15 đến 12.22)**:

`shared/guild.ts` thêm:

```ts
export const JOIN_REQUEST_TTL_MS = 24 * 3600_000;
export const JOIN_MAX_PER_PLAYER = 3;
export const JOIN_MAX_PER_GUILD = 30;
export interface GuildListEntry { id: number; name: string; members: number; max: number; leader: string; notice: string }
export interface JoinRequestView { id: number; charName: string; level: number; sectId: string; createdAt: number }
export interface JoinCtx { hasGuild: boolean; guildExists: boolean; guildMembers: number; guildPending: number; myPending: number; alreadyPendingHere: boolean }
export function joinRequestError(c: JoinCtx): string | null;  // 12.20
export interface ReviewCtx { reviewerRank: GuildRank | null; reqExists: boolean; expired: boolean; applicantHasGuild: boolean; guildMembers: number }
export function reviewError(c: ReviewCtx, approve: boolean): string | null; // 12.18, 12.21 (dùng canInvite)
```

`server/guild.ts` (`GuildSystem`) thêm `list(p)`, `detail(p, id)`, `apply(p, guildId)`, `review(p, reqId, approve)` và `pruneExpired(nowMs)` (chạy mỗi phút). `list` gửi `{ t: 'guild_list', guilds }` cho bất kỳ ai, không kiểm NPC (12.15). `apply` dựng `JoinCtx` từ `GuildStore` và bảng `guild_join_requests`, lưu, rồi `sys` cho bang chủ và phó bang đang trực tuyến (12.16). `review`: duyệt thì gọi chung đường thêm thành viên với `answer` hiện có (`store.addMember` + `attach` + `broadcast`), rồi xóa mọi Join_Request khác của người xin (12.18); từ chối thì xóa và `sys` cho người xin nếu trực tuyến (12.19). `GuildView` gửi cho bang chủ và phó bang thêm `requests: JoinRequestView[]`; thành viên thường không nhận trường này. `create` không đổi: vẫn kiểm `GUILD_NPC` và `npcInRange` (12.22).

`client/src/ui/guildUi.ts`: `renderNoGuild()` đổi thành danh sách bang (gửi `guild_list` khi mở cửa sổ G), bấm một dòng xem chi tiết (`guild_detail`), nút "Xin gia nhập"; dòng chữ hướng dẫn lập bang ở Vân Hạc giữ nguyên. Khi có bang và `myRank` có `canInvite`, thêm mục "Đơn xin gia nhập" với nút Duyệt/Từ chối. Biểu mẫu lập bang (`openCreate`) giữ nguyên.

### 13. Model NPC đa dạng (Yêu cầu 13)

`NpcStyle` mở rộng thành 12 kiểu: `elder | smith | granny | guard | healer | keeper | porter | farmer | merchant | taoist | maiden | woodcutter` (13.1). Mỗi kiểu khai báo trong `NPC_LOOKS` (trang phục, đạo cụ) cộng một Appearance gốc. NPC có tên dùng `def.ap` nếu có, không thì Appearance gốc của kiểu. Dân làng (13.3): `villagerAppearance(npcId)` trong `shared/appearance.ts` rút mọi tham số từ `mulberry32(hashString(npcId))`, nên mọi client cho cùng kết quả. Dựng qua `resolveLook(sect, ap, style)` và cùng `CharacterModel` với Player (13.2). Tư thế theo hoạt động (13.4): `AnimState` `npcWork` (chuyển động riêng theo kiểu: thợ rèn đập búa, nông dân cuốc, thương nhân đếm tiền...), `npcSit`, `npcSleep`; `stand` dùng `npcIdle` đã có. Biểu tượng chức năng (13.5): `nameTag.ts` vẽ thêm biểu tượng canvas nhỏ theo `services` bên cạnh dấu `!`/`?` hiện có.

### 14. Asset tự làm và giao diện model (Yêu cầu 14)

```ts
// client/src/entities/modelApi.ts
export interface HitReceiver { flashHit(): void; knock(dirX: number, dirZ: number): void; setTimeScale(s: number): void }
export interface CharacterView extends HitReceiver {
  readonly root: THREE.Object3D;
  update(dt: number, a: AnimInput, time: number): void;
  playAttack(): void;
  setAppearance(ap: Appearance): void;
  setGear(v: GearVis): void;
  setGlow(e: number): void;
  setLod(l: Lod): void;
  dispose(): void;
}
export interface MonsterView extends HitReceiver { readonly root: THREE.Object3D; readonly height: number; update(dt: number, speed: number, dead: boolean, time: number): void; playAttack(): void }
export interface ModelFactory { character(sect: SectDef, ap: Appearance, npc?: NpcStyle): CharacterView; monster(def: MonsterDef): MonsterView }
export const proceduralFactory: ModelFactory;
```

`CharacterModel` và `MonsterModel` implement hai giao diện này và giữ nguyên API cũ (14.3, 14.4). `avatar.ts`, `npcView.ts`, `showroom.ts` tạo model qua `ModelFactory`; `game.ts` chỉ làm việc với `Avatar`/`MonsterView` như hiện tại, nên thay bằng bản glTF là viết `gltfFactory` mới (14.5).

`client/src/entities/assetCache.ts` (14.6):

```ts
export class RefCache<K, V extends { dispose(): void }> {
  acquire(key: K, make: () => V): V;   // tăng đếm
  release(key: K): void;               // giảm đếm, = 0 thì dispose và xóa
  get size(): number;
}
```

`characterTextures.ts` (`faceTexture`, `fabricTexture`, `paintingTexture`) và hình học tóc, vũ khí, trang bị đi qua `RefCache` với khóa là chuỗi tham số. Mọi asset mới sinh bằng code (canvas, `BufferGeometry`, Web Audio); kiểm thử tĩnh quét `client/src` khẳng định không có `TextureLoader`, `GLTFLoader`, `AudioLoader`, `FontLoader` trỏ tới URL ngoài kho mã và không có URL `http(s)://` trong chuỗi tải (14.1, 14.2).

### 15. Ngân sách hiệu năng (Yêu cầu 15)

```ts
// client/src/entities/lod.ts (thuần)
export type Lod = 'full' | 'reduced' | 'proxy' | 'hidden';
export const LOD_LIMITS = { high: { full: 40, fullDist: 60 }, low: { full: 20, fullDist: 40 }, reducedDist: 120, hideDist: 200 } as const;
/** Gán mức chi tiết: gần trước, tối đa N 'full' trong fullDist, ngoài 200 m 'hidden' (15.5). */
export function assignLod(dists: readonly number[], q: GfxQuality): Lod[];

// client/src/entities/buildQueue.ts
export class BuildQueue {
  constructor(budgetMs = 8, now: () => number = performance.now);
  push(job: () => void): void;      // một job = dựng một phần model (đầu, thân, một ô trang bị)
  run(): number;                    // gọi mỗi khung: chạy job tới khi hết ngân sách (15.7)
}
```

`reduced` tắt `Ribbon.update`, `deformSkirt` (biến dạng vải CPU), hạt Enhance_Glow và vệt vung (15.6). `proxy` là khối đơn giản 2 lưới (thân, đầu) màu phái. Đổi Gfx_Quality (15.9): `Game.setQuality` hiện gọi `Environment.setQuality` và `PostFx.setQuality`; thêm `WeatherRenderer`, `WaterRenderer`, `Terrain` (macro `LAYER_TOPK`, biên dịch lại trong khung kế), giới hạn LOD áp ở lần `assignLod` kế tiếp (mỗi 0,25 s). Debug_Panel (15.10) đọc `renderer.info.render.calls`, `triangles`, `memory.geometries`, `memory.textures`, ước tính bộ nhớ texture bằng tổng `w × h × 4 × 1,33` của texture đã đăng ký trong `RefCache` và texture địa hình, số nhân vật theo mức LOD, số hạt, Game_Clock, Gfx_Quality. Benchmark_Scene (15.11) trong Showroom: 50 nhân vật `randomAppearance` với `mulberry32(1)`, trang bị bậc 6 +10, mưa, 23:00, đặt cạnh thác đầu tiên, camera bay một vòng cố định 60 giây, in FPS trung bình, 1% thấp nhất, draw call và tam giác lớn nhất ra màn hình và `console.table`. Tick server (15.12) đo bằng kịch bản tải 100 bot hiện có trong `tests/helpers.ts` mở rộng.

### 16. Lưu trữ và giao thức (Yêu cầu 16)

- `CharacterRecord` thêm `ap`, `waypoints`, `flags` (xem Data Models). `migrateRecord` bổ sung: thiếu `ap` → `defaultAppearance(sectId)`; `ap` sai → Default_Appearance và `log.warn('Ngoại hình không hợp lệ', { charId })` (1.14, 16.6); `waypoints` thiếu → `['plaza']`, id lạ bị bỏ, luôn có `'plaza'`; `flags` thiếu → `[]`, cờ không có trong `STORY_FLAGS` bị bỏ kèm log (16.5, 16.6).
- Schema_Migration #5 (16.2 đến 16.4): xem Data Models. `db.ts` hiện đã sao lưu `game.db.before-v{MIGRATIONS.length}-...` khi `current > 0`, chạy mỗi bước trong giao dịch có `foreign_key_check`. Bước 5 chỉ là phần tử thứ 5 của mảng, nên chỉ chạy sau khi bước 4 đã chạy (vòng lặp chạy theo thứ tự từ `user_version`). Kiểm thử khẳng định `MIGRATIONS.length === 5` và bước 4 tồn tại trước khi gộp mã.
- `PROTOCOL_VERSION` = 7 trong `shared/constants.ts` (16.8). Kiểm tra phiên bản ở `auth` hiện có từ chối client sai phiên bản và gửi thông báo tải lại (16.9).
- Mọi tin mới đi qua giới hạn tần suất input hiện có của `World.handle`, kiểm kiểu từng trường (`typeof`, `intIn`), từ chối id không tồn tại hoặc không thuộc Player (16.10).
- `tests/visualData.test.ts` kiểm id duy nhất, tham chiếu tồn tại và số hữu hạn trong khoảng cho Appearance_Catalog, Visual_Catalog, Climate_Table, NPC_Schedule, Dialogue_Tree, Waypoint, Waterfall, Structure_Set (16.11).

### 17. Showroom (Yêu cầu 17)

`client/src/showroom.ts` thêm các bảng điều khiển (HTML thuần như thanh nút hiện có), tất cả chạy không cần server (17.7):

| Bảng | Nội dung | Yêu cầu |
|---|---|---|
| Ngoại hình | mọi tham số Appearance, nút ngẫu nhiên, ô chữ hiện `encodeAppearance` | 17.1 |
| Trang bị | chọn món mỗi ô theo phái, bậc, món hiếm; thanh trượt cường hóa +0 đến +10 | 17.2 |
| Hoạt cảnh | mọi `AnimState`, đòn theo loại vũ khí, nút Hit_Feedback, tốc độ 0,25× | 17.3 |
| Môi trường | thanh kéo 00:00 đến 24:00, chọn thời tiết, cường độ 0 đến 1; dùng chung `Sky`, `WeatherRenderer` | 17.4 |
| NPC và thế giới | 12 kiểu NPC × 5 hoạt động, mọi Structure_Set (dựng tại gốc tọa độ), mẫu thác, mặt nước | 17.5 |
| Đồ họa | Gfx_Quality, ba ô hậu kỳ, nút Debug_Panel, nút Benchmark_Scene | 17.6, 15.11 |
| Chuyển động | tư thế chờ và fidget từng phái, thủ thế, Expression, Look_At theo điểm kéo được, bậc thang thử Foot_IK, lên/xuống Mount, ngự kiếm, sức gió | 4.14 đến 4.25, 2.11 |
| Kỹ năng | xem mục 18: từng kỹ năng, từng Fx_Phase, tốc độ chậm, Skill_Level, Dao_Path, biến thể trúng, Telegraph, Sect_Resource, 20 người | 18.30 |

## Data Models

### Mở rộng `CharacterRecord` (`server/characterStore.ts`, cột `data` JSON)

```ts
interface CharacterRecord {
  // ...trường hiện có + trường của spec lối chơi
  ap: Appearance;          // Yêu cầu 1 (chỉ số nguyên, không lưu chuỗi mã hóa)
  waypoints: string[];     // Waypoint đã mở, luôn gồm 'plaza' (12.9)
  flags: string[];         // Story_Flag (11.7)
}
```

### Bảng SQLite mới (Schema_Migration #5)

```sql
-- 5: kho đồ theo tài khoản, đơn xin gia nhập bang
CREATE TABLE account_storage (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  data       TEXT NOT NULL,          -- JSON Storage 60 ô
  updated_at TEXT NOT NULL
);
CREATE TABLE guild_join_requests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id   INTEGER NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  char_id    INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  created_ms INTEGER NOT NULL,       -- Server_Time, hết hạn sau 24 giờ
  UNIQUE (guild_id, char_id)
);
CREATE INDEX guild_join_requests_char ON guild_join_requests(char_id);
```

Phần tử này thêm vào **cuối** `MIGRATIONS` trong `server/db.ts`, không sửa bốn bước trước. Cơ chế sẵn có tạo `game.db.before-v5-<thời điểm>` trước khi chạy và chạy trong giao dịch có `foreign_key_check` (16.3, 16.4). Bước này chỉ tạo bảng mới, không đụng bảng cũ, nên tài khoản, nhân vật, bang hội và `server_state` của spec lối chơi giữ nguyên.

### Kiểu dữ liệu mới trong `shared/`

| File | Kiểu chính | Yêu cầu |
|---|---|---|
| `shared/data/appearance.ts` | `FaceDef`, `HairDef`, bảng màu, khoảng | 1 |
| `shared/appearance.ts` | `Appearance`, codec, `appearanceError`, `defaultAppearance`, `villagerAppearance` | 1, 13, 16 |
| `shared/data/visuals.ts` | `VisualDef`, `ITEM_VISUALS`, `visualFor` | 2 |
| `shared/glow.ts` | `GlowTier`, `glowTier`, `glowParams` | 3 |
| `shared/gameClock.ts` | `gameHours`, `dayPhase`, `WeatherState`, `weatherAt` | 5 |
| `shared/data/climate.ts` | `CLIMATES` | 5 |
| `shared/world/terrainLayers.ts` | `layerWeights`, `topLayers` | 6 |
| `shared/world/trails.ts` | `Trail`, `TRAILS`, `trailMask` | 6 |
| `shared/world/rockLayout.ts` | `RockSpot`, `computeRockSpots` | 6 |
| `shared/data/waterfalls.ts` | `WaterfallDef` | 7 |
| `shared/world/structureSets.ts` | `StructureSetDef`, `Piece`, `pieceBounds`, `structureColliders` | 8 |
| `shared/data/npcSchedules.ts`, `shared/npcSim.ts` | `ScheduleSlot`, `NpcRoute`, `npcPoseAt` | 10 |
| `shared/data/dialogues.ts`, `shared/dialogue.ts` | `DialogueTree`, `Cond`, `Action`, `choiceError`, `validateDialogues` | 11 |
| `shared/storage.ts` | `Storage`, `deposit`, `withdraw` | 12 |
| `shared/data/waypoints.ts`, `shared/teleport.ts` | `WaypointDef`, `teleportCost`, `teleportError` | 12 |
| `shared/guild.ts` (mở rộng) | `GuildListEntry`, `JoinRequestView`, `joinRequestError`, `reviewError` | 12 |
| `shared/wind.ts` | `Wind`, `windAt`, `WIND_STRENGTH` | 2 |
| `shared/telegraph.ts` | `TelegraphDef`, `TgShape`, `inTelegraph`, `telegraphWindup` | 18 |
| `shared/sectResourceVis.ts` | `ResourceLevel`, `resourceLevel`, `ResourceVisThrottle` | 18 |
| `client/src/fx/skillFx/*` | `SkillFxDef`, `PhaseDef`, `FxLayer`, `planTimeline`, `resolvePhase`, `impactKind`, `levelTier` | 18 |
| `client/src/fx/fxBudget.ts`, `groundDecal.ts`, `audio/voices.ts` | `allocateFx`, `fxAlpha`, `fxScale`, `decalVertices`, `decalFill`, `pickVoiceToSteal`, `skillVolume` | 18 |
| `client/src/entities/motion/*` | `activeExpression`, `blinkAt`, `nextFidget`, `stanceAt`, `pickLookTarget`, `lookAngles`, `stepAngle`, `torsoTwist`, `solveFeet`, `pickTransition` | 1, 4 |

`MonsterDef.special` (trong `shared/data/monsters.ts`) thêm `shape?: TgShape`, `angle?: number`, `width?: number`, `windup?: number`; quái hiện có không khai báo `shape` thì là `circle` với `radius` cũ. Phiên `Monster` trên server thêm `pendingSpecial: { atTick: number; cx: number; cz: number; yaw: number } | null` (không lưu).

### Giao thức (`shared/protocol.ts`, `PROTOCOL_VERSION` = 7)

```ts
// Client → Server
| { t: 'char_create'; name: string; sectId: string; ap: string }           // 1.5 (thêm ap)
| { t: 'dlg'; npc: string; tree: string; node: string; choice: string }     // 11.4
| { t: 'storage_open'; npc: string }
| { t: 'storage_put'; npc: string; slot: number }                           // ô túi
| { t: 'storage_take'; npc: string; slot: number }                          // ô kho
| { t: 'tele'; npc: string; dest: string }                                  // id Waypoint
| { t: 'guild_list' }
| { t: 'guild_detail'; id: number }
| { t: 'guild_apply'; id: number }
| { t: 'guild_review'; req: number; approve: boolean }

// Server → Client
| { t: 'pvis'; id: number; v: GearVis }                                     // 2.3, 3.1
| { t: 'weather'; w: WeatherState }                                         // 5.10
| { t: 'dlg_svc'; npc: string; svc: NpcService }
| { t: 'storage'; st: Storage }                                             // 12.2
| { t: 'waypoints'; ids: string[] }                                         // 12.9
| { t: 'guild_list'; guilds: GuildListEntry[] }
| { t: 'guild_detail'; g: GuildListEntry & { members: { name: string; rank: GuildRank; level: number; sectId: string }[] } }
| { t: 'pong'; c: number; tick: number; ms: number }                        // thêm ms (5.3)

// Mở rộng tin có sẵn
CharSummary.ap: string;  CharacterInfo.ap: string;                          // 1.8
welcome.env: EnvView;  welcome.waypoints: string[];  welcome.flags: string[];
snap.ns?: NpcTuple[];    // [chỉ số NPC trong NPCS, x, z, yaw, mã hoạt động 0..4] trong 200 m (10.4)
GuildView.requests?: JoinRequestView[];                                     // chỉ bang chủ, phó bang (12.17)
GearVis.dao: string | null;                                                 // Dao_Path, đi trong pvis (18.18)
| { t: 'pres'; id: number; lv: 0 | 1 | 2 | 3 }                             // mức Sect_Resource (18.21)

// CombatEvent mở rộng (18)
| { k: 'use'; s: number; sk: string; d: number | null; l?: number }        // l = Skill_Level (18.18)
| { k: 'cast'; s: number; sk: string; end: number; d?: number | null; x?: number; z?: number } // tâm vùng (18.16)
| { k: 'tg'; s: number; sk: string; x: number; z: number; yaw: number; sh: TgShape; r: number; a?: number; w?: number; at: number } // 18.12
| { k: 'tgx'; s: number }                                                   // hủy Telegraph (18.14)
```

`PROTOCOL_VERSION` tăng **một lần** từ 6 lên 7 cho toàn bộ thay đổi trên.

## Correctness Properties

*Một property (tính chất) là đặc điểm hoặc hành vi phải đúng trong mọi lần hệ thống chạy hợp lệ — nói cách khác, một phát biểu hình thức về việc hệ thống phải làm gì. Property là cầu nối giữa đặc tả cho người đọc và các đảm bảo đúng đắn mà máy kiểm chứng được.*

Sau khi phân tích từng tiêu chí (prework), các tiêu chí thuần UI, hình ảnh và hiệu năng (ví dụ 1.2, 4.12, 5.12, 6.2, 7.1, 11.10, 15.1 đến 15.4, 17.x, và các tiêu chí mới thuần hình ảnh 1.18, 1.19, 1.21, 1.22, 2.11, 2.15, 3.9, 4.14, 4.24, 4.25, 18.1 đến 18.5) được kiểm bằng Showroom, kiểm dữ liệu hoặc đo thủ công, không thành property. Các property là hệ quả trực tiếp của nhau đã được gộp: 1.5 và 1.6 gộp thành một property kiểm miền cộng một property error-condition cho giải mã; 1.7, 16.1 và 16.7 gộp thành một property khứ hồi Save_Data; 1.10 nhập vào property khứ hồi codec; 2.3 và 3.1 gộp (cấp cường hóa đi kèm mã hình); 2.7 nhập vào property `visOf`; 3.2 đến 3.4 gộp thành một property mốc `glowTier`; 4.7 và 4.8 gộp (rung camera, gồm trường hợp tắt); 6.1 và 6.3 gộp (trọng số lớp); 10.8 và 10.14 gộp; 11.3, 11.5, 11.6 gộp; 12.3, 12.4, 12.6 gộp thành property bảo toàn; 12.11 và 12.12 gộp; 12.18 và 12.21 gộp; 1.14, 16.5 và 16.6 gộp thành property làm sạch khi nạp.

Với các tiêu chí mới: 1.20 và 1.21 gộp thành một property `nearShadowSet` (Thấp luôn false); 2.12 và 2.13 gộp (sức gió hiệu dụng dưới mái che); 4.4, 18.4, 18.6 và 18.9 gộp thành một property `planTimeline` (cùng một hàm xếp pha, bao cả vật bay và vận công); 18.7 và 18.8 gộp (dự đoán lấy đà); 4.22 và 4.23 gộp (chuyển cảnh Mount và ngự kiếm); 18.15 và 18.16 gộp (Ground_Decal); 18.22 và 18.23 gộp (`fxAlpha`). Telegraph tách làm hai: hình học `inTelegraph` cộng luật nổ (18.12) là một property, hủy khi quái chết hoặc choáng (18.14) là một property riêng.

### Property 1: Khứ hồi và kích thước Appearance_Codec

*Với mọi* Appearance hợp lệ, `decodeAppearance(encodeAppearance(a))` bằng `a`, và chuỗi mã hóa giải ra đúng 5 byte (tối đa 16 byte).

**Validates: Requirements 1.11, 1.10**

### Property 2: Kiểm miền Appearance đúng

*Với mọi* đối tượng Appearance (giá trị trong và ngoài miền), `appearanceError` trả `null` khi và chỉ khi mọi tham số là số nguyên nằm trong Appearance_Catalog (giới tính, mặt, tóc, màu, chiều cao 92 đến 108, vóc dáng 85 đến 115).

**Validates: Requirements 1.1, 1.5**

### Property 3: Chuỗi sai luôn bị bắt khi giải mã

*Với mọi* chuỗi tùy ý, `decodeAppearance` hoặc trả `null`, hoặc trả một Appearance mà sau đó `appearanceError` đánh giá được (không ném ngoại lệ); Lobby chỉ tạo nhân vật khi cả hai bước đều qua.

**Validates: Requirements 1.6**

### Property 4: Appearance ngẫu nhiên luôn hợp lệ

*Với mọi* seed, `appearanceError(randomAppearance(rng))` bằng `null`.

**Validates: Requirements 1.3**

### Property 5: Đổi phái giữ tham số, chỉ đổi tóc khi chưa tự chọn

*Với mọi* `CreatorState` và mọi phái đích, `changeSect` giữ nguyên mọi tham số Appearance trừ `hair`; `hair` thành kiểu đặc trưng của phái mới nếu `hairTouched` là false, giữ nguyên nếu true.

**Validates: Requirements 1.4**

### Property 6: resolveLook tất định

*Với mọi* phái và Appearance, hai lần gọi `resolveLook` cho kết quả `Look` bằng nhau và không phụ thuộc trạng thái ngoài.

**Validates: Requirements 1.12**

### Property 7: Chiều cao và vóc dáng không ảnh hưởng mô phỏng

*Với mọi* hai Appearance khác nhau trên cùng một bản ghi, chỉ số chiến đấu (`characterStats`) và kết quả của một chuỗi `stepMovement` bất kỳ bằng nhau.

**Validates: Requirements 1.13**

### Property 8: Làm sạch Appearance khi nạp

*Với mọi* dữ liệu thô, `sanitizeAppearance` trả về một Appearance hợp lệ; nếu dữ liệu thô đã hợp lệ thì giữ nguyên, ngược lại bằng Default_Appearance của phái và cờ `replaced` phân biệt thiếu với sai.

**Validates: Requirements 1.14, 16.5, 16.6**

### Property 9: Default_Appearance khớp SECT_LOOKS

*Với mọi* phái, `resolveLook(sect, defaultAppearance(sect.id))` có `hair`, `hairColor`, `skin`, `eye`, `build` bằng `SECT_LOOKS` của phái đó.

**Validates: Requirements 1.15**

### Property 10: Tư thế cưỡi đặt chân đúng bàn đạp

*Với mọi* chiều cao và vóc dáng trong Appearance_Catalog và mọi `MountSeat`, `seatPose` cho vị trí bàn chân cách bàn đạp tối đa 0,02 m và hông nằm trên yên.

**Validates: Requirements 1.16**

### Property 11: GearVis tính đúng từ trang bị

*Với mọi* bộ trang bị, cấp cường hóa và độ hiếm nhẫn, `visOf` cho mã hình đúng ô và bậc, `ring` bằng 1 khi và chỉ khi nhẫn độ hiếm `epic`, và `e` bằng cấp cường hóa vũ khí.

**Validates: Requirements 2.7, 3.1**

### Property 12: Hình bậc gần nhất khi thiếu mã

*Với mọi* vật phẩm không có trong `ITEM_VISUALS`, `visualFor` trả hình cùng ô có bậc gần nhất (với vũ khí: cùng phái) và cờ `fallback` là true.

**Validates: Requirements 2.8**

### Property 13: diffGear chỉ báo ô đã đổi

*Với mọi* hai `GearVis`, `diffGear` trả đúng tập các ô có giá trị khác nhau.

**Validates: Requirements 2.4**

### Property 14: Người nhận pvis đúng trong 200 m

*Với mọi* vị trí người xem và một Player đổi trang bị, tập Game_Client được gửi `pvis` (gồm mã hình và cấp cường hóa) đúng bằng tập người xem trong bán kính 200 m.

**Validates: Requirements 2.3, 3.1**

### Property 15: Mốc Enhance_Glow theo cấp cường hóa

*Với mọi* cấp cường hóa từ 0 đến 10, `glowTier` cho đúng mốc (0 với +0 đến +3, 1 với +4 đến +6, 2 với +7 đến +9, 3 với +10) và `glowParams` ở Cao bật viền, phát sáng, hạt, hào quang, vệt vung đúng theo mốc.

**Validates: Requirements 3.2, 3.3, 3.4**

### Property 16: Chế độ Thấp giữ sáng, giảm hạt, tắt vệt vung

*Với mọi* mốc Enhance_Glow, `glowParams(tier, 'low')` giữ nguyên viền và độ phát sáng như Cao, số hạt tối đa bằng 0,45 lần Cao, và vệt vung tắt.

**Validates: Requirements 3.7**

### Property 17: Anim_Blender giữ góc khớp liên tục

*Với mọi* chuỗi chuyển Anim_State và tư thế đích bất kỳ, mỗi khớp đổi tối đa 15° giữa hai khung hình liên tiếp ở 60 FPS, trừ khi `snap` (dịch chuyển tức thời của server) được gọi.

**Validates: Requirements 4.2**

### Property 18: Hiển thị trúng đòn đúng hạn và khớp khung

*Với mọi* thời điểm `elapsed` của đòn và mọi bộ pha, `scheduleImpact` trả độ trễ tối đa 0,15 giây và hệ số thời gian sao cho điểm cuối pha ra đòn rơi đúng vào thời điểm hiển thị số sát thương.

**Validates: Requirements 4.4**

### Property 19: Dừng hình đúng đối tượng và thời lượng

*Với mọi* sự kiện trúng đòn, `planHitFeedback` cho `stopMs` khác 0 khi và chỉ khi sự kiện liên quan Player của chính người chơi (gây hoặc nhận), là sát thương và không phải sát thương theo thời gian; giá trị là 80 ms với bạo kích, 50 ms với đòn thường.

**Validates: Requirements 4.6**

### Property 20: Rung camera trong giới hạn và tôn trọng tùy chọn tắt

*Với mọi* sự kiện trúng đòn và trạng thái bật/tắt "Rung camera": rung chỉ xuất hiện khi bật và (bạo kích do mình gây, hoặc mình nhận đòn từ 10% HP tối đa trở lên); khi có rung, độ lệch camera luôn tối đa 0,15 m và bằng 0 khi quá 0,25 giây; khi tắt, không rung nhưng các Hit_Feedback khác giữ nguyên.

**Validates: Requirements 4.7, 4.8**

### Property 21: Đẩy lùi thân trên trong giới hạn

*Với mọi* thời điểm, độ đẩy thân trên tối đa 0,1 m và bằng 0 khi quá 0,2 giây.

**Validates: Requirements 4.10**

### Property 22: Trượt bàn chân trong giới hạn

*Với mọi* tốc độ chạy và hệ số chiều cao, độ trượt bàn chân khi chạm đất tối đa 0,05 m mỗi bước.

**Validates: Requirements 4.11**

### Property 23: Game_Clock tất định và cùng kết quả hai phía

*Với mọi* Server_Time, độ dài ngày và múi giờ, `gameHours` cho cùng một giá trị khi gọi lại và khi gọi từ client hay server (cùng hàm thuần).

**Validates: Requirements 5.1, 5.3**

### Property 24: Pha ngày/đêm theo giờ game

*Với mọi* giờ game trong [0, 24), `dayPhase` cho đúng pha theo mốc (ngày 05:00 đến 18:00, bình minh và hoàng hôn mỗi lần 1 giờ, đêm 19:00 đến 04:00).

**Validates: Requirements 5.4**

### Property 25: Độ sáng ban đêm tối thiểu 25%

*Với mọi* giờ game trong khoảng đêm, tổng cường độ ánh sáng của `skyState` tối thiểu bằng 25% độ sáng giữa trưa.

**Validates: Requirements 5.5**

### Property 26: Mỗi đợt thời tiết dài 20 đến 40 phút

*Với mọi* seed Zone và chỉ số đợt, khoảng cách giữa hai ranh giới đợt liên tiếp nằm trong khoảng 20 đến 40 phút Server_Time.

**Validates: Requirements 5.7**

### Property 27: Weather_State tất định

*Với mọi* Server_Time và seed thế giới, `weatherAt` cho cùng Weather_State khi gọi lại, và thời điểm nằm trong khoảng [bắt đầu, kết thúc) của đợt trả về.

**Validates: Requirements 5.8**

### Property 28: Zone cấm tuyết không bao giờ có tuyết

*Với mọi* Zone có Climate_Table không cho phép tuyết và mọi Server_Time, `weatherAt` không trả loại `snow`.

**Validates: Requirements 5.9**

### Property 29: Trộn thời tiết liền mạch trong 30 giây

*Với mọi* thời điểm kể từ lúc đổi thời tiết, `weatherBlend` không giảm, nằm trong [0, 1], bằng 0 tại lúc đổi và bằng 1 sau 30 giây.

**Validates: Requirements 5.11**

### Property 30: Tầm nhìn sương mù trong 60 đến 120 m

*Với mọi* cường độ sương mù trong [0, 1], tầm nhìn suy từ `skyState.fogDensity` nằm trong khoảng 60 đến 120 m.

**Validates: Requirements 5.13**

### Property 31: Ẩn hạt thời tiết dưới mái che

*Với mọi* điểm camera, `isSheltered` trả true khi và chỉ khi điểm nằm dưới một Collider cờ `roof` cao hơn nó hoặc trong Structure_Set dạng động.

**Validates: Requirements 5.15**

### Property 32: Chế độ Thấp giảm hạt thời tiết tối đa 30%

*Với mọi* loại và cường độ thời tiết, `particleBudget` ở Thấp tối đa bằng 30% ở Cao.

**Validates: Requirements 5.17**

### Property 33: Trọng số Terrain_Layer hợp lệ và đúng quy tắc

*Với mọi* độ cao, độ dốc, giá trị đường mòn và độ phủ tuyết, `layerWeights` cho 5 trọng số không âm có tổng bằng 1, với lớp đá trội ở dốc trên 35°, cát ở dải ven nước tới 1,4 m, tuyết ở độ cao trên 105 m và dốc dưới 45°.

**Validates: Requirements 6.1, 6.3**

### Property 34: Đường mòn đi được và đúng bề rộng

*Với mọi* điểm trên mỗi Trail trong Trail_Network, điểm đó đi bộ được, bề rộng Trail nằm trong 3 đến 5 m, không đi qua nước sâu hơn 0,5 m và không qua dốc hơn 30°.

**Validates: Requirements 6.4**

### Property 35: Vị trí đá tất định và đặt đúng chỗ

*Với mọi* heightfield, `computeRockSpots` cho cùng danh sách khi gọi lại; mọi đá không nằm trên đường mòn, trong quảng trường hay nước sâu, và có ít nhất 6 kiểu khác nhau.

**Validates: Requirements 6.6**

### Property 36: Đá cao có Collider

*Với mọi* vị trí đá, có Collider tại đó khi và chỉ khi đá cao hơn 1,2 m.

**Validates: Requirements 6.7**

### Property 37: Chế độ Thấp giữ 3 lớp địa hình trội

*Với mọi* bộ trọng số lớp, `topLayers(w, 3)` giữ đúng 3 lớp lớn nhất, chuẩn hóa tổng về 1 và giữ lớp trội nhất vẫn trội.

**Validates: Requirements 6.9**

### Property 38: Âm lượng thác giảm theo khoảng cách và tắt ngoài 60 m

*Với mọi* khoảng cách, `waterfallGain` nằm trong [0, 1], không tăng theo khoảng cách và bằng 0 khi khoảng cách từ 60 m trở lên.

**Validates: Requirements 7.7**

### Property 39: Collider Structure_Set đúng loại

*Với mọi* Structure_Set, mỗi tường, cột, vách động và mái thấp sinh Collider chặn, mỗi bậc và sàn sinh Collider cờ `floor`.

**Validates: Requirements 8.3**

### Property 40: Hình Structure_Set trùng Collider

*Với mọi* Structure_Set và mọi mảnh, hình bao của phần hình vẽ trùng hình bao Collider trong sai số 0,1 m (cùng dùng `pieceBounds`).

**Validates: Requirements 8.4**

### Property 41: God rays chỉ khi nguồn sáng trong hoặc gần khung

*Với mọi* vị trí chuẩn hóa của mặt trời hay mặt trăng, `godRayVisible` trả true khi và chỉ khi nguồn sáng nằm trong khung hình hoặc cách mép tối đa 20% chiều rộng; cường độ god rays giảm đơn điệu theo cường độ mưa hoặc sương mù.

**Validates: Requirements 9.2, 9.3**

### Property 42: Độ sâu trường ảnh chỉ mờ vật xa

*Với mọi* khoảng cách tới camera, hệ số mờ bằng 0 khi khoảng cách tối đa 40 m và tăng không giảm theo khoảng cách ngoài 40 m.

**Validates: Requirements 9.4**

### Property 43: Chế độ Thấp tắt mọi hậu kỳ

*Với mọi* tổ hợp bật/tắt riêng, `effectiveFx('low')` cho bloom, god rays và độ sâu trường ảnh đều tắt; ở Cao, kết quả bằng đúng lựa chọn của người chơi.

**Validates: Requirements 9.6**

### Property 44: Vị trí NPC đi được và đúng tốc độ

*Với mọi* phút trong ngày, `npcPoseAt` cho điểm đi bộ được và khoảng dịch chuyển giữa hai phút liên tiếp không vượt quãng đường tương ứng tốc độ 1,6 m/giây.

**Validates: Requirements 10.2**

### Property 45: Vị trí NPC tất định

*Với mọi* phút trong ngày, `npcPoseAt` cho cùng kết quả khi gọi lại và sau khi dựng lại tuyến đường (mô phỏng khởi động lại server).

**Validates: Requirements 10.3**

### Property 46: Kiểm khoảng cách tương tác NPC theo vị trí hiện tại

*Với mọi* vị trí Player và tư thế NPC, `inRange` trả NPC khi và chỉ khi khoảng cách tối đa 6 m.

**Validates: Requirements 10.5**

### Property 47: NPC nhiệm vụ luôn trong 25 m và vùng an toàn

*Với mọi* NPC giao hoặc trả nhiệm vụ và mọi phút trong một ngày game, vị trí NPC cách điểm gốc tối đa 25 m và nằm trong vùng an toàn.

**Validates: Requirements 10.8, 10.14**

### Property 48: Lựa chọn hội thoại hợp lệ đúng điều kiện

*Với mọi* trạng thái Player, NPC và lựa chọn, `choiceError` trả `null` khi và chỉ khi lựa chọn tồn tại, thuộc cây của NPC đó, Player trong 6 m và mọi điều kiện của lựa chọn đúng với trạng thái Player.

**Validates: Requirements 11.3, 11.5, 11.6**

### Property 49: Mọi nút hiển thị có lối tiếp tục

*Với mọi* cây hội thoại, mọi nút và mọi trạng thái Player, `visibleChoices` cho ít nhất một lựa chọn dùng được hoặc nút là nút kết thúc.

**Validates: Requirements 11.9**

### Property 50: Bảo toàn tổng vật phẩm khi cất và lấy kho

*Với mọi* chuỗi thao tác cất và lấy hợp lệ, tổng số lượng của mỗi loại vật phẩm theo từng cấp cường hóa trong túi cộng Account_Storage không đổi, và từng thao tác chuyển đúng vật phẩm, số lượng, cấp cường hóa.

**Validates: Requirements 12.3, 12.4, 12.6**

### Property 51: Từ chối thao tác kho không hợp lệ

*Với mọi* trạng thái túi và kho, `deposit` và `withdraw` trả lỗi (không đổi túi lẫn kho) khi ô đích đầy, Player ngoài 6 m, đang giao dịch hoặc vật phẩm là vật phẩm nhiệm vụ.

**Validates: Requirements 12.5**

### Property 52: Khứ hồi Account_Storage

*Với mọi* Account_Storage hợp lệ, `parseStorage(serializeStorage(st))` cho kho tương đương `st`.

**Validates: Requirements 12.8**

### Property 53: Chi phí dịch chuyển đúng

*Với mọi* Waypoint đích, `teleportCost` bằng 0 khi đích là quảng trường và bằng 10 lần cấp tối thiểu của Zone đích trong các trường hợp còn lại.

**Validates: Requirements 12.10**

### Property 54: Điều kiện dịch chuyển

*Với mọi* ngữ cảnh dịch chuyển, `teleportError` trả `null` khi và chỉ khi Waypoint đã mở, đủ vàng, ngoài giao tranh 6 giây, không ngự kiếm, không giao dịch, không chết, không bị khống chế, và không phải trường hợp Karma đỏ dịch chuyển tới Waypoint vùng an toàn.

**Validates: Requirements 12.11, 12.12**

### Property 55: Điều kiện gửi Join_Request

*Với mọi* ngữ cảnh xin gia nhập, `joinRequestError` trả `null` khi và chỉ khi Player chưa có bang, bang tồn tại, bang chưa đủ 30 người, bang chưa đủ 30 đơn, Player chưa có 3 đơn chờ và chưa có đơn tại bang đó.

**Validates: Requirements 12.20**

### Property 56: Điều kiện duyệt hoặc từ chối Join_Request

*Với mọi* ngữ cảnh xét đơn, `reviewError` cho phép duyệt khi và chỉ khi người xét có quyền `canInvite`, đơn tồn tại và chưa hết hạn, người xin chưa vào bang khác và bang chưa đủ 30 người; từ chối chỉ cần quyền `canInvite` và đơn tồn tại.

**Validates: Requirements 12.18, 12.21**

### Property 57: Appearance dân làng tất định

*Với mọi* id NPC dân làng, `villagerAppearance` cho một Appearance hợp lệ và bằng nhau qua các lần gọi.

**Validates: Requirements 13.3**

### Property 58: Bộ đệm asset giải phóng đúng

*Với mọi* chuỗi thao tác lấy và trả, số phần tử của `RefCache` bằng số khóa còn đếm tham chiếu lớn hơn 0, và một phần tử được giải phóng đúng khi đếm về 0.

**Validates: Requirements 14.6**

### Property 59: Gán mức chi tiết đúng ngân sách

*Với mọi* mảng khoảng cách và chế độ đồ họa, `assignLod` gán tối đa 40 (Cao) hoặc 20 (Thấp) nhân vật mức đầy đủ trong tầm quy định, ưu tiên nhân vật gần camera, và ẩn mọi nhân vật ngoài 200 m.

**Validates: Requirements 15.5**

### Property 60: Hàng dựng model tôn trọng ngân sách khung hình

*Với mọi* tập công việc dựng model, `BuildQueue.run` dừng khi vượt 8 ms trong khung hình và để các công việc còn lại cho khung sau.

**Validates: Requirements 15.7**

### Property 61: Khứ hồi Save_Data cho Appearance, Waypoint và Story_Flag

*Với mọi* nhân vật hợp lệ, lưu rồi nạp lại cho Appearance, danh sách Waypoint đã mở và danh sách Story_Flag tương đương trước khi lưu.

**Validates: Requirements 1.7, 16.1, 16.7**

### Property 62: Chọn nhân vật bật bóng gần đúng ngân sách

*Với mọi* mảng khoảng cách tới camera và chế độ đồ họa, `nearShadowSet` trả true cho một nhân vật khi và chỉ khi chế độ là Cao và khoảng cách tối đa 15 m; ở Thấp luôn trả false.

**Validates: Requirements 1.20, 1.21**

### Property 63: Wind_Field tất định, đúng sức và đổi hướng chậm

*Với mọi* Server_Time, Weather_State và seed Zone, `windAt` cho cùng `Wind` khi gọi lại, `strength` nằm trong [0, 1] và bằng `WIND_STRENGTH[kind] · (0,6 + 0,4 · intensity)`, và góc hướng giữa hai thời điểm cách nhau 60 giây đổi tối đa 30°; khi điểm dưới mái che, sức gió hiệu dụng bằng 0,2 lần sức gió thoáng.

**Validates: Requirements 2.12, 2.13**

### Property 64: Vải và tóc không xuyên khối va chạm thân

*Với mọi* điểm điều khiển và tập khối va chạm (viên nang, cầu), `pushOut` cho điểm nằm ngoài hoặc trên bề mặt mọi khối, và giữ nguyên điểm vốn đã nằm ngoài.

**Validates: Requirements 2.14**

### Property 65: Bùng sáng khi phóng trong giới hạn

*Với mọi* thời điểm kể từ đầu pha phóng, `releaseFlash` nằm trong [1; 1,5], không tăng theo thời gian, bằng 1,5 tại thời điểm 0 và bằng 1 từ 0,3 giây trở đi.

**Validates: Requirements 3.10**

### Property 66: Lịch động tác chờ hợp lệ và tất định

*Với mọi* seed, chỉ số lần và số lượng fidget (tối thiểu 3), `nextFidget` cho khoảng chờ trong [8, 15] giây, chỉ số fidget nằm trong khoảng hợp lệ, và cùng kết quả khi gọi lại.

**Validates: Requirements 4.15**

### Property 67: Thủ thế giữ 6 giây sau đòn cuối rồi cất vũ khí

*Với mọi* thời điểm, thời điểm đòn cuối và cờ giao tranh, `stanceAt` cho tư thế thủ thế khi và chỉ khi đang giao tranh hoặc chưa quá 6 giây từ đòn cuối, và hệ số cất vũ khí tiến từ 0 lên 1 trong khoảng 6 đến 6,4 giây sau đòn cuối.

**Validates: Requirements 4.16**

### Property 68: Look_At chọn đúng ưu tiên và giữ giới hạn góc, tốc độ

*Với mọi* bộ ứng viên điểm nhìn, `pickLookTarget` chọn theo thứ tự mục tiêu trong 15 m, NPC hội thoại, Player gần nhất trong 4 m; `lookAngles` cho góc đầu tối đa 70° ngang và 30° dọc, mắt thêm tối đa 15°, trả nhìn thẳng khi vượt giới hạn ngang; `stepAngle` mỗi khung đổi tối đa 240°/giây và luôn tiến về đích.

**Validates: Requirements 4.17**

### Property 69: Chớp mắt đúng nhịp và tất định

*Với mọi* seed và chỉ số lần, `blinkAt` cho khoảng giữa hai lần chớp trong [2, 6] giây, độ dài mỗi lần trong [0,12; 0,18] giây, và cùng kết quả khi gọi lại.

**Validates: Requirements 4.18**

### Property 70: Expression chọn theo ưu tiên

*Với mọi* danh sách lớp Expression và thời điểm, `activeExpression` trả lớp còn hiệu lực có ưu tiên cao nhất (trọng thương > đau > quát > tập trung > nhắm > bình thường), và trả bình thường khi không còn lớp nào.

**Validates: Requirements 4.19**

### Property 71: Quay thân trên trong giới hạn, không đổi hướng gốc

*Với mọi* hướng hông, hướng mục tiêu và độ lệch hông hiện tại, `torsoTwist` cho góc thân trên tối đa 60°, tổng góc thân trên và hông hội tụ về góc lệch tới mục tiêu, và không trả về hướng gốc của Player.

**Validates: Requirements 4.20**

### Property 72: Foot_IK đặt chân đúng sai số hoặc bỏ IK

*Với mọi* độ cao mặt đỡ dưới hai bàn chân và hệ số chiều cao, với chân có độ chênh mặt đỡ tối đa 0,5 m, `solveFeet` và `footPosition` cho bàn chân cách mặt đỡ tối đa 0,03 m và hạ hông tối đa 0,35 m; chân có độ chênh lớn hơn 0,5 m được bỏ IK (trả null).

**Validates: Requirements 4.21**

### Property 73: Chuyển cảnh Mount và ngự kiếm đúng loại và đơn điệu

*Với mọi* cặp trạng thái cưỡi trước và sau cùng cờ bị ép xuống, `pickTransition` chọn đúng loại (xuống nhanh khi bị ép), và `transitionProgress` tăng đơn điệu từ 0 tại thời điểm 0 tới 1 tại đúng thời lượng khai báo của loại đó.

**Validates: Requirements 4.22, 4.23**

### Property 74: Lịch Fx_Phase đúng thứ tự và khớp lịch trúng

*Với mọi* đầu vào lịch (có hoặc không vận công, có hoặc không dự đoán, khoảng cách và tốc độ vật bay bất kỳ), `planTimeline` cho các pha liên tiếp không chồng theo thứ tự vận công, phóng, bay, trúng, dư âm; thời điểm hiển thị trúng tối đa 0,15 giây sau sự kiện `hit`; pha vận công vận công kéo dài đúng `castTime`; dư âm bắt đầu sau pha trúng.

**Validates: Requirements 4.4, 18.4, 18.6, 18.9**

### Property 75: Dự đoán lấy đà xác nhận hoặc hủy đúng

*Với mọi* ngữ cảnh bấm kỹ năng, `predictable` trả true khi và chỉ khi kỹ năng tức thời, client thấy đã hết hồi chiêu, đủ linh lực và không bị khống chế; `predictionOutcome` trả `cancel` khi và chỉ khi không nhận `use` trong 300 ms hoặc có từ chối trước `use`, và `confirmed` khi `use` tới trong hạn.

**Validates: Requirements 18.7, 18.8**

### Property 76: Phân loại biến thể trúng đúng

*Với mọi* kết quả `HitKind` và cờ bạo kích, `impactKind` cho đúng loại (bạo kích, thường, hấp thụ, trượt, miễn nhiễm, hồi máu), và lớp hiệu ứng bạo kích có kích thước tối thiểu 1,5 lần lớp đòn thường.

**Validates: Requirements 18.10**

### Property 77: Biến thể theo Skill_Level đúng mốc

*Với mọi* Skill_Level từ 1 đến 10 và mọi Skill_Fx_Def, `levelTier` cho đúng mốc (1–3, 4–6, 7–9, 10); `resolvePhase` cho hệ số hạt và kích thước không giảm theo mốc, thêm lớp phụ chỉ ở Skill_Level 10, và bán kính Ground_Decal không đổi theo Skill_Level.

**Validates: Requirements 18.11**

### Property 78: Hình học Telegraph và tính trúng lúc nổ

*Với mọi* định nghĩa Telegraph (tròn, quạt, đường thẳng), tâm, hướng và vị trí Player, `inTelegraph` trả true khi và chỉ khi Player (có bán kính thân) nằm trong vùng hình học; và trong mô phỏng server, chiêu đặc biệt chỉ gây sát thương tại thời điểm nổ cho Player thỏa `inTelegraph` tại vị trí lúc đó.

**Validates: Requirements 18.12**

### Property 79: Hủy Telegraph khi quái chết hoặc bị choáng

*Với mọi* chiêu đặc biệt đang báo trước, nếu quái chết hoặc nhận trạng thái choáng trước thời điểm nổ thì không Player nào nhận sát thương từ chiêu đó và server phát sự kiện hủy Telegraph.

**Validates: Requirements 18.14**

### Property 80: Lấp đầy Ground_Decal đúng thời điểm nổ

*Với mọi* thời điểm nhận, thời điểm bắt đầu và thời điểm nổ, `decalFill` tăng không giảm từ 0 tới 1, bằng 1 từ thời điểm nổ trở đi, và hình decal từ `decalVertices` có bán kính bằng bán kính khai báo trong sai số 0,1 m.

**Validates: Requirements 18.15, 18.16**

### Property 81: Mức Sect_Resource và bộ giới hạn gửi

*Với mọi* giá trị tài nguyên và giá trị tối đa, `resourceLevel` cho đúng một trong 4 mức; và `ResourceVisThrottle` chỉ phát khi mức đổi, cách nhau tối thiểu 500 ms cho mỗi Player, không bỏ sót mức cuối cùng.

**Validates: Requirements 18.21**

### Property 82: Độ sáng hiệu ứng theo quan hệ và tùy chọn

*Với mọi* quan hệ người gây và lựa chọn "Hiệu ứng người khác", `fxAlpha` cho độ sáng theo bảng (của mình và nhắm vào mình 100%, đồng đội 60%, người khác 35% ở mức giảm; 15% và tắt hạt ở mức tối thiểu; 100% mọi người ở mức đầy đủ), và luôn 100% cho Ground_Decal hay Telegraph thù địch chứa Player người chơi.

**Validates: Requirements 18.22, 18.23**

### Property 83: Phân bổ Fx_Budget tôn trọng giới hạn và ưu tiên

*Với mọi* tập yêu cầu hiệu ứng và chế độ đồ họa, `allocateFx` giữ mỗi yêu cầu tối đa giới hạn mỗi lần dùng, tổng tối đa giới hạn tổng, dành tối thiểu 40% ngân sách cho hiệu ứng của mình và nhắm vào mình khi cần, cấp 0 đèn động ở Thấp, và cắt hạt của người gây ở xa trước người gần.

**Validates: Requirements 18.24**

### Property 84: Giảm hiệu ứng ở chế độ Thấp vẫn giữ lớp chính

*Với mọi* mốc Skill_Level và độ sáng, `fxScale` ở Thấp cho số hạt tối đa 0,45 lần Cao, tắt đèn động và méo không gian, nhưng giữ lớp chính, Ground_Decal và Telegraph.

**Validates: Requirements 18.25**

### Property 85: Cắt giọng âm thanh theo ưu tiên và tắt ngoài 60 m

*Với mọi* tập giọng đang phát và giọng mới, `pickVoiceToSteal` cắt giọng ưu tiên thấp nhất (người khác trước, rồi đồng đội, nhắm vào mình, của mình), cùng ưu tiên thì cắt giọng cũ nhất, và trả null khi giọng mới thấp hơn mọi giọng đang phát; `skillVolume` bằng 0 khi khoảng cách từ 60 m trở lên và không tăng theo khoảng cách.

**Validates: Requirements 18.26**

## Error Handling

Theo đúng mẫu lỗi hiện có (`server/combat.ts` và `server/items.ts` trả lý do qua `notify(p, text, 'fail')` hoặc chuỗi `string | null`), mọi lỗi mới đi qua kênh đã có, không thêm cơ chế mới:

- **Appearance sai khi tạo nhân vật** (1.6): Lobby gửi `lobby_error` với `message` nêu tham số sai (ví dụ "Kiểu tóc không hợp lệ.") hoặc "Ngoại hình không hợp lệ (định dạng)." khi giải mã thất bại. Không tạo nhân vật.
- **Appearance sai khi nạp Save_Data** (1.14, 16.6): `sanitizeAppearance` thay bằng Default_Appearance và ghi `log.warn` kèm id nhân vật khi Appearance có mặt nhưng sai; thiếu hẳn thì gán mặc định không cảnh báo.
- **Thiếu mã hình trang bị** (2.8): `visualFor` trả hình bậc gần nhất và cờ `fallback`; client ghi `console.warn` kèm id vật phẩm, không chặn hiển thị.
- **Lựa chọn hội thoại sai** (11.6): `DialogueSystem.choose` gọi `notify(p, lý do, 'fail')` và không áp dụng hành động.
- **Thao tác kho bị từ chối** (12.5): trả `{ error }` từ hàm thuần, server chuyển thành `notify`, giữ nguyên túi và kho.
- **Dịch chuyển bị từ chối hoặc bị hủy** (12.11, 12.13): `teleportError` cho lý do gửi qua `notify`; khi hủy giữa vận công, hoàn đủ vàng đã trừ rồi `notify`.
- **Join_Request và xét đơn bị từ chối** (12.20, 12.21): `joinRequestError`/`reviewError` cho lý do; server `notify` cho người gửi.
- **Dừng đột ngột khi ghi kho đồ** (12.7): mọi thao tác kho ghi trong một `db.transaction` gồm cả túi và Account_Storage, nên không nhân đôi hay mất vật phẩm. Không cần cơ chế khóa riêng vì Node.js đơn luồng và `World.accountInGame` chặn hai nhân vật cùng tài khoản vào thế giới cùng lúc.
- **Migration hỏng** (16.4): dùng cơ chế sẵn có của `db.ts` — sao lưu `game.db.before-v5-...`, chạy trong giao dịch có `foreign_key_check`, ném lỗi và dừng server nếu khóa ngoại hỏng, để lại file sao lưu.
- **Dữ liệu tĩnh sai** (16.11): các hàm `validateDialogues`, kiểm Appearance_Catalog, Visual_Catalog, Climate_Table, Waypoint, Waterfall, Structure_Set là hàm thuần trả danh sách lỗi, được gọi trong các bài kiểm thử dữ liệu làm CI đỏ, không ném lúc chạy server.
- **Client sai PROTOCOL_VERSION** (16.9): dùng kiểm tra phiên bản hiện có ở `auth`, từ chối kết nối và yêu cầu tải lại.

## Testing Strategy

**Cách tiếp cận**: giữ nguyên hai tầng kiểm thử của dự án — `tests/*.test.ts` chạy bằng `vitest`, phần tích hợp nối qua WebSocket thật tới một `World` trong tiến trình test (`tests/helpers.ts`). Hệ thống có tương tác nhiều phần (kho đồ, dịch chuyển, hội thoại, Join_Request, NpcSystem, EnvironmentSystem) kiểm qua WebSocket để chạy `World.step()` thật theo tick.

**Thư viện property-based testing**: dự án dùng TypeScript + Vitest; chọn [`fast-check`](https://fast-check.dev/) như spec `gameplay-polish-pre-deploy` đã dùng, **không tự viết bộ sinh dữ liệu**. `fast-check` cần thêm vào `devDependencies` (chưa cài). Mỗi property ở trên tương ứng với đúng một bài kiểm thử `fast-check`, chạy tối thiểu 100 lần lặp (`{ numRuns: 100 }`), có tag tham chiếu property:

```ts
// Feature: visual-character-npc-overhaul, Property 1: Khứ hồi và kích thước Appearance_Codec
test('appearance codec round-trips and stays within 16 bytes', () => {
  fc.assert(
    fc.property(appearanceArb, (a) => {
      const s = encodeAppearance(a);
      expect(decodeAppearance(s)).toEqual(a);
      expect(Buffer.from(s, 'base64url').length).toBeLessThanOrEqual(16);
    }),
    { numRuns: 100 },
  );
});
```

**Phân nhóm theo file** (mỗi hệ thống một file test mới, theo mẫu `tests/forge.test.ts`, `tests/guild.test.ts`):

| File | Phủ Property | Cách kiểm |
|---|---|---|
| `tests/appearance.test.ts` | 1, 2, 3, 4, 5, 6, 8, 9, 10, 57 | Property test thuần cho `shared/appearance.ts`, `creatorState.ts`, `lookResolver.ts`, `ridePose.ts` |
| `tests/visuals.test.ts` | 11, 12, 13 | Property test thuần cho `shared/data/visuals.ts`, `diffGear` |
| `tests/glow.test.ts` | 15, 16 | Property test thuần cho `shared/glow.ts` |
| `tests/anim.test.ts` | 17, 18, 19, 20, 21, 22 | Property test thuần cho `animBlender.ts`, `attackTiming.ts`, `hitFeedback.ts`, `gait.ts` |
| `tests/gameClock.test.ts` | 23, 24, 25, 26, 27, 28, 29, 30, 31, 32 | Property test thuần cho `shared/gameClock.ts`, `skyState.ts`, `isSheltered`, `particleBudget` |
| `tests/terrain.test.ts` | 33, 34, 35, 36, 37, 38 | Property test thuần cho `terrainLayers.ts`, `trails.ts`, `rockLayout.ts`, `waterfallGain` |
| `tests/structures.test.ts` | 39, 40 | Property test thuần cho `structureSets.ts` (mở rộng `tests/shared.test.ts`) |
| `tests/postfx.test.ts` | 41, 42, 43 | Property test thuần cho `godRayVisible`, hệ số CoC, `effectiveFx` |
| `tests/npcSim.test.ts` | 44, 45, 46, 47 | Property test thuần cho `shared/npcSim.ts`, `NpcSystem.inRange` |
| `tests/dialogue.test.ts` | 48, 49 | Property test thuần cho `shared/dialogue.ts`; `validateDialogues` chạy như kiểm dữ liệu |
| `tests/storage.test.ts` | 50, 51, 52 | Property test thuần cho `shared/storage.ts`; ví dụ WebSocket cho cất/lấy thật và ghi nguyên tử |
| `tests/teleport.test.ts` | 53, 54 | Property test thuần cho `shared/teleport.ts`; ví dụ WebSocket cho một lần dịch chuyển hoàn chỉnh |
| `tests/guildJoin.test.ts` | 55, 56 | Property test thuần cho `joinRequestError`, `reviewError`; ví dụ WebSocket cho apply → duyệt |
| `tests/lod.test.ts` | 58, 59, 60, 62 | Property test thuần cho `RefCache`, `assignLod`, `BuildQueue`, `nearShadowSet` |
| `tests/visualStore.test.ts` | 61 | Property test cho `migrateRecord` khứ hồi; ví dụ WebSocket qua Schema_Migration #5 |
| `tests/wind.test.ts` | 63, 64 | Property test thuần cho `shared/wind.ts`, `clothCollide.pushOut` |
| `tests/motion.test.ts` | 66, 67, 68, 69, 70, 71, 72, 73 | Property test thuần cho `motion/idle.ts`, `stance.ts`, `lookAt.ts`, `expression.ts`, `torso.ts`, `footIk.ts`, `transitions.ts` |
| `tests/skillFx.test.ts` | 65, 74, 75, 76, 77, 80, 82, 83, 84, 85 | Property test thuần cho `releaseFlash`, `planTimeline`, dự đoán, `impactKind`, `resolvePhase`, `decalFill`/`decalVertices`, `fxAlpha`, `allocateFx`, `fxScale`, `pickVoiceToSteal`/`skillVolume` |
| `tests/telegraph.test.ts` | 78, 79, 81 | Property test thuần cho `shared/telegraph.ts`, `resourceLevel`/`ResourceVisThrottle`; ví dụ mô phỏng server cho nổ và hủy Telegraph |

**Unit test (ví dụ cụ thể)** cho tiêu chí prework đánh giá là `example`: đếm dữ liệu catalog (1.1, 1.15, 2.1, 2.2, 2.9, 8.1, 8.9, 11.2, 13.1), bảng pha trộn (4.1), bộ pha đòn (4.3), cặp tóc×mũ (1.17), nét mặt trong `FACE_RECT` cho mọi (giới tính, khuôn mặt, Expression) và dưới mép tóc/mũ (1.18, 1.19), đếm tư thế chờ và fidget (4.14), bảng tầng theo LOD (4.25), vũ khí giữ glow ở mọi vị trí treo (3.9), `int` làm tan hiệu ứng vận công với `FxManager` giả (18.5), root theo snapshot suốt chuyển cảnh (4.24), đếm Skill_Fx_Def đầy đủ và khoảng thời lượng pha, bộ dựng tồn tại, hạt mỗi lần dùng không vượt giới hạn (18.1, 18.2, 18.3, 18.28), PROTOCOL_VERSION = 7 (16.8, 18.31), kiểm tĩnh import (1.13 server, 2.10, 5.16, 7.8, 14.1, 14.2, 14.3, 14.4, 14.5, và `server/` không import `client/src/fx` ở 18.27), lược đồ Schema_Migration #5 (16.2, 16.3).

**Kiểm tích hợp (WebSocket)** cho tiêu chí `integration`: gửi Appearance trong `chars`/`pjoin` (1.8, 1.9), broadcast thời tiết (5.10), đường đi được tới mỗi Zone bằng mô phỏng di chuyển (6.8, 8.5, 8.6), gửi vị trí NPC (10.4), Auto_Approach tới NPC (10.13), mở kho và ghi nguyên tử (12.2, 12.7), mở Waypoint và dịch chuyển đầy đủ gồm hủy giữa chừng (12.9, 12.13, 12.14), danh sách bang và luồng apply/duyệt/từ chối (12.15, 12.16, 12.17, 12.19), chạy Schema_Migration #5 trên cơ sở dữ liệu có sẵn (16.3, 16.4), từ chối client sai phiên bản (16.9), kiểm tra quyền và id của tin mới (16.10).

**Kiểm tích hợp (WebSocket) bổ sung cho Yêu cầu 18**: gửi Skill_Level trong `use` và Dao_Path trong `pvis` (18.18), Telegraph nổ đúng vị trí và hủy khi quái chết hoặc choáng với `World` thật (18.12, 18.14 — ngoài property thuần), giới hạn gửi mức Sect_Resource (18.21).

**Kiểm thủ công trong Showroom và trình duyệt** (tiêu chí `smoke`, không hợp PBT): xem trước Character_Creator và mục tiêu 100 ms (1.2), nét mặt và mắt nhìn theo (1.18, 1.19, 4.17 phần hình), Near_Shadow và bóng tự đổ cùng ngân sách 1,5 ms (1.20, 1.22), co giãn áo/mũ theo giới tính (2.6), lay vải/tóc/phụ kiện theo gió (2.11, 2.15), đổi glow theo khung hình và bùng sáng khi phóng (3.5, 3.6, 3.8, 3.10 phần hình), tư thế chờ và fidget từng phái, thủ thế và cất vũ khí, lên/xuống Mount, ngự kiếm (4.14 đến 4.16, 4.22, 4.23 phần hình), nghiêng thân theo dốc (4.12), từng Fx_Phase, biến thể trúng, Ground_Decal, Telegraph, hiển thị Sect_Resource trên người và HUD, cảnh 20 người (18.4 đến 18.11, 18.15 đến 18.20, 18.25, 18.29, 18.30), vẽ mưa/sương/tuyết (5.12, 5.14, 5.18), texture và chống lặp địa hình (6.2), phản chiếu và thác (7.1 đến 7.6), camera che và instancing (8.7, 8.10), tư thế NPC (10.10, 13.4), bảng tên chức năng (13.5), và toàn bộ ngân sách hiệu năng đo bằng Benchmark_Scene và Debug_Panel (9.7, 15.1 đến 15.4, 15.8 đến 15.12).

**Cấu hình property test**: mỗi property tối thiểu 100 lần lặp; bộ sinh dùng chung đặt trong `tests/arbitraries.ts` (ví dụ `appearanceArb`, `gearVisArb`, `weatherCtxArb`, `teleCtxArb`, `joinCtxArb`, và bổ sung `windCtxArb`, `capsuleArb`, `lookCandidatesArb`, `footIkArb`, `timelineInputArb`, `telegraphArb`, `fxRequestArb`) để các file test tái dùng và giữ miền giá trị khớp Appearance_Catalog và các bảng dữ liệu. Các hàm chuyển động và hiệu ứng mới là hàm thuần không import Three.js (lớp Three.js chỉ đọc kết quả), nên `vitest` chạy được không cần trình duyệt.
