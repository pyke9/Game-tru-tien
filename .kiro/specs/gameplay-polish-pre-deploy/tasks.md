# Implementation Plan: Hoàn thiện gameplay trước khi chạy thử

## Overview

Kế hoạch triển khai bằng TypeScript (Node.js server, Three.js client, `shared/` dùng chung), kiểm thử bằng `vitest` + `fast-check`. Thứ tự: hạ tầng dùng chung → va chạm → Auto_Approach → đồ rơi → PK → cơ chế phái → triệu hồi → nội dung cấp 13–60 → kỹ năng/Đạo → boss thế giới → nhiệm vụ ngày/thành tựu → thú cưỡi/linh thú → hoàn thiện lưu trữ → cân bằng. Mỗi bước nối vào `World` ngay trong bước đó, không để mã treo. Checkpoint chạy `npm run typecheck` và `npm test`.

Quy ước test: mỗi property là một bài `fast-check` riêng với `{ numRuns: 100 }`, có chú thích `// Feature: gameplay-polish-pre-deploy, Property N: ...`. Test tích hợp dùng `tests/helpers.ts` (World thật, WebSocket thật) như các milestone trước.

## Tasks

- [ ] 1. Hạ tầng dùng chung
  - [ ] 1.1 Thêm `fast-check` và bộ sinh dữ liệu dùng chung
    - Thêm `fast-check` vào `devDependencies` trong `package.json`
    - Tạo `tests/arbitraries.ts`: arbitrary cho vị trí (x, z) trong bản đồ, cấp 1–60, id phái, túi đồ ngẫu nhiên, `CharacterRecord` hợp lệ tối thiểu
    - _Requirements: 13.7_
  - [ ] 1.2 Mở rộng giao thức và tăng `PROTOCOL_VERSION` lên 6
    - Trong `shared/protocol.ts`: thêm `DeployableTuple`, `GroundDropTuple`, trường `dp?`, `gd?`, `boss?`, `bossSchedule?` của `snap`; `SelfCombat` thêm `resource?`, `approaching?`, `karma?`, `skillPoints?`, `dao?`, `skillLevels?`, `daily?`, `achievements?`, `titles?`; `pinfo`/tuple đơn vị thêm `title?`, `mount?`, `pet?`, `karmaColor?`
    - Thêm ClientMessage: `pickup`, `mount`, `dismount`, `pet`, `title`, `dao`, `skillup`, `daoswitch`, `skillreset`
    - Tăng `PROTOCOL_VERSION` một lần duy nhất lên 6 cho cả Yêu cầu 1–13
    - Ghi chú: `PROTOCOL_VERSION` đã là 7 do spec visual-character-npc-overhaul chạy trước (bỏ qua 6); không hạ xuống 6, không tăng thêm, chỉ thêm trường/tin mới dưới phiên bản 7
    - _Requirements: 2.11, 4.10, 4.12, 7.11, 9.20, 9.21, 10.14, 11.10, 12.20, 13.8_
  - [ ] 1.3 Thêm Schema_Migration #4 và `ServerStateStore`
    - Thêm phần tử thứ 4 vào `MIGRATIONS` trong `server/db.ts`: tạo bảng `server_state(key TEXT PRIMARY KEY, value TEXT NOT NULL)`; chỉ thêm bước mới, không sửa bước cũ (cơ chế sao lưu `game.db.before-v4-...` chạy tự động)
    - Tạo `server/serverState.ts` với `get(key)`, `set(key, value)`, `listByPrefix(prefix)` (JSON)
    - _Requirements: 13.2, 13.3_
  - [ ] 1.4 Mở rộng `CharacterRecord` với trường mới và giá trị mặc định
    - Trong `server/characterStore.ts` thêm `sectRes`, `karma`, `daily`, `achievements`, `title`, `titles`, `mounts`, `pets`, `activePet`, `dao`, `skillLevels`, `skillPoints`, `skillResets`, `bossRewards`
    - `migrateRecord` bổ sung mặc định khi thiếu: 0 / rỗng / `null`; `skillPoints = level − 1`; `skillLevels = 1` cho mọi kỹ năng đã mở theo cấp hiện có
    - _Requirements: 2.13, 5.9, 13.1, 13.4_
  - [ ] 1.5 Tạo `shared/balance.ts` khung
    - Re-export `GOLD_DROP_MULT`, `ITEM_DROP_MULT`, `QUEST_DROP_MULT`, `dropChance`, `goldRange` từ `shared/data/loot.ts` (không đổi logic)
    - Khai báo `KARMA_BALANCE` (karmaPerKill, expLossPct, goldDropPct, ngưỡng vàng/cam/đỏ), `DPS_BALANCE_TOLERANCE = 0.25`, chỗ trống cho `EXP_TIME_TARGETS`
    - Viết `validateBalanceData(data?)` thuần: trả danh sách lỗi cho giá trị âm, không hữu hạn, bảng cần tăng dần mà không tăng dần; hệ số rơi phải hữu hạn > 0
    - _Requirements: 6.1, 6.9_
  - [ ]* 1.6 Viết test ví dụ cho Schema_Migration #4
    - Trong `tests/storage.test.ts`: tạo db tạm ở phiên bản 3 có tài khoản, nhân vật, bang, trận chiến bang; chạy migration; xác nhận có file sao lưu, bảng `server_state` tồn tại, dữ liệu cũ giữ nguyên
    - _Requirements: 13.2, 13.3_
  - [ ]* 1.7 Viết property test cho `validateBalanceData`
    - **Property 46: Dữ liệu cân bằng không hợp lệ luôn bị phát hiện**
    - **Validates: Requirements 6.9**
    - File `tests/balance.test.ts`

- [ ] 2. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 3. Va chạm cây, công trình và camera
  - [ ] 3.1 Tách vị trí cây ra `shared/world/vegetationLayout.ts`
    - Viết `computeVegetationSpots(hf)` thuần, seed cố định `mulberry32(777)`, giữ nguyên thứ tự gọi `rand()` hiện có để cây không đổi chỗ
    - Sửa `client/src/world/vegetation.ts` gọi hàm này thay vì tự tính, giữ nguyên phần dựng `InstancedMesh`
    - _Requirements: 8.3_
  - [ ] 3.2 Thêm Collider cây và lưới không gian trong `shared/structures.ts`
    - Tạo Collider tròn cho mỗi `TreeSpot` thân cứng (`pine`, `bamboo`, `rock`), bán kính theo `scale`, không có `floor`
    - Thêm `buildGrid` (ô ~10 m) và `nearbyColliders`; `resolveCollisions` và `floorAt` duyệt `nearbyColliders` thay vì toàn bộ danh sách
    - Giữ `blocks(c, feetY)` để bay qua đỉnh không bị chặn
    - _Requirements: 8.2, 8.4, 8.5, 8.11_
  - [ ]* 3.3 Viết property test cho tính xác định của vị trí cây
    - **Property 56: Client và server tính vị trí cây giống hệt nhau**
    - **Validates: Requirements 8.3**
    - File `tests/colliders.test.ts`
  - [ ]* 3.4 Viết property test cho Collider cây một-một với TreeSpot
    - **Property 55: Collider cây sinh ra đúng một-một với TreeSpot thân cứng**
    - **Validates: Requirements 8.2**
  - [ ]* 3.5 Viết property test cho đẩy ra khỏi Collider
    - **Property 54: Không ai nằm trong Collider sau khi giải quyết va chạm**
    - **Validates: Requirements 8.1, 8.4, 8.7**
    - Kèm ví dụ: mỗi Collider công trình quảng trường chặn đi xuyên theo cả hai hướng
  - [ ]* 3.6 Viết property test cho bay qua Collider và đáp trên `floor`
    - **Property 61: Bay đủ cao luôn vượt qua Collider, đáp đúng trên mặt có floor**
    - **Validates: Requirements 8.11**
  - [ ] 3.7 Cho quái va chạm, sinh ngoài Collider và thoát kẹt
    - Trong `server/monsters.ts`: `stepToward` gọi `resolveCollisions` sau khi tính vị trí mới; `spawnInZone`/hồi sinh thử lại tối đa N lần nếu trúng Collider
    - Theo dõi quãng đường 3 giây gần nhất; dưới ngưỡng thì đổi hướng hoặc chuyển sang trạng thái quay về điểm sinh có sẵn
    - _Requirements: 8.6, 8.7, 8.8_
  - [ ]* 3.8 Viết property test cho vị trí sinh quái
    - **Property 58: Monster không spawn hoặc respawn trong Collider**
    - **Validates: Requirements 8.6**
    - File `tests/monsterCollision.test.ts`
  - [ ]* 3.9 Viết property test cho quái thoát kẹt
    - **Property 57: Quái bị kẹt quá 3 giây luôn thoát khỏi bế tắc**
    - **Validates: Requirements 8.8**
  - [ ] 3.10 Chặn camera xuyên Collider
    - Tạo `shared/cameraCollision.ts` với hàm thuần `clampCameraDistance(eye, desired, colliders, minDist = 1.5)`: giao tia với hình trụ/hộp theo `bottom`/`top`, trả khoảng cách ngay trước điểm cắt gần nhất, không nhỏ hơn 1,5 m
    - `client/src/cameraController.ts` gọi hàm này mỗi frame sau bước chặn đất/nước hiện có
    - _Requirements: 8.9, 8.12_
  - [ ] 3.11 Làm mờ vật cản khi camera đã ở khoảng cách tối thiểu
    - Thêm `occludersBetween(eye, cam, colliders)` vào `shared/cameraCollision.ts`
    - Dựng bảng tra từ Collider sang đối tượng hiển thị trong `client/src/world/vegetation.ts` (chỉ số instance) và `client/src/world/architecture.ts`; `cameraController.ts` giảm opacity vật che, trả lại khi hết che
    - _Requirements: 8.10_
  - [ ]* 3.12 Viết property test cho camera không nằm trong Collider
    - **Property 59: Camera không bao giờ nằm trong Collider, ở mọi góc và mức zoom**
    - **Validates: Requirements 8.9, 8.12**
    - File `tests/camera.test.ts`
  - [ ]* 3.13 Viết property test cho làm mờ vật cản
    - **Property 60: Vật cản giữa camera và nhân vật được làm mờ đúng khi che khuất ở khoảng cách tối thiểu**
    - **Validates: Requirements 8.10**

- [ ] 4. Tự chạy tới mục tiêu (Auto_Approach)
  - [ ] 4.1 Viết `server/autoApproach.ts`
    - `AutoApproachSystem` với `start`, `cancel`, `update`; `ApproachState` theo thiết kế
    - Tái dùng `findPath`/`lineWalkable` trong `shared/pathfinding.ts` để lấy điểm đi qua khi đường thẳng bị chặn; mỗi tick tạo `MoveInput` tổng hợp và chạy qua cùng hàm mô phỏng di chuyển của `shared/movement.ts`
    - Tạm dừng khi choáng/trói; huỷ khi mục tiêu chết, biến mất hoặc xa quá 200 m; huỷ kèm "Không tới được mục tiêu" khi 5 giây đi dưới ngưỡng; từ chối khi đang ngự kiếm mà mục tiêu ở mặt đất
    - _Requirements: 7.3, 7.5, 7.6, 7.8, 7.12_
  - [ ] 4.2 Nối Auto_Approach vào `server/world.ts`
    - Handler `input`: huỷ approach trước khi áp input di chuyển thật
    - `auto`/`skill`/`talk` ngoài tầm: gọi `approach.start` thay vì trả lỗi; khi vào tầm tự gọi lại hành động gốc (đánh thường, `useSkill` với kiểm tra hồi chiêu/linh lực, mở hội thoại trong 6 m)
    - Vào vùng an toàn với mục tiêu không đánh được: huỷ approach và tắt đánh thường; gửi `approaching` trong `SelfCombat`
    - _Requirements: 7.1, 7.2, 7.4, 7.6, 7.7, 7.10_
  - [ ] 4.3 Cập nhật client cho click chuột và hiển thị approach
    - Tạo `client/src/clickIntent.ts` với hàm thuần `resolveClickIntent(button, target)`: click trái chỉ chọn mục tiêu, click phải lên kẻ địch gửi `auto`, lên NPC gửi `talk`
    - `client/src/game.ts` dùng hàm này; bật animation chạy khi đang di chuyển; vẽ đường/mũi tên tới mục tiêu khi `approaching`; tắt `AutoPilot` (Q/Z) khi người chơi click phải để tránh hai bộ điều khiển chồng nhau
    - _Requirements: 7.1, 7.9, 7.11_
  - [ ]* 4.4 Viết property test cho bắt đầu approach và tự hành động khi vào tầm
    - **Property 48: Auto_Approach bắt đầu đúng khi hành động mong muốn ngoài tầm**
    - **Validates: Requirements 7.1, 7.2, 7.10**
    - File `tests/autoApproach.test.ts`
  - [ ]* 4.5 Viết property test cho di chuyển giống input thật
    - **Property 49: Auto_Approach di chuyển giống hệt input di chuyển thật**
    - **Validates: Requirements 7.3**
  - [ ]* 4.6 Viết property test cho điều kiện huỷ
    - **Property 50: Auto_Approach bị huỷ đúng khi gặp bất kỳ điều kiện dừng nào**
    - **Validates: Requirements 7.4, 7.6, 7.7**
  - [ ]* 4.7 Viết property test cho choáng/trói tạm dừng
    - **Property 51: Choáng hoặc trói tạm dừng Auto_Approach mà không huỷ**
    - **Validates: Requirements 7.5**
  - [ ]* 4.8 Viết property test cho kẹt đường 5 giây
    - **Property 52: Kẹt đường quá 5 giây huỷ Auto_Approach với đúng thông báo**
    - **Validates: Requirements 7.8**
  - [ ]* 4.9 Viết property test cho từ chối khi ngự kiếm
    - **Property 53: Đang ngự kiếm luôn từ chối Auto_Approach tới địch mặt đất**
    - **Validates: Requirements 7.12**
  - [ ]* 4.10 Viết unit test cho `resolveClickIntent`
    - File `tests/clickIntent.test.ts`: click trái lên kẻ địch không sinh lệnh di chuyển
    - _Requirements: 7.9_

- [ ] 5. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Đồ rơi dưới đất (Ground_Drop)
  - [ ] 6.1 Viết `shared/loot.ts`
    - Kiểu `GroundDrop`, hằng `PICKUP_PRIORITY_SEC = 30`, `DROP_LIFETIME_SEC = 120`, `PICKUP_RANGE = 4`, `DROP_AOI = 60`
    - Hàm thuần `canSee`, `canPickup`, `splitGold(total, n)` (chia đều, phần dư theo quy tắc cố định), `nextRoundRobin(members, cursor)`
    - _Requirements: 4.2, 4.3, 4.7, 4.8, 4.9_
  - [ ] 6.2 Viết `server/loot.ts` (`LootSystem`)
    - `dropFromMonster`: quay bảng qua `dropChance`/`goldRange` của `shared/data/loot.ts`, tạo một Ground_Drop cho mỗi vật phẩm; vàng chia đều cộng thẳng cho thành viên tổ đội trong 100 m; quyền nhặt luân phiên trong tổ đội; vật phẩm nhiệm vụ tạo Ground_Drop riêng với `questOnly`
    - `tryPickup`: kiểm tra quyền và 4 m, túi đầy giữ nguyên và báo "Túi đầy", thành công thì `drops.delete` ngay; `update` xoá sau 120 giây; `near` lọc 60 m
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.11_
  - [ ] 6.3 Nối LootSystem vào server
    - `server/items.ts`: bỏ đưa đồ quái rơi thẳng vào túi (giữ `give` cho thưởng nhiệm vụ/NPC)
    - `server/world.ts`: `onKill` gọi `loot.dropFromMonster`; xử lý `{ t: 'pickup' }`; `update` mỗi tick; gửi `gd` trong `snap` lọc `canSee` + 60 m; không lưu Ground_Drop khi thoát game
    - _Requirements: 4.1, 4.5, 4.12, 4.13, 4.14_
  - [ ] 6.4 Hiển thị và nhặt Ground_Drop ở client
    - Tạo `client/src/entities/groundDropView.ts`: hình vật phẩm, tên, màu theo độ hiếm
    - `client/src/game.ts` click vào Ground_Drop gửi `pickup`; `client/src/input.ts` thêm phím nhặt (nhặt Ground_Drop gần nhất trong 4 m)
    - _Requirements: 4.10_
  - [ ]* 6.5 Viết property test cho số Ground_Drop tạo ra
    - **Property 21: Số Ground_Drop tạo ra khớp số mục rơi ra từ quái**
    - **Validates: Requirements 4.1**
    - File `tests/loot.test.ts`
  - [ ]* 6.6 Viết property test cho mốc quyền nhặt 30 giây
    - **Property 22: Quyền nhặt trước thay đổi đúng thời điểm 30 giây**
    - **Validates: Requirements 4.2, 4.3**
    - File `tests/lootRules.test.ts`
  - [ ]* 6.7 Viết property test cho xoá sau 120 giây
    - **Property 23: Ground_Drop tự xoá đúng sau 120 giây**
    - **Validates: Requirements 4.4**
  - [ ]* 6.8 Viết property test cho bảo toàn số lượng khi nhặt
    - **Property 24: Nhặt đồ bảo toàn tổng số lượng vật phẩm giữa túi và mặt đất**
    - **Validates: Requirements 4.5, 4.6**
  - [ ]* 6.9 Viết property test cho quyền nhặt tổ đội
    - **Property 25: Quyền nhặt theo tổ đội luôn là tập con hợp lệ các thành viên gần**
    - **Validates: Requirements 4.7**
  - [ ]* 6.10 Viết property test cho chia vàng
    - **Property 26: Vàng rơi chia đều và bảo toàn tổng số cho tổ đội trong 100 m**
    - **Validates: Requirements 4.8**
    - File `tests/lootRules.test.ts`
  - [ ]* 6.11 Viết property test cho vật phẩm nhiệm vụ riêng
    - **Property 27: Vật phẩm nhiệm vụ chỉ hiển thị và nhặt được bởi người cần**
    - **Validates: Requirements 4.9**
    - File `tests/lootRules.test.ts`
  - [ ]* 6.12 Viết property test cho nhặt đúng một lần
    - **Property 28: Mỗi Ground_Drop chỉ được nhặt thành công đúng một lần**
    - **Validates: Requirements 4.11**
  - [ ]* 6.13 Viết property test cho bán kính gửi 60 m
    - **Property 29: Ground_Drop chỉ được gửi trong bán kính 60 m**
    - **Validates: Requirements 4.12**
  - [ ]* 6.14 Viết property test cho chết do quái giữ đồ
    - **Property 30: Chết do quái giữ nguyên túi và trang bị**
    - **Validates: Requirements 4.13**

- [ ] 7. Hình phạt PK (Karma)
  - [ ] 7.1 Viết `shared/karma.ts`
    - `karmaColor`, `isRedKarma`, `karmaDecayPerSec` đọc ngưỡng từ `KARMA_BALANCE` trong `shared/balance.ts`
    - _Requirements: 5.2, 5.3, 6.1_
  - [ ] 7.2 Viết `server/karma.ts` (`KarmaSystem`)
    - `isInnocent(victim, killer, wasMutualPk)`; `onKill` cộng Karma khi nạn nhân vô tội ngoài vùng an toàn, bỏ qua nếu nạn nhân có Karma > 0 hoặc cặp đã bị phạt trong 10 phút (`Map` khoá `killerId:victimId`)
    - `onDeath`: Karma đỏ chết do người chơi thì rơi tối đa 2 vật phẩm chưa mặc, không phải vật phẩm nhiệm vụ, thành Ground_Drop qua `LootSystem`, rơi vàng theo tỉ lệ; Karma đỏ chết thì trừ kinh nghiệm không giảm cấp
    - `decayTick`, `canEnterSafeZone`; ghi log qua `server/logger.ts` kèm id kẻ giết và nạn nhân; cho đọc cửa sổ 10 phút để Daily_Quest dùng lại sau này
    - _Requirements: 5.1, 5.4, 5.5, 5.6, 5.7, 5.10, 5.11_
  - [ ] 7.3 Nối KarmaSystem vào server
    - `server/combat.ts`/`server/world.ts`: gọi `karma.onKill` và `karma.onDeath` khi Player giết Player; ghi nhận "chủ động đánh nhau" cho luật PK song phương; giảm Karma mỗi tick trực tuyến
    - Chặn Karma đỏ vào vùng an toàn quảng trường (đẩy về vị trí cũ, gửi `notice`); lưu/nạp `karma`; giữ nguyên luật cấm đánh cùng tổ đội/bang
    - _Requirements: 5.2, 5.8, 5.9, 5.12_
  - [ ] 7.4 Hiển thị màu tên theo Karma ở client
    - `client/src/entities/nameTag.ts` tô màu vàng/cam/đỏ theo `karmaColor`; `client/src/game.ts` truyền giá trị từ snapshot
    - _Requirements: 5.3_
  - [ ]* 7.5 Viết property test cho cộng Karma khi giết người vô tội
    - **Property 31: Karma cộng đúng khi giết Innocent_Player ngoài vùng an toàn**
    - **Validates: Requirements 5.1**
    - File `tests/karma.test.ts`
  - [ ]* 7.6 Viết property test cho giảm Karma theo thời gian
    - **Property 32: Karma giảm dần theo thời gian trực tuyến, không dưới 0**
    - **Validates: Requirements 5.2**
    - File `tests/karmaRules.test.ts`
  - [ ]* 7.7 Viết property test cho màu tên
    - **Property 33: Màu hiển thị tên khớp đúng ngưỡng Karma**
    - **Validates: Requirements 5.3**
    - File `tests/karmaRules.test.ts`
  - [ ]* 7.8 Viết property test cho rơi đồ khi Karma đỏ
    - **Property 34: Chết với Karma đỏ làm rơi đúng số lượng vật phẩm và tỉ lệ vàng khai báo**
    - **Validates: Requirements 5.4**
  - [ ]* 7.9 Viết property test cho trừ kinh nghiệm không giảm cấp
    - **Property 35: Trừ kinh nghiệm khi chết với Karma đỏ không làm giảm cấp**
    - **Validates: Requirements 5.5**
  - [ ]* 7.10 Viết property test cho giết người có Karma
    - **Property 36: Giết người đang có Karma dương không cộng thêm Karma cho kẻ giết**
    - **Validates: Requirements 5.6**
  - [ ]* 7.11 Viết property test cho PK song phương
    - **Property 37: PK song phương chủ động loại trừ điều kiện Innocent_Player**
    - **Validates: Requirements 5.7**
  - [ ]* 7.12 Viết property test cho chặn vào vùng an toàn
    - **Property 38: Karma đỏ bị chặn vào vùng an toàn**
    - **Validates: Requirements 5.8**
    - File `tests/karmaWorld.test.ts`
  - [ ]* 7.13 Viết property test cho lưu/nạp Karma
    - **Property 39: Karma được khôi phục đúng giá trị đã lưu**
    - **Validates: Requirements 5.9**
    - File `tests/karmaWorld.test.ts`
  - [ ]* 7.14 Viết property test cho chống lặp 10 phút
    - **Property 40: Không lặp cộng Karma cho cùng một cặp trong 10 phút**
    - **Validates: Requirements 5.11**
  - [ ]* 7.15 Viết unit test cho log Karma và rơi đồ PK
    - Mock `server/logger.ts`, kiểm tra lời gọi có id kẻ giết và nạn nhân
    - _Requirements: 5.10_

- [x] 8. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Cơ chế riêng của môn phái (Sect_Resource, Deployable)
  - [x] 9.1 Khai báo dữ liệu tài nguyên phái và hiệu ứng mới
    - `shared/data/sects.ts`: `SectResourceDef` (name, max, perGenerate, decayPerSecOutOfCombat, maxDeployables) cho 6 phái
    - `shared/combat.ts`: thêm `EffectDef` `resource_gen`, `resource_cost` (kèm `thenBonus`), `deploy`, `summon`
    - Tạo `shared/sectResource.ts` thuần: `clampResource`, `applyOfflineDecay(saved, rate, sec)`
    - _Requirements: 2.1, 2.5, 2.13_
  - [x] 9.2 Viết `server/sectResource.ts` và nối vào `useSkill`
    - `SectResourceSystem.add`, `trySpend`, `update` (giảm khi ngoài giao tranh)
    - `server/combat.ts` `useSkill`: xử lý `resource_gen`; với `resource_cost` gọi `trySpend` trước, thiếu thì trả `"Không đủ {tên tài nguyên}."`, đủ thì áp `thenBonus`; mọi tính toán ở server
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.10_
  - [x] 9.3 Viết `server/deployables.ts` (`DeployableManager`)
    - Dải id `DEPLOYABLE_ID_BASE`; `place` trong tầm kỹ năng, xoá cái cũ nhất khi đạt `maxDeployables`; `update` áp hiệu ứng lên đơn vị trong bán kính theo nhịp, xoá khi hết hạn; `removeAllOf(ownerId, filter?)`
    - _Requirements: 2.6, 2.7, 2.8, 2.9_
  - [x] 9.4 Cập nhật kỹ năng phái và mô tả kỹ năng
    - `shared/data/skills.ts`: gắn `resource_gen`/`resource_cost`/`deploy` cho kỹ năng từng phái theo `docs/design/01-mon-phai.md`
    - Tạo `shared/skillText.ts`: sinh mô tả kỹ năng từ `effects` để con số trong mô tả luôn khớp giá trị dùng trong tính toán
    - _Requirements: 2.2, 2.3, 2.12_
  - [x] 9.5 Nối Sect_Resource và Deployable vào `World`
    - `server/world.ts`, `server/player.ts`: gọi `update` mỗi tick; xử lý hiệu ứng `deploy`; xoá Deployable khi chết/thoát; gửi `dp` trong `snap` với đúng bán kính tác dụng và `resource` trong `SelfCombat`
    - Lưu `sectRes`; khi nạp áp `applyOfflineDecay` theo thời gian ngoại tuyến
    - _Requirements: 2.6, 2.9, 2.11, 2.13_
  - [x] 9.6 Hiển thị Sect_Resource và Deployable ở client
    - `client/src/ui/hud.ts` thêm thanh tài nguyên; tạo `client/src/fx/deployableView.ts` vẽ vòng hiệu ứng đúng bán kính; `client/src/game.ts` đọc `dp`
    - _Requirements: 2.11_
  - [x]* 9.7 Viết property test cho giới hạn Sect_Resource
    - **Property 3: Sect_Resource luôn trong [0, max]**
    - **Validates: Requirements 2.1, 2.2, 2.5**
    - File `tests/sectResource.test.ts`
  - [x]* 9.8 Viết property test cho tiêu hao tài nguyên
    - **Property 4: Kỹ năng tiêu hao tài nguyên trừ đúng lượng hoặc bị từ chối**
    - **Validates: Requirements 2.3, 2.4**
  - [x]* 9.9 Viết property test cho giới hạn Deployable
    - **Property 5: Số Deployable của một người chơi không vượt giới hạn phái**
    - **Validates: Requirements 2.7, 2.8**
    - File `tests/deployables.test.ts`
  - [x]* 9.10 Viết property test cho hiệu ứng trong bán kính
    - **Property 6: Deployable áp hiệu ứng đúng cho mọi đơn vị trong bán kính mỗi nhịp**
    - **Validates: Requirements 2.6**
  - [x]* 9.11 Viết property test cho xoá Deployable khi thoát/chết
    - **Property 7: Thoát game hoặc chết xoá sạch Deployable của người chơi**
    - **Validates: Requirements 2.9**
  - [x]* 9.12 Viết property test cho bán kính hiển thị
    - **Property 8: Bán kính hiển thị Deployable khớp bán kính tác dụng**
    - **Validates: Requirements 2.11**
  - [x]* 9.13 Viết property test cho mô tả kỹ năng
    - **Property 9: Mô tả kỹ năng khớp giá trị tính toán thực tế**
    - **Validates: Requirements 2.12**
    - File `tests/skillText.test.ts`
  - [x]* 9.14 Viết property test cho suy giảm ngoại tuyến
    - **Property 10: Sect_Resource được khôi phục đúng sau khi trừ hao ngoại tuyến**
    - **Validates: Requirements 2.13**
    - File `tests/sectResource.test.ts`

- [x] 10. Triệu hồi thật (Summon)
  - [x] 10.1 Khai báo Summon và thay kỹ năng tạm
    - Tạo `shared/data/summons.ts` (`hon_ma`, `phan_than`) với `statMul`, `attackRange`, `moveSpeed`, `followDistance = 30`
    - `shared/data/skills.ts`: thay `um_u_minh_hoa` bằng Chiêu Hồn và `ha_doan_hau` bằng Phân Thân dùng hiệu ứng `summon` (`durationSec`, `maxAlive`)
    - _Requirements: 3.1, 3.2, 3.3_
  - [x] 10.2 Hợp nhất luật thù địch cho Summon
    - `server/units.ts`: thêm `ownerId?` vào `Unit`, `effectiveSide`, sửa `isHostile` theo thiết kế; không sửa `playersHostile` trong `shared/combat.ts`
    - _Requirements: 3.9, 3.10_
  - [x] 10.3 Viết `server/summons.ts`
    - `Summon implements Unit`, chỉ số = chỉ số chủ × `statMul`; dải id `SUMMON_ID_BASE`
    - `SummonManager.spawn` (giới hạn `maxAlive`), `update` (theo chủ, đánh mục tiêu của chủ hoặc kẻ đang đánh chủ, quay về khi xa quá 30 m), hết giờ thì xoá kèm sự kiện biến mất, `removeAllOf(ownerId, filter?)`
    - _Requirements: 3.3, 3.4, 3.5, 3.6_
  - [x] 10.4 Nối Summon vào combat và World
    - `server/combat.ts`: xử lý hiệu ứng `summon`; Summon chết gửi sự kiện chết, không phát exp/đồ rơi
    - `server/world.ts`: `onKill` quy người hạ là Summon về `ownerId` (exp, tiến độ nhiệm vụ, đồ rơi); xoá Summon khi chủ chết/thoát/về chọn nhân vật; đưa Summon vào snapshot theo AOI 200 m kèm tên "X của Y"
    - _Requirements: 3.5, 3.6, 3.7, 3.8, 3.11, 3.12_
  - [x] 10.5 Hiển thị Summon ở client
    - Tạo `client/src/entities/summonView.ts` dùng lại `MonsterModel` (đổi màu/hào quang) với thanh máu và tên có tên chủ; `client/src/game.ts` cho chọn Summon làm mục tiêu
    - _Requirements: 3.11_
  - [x]* 10.6 Viết property test cho chỉ số Summon
    - **Property 11: Summon được tạo với chỉ số suy đúng công thức từ chủ**
    - **Validates: Requirements 3.1, 3.2**
    - File `tests/summonManager.test.ts`
  - [x]* 10.7 Viết property test cho giới hạn Summon
    - **Property 12: Số Summon đồng thời của một người chơi không vượt giới hạn kỹ năng**
    - **Validates: Requirements 3.3**
  - [x]* 10.8 Viết property test cho hành vi đi theo và chọn mục tiêu
    - **Property 13: Summon luôn ở trong tầm theo chủ và chỉ đánh mục tiêu hợp lệ**
    - **Validates: Requirements 3.4**
  - [x]* 10.9 Viết property test cho hết thời gian tồn tại
    - **Property 14: Summon biến mất đúng khi hết thời gian tồn tại**
    - **Validates: Requirements 3.5**
  - [x]* 10.10 Viết property test cho xoá Summon khi chủ rời
    - **Property 15: Chủ chết, thoát game hoặc về chọn nhân vật xoá sạch Summon của chủ**
    - **Validates: Requirements 3.6**
    - File `tests/summonWorld.test.ts`
  - [x]* 10.11 Viết property test cho Summon chết không thưởng
    - **Property 16: Summon bị diệt không tạo kinh nghiệm hay đồ rơi**
    - **Validates: Requirements 3.7**
  - [x]* 10.12 Viết property test cho Summon hạ quái
    - **Property 17: Summon hạ quái tính kinh nghiệm và đồ rơi giống hệt chủ tự hạ**
    - **Validates: Requirements 3.8**
  - [x]* 10.13 Viết property test cho luật thù địch của Summon
    - **Property 18: Luật thù địch và vùng an toàn của Summon trùng khớp với chủ**
    - **Validates: Requirements 3.9, 3.10**
    - File `tests/hostility.test.ts`
  - [x]* 10.14 Viết property test cho AOI của Summon
    - **Property 19: Summon tuân theo cùng bán kính hiển thị (AOI) như đơn vị khác**
    - **Validates: Requirements 3.12**
  - [x]* 10.15 Viết property test cho tên hiển thị Summon
    - **Property 20: Tên hiển thị của Summon chứa tên Summon và tên chủ**
    - **Validates: Requirements 3.11**

- [ ] 11. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 12. Nội dung cấp 13–60
  - [ ] 12.1 Thêm quái, vùng sinh quái và bảng rơi
    - `shared/data/monsters.ts`: ≥14 `MonsterDef` mới (biến thể màu hoặc `shape` mới), vùng sinh quái để tổng ≥8 Zone với ≥2 Zone mỗi cảnh giới, ≥1 thủ lĩnh Zone cho Trúc Cơ, Kim Đan, Nguyên Anh; đặt tâm vùng trên cạn và ngoài Collider
    - `shared/data/loot.ts`: bảng rơi cho từng quái mới, giữ tỉ lệ gốc (hệ số đi qua `dropChance`/`goldRange`)
    - _Requirements: 1.1, 1.2, 1.3, 1.10_
  - [ ] 12.2 Thêm trang bị bậc 4–6, nguyên liệu, đan dược và công thức
    - `shared/data/items.ts`: trang bị bậc 4–6 cho mỗi ô và mỗi phái kèm điều kiện cấp; nguyên liệu, đan dược mới; vật phẩm Tẩy Tủy Đan
    - `shared/data/recipes.ts`: công thức cho trang bị bậc mới, đan dược mới và Tẩy Tủy Đan
    - _Requirements: 1.7, 1.8, 12.15_
  - [ ] 12.3 Thêm ≥31 nhiệm vụ cấp 13–60
    - `shared/data/quests.ts`: tổng ≥40 nhiệm vụ, mỗi nhiệm vụ có cấp, tiên quyết, mục tiêu, phần thưởng; `requires` của nhiệm vụ đầu Zone N+1 trỏ nhiệm vụ cuối Zone N
    - _Requirements: 1.4, 1.5_
  - [ ] 12.4 Hiển thị Zone và quái mới ở client, trạng thái cấp tối đa
    - `client/src/entities/monsterModel.ts`: biến thể màu/hình cho quái mới; `client/src/world/architecture.ts` dựng vật thể cho Zone mới (dùng LOD/instancing để giữ ≥30 FPS ở chất lượng Thấp)
    - `client/src/ui/hud.ts`: hiển thị "Đạt cấp tối đa" khi `level >= MAX_LEVEL`
    - _Requirements: 1.2, 1.6, 1.11_
  - [ ]* 12.5 Viết property test cho cấp tối đa
    - **Property 1: Hết cấp thì kinh nghiệm không tăng thêm**
    - **Validates: Requirements 1.6**
    - File `tests/content.test.ts`
  - [ ]* 12.6 Viết property test cho vùng sinh quái
    - **Property 2: Vùng sinh quái luôn trên cạn và ngoài Collider**
    - **Validates: Requirements 1.10**
    - File `tests/spawnZones.test.ts`
  - [ ]* 12.7 Viết unit test cho số lượng nội dung
    - File `tests/contentData.test.ts`: ≥8 Zone (≥2 mỗi cảnh giới), ≥14 quái mới, thủ lĩnh mỗi cảnh giới từ Trúc Cơ, ≥40 nhiệm vụ, chuỗi `requires` nối các Zone kế tiếp, trang bị bậc 4–6 đủ ô/phái, công thức mới tồn tại
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7, 1.8_

- [ ] 13. Nhánh Đạo và nâng cấp kỹ năng
  - [ ] 13.1 Viết `shared/skillScaling.ts`
    - `maxSkillLevel`, `skillCoefMul`, `skillCooldownMul`, `skillUpgradeCost`, `skillResetCost`, `scaleEffect(effect, level)` chỉ nhân `damage/heal/shield/dot/hot`
    - _Requirements: 12.8, 12.9, 12.10, 12.11, 12.12, 12.16_
  - [ ] 13.2 Khai báo 3 Dao_Path mỗi phái và kỹ năng Đạo
    - `shared/data/sects.ts`: `daoPaths` cho 6 phái theo tên trong `docs/design/01-mon-phai.md`
    - `shared/data/skills.ts`: 54 kỹ năng Đạo ở ô 6, 7, 8 với `daoId`, `unlockLevel` 31/38/46 (ô 8 là tuyệt kỹ); kỹ năng dùng Sect_Resource khai báo theo cùng hiệu ứng ở mục 9
    - _Requirements: 1.9, 12.1, 12.2, 12.13_
  - [ ] 13.3 Viết `server/skillSystem.ts`
    - `chooseDao`, `upgrade`, `switchDao` (tiêu 1 Tẩy Tủy Đan), `resetPoints`, `effective`, `grantPointOnLevel`, `onSkillUnlocked` (đặt cấp 1 không tiêu điểm)
    - Từ chối kèm lý do theo 12.4, 12.9, 12.17; kiểm tra bất biến 12.19 sau mỗi thao tác
    - _Requirements: 12.3, 12.4, 12.6, 12.7, 12.8, 12.9, 12.15, 12.16, 12.17, 12.19_
  - [ ] 13.4 Áp Skill_Level vào `useSkill` và mô tả kỹ năng
    - `server/combat.ts`: từ chối kỹ năng Đạo không thuộc Đạo đã chọn hoặc chưa đủ cấp; nhân hệ số bằng `scaleEffect`, hồi chiêu bằng `skillCooldownMul`; giữ nguyên khống chế, linh lực, Sect_Resource, giới hạn Deployable/Summon
    - `shared/skillText.ts`: mô tả nhận `skillLevel` và trả số liệu thực tế theo cấp
    - _Requirements: 12.5, 12.10, 12.11, 12.12, 12.13, 12.14_
  - [ ] 13.5 Nối Skill_System vào `World`
    - `server/world.ts`, `server/player.ts`: xử lý `dao`, `skillup`, `daoswitch`, `skillreset` (kiểm tra id, giới hạn tần suất input); `grantExp` gọi `grantPointOnLevel`; đổi Đạo/đặt lại xoá Deployable và Summon do kỹ năng Đạo cũ tạo, giữ hồi chiêu kỹ năng còn dùng; gửi `skillPoints`, `dao`, `skillLevels` trong `SelfCombat`
    - _Requirements: 12.6, 12.14, 12.18, 13.8_
  - [ ] 13.6 Cửa sổ kỹ năng và thanh phím tắt 8 ô ở client
    - Tạo `client/src/ui/skillUi.ts`: 3 Dao_Path, kỹ năng đã mở/chưa mở kèm cấp mở, Skill_Level, điểm còn lại, chi phí nâng; nút chọn/đổi Đạo, nâng, đặt lại
    - `client/src/ui/hud.ts` mở rộng thanh phím tắt lên 8 ô kỹ năng; `client/src/input.ts` thêm phím cho ô 6–8
    - _Requirements: 12.20_
  - [ ]* 13.7 Viết property test cho chọn Đạo
    - **Property 90: Chọn Dao_Path thành công khi và chỉ khi đủ điều kiện**
    - **Validates: Requirements 12.3, 12.4**
    - File `tests/skillSystem.test.ts`
  - [ ]* 13.8 Viết property test cho tổng Skill_Point theo cấp
    - **Property 91: Tổng Skill_Point nhận bằng số cấp đã lên**
    - **Validates: Requirements 12.6**
  - [ ]* 13.9 Viết property test cho nâng Skill_Level
    - **Property 92: Nâng Skill_Level trừ đúng chi phí và tôn trọng trần cấp**
    - **Validates: Requirements 12.8, 12.9**
  - [ ]* 13.10 Viết property test cho hệ số theo Skill_Level
    - **Property 93: Hệ số hiệu ứng tỉ lệ đúng theo Skill_Level**
    - **Validates: Requirements 12.10**
    - File `tests/skillScaling.test.ts`
  - [ ]* 13.11 Viết property test cho hồi chiêu theo mốc
    - **Property 94: Hồi chiêu giảm theo mốc Skill_Level 4/7/10**
    - **Validates: Requirements 12.11**
    - File `tests/skillScaling.test.ts`
  - [ ]* 13.12 Viết property test cho giá trị không đổi theo cấp
    - **Property 95: Các giá trị không theo Skill_Level giữ nguyên**
    - **Validates: Requirements 12.12**
    - File `tests/skillScaling.test.ts`
  - [ ]* 13.13 Viết property test cho đổi Đạo
    - **Property 96: Đổi Đạo hoàn đúng điểm Đạo cũ và đặt kỹ năng Đạo mới về cấp 1**
    - **Validates: Requirements 12.15**
  - [ ]* 13.14 Viết property test cho đặt lại Skill_Point
    - **Property 97: Đặt lại Skill_Point đưa mọi kỹ năng về cấp 1 với chi phí đúng**
    - **Validates: Requirements 12.16**
  - [ ]* 13.15 Viết property test cho bất biến Skill_Point
    - **Property 98: Bất biến Skill_Point đúng sau mọi thao tác**
    - **Validates: Requirements 12.19**
    - File `tests/skillInvariant.test.ts`
  - [ ]* 13.16 Viết property test cho chặn kỹ năng Đạo và dọn dẹp
    - **Property 99: Kỹ năng Đạo bị chặn đúng và đổi/đặt lại tuân điều kiện kèm dọn dẹp**
    - **Validates: Requirements 12.5, 12.17, 12.18**
  - [ ]* 13.17 Viết unit test cho dữ liệu Đạo và mô tả kỹ năng
    - File `tests/daoData.test.ts`: mỗi phái 3 Đạo × 3 kỹ năng, ô 6/7/8 mở ở 31/38/46, ô 8 là tuyệt kỹ, tên khớp tài liệu thiết kế; mô tả khớp hệ số theo Skill_Level
    - _Requirements: 12.1, 12.2, 12.14_

- [ ] 14. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 15. Boss thế giới theo giờ
  - [ ] 15.1 Viết `shared/serverTime.ts`
    - `DEFAULT_TZ = 'Asia/Ho_Chi_Minh'`, `nextBossSpawns`, `lastDailyReset`, `activeBossWindow`, `bossCuesBetween(prevMs, nowMs, times, tz)` dùng `Intl.DateTimeFormat`, không phụ thuộc múi giờ hệ điều hành
    - _Requirements: 9.3, 13.10_
  - [ ] 15.2 Khai báo Boss_Schedule
    - Tạo `shared/data/worldBosses.ts`: 4 boss (cấp 15/30/45/60) với Zone, vị trí, mốc giờ theo bảng đề xuất, 3 bậc thưởng, các hằng số boss
    - `shared/data/monsters.ts` thêm 4 `MonsterDef` boss thế giới; `shared/data/loot.ts` thêm bảng đồ hiếm theo bậc
    - _Requirements: 9.1, 9.2_
  - [ ] 15.3 Viết `server/serverClock.ts`
    - Đọc múi giờ từ cấu hình (mặc định `Asia/Ho_Chi_Minh`); `tick(nowMs)` phát `onBossCue`, `onBossSpawn`, `onDailyReset` dựa trên các hàm ở `shared/serverTime.ts`
    - _Requirements: 9.3, 9.4, 10.2, 13.10_
  - [ ] 15.4 Viết `server/boss.ts` (`BossSystem`)
    - Thông báo 10/5/1 phút và lúc xuất hiện; tạo boss qua `MonsterManager`; bỏ qua lần tạo nếu boss cùng mục còn sống; rời đi sau 30 phút không thưởng
    - Contribution có trọng số (hồi máu chỉ tính phần hữu hiệu), xoá khi 60 giây không đóng góp hoặc xa quá 100 m; kéo về khi xa điểm xuất hiện quá 40 m, giữ HP và Contribution
    - `onBossKilled`: xếp hạng, lọc 0,5% HP, lọc cấp, quá 10 cấp chỉ nhận vàng, giới hạn 2 lần/ngày; thưởng vật phẩm thành Ground_Drop riêng qua `LootSystem`; `restoreAfterRestart` đọc `ServerStateStore`; ghi log xuất hiện/bị hạ/rời đi/phát thưởng
    - _Requirements: 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10, 9.11, 9.12, 9.13, 9.14, 9.15, 9.16, 9.17, 9.18, 9.19, 9.22_
  - [ ] 15.5 Nối BossSystem vào combat và World
    - `server/combat.ts`: gọi `addContribution` khi gây sát thương lên boss, hồi máu hữu hiệu, boss gây sát thương lên Player; sát thương của Summon quy về chủ
    - `server/world.ts`: tạo `ServerClock` + `BossSystem`, gọi `restoreAfterRestart` khi khởi động, lưu trạng thái mốc vào `server_state`; gửi `boss` cho Player trong 200 m và `bossSchedule`; tăng `bossRewards` trong Save_Data
    - _Requirements: 9.7, 9.8, 9.9, 9.15, 9.20, 9.21_
  - [ ] 15.6 Giao diện boss ở client
    - Tạo `client/src/ui/bossUi.ts`: thanh máu lớn, bảng 10 hạng và hạng của mình, cửa sổ lịch boss với đếm ngược; `client/src/game.ts` đọc `boss`/`bossSchedule`
    - _Requirements: 9.20, 9.21_
  - [ ]* 15.7 Viết property test cho thông báo boss
    - **Property 62: Thông báo boss phát đúng mốc 10/5/1 phút**
    - **Validates: Requirements 9.3**
    - File `tests/serverTime.test.ts`
  - [ ]* 15.8 Viết property test cho một boss sống mỗi mục lịch
    - **Property 63: Mỗi mục lịch chỉ có tối đa một World_Boss sống**
    - **Validates: Requirements 9.5**
    - File `tests/bossLifecycle.test.ts`
  - [ ]* 15.9 Viết property test cho boss rời đi sau 30 phút
    - **Property 64: World_Boss hết 30 phút chưa bị hạ thì biến mất, không thưởng**
    - **Validates: Requirements 9.6**
  - [ ]* 15.10 Viết property test cho dựng lại sau khởi động
    - **Property 65: Dựng lại sau khởi động chỉ trong cửa sổ còn hiệu lực**
    - **Validates: Requirements 9.7**
  - [ ]* 15.11 Viết property test cho tính Contribution
    - **Property 66: Contribution bằng tổng có trọng số, hồi máu chỉ tính phần hữu hiệu**
    - **Validates: Requirements 9.8**
    - File `tests/bossContribution.test.ts`
  - [ ]* 15.12 Viết property test cho Contribution của Summon
    - **Property 67: Sát thương của Summon cộng vào Contribution của chủ**
    - **Validates: Requirements 9.9**
  - [ ]* 15.13 Viết property test cho chia thưởng boss
    - **Property 68: Chia thưởng boss theo thứ hạng và chênh cấp, độc lập người kết liễu và tổ đội**
    - **Validates: Requirements 9.11, 9.12, 9.13, 9.16, 9.17**
    - File `tests/bossReward.test.ts`
  - [ ]* 15.14 Viết property test cho Ground_Drop thưởng boss
    - **Property 69: Thưởng vật phẩm boss là Ground_Drop riêng từng người và đi qua hàm tỉ lệ chung**
    - **Validates: Requirements 9.14**
  - [ ]* 15.15 Viết property test cho giới hạn thưởng mỗi ngày
    - **Property 70: Giới hạn 2 lần nhận thưởng boss mỗi ngày**
    - **Validates: Requirements 9.15**
  - [ ]* 15.16 Viết property test cho xoá Contribution
    - **Property 71: Contribution bị xoá khi rời trận quá 60 giây hoặc xa quá 100 m**
    - **Validates: Requirements 9.18**
  - [ ]* 15.17 Viết property test cho kéo boss về chỗ
    - **Property 72: Kéo boss quá 40 m thì về chỗ, giữ nguyên HP và Contribution**
    - **Validates: Requirements 9.19**
  - [ ]* 15.18 Viết property test cho mốc lịch theo múi giờ
    - **Property 105: Mốc lịch tính đúng theo múi giờ cấu hình**
    - **Validates: Requirements 13.10**
    - File `tests/serverTime.test.ts`
  - [ ]* 15.19 Viết unit test cho cấu trúc Boss_Schedule
    - File `tests/bossData.test.ts`: đúng 4 boss cấp 15/30/45/60, mỗi boss 2 mốc giờ theo bảng, monsterId và zoneId tồn tại
    - _Requirements: 9.1, 9.2_

- [ ] 16. Nhiệm vụ hằng ngày, thành tựu và danh hiệu
  - [ ] 16.1 Khai báo Daily_Quest, Achievement và rương ngày
    - Tạo `shared/data/dailyQuests.ts` (bộ nhiệm vụ theo cảnh giới, 4 loại mục tiêu, `DAILY_RESET`, `DAILY_COUNT`, `DAILY_MIN_LEVEL`) và `shared/data/achievements.ts` (≥30 thành tựu thuộc 7 nhóm, Title kèm theo)
    - `shared/data/items.ts`: 4 rương ngày theo cảnh giới
    - _Requirements: 10.1, 10.5, 10.9, 10.11_
  - [ ] 16.2 Viết `server/daily.ts` (`DailySystem`)
    - `onServerReset`, `ensureForPlayer` (chọn 5 nhiệm vụ xác định theo ngày + id nhân vật), `onKill`, `onCollect`, `onBossReward`, `onPvpWin` (dùng cửa sổ 10 phút của `KarmaSystem`, bỏ Innocent_Player, tính đối thủ chiến bang)
    - `complete`: thưởng 8% `expToNext` và 50 × cấp vàng, đủ 5 thì phát rương; túi đầy tạo Ground_Drop riêng kèm "Túi đầy"
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10_
  - [ ] 16.3 Viết `server/achievement.ts` (`AchievementSystem`)
    - `check` cấp một lần, phát thưởng (túi đầy thành Ground_Drop riêng), mở Title, gửi thông báo; `reconcileOnLoad` theo cấp, mốc cường hóa đang mặc, bang hội; `setTitle` bật/tắt, từ chối Title chưa mở; Title không cộng chỉ số
    - _Requirements: 10.10, 10.12, 10.13, 10.14, 10.15, 10.16, 10.17_
  - [ ] 16.4 Nối Daily và Achievement vào World
    - `server/world.ts`: `onDailyReset` từ `ServerClock`; phát sự kiện kill/collect/boss/pvp/lên cấp/cường hóa/bang/nhiệm vụ cho hai hệ thống; `ensureForPlayer` và `reconcileOnLoad` khi nạp; xử lý `title`; gửi Title trong 200 m và `daily`/`achievements` trong `SelfCombat`
    - `server/karma.ts`: mở hàm tra cửa sổ 10 phút cho `DailySystem`
    - _Requirements: 10.3, 10.6, 10.13, 10.14, 10.20, 13.8_
  - [ ] 16.5 Giao diện nhiệm vụ ngày, thành tựu, danh hiệu ở client
    - `client/src/entities/nameTag.ts` vẽ Title phía trên tên; tạo `client/src/ui/dailyUi.ts` (tiến độ, thưởng, đếm ngược tới Daily_Reset) và `client/src/ui/achievementUi.ts` (đã đạt, tiến độ, Title đã mở, bật/tắt)
    - _Requirements: 10.18, 10.19_
  - [ ]* 16.6 Viết property test cho cấp nhiệm vụ ngày
    - **Property 73: Daily_Reset cấp đúng 5 nhiệm vụ theo cảnh giới cho Player đủ cấp**
    - **Validates: Requirements 10.2**
    - File `tests/dailyRules.test.ts`
  - [ ]* 16.7 Viết property test cho danh sách ổn định theo ngày
    - **Property 74: Danh sách Daily_Quest ổn định theo ngày khi nạp nhân vật**
    - **Validates: Requirements 10.3**
    - File `tests/daily.test.ts`
  - [ ]* 16.8 Viết property test cho hoàn thành một lần
    - **Property 75: Mỗi Daily_Quest hoàn thành tối đa một lần mỗi ngày**
    - **Validates: Requirements 10.4**
    - File `tests/dailyRules.test.ts`
  - [ ]* 16.9 Viết property test cho đếm thắng PvP
    - **Property 76: Thắng PvP tính một lần mỗi nạn nhân trong 10 phút, loại trừ Innocent_Player**
    - **Validates: Requirements 10.6, 10.7**
    - File `tests/daily.test.ts`
  - [ ]* 16.10 Viết property test cho công thức thưởng
    - **Property 77: Thưởng Daily_Quest đúng công thức kinh nghiệm và vàng**
    - **Validates: Requirements 10.8**
    - File `tests/dailyRules.test.ts`
  - [ ]* 16.11 Viết property test cho thưởng khi túi đầy
    - **Property 78: Thưởng khi túi đầy trở thành Ground_Drop riêng, không mất vật phẩm**
    - **Validates: Requirements 10.10**
    - File `tests/daily.test.ts`
  - [ ]* 16.12 Viết property test cho cấp Achievement một lần
    - **Property 79: Achievement cấp đúng một lần và mở Title kèm theo**
    - **Validates: Requirements 10.12**
    - File `tests/achievement.test.ts`
  - [ ]* 16.13 Viết property test cho cấp bù khi nạp
    - **Property 80: Cấp bù Achievement khi nạp theo trạng thái hiện có, không trùng**
    - **Validates: Requirements 10.13**
  - [ ]* 16.14 Viết property test cho trạng thái Title
    - **Property 81: Title đang bật luôn hợp lệ và tối đa một**
    - **Validates: Requirements 10.14, 10.15, 10.16**
  - [ ]* 16.15 Viết property test cho Title không cộng chỉ số
    - **Property 82: Title không ảnh hưởng chỉ số chiến đấu**
    - **Validates: Requirements 10.17**
  - [ ]* 16.16 Viết unit test cho dữ liệu thành tựu
    - File `tests/achievementData.test.ts`: ≥30 Achievement, đủ 7 nhóm, Title tham chiếu hợp lệ
    - _Requirements: 10.11_

- [ ] 17. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 18. Thú cưỡi và linh thú
  - [ ] 18.1 Khai báo Mount, Spirit_Pet và nguồn nhận
    - Tạo `shared/data/mounts.ts` và `shared/data/spiritPets.ts` (hằng số, `petExpToNext`)
    - Thêm vật phẩm Mount/Spirit_Pet vào `shared/data/items.ts`; mỗi nguồn ít nhất 1 Mount và 1 Spirit_Pet: thưởng nhiệm vụ (`shared/data/quests.ts`), đồ rơi boss (`shared/data/worldBosses.ts`), công thức (`shared/data/recipes.ts`)
    - _Requirements: 11.1, 11.2_
  - [ ] 18.2 Thêm hệ số tốc chạy và nguồn chỉ số linh thú vào `shared/`
    - `shared/movement.ts`: nhận hệ số tốc chạy khi cưỡi (chỉ áp trên mặt đất, không áp khi ngự kiếm) để client dự đoán trùng server
    - `shared/progression.ts`: `computeStats` nhận bonus phụ `statPerLevel × petLevel`
    - _Requirements: 11.5, 11.9, 11.14_
  - [ ] 18.3 Viết `server/mount.ts` (`MountSystem`)
    - `requestMount` kiểm tra cấp 10, ngoài giao tranh 6 giây, không ngự kiếm, không dưới nước, không chết/khống chế, không trong 3 giây chờ; vận công 1,5 giây; `dismount`; `forceDismount(reason)` đặt chờ 3 giây khi do sát thương/khống chế
    - _Requirements: 11.3, 11.4, 11.6, 11.7, 11.8_
  - [ ] 18.4 Viết `server/spiritPet.ts` (`SpiritPetSystem`)
    - Chọn/cất linh thú (1 đi theo, ≤10 trong kho, kho đầy giữ dạng vật phẩm và báo); kỹ năng hỗ trợ theo điều kiện, hồi chiêu ≥30 giây; nhận 20% exp chủ, lên cấp theo `petExpToNext`, trần `min(cấp chủ, 60)`; cất khi chủ chết, theo lại khi hồi sinh; không vào bảng thù hận, không nhận/gây sát thương
    - _Requirements: 11.11, 11.12, 11.13, 11.15, 11.16, 11.17, 11.18, 11.19, 11.20_
  - [ ] 18.5 Nối Mount và Spirit_Pet vào combat và World
    - `server/combat.ts`: nhận sát thương, dùng kỹ năng, đánh thường, bị khống chế gọi `forceDismount`
    - `server/world.ts`: xử lý `mount`, `dismount`, `pet` (kiểm tra sở hữu, giới hạn tần suất); buộc xuống khi ngự kiếm/xuống nước; truyền hệ số tốc chạy vào mô phỏng; chia exp cho linh thú trong `grantExp`; gửi `mount`/`pet` trong snapshot 200 m
    - _Requirements: 11.5, 11.6, 11.10, 11.14, 11.17, 13.8_
  - [ ] 18.6 Hiển thị Mount và Spirit_Pet ở client
    - `client/src/entities/avatar.ts`: model Mount và tư thế ngồi; tạo `client/src/entities/petView.ts` (model, tên có tên chủ, khác Summon); tạo `client/src/ui/mountPetUi.ts`; `client/src/game.ts` dự đoán di chuyển với hệ số tốc chạy khi cưỡi
    - _Requirements: 11.5, 11.10, 11.21, 11.22_
  - [ ]* 18.7 Viết property test cho điều kiện lên Mount
    - **Property 83: Lên Mount thành công khi và chỉ khi thỏa toàn bộ điều kiện**
    - **Validates: Requirements 11.3, 11.4**
    - File `tests/mount.test.ts`
  - [ ]* 18.8 Viết property test cho tốc chạy khi cưỡi
    - **Property 84: Tốc chạy khi cưỡi theo độ hiếm, ngự kiếm không cộng tốc Mount**
    - **Validates: Requirements 11.5, 11.9**
  - [ ]* 18.9 Viết property test cho buộc xuống Mount
    - **Property 85: Buộc xuống Mount tức thì và chặn lên lại 3 giây khi bị ép xuống**
    - **Validates: Requirements 11.6, 11.7**
  - [ ]* 18.10 Viết property test cho giới hạn linh thú
    - **Property 86: Giới hạn linh thú đi theo và trong kho**
    - **Validates: Requirements 11.12, 11.13**
    - File `tests/pet.test.ts`
  - [ ]* 18.11 Viết property test cho chỉ số linh thú
    - **Property 87: Linh thú cộng chỉ số theo cấp của nó**
    - **Validates: Requirements 11.14**
  - [ ]* 18.12 Viết property test cho kinh nghiệm linh thú
    - **Property 88: Kinh nghiệm linh thú bằng 20% của chủ, trần theo cấp chủ và 60**
    - **Validates: Requirements 11.17, 11.18, 11.19**
  - [ ]* 18.13 Viết property test cho linh thú ngoài chiến đấu
    - **Property 89: Linh thú luôn đứng ngoài chiến đấu**
    - **Validates: Requirements 11.16**

- [ ] 19. Hoàn thiện lưu trữ và kiểm tra dữ liệu
  - [ ] 19.1 Làm sạch Save_Data khi nạp
    - `server/characterStore.ts` `migrateRecord`: loại id Daily_Quest/Achievement/Title/Mount/Spirit_Pet/Dao_Path/kỹ năng không còn trong `shared/data/`, hoàn Skill_Point cho kỹ năng bị loại; Skill_Level ngoài [1, 10] hoặc sai bất biến thì đặt lại miễn phí; ghi log cảnh báo kèm id nhân vật
    - _Requirements: 13.5, 13.6_
  - [ ] 19.2 Viết `shared/dataValidation.ts`
    - `validateData(data?)` thuần: id duy nhất, tham chiếu tồn tại (kỹ năng của Dao_Path, vật phẩm thưởng, Monster/Zone của Boss_Schedule, Daily_Quest, Achievement), số hữu hạn không âm
    - _Requirements: 13.9_
  - [ ]* 19.3 Viết property test cho giá trị mặc định khi nạp
    - **Property 100: Nạp nhân vật thiếu trường mới sinh đúng giá trị mặc định**
    - **Validates: Requirements 13.4**
    - File `tests/storage.test.ts`
  - [ ]* 19.4 Viết property test cho loại id lạ
    - **Property 101: Nạp loại id không còn tồn tại và hoàn điểm giữ bất biến**
    - **Validates: Requirements 13.5**
  - [ ]* 19.5 Viết property test cho sửa Skill_Level sai
    - **Property 102: Nạp sửa Skill_Level/bất biến sai bằng đặt lại miễn phí**
    - **Validates: Requirements 13.6**
  - [ ]* 19.6 Viết property test khứ hồi lưu/nạp
    - **Property 103: Lưu rồi nạp lại cho trạng thái tương đương (khứ hồi)**
    - **Validates: Requirements 13.7**
  - [ ]* 19.7 Viết property test cho kiểm tra dữ liệu
    - **Property 104: Kiểm thử dữ liệu phát hiện mọi vi phạm trong dữ liệu mới**
    - **Validates: Requirements 13.9**
    - File `tests/dataValidation.test.ts`, kèm ví dụ `validateData()` trên dữ liệu thật trả danh sách rỗng

- [ ] 20. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 21. Cân bằng số liệu
  - [ ] 21.1 Hoàn thiện bảng cân bằng trong `shared/balance.ts`
    - `EXP_TIME_TARGETS` theo cảnh giới và tốc độ cày giả định; khoảng số đòn hạ quái/bị hạ cho mốc cấp 10–60; bảng cường hóa +1 đến +10 mọi bậc với kỳ vọng số lần thử và tổng chi phí (dùng công thức `shared/forge.ts`); hàm ước tính thời gian lên cấp
    - _Requirements: 6.1, 6.2, 6.5_
  - [ ] 21.2 Chỉnh số liệu nội dung theo bảng cân bằng
    - `shared/data/monsters.ts` (exp, chỉ số), `shared/data/quests.ts` (thưởng exp/vàng), `shared/data/items.ts` (giá bán ≤ giá mua), `shared/data/skills.ts` (hệ số để DPS các phái lệch ≤25%)
    - _Requirements: 6.3, 6.4, 6.6, 6.7_
  - [ ] 21.3 Viết công cụ dòng lệnh cân bằng
    - Tạo `server/balanceCli.ts` in bảng exp theo cấp, thời gian ước tính, chi phí cường hóa; thêm script `"balance": "tsx server/balanceCli.ts"` vào `package.json`
    - _Requirements: 6.8_
  - [ ]* 21.4 Viết property test cho thời gian lên cấp
    - **Property 41: Thời gian lên cấp ước tính nằm trong khoảng mục tiêu mỗi cảnh giới**
    - **Validates: Requirements 6.2**
    - File `tests/balance.test.ts`
  - [ ]* 21.5 Viết property test cho exp nhiệm vụ mỗi Zone
    - **Property 42: Kinh nghiệm nhiệm vụ một Zone đạt tối thiểu 60% yêu cầu qua Zone kế**
    - **Validates: Requirements 6.3**
  - [ ]* 21.6 Viết property test cho giá bán và giá mua
    - **Property 43: Giá bán không bao giờ vượt giá mua**
    - **Validates: Requirements 6.4**
  - [ ]* 21.7 Viết property test cho số đòn theo phái và cấp
    - **Property 44: Số đòn để hạ quái và bị quái hạ nằm trong khoảng khai báo mỗi phái, mỗi mốc cấp**
    - **Validates: Requirements 6.6**
    - File `tests/combatBalance.test.ts`
  - [ ]* 21.8 Viết property test cho DPS giữa các phái
    - **Property 45: DPS trung bình mỗi phái không lệch quá 25% so với trung bình 6 phái**
    - **Validates: Requirements 6.7**
    - File `tests/combatBalance.test.ts`
  - [ ]* 21.9 Viết property test cho dữ liệu nhân vật khi đổi số liệu
    - **Property 47: Thay đổi số liệu cân bằng không làm đổi dữ liệu nhân vật đã lưu**
    - **Validates: Requirements 6.10**
    - File `tests/storage.test.ts`
  - [ ]* 21.10 Viết unit test cho bảng cường hóa
    - Trong `tests/balance.test.ts`: đủ +1 đến +10 cho mọi bậc, kỳ vọng số lần thử và chi phí tăng dần
    - _Requirements: 6.5_
  - [ ]* 21.11 Viết smoke test cho công cụ cân bằng
    - File `tests/balanceCli.test.ts`: hàm in bảng chạy không lỗi và có đủ 60 dòng cấp
    - _Requirements: 6.8_

- [ ] 22. Final checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Mỗi task tham chiếu tiêu chí chấp nhận cụ thể để truy vết
- Property test kiểm tính chất đúng với mọi input (`fast-check`, 100 lần lặp); unit test kiểm mốc dữ liệu và điểm tích hợp cụ thể
- Auto_Approach tái dùng `shared/pathfinding.ts` (`findPath`, `lineWalkable`) mà `client/src/autoPilot.ts` đang dùng; `AutoPilot` Q/Z giữ nguyên và tự tắt khi người chơi click phải
- Mọi đường sinh đồ rơi mới đi qua `dropChance`/`goldRange` trong `shared/data/loot.ts`
- `PROTOCOL_VERSION` chỉ tăng một lần lên 6 ở task 1.2
- Các tiêu chí kiểm thủ công theo thiết kế (1.11 FPS, 2.10, 6.1, 8.5 benchmark, 7.11, 9.20, 9.21, 10.19, 11.10, 11.21, 11.22, 12.20 phần hiển thị) được hiện thực trong các task client/server tương ứng nhưng không có test tự động

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    { "id": 1, "tasks": ["1.6", "1.7"] },
    { "id": 2, "tasks": ["2"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["3.3", "3.7", "3.10"] },
    { "id": 6, "tasks": ["3.4", "3.8", "3.11"] },
    { "id": 7, "tasks": ["3.5", "3.9", "3.12"] },
    { "id": 8, "tasks": ["3.6", "3.13"] },
    { "id": 9, "tasks": ["4.1"] },
    { "id": 10, "tasks": ["4.2"] },
    { "id": 11, "tasks": ["4.3", "4.4"] },
    { "id": 12, "tasks": ["4.5", "4.10"] },
    { "id": 13, "tasks": ["4.6"] },
    { "id": 14, "tasks": ["4.7"] },
    { "id": 15, "tasks": ["4.8"] },
    { "id": 16, "tasks": ["4.9"] },
    { "id": 17, "tasks": ["5"] },
    { "id": 18, "tasks": ["6.1"] },
    { "id": 19, "tasks": ["6.2", "6.6"] },
    { "id": 20, "tasks": ["6.3", "6.10"] },
    { "id": 21, "tasks": ["6.4", "6.5", "6.11"] },
    { "id": 22, "tasks": ["6.7"] },
    { "id": 23, "tasks": ["6.8"] },
    { "id": 24, "tasks": ["6.9"] },
    { "id": 25, "tasks": ["6.12"] },
    { "id": 26, "tasks": ["6.13"] },
    { "id": 27, "tasks": ["6.14"] },
    { "id": 28, "tasks": ["7.1"] },
    { "id": 29, "tasks": ["7.2", "7.6"] },
    { "id": 30, "tasks": ["7.3", "7.5", "7.7"] },
    { "id": 31, "tasks": ["7.4", "7.8", "7.12"] },
    { "id": 32, "tasks": ["7.9", "7.13"] },
    { "id": 33, "tasks": ["7.10"] },
    { "id": 34, "tasks": ["7.11"] },
    { "id": 35, "tasks": ["7.14"] },
    { "id": 36, "tasks": ["7.15"] },
    { "id": 37, "tasks": ["8"] },
    { "id": 38, "tasks": ["9.1"] },
    { "id": 39, "tasks": ["9.2", "9.3"] },
    { "id": 40, "tasks": ["9.4", "9.7", "9.9"] },
    { "id": 41, "tasks": ["9.5", "9.8", "9.10", "9.13"] },
    { "id": 42, "tasks": ["9.6", "9.11", "9.14"] },
    { "id": 43, "tasks": ["9.12"] },
    { "id": 44, "tasks": ["10.1", "10.2"] },
    { "id": 45, "tasks": ["10.3"] },
    { "id": 46, "tasks": ["10.4", "10.6", "10.13"] },
    { "id": 47, "tasks": ["10.5", "10.7", "10.10"] },
    { "id": 48, "tasks": ["10.8", "10.11"] },
    { "id": 49, "tasks": ["10.9", "10.12"] },
    { "id": 50, "tasks": ["10.14"] },
    { "id": 51, "tasks": ["10.15"] },
    { "id": 52, "tasks": ["11"] },
    { "id": 53, "tasks": ["12.1", "12.2"] },
    { "id": 54, "tasks": ["12.3", "12.4", "12.6"] },
    { "id": 55, "tasks": ["12.5", "12.7"] },
    { "id": 56, "tasks": ["13.1", "13.2"] },
    { "id": 57, "tasks": ["13.3", "13.10"] },
    { "id": 58, "tasks": ["13.4", "13.7", "13.11"] },
    { "id": 59, "tasks": ["13.5", "13.8", "13.12", "13.17"] },
    { "id": 60, "tasks": ["13.6", "13.9", "13.15"] },
    { "id": 61, "tasks": ["13.13"] },
    { "id": 62, "tasks": ["13.14"] },
    { "id": 63, "tasks": ["13.16"] },
    { "id": 64, "tasks": ["14"] },
    { "id": 65, "tasks": ["15.1", "15.2"] },
    { "id": 66, "tasks": ["15.3", "15.7", "15.19"] },
    { "id": 67, "tasks": ["15.4", "15.18"] },
    { "id": 68, "tasks": ["15.5", "15.8", "15.11", "15.13"] },
    { "id": 69, "tasks": ["15.6", "15.9", "15.12", "15.14"] },
    { "id": 70, "tasks": ["15.10", "15.15", "15.16"] },
    { "id": 71, "tasks": ["15.17"] },
    { "id": 72, "tasks": ["16.1"] },
    { "id": 73, "tasks": ["16.2", "16.3", "16.16"] },
    { "id": 74, "tasks": ["16.4", "16.6", "16.12"] },
    { "id": 75, "tasks": ["16.5", "16.7", "16.8", "16.13"] },
    { "id": 76, "tasks": ["16.9", "16.10", "16.14"] },
    { "id": 77, "tasks": ["16.11", "16.15"] },
    { "id": 78, "tasks": ["17"] },
    { "id": 79, "tasks": ["18.1", "18.2"] },
    { "id": 80, "tasks": ["18.3", "18.4"] },
    { "id": 81, "tasks": ["18.5", "18.7", "18.10"] },
    { "id": 82, "tasks": ["18.6", "18.8", "18.11"] },
    { "id": 83, "tasks": ["18.9", "18.12"] },
    { "id": 84, "tasks": ["18.13"] },
    { "id": 85, "tasks": ["19.1", "19.2"] },
    { "id": 86, "tasks": ["19.3", "19.7"] },
    { "id": 87, "tasks": ["19.4"] },
    { "id": 88, "tasks": ["19.5"] },
    { "id": 89, "tasks": ["19.6"] },
    { "id": 90, "tasks": ["20"] },
    { "id": 91, "tasks": ["21.1"] },
    { "id": 92, "tasks": ["21.2", "21.3"] },
    { "id": 93, "tasks": ["21.4", "21.7", "21.9", "21.11"] },
    { "id": 94, "tasks": ["21.5", "21.8"] },
    { "id": 95, "tasks": ["21.6"] },
    { "id": 96, "tasks": ["21.10"] },
    { "id": 97, "tasks": ["22"] }
  ]
}
```
