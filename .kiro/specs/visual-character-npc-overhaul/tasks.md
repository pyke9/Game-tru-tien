# Implementation Plan: Nâng cấp hình ảnh, nhân vật và NPC

## Overview

Kế hoạch đi theo thứ tự ưu tiên đã chốt: nhân vật và hiệu ứng kỹ năng (Yêu cầu 1 đến 4, 18) trước, rồi thế giới (5 đến 9), rồi NPC (10 đến 13). Ràng buộc chung (14 đến 17) chia ra: giao diện model, bộ đệm asset, LOD, hàng dựng model, Debug_Panel và Showroom làm sớm cùng nhân vật; lưu trữ (Schema_Migration #5), kiểm tra dữ liệu tổng và đo hiệu năng làm cuối.

Mã viết bằng TypeScript theo thiết kế. Phần tính toán là hàm thuần trong `shared/` hoặc file client không import Three.js, nên chạy được bằng `vitest`. Property test dùng `fast-check`, tối thiểu 100 lần lặp, có tag `// Feature: visual-character-npc-overhaul, Property N: ...`.

**Phụ thuộc spec `gameplay-polish-pre-deploy`** (gọi tắt là "spec lối chơi", số task theo `tasks.md` của spec đó):

| Thứ cần | Task spec lối chơi | Task của spec này dùng |
|---|---|---|
| `fast-check`, `tests/arbitraries.ts` | 1.1 | 1.1 |
| `PROTOCOL_VERSION` = 6 | 1.2 | 1.2 (tăng lên 7) |
| Schema_Migration #4 | 1.3 | 26.1 (thêm #5) |
| Collider cây, lưới `nearbyColliders`, va chạm camera | 3 | 15.12, 16.6, 19.1, 19.4 |
| Auto_Approach | 4 | 23.7 |
| Karma (`shared/karma.ts`) | 7 | 27.1 |
| Sect_Resource, Deployable | 9 | 13.4, 13.5 |
| Summon | 10 | 13.4, 27.4 |
| Zone và nội dung cấp 13 đến 60, trang bị bậc 4 đến 6 | 12 | 13.1, 15.1, 16.4, 19.1, 27.1 |
| Dao_Path, Skill_Level | 13 | 13.2, 13.3 |
| Boss thế giới, `shared/serverTime.ts` | 15 | 13.7, 15.1 |
| Mount, Spirit_Pet | 18 | 13.8, 27.4 |

Các task 1 đến 12 không phụ thuộc nội dung của spec lối chơi (chỉ cần task 1.1 và 1.2 của spec đó cho `fast-check` và phiên bản giao thức). Task 13 gom mọi phần nhân vật và kỹ năng cần spec lối chơi, làm khi các task tương ứng bên đó xong. Ở các nhóm sau, phần phụ thuộc được ghi rõ trong từng task; khi bên kia chưa xong, task làm phần không phụ thuộc trước (ví dụ Trail_Network giữ 5 đường `ROADS` hiện có, Climate_Table chỉ có vùng hiện có).

## Tasks

- [x] 1. Hạ tầng dùng chung, giao diện model và phiên bản giao thức
  - [x] 1.1 Chuẩn bị `fast-check` và quy ước bộ sinh
    - Nếu task 1.1 spec lối chơi chưa thêm `fast-check` vào `devDependencies` thì thêm
    - Quy ước: bộ sinh dùng chéo nhóm (`appearanceArb`, `weatherStateArb`) xuất từ `tests/arbitraries.ts`; bộ sinh riêng khai báo ở đầu file test của nhóm
    - _Requirements: 16.11_
  - [x] 1.2 Tăng `PROTOCOL_VERSION` lên 7
    - Sửa `shared/constants.ts` thành 7 (một lần duy nhất cho cả spec); mọi tin mới ở các task sau thêm vào `shared/protocol.ts` dưới phiên bản 7, không tăng nữa
    - Giữ cơ chế từ chối client sai phiên bản ở `auth`
    - _Phụ thuộc spec lối chơi: task 1.2 (phiên bản 6 đã có)_
    - _Requirements: 16.8, 16.9, 18.31_
  - [x] 1.3 Tạo giao diện model `client/src/entities/modelApi.ts`
    - `HitReceiver`, `CharacterView`, `MonsterView`, `ModelFactory`, `proceduralFactory` theo thiết kế
    - `CharacterModel` và `MonsterModel` implement giao diện, giữ API cũ `root`, `update`, `playAttack`, `flashHit`; các hàm mới (`setAppearance`, `setGear`, `setGlow`, `setLod`, `knock`, `setTimeScale`) để trống an toàn, các task sau điền
    - `avatar.ts`, `npcView.ts`, `showroom.ts` tạo model qua `ModelFactory`; `game.ts` không gọi thẳng lớp dựng hình
    - _Requirements: 14.3, 14.4, 14.5_
  - [x] 1.4 Viết `client/src/entities/assetCache.ts` (`RefCache`)
    - `acquire`, `release`, `size`; dispose khi đếm về 0
    - Cho `faceTexture`, `fabricTexture`, `paintingTexture` trong `characterTextures.ts` và hình học tóc, vũ khí đi qua `RefCache` với khóa là chuỗi tham số
    - _Requirements: 14.6_
  - [ ]* 1.5 Viết property test cho `RefCache`
    - **Property 58: Bộ đệm asset giải phóng đúng**
    - **Validates: Requirements 14.6**
    - File `tests/lod.test.ts`
  - [x] 1.6 Viết `client/src/entities/lod.ts` và `buildQueue.ts`
    - `LOD_LIMITS`, `assignLod(dists, q)`; `BuildQueue` ngân sách 8 ms mỗi khung
    - `Avatar` gọi `setLod`; mức `reduced` tắt `Ribbon.update`, `deformSkirt`; mức `proxy` là khối 2 lưới màu phái; ẩn ngoài 200 m; `Game` gán LOD mỗi 0,25 giây và chạy `BuildQueue.run()` mỗi khung
    - _Requirements: 15.5, 15.6, 15.7_
  - [ ]* 1.7 Viết property test cho `assignLod`
    - **Property 59: Gán mức chi tiết đúng ngân sách**
    - **Validates: Requirements 15.5**
    - File `tests/lod.test.ts`
  - [ ]* 1.8 Viết property test cho `BuildQueue`
    - **Property 60: Hàng dựng model tôn trọng ngân sách khung hình**
    - **Validates: Requirements 15.7**
    - File `tests/lod.test.ts`, dùng đồng hồ giả truyền vào constructor

- [x] 2. Appearance: dữ liệu, codec và phía server
  - [x] 2.1 Viết Appearance_Catalog và Appearance_Codec
    - `shared/data/appearance.ts`: `GENDERS`, `FACES` (8 mỗi giới), `HAIRS` (10 mỗi giới, có `sectSignature`, `underHat`), `HAIR_COLORS` 16, `SKIN_COLORS` 10, `EYE_COLORS` 12 (gồm mọi màu trong `SECT_LOOKS`), `HEIGHT_RANGE`, `BUILD_RANGE`, `SECT_DEFAULTS` (Bích Thủy nữ, các phái khác nam)
    - `shared/appearance.ts`: `encodeAppearance` (5 byte base64url), `decodeAppearance`, `appearanceError`, `defaultAppearance`, `randomAppearance`, `sanitizeAppearance`, `villagerAppearance`
    - _Requirements: 1.1, 1.3, 1.10, 1.14, 1.15, 13.3_
  - [ ]* 2.2 Viết property test cho khứ hồi codec
    - **Property 1: Khứ hồi và kích thước Appearance_Codec**
    - **Validates: Requirements 1.11, 1.10**
    - File `tests/appearance.test.ts`; thêm `appearanceArb` vào `tests/arbitraries.ts`
  - [ ]* 2.3 Viết property test cho kiểm miền
    - **Property 2: Kiểm miền Appearance đúng**
    - **Validates: Requirements 1.1, 1.5**
  - [ ]* 2.4 Viết property test cho giải mã chuỗi sai
    - **Property 3: Chuỗi sai luôn bị bắt khi giải mã**
    - **Validates: Requirements 1.6**
  - [ ]* 2.5 Viết property test cho Appearance ngẫu nhiên
    - **Property 4: Appearance ngẫu nhiên luôn hợp lệ**
    - **Validates: Requirements 1.3**
  - [ ]* 2.6 Viết property test cho làm sạch khi nạp
    - **Property 8: Làm sạch Appearance khi nạp**
    - **Validates: Requirements 1.14, 16.5, 16.6**
  - [ ]* 2.7 Viết property test cho Appearance dân làng
    - **Property 57: Appearance dân làng tất định**
    - **Validates: Requirements 13.3**
  - [x] 2.8 Nối Appearance vào Lobby và lưu trữ
    - `shared/protocol.ts`: `char_create.ap`, `CharSummary.ap`, `CharacterInfo.ap`
    - `server/lobby.ts`: kiểm tên → phái → `decodeAppearance` (null hoặc thiếu → `lobby_error` `bad_appearance`) → `appearanceError` (thông báo nêu tên tham số tiếng Việt) → `store.create(..., ap)`
    - `server/characterStore.ts`: `CharacterRecord.ap`; `migrateRecord` gọi `sanitizeAppearance`, ghi `log.warn` kèm id nhân vật khi `replaced === 'invalid'`
    - Gửi `ap` trong roster và `pjoin` một lần khi vào tầm nhìn, không đưa vào `PlayerTuple`
    - Server mô phỏng (`world.ts`, `combat.ts`, `shared/movement.ts`) không import `shared/appearance.ts`
    - _Requirements: 1.5, 1.6, 1.7, 1.8, 1.9, 1.13, 1.14, 16.1, 16.5, 16.6_
  - [ ]* 2.9 Viết property test cho mô phỏng độc lập ngoại hình
    - **Property 7: Chiều cao và vóc dáng không ảnh hưởng mô phỏng**
    - **Validates: Requirements 1.13**
    - File `tests/appearance.test.ts`
  - [ ]* 2.10 Viết test tích hợp WebSocket cho Appearance
    - `char_create` thiếu hoặc sai `ap` nhận `lobby_error`; `ap` hợp lệ xuất hiện trong `chars` và `pjoin`, không có trong snapshot
    - File `tests/appearanceNet.test.ts`
    - _Requirements: 1.6, 1.8, 1.9_

- [x] 3. Dựng nhân vật theo Appearance, nét mặt và màn tạo nhân vật
  - [x] 3.1 Viết `client/src/entities/lookResolver.ts`
    - `resolveLook(sect, ap, npc?)`; `Look` thêm `gender`, `face`, `height`; `build = ap.build / 100`
    - _Requirements: 1.12, 1.15_
  - [ ]* 3.2 Viết property test cho `resolveLook` tất định
    - **Property 6: resolveLook tất định**
    - **Validates: Requirements 1.12**
    - File `tests/appearance.test.ts`
  - [ ]* 3.3 Viết property test cho Default_Appearance
    - **Property 9: Default_Appearance khớp SECT_LOOKS**
    - **Validates: Requirements 1.15**
    - File `tests/appearance.test.ts`
  - [x] 3.4 Cài `CharacterModel.setAppearance`
    - `body.scale.set(build, height, build)`; chỉ dựng lại phần đầu khi đổi mặt hoặc tóc
    - `faceAtlas(face, gender, skin, eye)` 6 ô Expression, uniform `uExpr`; con ngươi là đĩa riêng xoay trong hốc mắt tối đa 15°
    - Tóc theo `HairDef.underHat` khi có mũ (`tuck` hoặc `hide`), `FACE_CLEAR = 0.01` m
    - _Requirements: 1.12, 1.17, 1.18, 1.19_
  - [x] 3.5 Viết `client/src/entities/motion/expression.ts` và nối vào model
    - `EXPRESSION_PRIORITY`, `activeExpression`, `blinkAt` (seed theo id nhân vật); model nhận `ExprLayer` (`pain` 0,4 giây khi trúng đòn, `down` khi trọng thương)
    - _Requirements: 4.18, 4.19_
  - [ ]* 3.6 Viết property test cho chớp mắt
    - **Property 69: Chớp mắt đúng nhịp và tất định**
    - **Validates: Requirements 4.18**
    - File `tests/motion.test.ts`
  - [ ]* 3.7 Viết property test cho ưu tiên Expression
    - **Property 70: Expression chọn theo ưu tiên**
    - **Validates: Requirements 4.19**
    - File `tests/motion.test.ts`
  - [ ]* 3.8 Viết unit test cho mặt, tóc và mũ
    - Mọi (giới tính, khuôn mặt, Expression): hộp mắt, lông mày, miệng nằm trong `FACE_RECT`, `FACE_RECT` dưới mép tóc thấp nhất và `hatBrim`
    - Mọi cặp (tóc `tuck`, mũ): bán kính ngoài tóc nhỏ hơn `hatClear`
    - File `tests/characterLook.test.ts`
    - _Requirements: 1.17, 1.18, 1.19_
  - [x] 3.9 Làm Character_Creator
    - `client/src/ui/creatorState.ts` thuần: `setParam`, `changeSect`, `randomize`
    - `client/src/ui/login.ts`: ô chọn mọi tham số, nút "Ngẫu nhiên", khung xem trước `WebGLRenderer` riêng xoay bằng chuột gọi `setAppearance`; gửi `ap` trong `char_create`; màn chọn nhân vật dựng theo `CharSummary.ap`
    - _Requirements: 1.2, 1.3, 1.4_
  - [ ]* 3.10 Viết property test cho đổi phái
    - **Property 5: Đổi phái giữ tham số, chỉ đổi tóc khi chưa tự chọn**
    - **Validates: Requirements 1.4**
    - File `tests/appearance.test.ts`

- [x] 4. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 5. Trang bị hiện hình, vũ khí phát sáng và gió
  - [x] 5.1 Viết Visual_Catalog bậc 1 đến 3
    - `shared/data/visuals.ts`: `VisualDef`, `VISUALS`, `ITEM_VISUALS`, `visualFor` (bậc gần nhất cùng ô, vũ khí cùng phái, cờ `fallback`), `tierOf`
    - Phủ mọi món ô vũ khí, mũ, áo, giày hiện có và món hiếm có tên; vũ khí riêng mỗi phái mỗi bậc giữ loại vũ khí của phái; mũ có `hatClear`
    - Bậc 4 đến 6 thêm ở task 13.1
    - _Requirements: 2.1, 2.2, 2.8_
  - [ ]* 5.2 Viết property test cho hình bậc gần nhất
    - **Property 12: Hình bậc gần nhất khi thiếu mã**
    - **Validates: Requirements 2.8**
    - File `tests/visuals.test.ts`
  - [ ]* 5.3 Viết unit test cho độ phủ Visual_Catalog
    - Mọi món ô vũ khí, mũ, áo, giày trong `shared/data/items.ts` có mục; vũ khí mỗi phái mỗi bậc khác nhau và đúng `weaponKind`
    - File `tests/visuals.test.ts`
    - _Requirements: 2.1, 2.2, 2.9_
  - [x] 5.4 Viết `shared/glow.ts` và màu phát sáng phái
    - `glowTier`, `glowParams(tier, quality, lod)`, `releaseFlash`; thêm `SectDef.glow` vào `shared/data/sects.ts`
    - _Requirements: 3.2, 3.3, 3.4, 3.7, 3.10_
  - [ ]* 5.5 Viết property test cho mốc Enhance_Glow
    - **Property 15: Mốc Enhance_Glow theo cấp cường hóa**
    - **Validates: Requirements 3.2, 3.3, 3.4**
    - File `tests/glow.test.ts`
  - [ ]* 5.6 Viết property test cho chế độ Thấp của glow
    - **Property 16: Chế độ Thấp giữ sáng, giảm hạt, tắt vệt vung**
    - **Validates: Requirements 3.7**
    - File `tests/glow.test.ts`
  - [ ]* 5.7 Viết property test cho bùng sáng khi phóng
    - **Property 65: Bùng sáng khi phóng trong giới hạn**
    - **Validates: Requirements 3.10**
    - File `tests/glow.test.ts`
  - [x] 5.8 Gửi hình trang bị từ server (`pvis`)
    - Hàm thuần `visOf(equipment, enh)` trong `shared/data/visuals.ts` trả `GearVis` (`w`, `h`, `b`, `f`, `ring`, `e`); trường `dao` để `null` tới task 13.2
    - `World.broadcastVis(p)` gọi từ `ItemSystem.equip`/`unequip` và `ForgeSystem.enhance`; mỗi phiên giữ `seenVis` theo AOI 200 m, gửi `pvis` trước snapshot khi Player mới vào AOI
    - `characterStats` không import `visuals.ts`
    - _Requirements: 2.3, 2.10, 3.1_
  - [ ]* 5.9 Viết property test cho `visOf`
    - **Property 11: GearVis tính đúng từ trang bị**
    - **Validates: Requirements 2.7, 3.1**
    - File `tests/visuals.test.ts`
  - [ ]* 5.10 Viết property test cho người nhận `pvis`
    - **Property 14: Người nhận pvis đúng trong 200 m**
    - **Validates: Requirements 2.3, 3.1**
    - File `tests/visualsNet.test.ts`, chạy `World` thật với nhiều phiên ở vị trí sinh ngẫu nhiên
  - [x] 5.11 Cài Equipment_Visual trên `CharacterModel`
    - `client/src/entities/gear.ts` thuần: `diffGear(old, new)`
    - `setGear` chỉ thay nhóm mesh của ô đổi, dựng qua `BuildQueue`, gỡ phần cũ khi phần mới xong; ô trống dùng áo phái, giày vải, vũ khí bậc 1 sau lưng; áo và mũ hai biến thể theo giới tính, co giãn theo `body.scale`; nhẫn `epic` gắn `Sprite` sáng ở tay; `fallback` ghi `console.warn` kèm id vật phẩm
    - `Avatar` nhận `pvis` và gọi `setGear`
    - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.8_
  - [ ]* 5.12 Viết property test cho `diffGear`
    - **Property 13: diffGear chỉ báo ô đã đổi**
    - **Validates: Requirements 2.4**
    - File `tests/visuals.test.ts`
  - [x] 5.13 Cài Enhance_Glow trên model và lò rèn
    - `setGlow(e)`: viền, emissive vượt ngưỡng bloom ở bậc 2, `Points` hạt dùng chung vật liệu, hào quang và vệt vung bậc 3 (dùng `swordTrail`); nhóm glow là con của mesh vũ khí nên đi theo tay, lưng, vật ngự; ẩn khi tàng hình; `flashGlow()` nhân emissive với `releaseFlash`
    - `forgeUi.ts` và model phát hiệu ứng lên mốc, `audio.play('glowUp')` khi `glowTier(to) > glowTier(from)`
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10_
  - [ ]* 5.14 Viết unit test cho glow ở mọi vị trí vũ khí
    - Chuyển vũ khí giữa `handR`, `mountBack`, `flyMount`: nhóm glow giữ đúng mốc
    - File `tests/glow.test.ts`
    - _Requirements: 3.9_
  - [x] 5.15 Viết `shared/wind.ts`
    - Khai báo trước kiểu `WeatherKind`, `WeatherState` trong `shared/gameClock.ts` (hàm `weatherAt` viết ở task 15.1)
    - `WIND_STRENGTH`, `MAX_WIND_TURN_PER_MIN`, `windAt(serverMs, w, zoneSeed)`, `SHELTER_WIND`
    - _Requirements: 2.12, 2.13_
  - [ ]* 5.16 Viết property test cho Wind_Field
    - **Property 63: Wind_Field tất định, đúng sức và đổi hướng chậm**
    - **Validates: Requirements 2.12, 2.13**
    - File `tests/wind.test.ts`; thêm `weatherStateArb` vào `tests/arbitraries.ts`
  - [x] 5.17 Cho vải, tóc và phụ kiện lay theo gió
    - `client/src/entities/clothCollide.ts`: `pushOut(p, colliders)`, `BODY_COLLIDERS` viên nang và cầu gắn xương
    - `pendulumChain` cho tóc dài, tua mũ, chuông, bùa, cờ hồn; `Ribbon` và `deformSkirt` nhận lực gió và quán tính từ vận tốc `root`
    - Mức `reduced`: dao động sin theo sức gió, không gọi `pushOut`
    - Tới khi có EnvironmentSystem (task 15), client dùng Weather_State `clear` và không có mái che
    - _Requirements: 2.11, 2.14, 2.15_
  - [ ]* 5.18 Viết property test cho chống xuyên
    - **Property 64: Vải và tóc không xuyên khối va chạm thân**
    - **Validates: Requirements 2.14**
    - File `tests/wind.test.ts`

- [x] 6. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Animation, cảm giác đòn đánh và bóng đổ
  - [x] 7.1 Viết `client/src/entities/animBlender.ts`
    - `AnimState`, `BLEND_TIME`, `MAX_JOINT_STEP`, `AnimBlender.setState/step/snap`; xuất kiểu `Pose`
    - Chuyển phần nội suy `cur → tgt` của `CharacterModel.update` sang `AnimBlender`; snap khi server dịch chuyển trên 4 m
    - _Requirements: 4.1, 4.2_
  - [x]* 7.2 Viết property test cho Anim_Blender
    - **Property 17: Anim_Blender giữ góc khớp liên tục**
    - **Validates: Requirements 4.2**
    - File `tests/anim.test.ts`
  - [x]* 7.3 Viết unit test cho bảng trộn và pha đòn
    - Mọi giá trị `BLEND_TIME` trong [0,12; 0,25]; mọi `ATTACK_PHASES.windup` trong [0,08; 0,15]
    - File `tests/anim.test.ts`
    - _Requirements: 4.1, 4.3_
  - [x] 7.4 Viết `client/src/entities/attackTiming.ts` và hẹn giờ trúng đòn
    - `ATTACK_PHASES`, `scheduleImpact`; `playAttack` chạy lấy đà, ra đòn, thu đòn; `game.ts` hẹn hiển thị số sát thương và hiệu ứng theo `delay`, model tua theo `timeScale`
    - Server không đổi thời điểm sát thương, hồi chiêu, `GLOBAL_COOLDOWN`
    - _Requirements: 4.3, 4.4, 4.5_
  - [x]* 7.5 Viết property test cho `scheduleImpact`
    - **Property 18: Hiển thị trúng đòn đúng hạn và khớp khung**
    - **Validates: Requirements 4.4**
    - File `tests/anim.test.ts`
  - [x] 7.6 Viết `client/src/fx/hitFeedback.ts` và nối vào game
    - `planHitFeedback`, `shakeOffset`, `knockOffset`, lớp `HitFeedback` (dừng hình bằng `dt = 0`, đẩy nhóm `chest`)
    - `OrbitCamera.update` cộng `shakeOffset` sau bước né Collider; `settingsUi.ts` thêm "Rung camera" lưu `vtl.shake`, mặc định bật
    - `MonsterModel` và NPC nhận Hit_Feedback qua `HitReceiver`
    - _Requirements: 4.6, 4.7, 4.8, 4.9, 4.10, 4.13_
  - [x]* 7.7 Viết property test cho dừng hình
    - **Property 19: Dừng hình đúng đối tượng và thời lượng**
    - **Validates: Requirements 4.6**
    - File `tests/anim.test.ts`
  - [x]* 7.8 Viết property test cho rung camera
    - **Property 20: Rung camera trong giới hạn và tôn trọng tùy chọn tắt**
    - **Validates: Requirements 4.7, 4.8**
    - File `tests/anim.test.ts`
  - [x]* 7.9 Viết property test cho đẩy lùi
    - **Property 21: Đẩy lùi thân trên trong giới hạn**
    - **Validates: Requirements 4.10**
    - File `tests/anim.test.ts`
  - [x] 7.10 Viết `client/src/entities/gait.ts` và nhịp chạy theo tốc độ
    - `strideLen`, `footSlip`; `phase += speed * dt / strideLen(heightScale)`; nghiêng thân theo dốc từ `Heightfield` tối đa 15°
    - _Requirements: 4.11, 4.12_
  - [x]* 7.11 Viết property test cho trượt bàn chân
    - **Property 22: Trượt bàn chân trong giới hạn**
    - **Validates: Requirements 4.11**
    - File `tests/anim.test.ts`
  - [x] 7.12 Viết tư thế chờ, động tác chờ và thủ thế
    - `motion/idle.ts`: `SECT_IDLE` 6 phái (mỗi phái tối thiểu 3 fidget), `NPC_IDLE` cho 5 kiểu NPC hiện có, `nextFidget`
    - `motion/stance.ts`: `STANCE_HOLD`, `SHEATHE_TIME`, `WeaponHold`, `stanceAt`
    - `CharacterModel.update` xếp tầng theo sơ đồ thiết kế; di chuyển, dùng kỹ năng, vào giao tranh hủy fidget bằng `AnimBlender`
    - _Requirements: 4.14, 4.15, 4.16_
  - [x]* 7.13 Viết property test cho lịch động tác chờ
    - **Property 66: Lịch động tác chờ hợp lệ và tất định**
    - **Validates: Requirements 4.15**
    - File `tests/motion.test.ts`
  - [x]* 7.14 Viết property test cho thủ thế
    - **Property 67: Thủ thế giữ 6 giây sau đòn cuối rồi cất vũ khí**
    - **Validates: Requirements 4.16**
    - File `tests/motion.test.ts`
  - [x]* 7.15 Viết unit test cho số tư thế chờ
    - Mỗi phái có `base` và tối thiểu 3 fidget; mỗi kiểu NPC có tư thế chờ
    - File `tests/motion.test.ts`
    - _Requirements: 4.14_
  - [x] 7.16 Viết Look_At và quay thân trên
    - `motion/lookAt.ts`: `LOOK`, `pickLookTarget`, `lookAngles`, `stepAngle`; áp lên `neck`/`head` và con ngươi
    - `motion/torso.ts`: `TORSO_MAX`, `HIP_FOLLOW_TIME`, `torsoTwist`; không đổi `root.rotation.y`
    - Ứng viên: `Game.target`, NPC trong `NpcDialog`, `Avatar` gần nhất; nhân vật khác lấy mục tiêu từ `d` của `use` cuối trong 6 giây
    - _Requirements: 4.17, 4.20_
  - [x]* 7.17 Viết property test cho Look_At
    - **Property 68: Look_At chọn đúng ưu tiên và giữ giới hạn góc, tốc độ**
    - **Validates: Requirements 4.17**
    - File `tests/motion.test.ts`
  - [x]* 7.18 Viết property test cho quay thân trên
    - **Property 71: Quay thân trên trong giới hạn, không đổi hướng gốc**
    - **Validates: Requirements 4.20**
    - File `tests/motion.test.ts`
  - [x] 7.19 Viết Foot_IK và bảng tầng theo LOD
    - `motion/footIk.ts`: `FOOT_IK`, `solveFeet`, `footPosition`; mặt đỡ là `max(hf.heightAt, floorTop)` với Collider cờ `floor` hiện có trong `shared/structures.ts`; chỉ chân ở pha chạm đất
    - Mức `reduced` bỏ fidget, Look_At, Foot_IK, Expression; giữ tư thế gốc, thủ thế, chuyển cảnh
    - _Requirements: 4.21, 4.25_
  - [x]* 7.20 Viết property test cho Foot_IK
    - **Property 72: Foot_IK đặt chân đúng sai số hoặc bỏ IK**
    - **Validates: Requirements 4.21**
    - File `tests/motion.test.ts`
  - [x]* 7.21 Viết unit test cho bảng tầng theo LOD
    - `full` bật mọi tầng; `reduced` chỉ giữ tư thế gốc, thủ thế, chuyển cảnh
    - File `tests/motion.test.ts`
    - _Requirements: 4.25_
  - [x] 7.22 Viết chuyển cảnh ngự kiếm (và khung cho Mount)
    - `motion/transitions.ts`: hằng thời lượng, `pickTransition`, `transitionProgress`; vật ngự là mesh vũ khí bay Bezier lưng ↔ chân, `WeaponHold = 'fly'`
    - `root.position` theo snapshot ngay từ khung đầu, clip chỉ dịch hông và chân cục bộ
    - Nhánh `mountOn`/`mountOff`/`mountOffFast` viết sẵn trong hàm thuần; nối với Mount thật ở task 13.8
    - _Requirements: 4.22, 4.23, 4.24_
  - [x]* 7.23 Viết property test cho chuyển cảnh
    - **Property 73: Chuyển cảnh Mount và ngự kiếm đúng loại và đơn điệu**
    - **Validates: Requirements 4.22, 4.23**
    - File `tests/motion.test.ts`
  - [x] 7.24 Viết `client/src/world/nearShadow.ts`
    - `NEAR_SHADOW`, `nearShadowSet`, lớp `NearShadow` (render target 2048, camera trực giao 20 m bám Player, layer 3, PCF 3×3 qua `onBeforeCompile`, lấy `min` với bóng chung)
    - Thấp: giữ bóng 1024, `blobShadow` `InstancedMesh` dưới chân nhân vật ngoài vùng bóng chung
    - _Requirements: 1.20, 1.21, 1.22_
  - [x]* 7.25 Viết property test cho chọn bóng gần
    - **Property 62: Chọn nhân vật bật bóng gần đúng ngân sách**
    - **Validates: Requirements 1.20, 1.21**
    - File `tests/lod.test.ts`

- [x] 8. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 9. Hiệu ứng kỹ năng chia pha (phần không phụ thuộc spec lối chơi)
  - [x] 9.1 Viết kiểu Skill_Fx_Def và bộ dựng
    - `client/src/fx/skillFx/types.ts` (không import Three.js): `FxPhase`, `PHASE_ORDER`, `PHASE_LIMITS`, `FxLayer`, `PhaseDef`, `SkillFxDef`, `ImpactKind`
    - `client/src/fx/builders.ts`: `FX_BUILDERS`, `FxHandle.stop(fade)`, `FxScale`
    - Thêm vào `FxManager` (`effects.ts`): `chargeGather`, `fizzle`, `critFlare`, `shieldShatter`, `missStreak`, `immuneRing`
    - _Requirements: 18.2, 18.5, 18.10_
  - [x] 9.2 Viết `client/src/fx/skillFx/timeline.ts`
    - `planTimeline(i)`: vận công dài `castTime`, lấy đà tức thời 80 đến 150 ms từ `predictedAt ?? useAt`, nén phóng và bay để `impact ≤ hitAt + 0,15`, nhiều đòn mỗi `hit` một pha trúng, `lingerEnd`
    - Mở rộng `scheduleImpact` nhận tổng `release + travel`
    - _Requirements: 18.4, 18.6, 18.9, 4.4_
  - [x]* 9.3 Viết property test cho lịch pha
    - **Property 74: Lịch Fx_Phase đúng thứ tự và khớp lịch trúng**
    - **Validates: Requirements 4.4, 18.4, 18.6, 18.9**
    - File `tests/skillFx.test.ts`
  - [x] 9.4 Viết dự đoán lấy đà `client/src/fx/skillFx/prediction.ts`
    - `predictable(sk, me)`, `predictionOutcome(pressAt, useAt, rejectedAt, now)` hủy sau 300 ms hoặc khi có thông báo từ chối
    - _Requirements: 18.7, 18.8_
  - [x]* 9.5 Viết property test cho dự đoán
    - **Property 75: Dự đoán lấy đà xác nhận hoặc hủy đúng**
    - **Validates: Requirements 18.7, 18.8**
    - File `tests/skillFx.test.ts`
  - [x] 9.6 Viết biến thể trúng và bậc Skill_Level `client/src/fx/skillFx/variants.ts`
    - `impactKind`, `CRIT_SCALE`, `levelTier`, `TIER_PARTICLES`, `TIER_SIZE`, `resolvePhase(def, phase, l, dao)` (decal không nhân `TIER_SIZE`)
    - _Requirements: 18.10, 18.11, 18.17_
  - [x]* 9.7 Viết property test cho biến thể trúng
    - **Property 76: Phân loại biến thể trúng đúng**
    - **Validates: Requirements 18.10**
    - File `tests/skillFx.test.ts`
  - [x]* 9.8 Viết property test cho bậc Skill_Level
    - **Property 77: Biến thể theo Skill_Level đúng mốc**
    - **Validates: Requirements 18.11**
    - File `tests/skillFx.test.ts`
  - [x] 9.9 Viết `client/src/fx/groundDecal.ts`
    - Thuần: `DecalShape`, `decalVertices`, `decalFill`, `decalColor`
    - Lưới bám địa hình, shader viền rõ và vòng lấp theo `uFill`, `depthWrite = false`, `polygonOffset`
    - _Requirements: 18.15, 18.16_
  - [x]* 9.10 Viết property test cho Ground_Decal
    - **Property 80: Lấp đầy Ground_Decal đúng thời điểm nổ**
    - **Validates: Requirements 18.15, 18.16**
    - File `tests/skillFx.test.ts`
  - [x] 9.11 Viết `client/src/fx/fxBudget.ts` và tùy chọn "Hiệu ứng người khác"
    - `FX_BUDGET`, `allocateFx`, `fxScale`, `FxRelation`, `OthersFx`, `fxAlpha`
    - `settingsUi.ts`: lựa chọn đầy đủ/giảm/tối thiểu, lưu `vtl.othersFx`, mặc định `reduced`
    - _Requirements: 18.22, 18.23, 18.24, 18.25_
  - [x]* 9.12 Viết property test cho độ sáng hiệu ứng
    - **Property 82: Độ sáng hiệu ứng theo quan hệ và tùy chọn**
    - **Validates: Requirements 18.22, 18.23**
    - File `tests/skillFx.test.ts`
  - [x]* 9.13 Viết property test cho Fx_Budget
    - **Property 83: Phân bổ Fx_Budget tôn trọng giới hạn và ưu tiên**
    - **Validates: Requirements 18.24**
    - File `tests/skillFx.test.ts`
  - [x]* 9.14 Viết property test cho chế độ Thấp của hiệu ứng
    - **Property 84: Giảm hiệu ứng ở chế độ Thấp vẫn giữ lớp chính**
    - **Validates: Requirements 18.25**
    - File `tests/skillFx.test.ts`
  - [x] 9.15 Viết âm thanh theo pha
    - `client/src/audio/voices.ts`: `MAX_VOICES`, `pickVoiceToSteal`, `skillVolume`
    - `audio.ts`: `cue(id, opts)` tổng hợp Web Audio, `VoicePool` 24 giọng, lên lịch bằng `AudioContext.currentTime`
    - _Requirements: 18.26_
  - [x]* 9.16 Viết property test cho cắt giọng
    - **Property 85: Cắt giọng âm thanh theo ưu tiên và tắt ngoài 60 m**
    - **Validates: Requirements 18.26**
    - File `tests/skillFx.test.ts`
  - [x] 9.17 Khai báo Skill_Fx_Def cho 36 kỹ năng hiện có và chiêu quái thường
    - `client/src/fx/skillFx/defs/<sectId>.ts` (6 kỹ năng mỗi phái, mỗi kỹ năng một tổ hợp phóng, trúng, animation riêng), `defs/monsters.ts` (chiêu `special` của quái hiện có), gộp `SKILL_FX`
    - Mục cho Dao_Path, Summon, Deployable, boss thêm ở task 13
    - _Requirements: 18.1, 18.2, 18.3_
  - [x] 9.18 Viết `client/src/fx/skillFxPlayer.ts` và thay `fx.playSkill`
    - Nhận `cast`/`use`/`int`/`hit` trong `game.onEvent`, chạy `planTimeline`, phát lớp qua `FX_BUILDERS` với `allocateFx`/`fxScale`/`fxAlpha`, âm theo pha, decal cho kỹ năng vùng (màu phái hoặc đỏ cam), `int` làm tan 0,2 giây và trộn về chờ 0,15 giây
    - `Game.useSkill` gọi `predict(sk)` khi `predictable`; hủy thì không phát pha phóng và âm phóng
    - Đẩy `ExprLayer` `shout` (ô 5, 8) và `focus` (vận công) vào model; gọi `model.flashGlow()` đầu pha phóng
    - `server/combat.ts`: `cast` thêm `x`, `z` tâm vùng
    - _Requirements: 18.4, 18.5, 18.6, 18.7, 18.8, 18.9, 18.10, 18.16, 18.22, 18.24, 3.10, 4.19_
  - [x]* 9.19 Viết unit test dữ liệu Skill_Fx_Def
    - Mọi kỹ năng trong `shared/data/skills.ts` và chiêu quái có mục; thời lượng pha trong `PHASE_LIMITS`; mọi `builder` có trong `FX_BUILDERS`; hạt mỗi lần dùng ở mọi Skill_Level không vượt `perUse`; tổ hợp phóng, trúng, animation khác nhau trong cùng phái
    - File `tests/skillFxData.test.ts`
    - _Requirements: 18.1, 18.2, 18.3, 18.28_
  - [x]* 9.20 Viết unit test cho hủy vận công
    - Dùng `FxManager` giả: nhận `int` thì mọi `FxHandle` pha vận công gọi `stop(0.2)` và âm vận công dừng
    - File `tests/skillFx.test.ts`
    - _Requirements: 18.5_
  - [x]* 9.21 Viết kiểm thử tĩnh import cho hiệu ứng
    - `server/` và `shared/combat.ts` không import `client/src/fx`
    - File `tests/staticImports.test.ts`
    - _Requirements: 18.27_

- [x] 10. Telegraph cho chiêu đặc biệt của quái
  - [x] 10.1 Viết `shared/telegraph.ts`
    - `TgShape`, `TelegraphDef`, `TG_WINDUP`, `telegraphWindup`, `inTelegraph`; `MonsterDef.special` thêm `shape?`, `angle?`, `width?`, `windup?` (mặc định tròn theo `radius`)
    - _Requirements: 18.12_
  - [ ]* 10.2 Viết property test cho hình học Telegraph
    - **Property 78: Hình học Telegraph và tính trúng lúc nổ**
    - **Validates: Requirements 18.12**
    - File `tests/telegraph.test.ts` (phần hình học; phần nổ trên server kiểm thêm ở task 10.5)
  - [x] 10.3 Tách `monsterSpecial` thành báo trước và nổ
    - `server/combat.ts`: đặt `m.pendingSpecial`, phát `tg` (`at` theo Server_Time ms); tới `atTick` gọi `strike` cho Player thỏa `inTelegraph` tại vị trí lúc nổ rồi phát `use`
    - `World.step`: quái có `pendingSpecial` không di chuyển, không đánh thường; chết hoặc bị `stun` thì xóa và phát `tgx`
    - `shared/protocol.ts`: `CombatEvent` `tg`, `tgx`
    - Quái thường 1,0 giây; boss 1,5 giây áp dụng ngay cho `MonsterDef` có cờ boss hiện có
    - _Requirements: 18.12, 18.13, 18.14, 18.27_
  - [ ]* 10.4 Viết property test cho hủy Telegraph
    - **Property 79: Hủy Telegraph khi quái chết hoặc bị choáng**
    - **Validates: Requirements 18.14**
    - File `tests/telegraph.test.ts`
  - [ ]* 10.5 Viết test tích hợp Telegraph với `World` thật
    - Player đứng trong vùng lúc nổ nhận sát thương, chạy ra trước khi nổ thì không; quái đứng yên suốt báo trước; quái chết giữa chừng phát `tgx`
    - File `tests/telegraphNet.test.ts`
    - _Requirements: 18.12, 18.13, 18.14_
  - [x] 10.6 Đồng bộ đồng hồ và vẽ Telegraph ở client
    - `pong` thêm `ms`; `net.ts` giữ `offset` trung vị 5 lần ping, xuất `serverNow()`
    - Nhận `tg`: Ground_Decal đúng hình, `decalFill(serverNow(), recvServerMs, at)`; `MonsterModel` phát clip `charge` dài phần còn lại; `tgx` xóa decal
    - _Requirements: 18.15, 5.3_

- [x] 11. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 12. Debug_Panel, Showroom và chuyển chất lượng cho phần nhân vật
  - [x] 12.1 Mở rộng Debug_Panel
    - `client/src/ui/debug.ts`: draw call, tam giác, số hình học, số texture, bộ nhớ texture ước tính (tổng `w × h × 4 × 1,33` qua `RefCache` và texture địa hình), số nhân vật theo LOD, số hạt kỹ năng, đèn động, giọng âm thanh, thời gian GPU của Near_Shadow qua `EXT_disjoint_timer_query_webgl2`
    - _Requirements: 15.10, 1.22, 18.24_
  - [x] 12.2 Thêm bảng Showroom cho nhân vật
    - Ngoại hình (mọi tham số, ngẫu nhiên, chuỗi `encodeAppearance`), Trang bị (món mỗi ô theo phái, bậc, món hiếm; cường hóa +0 đến +10), Hoạt cảnh (mọi `AnimState`, đòn theo vũ khí, Hit_Feedback, tốc độ 0,25), Chuyển động (chờ, fidget, thủ thế, Expression, Look_At theo điểm kéo, bậc thang thử Foot_IK, ngự kiếm, sức gió)
    - _Requirements: 17.1, 17.2, 17.3, 17.7_
  - [x] 12.3 Thêm bảng Showroom "Kỹ năng" và Benchmark_Scene bản đầu
    - Chọn phái và kỹ năng, phát cả chuỗi hoặc từng Fx_Phase, tốc độ 1/0,25/0,1, Skill_Level 1 đến 10, `ImpactKind`, Telegraph, nút "20 người" với số hạt
    - Benchmark_Scene 60 giây: 50 nhân vật `randomAppearance` với `mulberry32(1)`, trang bị bậc cao nhất hiện có +10, 20 người tung kỹ năng vùng mỗi 1,5 giây; in FPS trung bình, 1% thấp nhất, draw call và tam giác lớn nhất ra màn hình và `console.table` (mưa, đêm, thác thêm ở task 21)
    - _Requirements: 18.29, 18.30, 15.11_
  - [x] 12.4 Áp giới hạn khi đổi Gfx_Quality
    - `Game.setQuality` cập nhật `NearShadow`, `FX_BUDGET`, `glowParams`, `LOD_LIMITS` trong 1 giây, không tải lại trang
    - _Requirements: 15.9, 3.7, 18.25_

- [ ] 13. Phần nhân vật và kỹ năng phụ thuộc spec lối chơi
  - [ ] 13.1 Thêm hình trang bị bậc 4 đến 6
    - `shared/data/visuals.ts`: mục cho mọi món bậc 4 đến 6 và món hiếm mới; Benchmark_Scene dùng bậc 6
    - _Phụ thuộc spec lối chơi: task 12 (trang bị bậc 4–6)_
    - _Requirements: 2.1, 2.2, 2.9_
  - [ ] 13.2 Gửi Skill_Level và Dao_Path
    - `use` thêm `l`; `GearVis.dao` điền từ Dao_Path của Player, `broadcastVis` khi đổi Dao_Path
    - _Phụ thuộc spec lối chơi: task 13 (Dao_Path, Skill_Level)_
    - _Requirements: 18.18, 18.31_
  - [ ] 13.3 Khai báo hiệu ứng Dao_Path
    - 54 Skill_Fx_Def kỹ năng Đạo ô 6 đến 8; `dao[daoId].color` và tối thiểu một lớp `swap` cho đánh thường và ô 1 đến 5; `tier10` cho mọi kỹ năng; `SkillFxPlayer` gọi `resolvePhase` với Dao_Path từ `pvis`
    - _Phụ thuộc spec lối chơi: task 13 (dữ liệu Dao_Path trong `shared/data/`)_
    - _Requirements: 18.1, 18.11, 18.17_
  - [ ] 13.4 Khai báo hiệu ứng Summon và Deployable
    - `defs/summons.ts`, `defs/deployables.ts`; dư âm Deployable kéo dài tới khi server xóa; decal theo bán kính Deployable
    - _Phụ thuộc spec lối chơi: task 9 (Deployable), task 10 (Summon)_
    - _Requirements: 18.1, 18.2, 18.16_
  - [ ] 13.5 Hiển thị Sect_Resource
    - `shared/sectResourceVis.ts`: `resourceLevel`, `ResourceVisThrottle`; server gửi `pres` trong AOI 200 m, tối đa 2 lần mỗi giây mỗi Player
    - `SECT_RESOURCE_FX` theo phái trên model; `client/src/ui/resourceBar.ts` trên HUD (nhấp sáng khi đầy, hiện lượng sắp tiêu khi trỏ ô kỹ năng); hiệu ứng `spend` trên người và thanh cùng khung
    - _Phụ thuộc spec lối chơi: task 9 (Sect_Resource)_
    - _Requirements: 18.19, 18.20, 18.21_
  - [x]* 13.6 Viết property test cho mức Sect_Resource
    - **Property 81: Mức Sect_Resource và bộ giới hạn gửi**
    - **Validates: Requirements 18.21**
    - File `tests/telegraph.test.ts`
  - [ ] 13.7 Hiệu ứng và Telegraph cho boss thế giới
    - Skill_Fx_Def chiêu đặc biệt mọi boss, khai báo `shape` và `windup` (mặc định 1,5 giây) cho boss mới
    - _Phụ thuộc spec lối chơi: task 15 (boss thế giới)_
    - _Requirements: 18.1, 18.12_
  - [ ] 13.8 Tư thế cưỡi và chuyển cảnh Mount
    - `client/src/entities/ridePose.ts`: `seatPose(heightScale, buildScale, mount)` IK hai khớp; `MountSeat` trong dữ liệu Mount
    - Nối `pickTransition` với trạng thái cưỡi trong snapshot (xuống nhanh khi server ép); viên nang thân Mount trong `pushOut`
    - _Phụ thuộc spec lối chơi: task 18 (Mount)_
    - _Requirements: 1.16, 2.14, 4.22, 4.24_
  - [ ]* 13.9 Viết property test cho tư thế cưỡi
    - **Property 10: Tư thế cưỡi đặt chân đúng bàn đạp**
    - **Validates: Requirements 1.16**
    - File `tests/appearance.test.ts`
  - [ ]* 13.10 Viết test tích hợp WebSocket cho biến thể hiệu ứng
    - `use` mang `l`; `pvis` mang `dao`; `pres` chỉ gửi khi mức đổi và cách nhau tối thiểu 500 ms
    - File `tests/skillFxNet.test.ts`
    - _Requirements: 18.18, 18.21_
  - [ ]* 13.11 Mở rộng unit test dữ liệu Skill_Fx_Def
    - Thêm kỹ năng Đạo, Summon, Deployable, chiêu boss vào kiểm tra độ phủ, thời lượng, bộ dựng và giới hạn hạt
    - File `tests/skillFxData.test.ts`
    - _Requirements: 18.1, 18.28_

- [x] 14. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 15. Ngày/đêm và thời tiết (phần bắt buộc)
  - [x] 15.1 Viết `shared/gameClock.ts` và Climate_Table
    - `DEFAULT_DAY_MINUTES`, `gameHours(serverMs, dayMinutes, tz)`, `dayPhase`, `WEATHER_SLOT_MS`, `WEATHER_JITTER_MS`, `weatherBoundary`, `weatherAt` (rút lại khi trùng loại quá 2 lần liên tiếp)
    - `shared/data/climate.ts`: `CLIMATES` cho vùng hiện có; thêm Zone mới khi spec lối chơi xong
    - _Phụ thuộc spec lối chơi: task 15.1 (`DEFAULT_TZ` trong `shared/serverTime.ts`; nếu chưa có thì dùng `Intl.DateTimeFormat` với `Asia/Ho_Chi_Minh`), task 12 (danh sách Zone)_
    - _Requirements: 5.1, 5.4, 5.7, 5.8, 5.9_
  - [ ]* 15.2 Viết property test cho Game_Clock
    - **Property 23: Game_Clock tất định và cùng kết quả hai phía**
    - **Validates: Requirements 5.1, 5.3**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.3 Viết property test cho pha ngày/đêm
    - **Property 24: Pha ngày/đêm theo giờ game**
    - **Validates: Requirements 5.4**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.4 Viết property test cho độ dài đợt thời tiết
    - **Property 26: Mỗi đợt thời tiết dài 20 đến 40 phút**
    - **Validates: Requirements 5.7**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.5 Viết property test cho Weather_State tất định
    - **Property 27: Weather_State tất định**
    - **Validates: Requirements 5.8**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.6 Viết property test cho Zone cấm tuyết
    - **Property 28: Zone cấm tuyết không bao giờ có tuyết**
    - **Validates: Requirements 5.9**
    - File `tests/gameClock.test.ts`
  - [x] 15.7 Viết `server/environment.ts` (`EnvironmentSystem`)
    - `snapshot(nowMs)` gửi trong `welcome.env`; `update(nowMs)` mỗi giây phát `weather` khi Zone đổi; cấu hình `VTL_DAY_MINUTES` trong `server/index.ts`
    - Hệ thống chiến đấu, di chuyển không import `gameClock.ts`
    - _Requirements: 5.1, 5.2, 5.7, 5.10, 5.16_
  - [ ]* 15.8 Viết test tích hợp WebSocket cho môi trường
    - `welcome` có `env` đủ mọi Zone; Weather_State đổi thì mọi phiên nhận `weather`
    - File `tests/environmentNet.test.ts`
    - _Requirements: 5.2, 5.10_
  - [x] 15.9 Viết Sky_Renderer theo giờ
    - `client/src/world/skyState.ts`: `skyState(hours, w)`, `MIN_NIGHT_RATIO`; bảng `SKY_DAY`, `SKY_DUSK`, `SKY_NIGHT`
    - `sky.ts`: bỏ `SUN_DIR` hằng, thêm sao, đĩa trăng; `Environment.update` nhận `SkyState`; `nightLights` bật đèn lồng, cửa sổ, đỉnh hương trong `architecture.ts`; sương mù theo `fogDensity`
    - Client tính Game_Clock từ `serverNow()`; Wind_Field dùng Weather_State thật
    - _Requirements: 5.3, 5.4, 5.5, 5.6, 5.13, 2.12_
  - [ ]* 15.10 Viết property test cho độ sáng đêm
    - **Property 25: Độ sáng ban đêm tối thiểu 25%**
    - **Validates: Requirements 5.5**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.11 Viết property test cho tầm nhìn sương mù
    - **Property 30: Tầm nhìn sương mù trong 60 đến 120 m**
    - **Validates: Requirements 5.13**
    - File `tests/gameClock.test.ts`
  - [x] 15.12 Viết Weather_Renderer và mái che
    - `client/src/world/weather.ts`: `WeatherRenderer`, `weatherBlend`, `particleBudget`; mưa `LineSegments`, vệt nước ướt chỉ ở Cao, vòng gợn mặt nước, âm mưa trong `audio.ts`; tuyết `Points` và `uSnowCover`; đổi Zone trộn 30 giây
    - `shared/structures.ts`: cờ `roof`, `isSheltered(x, y, z)`; hạt ẩn trong hộp mái; `CharacterModel` nhân gió `SHELTER_WIND` khi dưới mái
    - _Phụ thuộc spec lối chơi: task 3 (lưới `nearbyColliders` trong `shared/structures.ts`); phần động trong `isSheltered` nối ở task 19.1_
    - _Requirements: 5.11, 5.12, 5.14, 5.15, 5.17, 2.13_
  - [ ]* 15.13 Viết property test cho trộn thời tiết
    - **Property 29: Trộn thời tiết liền mạch trong 30 giây**
    - **Validates: Requirements 5.11**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.14 Viết property test cho hạt thời tiết ở Thấp
    - **Property 32: Chế độ Thấp giảm hạt thời tiết tối đa 30%**
    - **Validates: Requirements 5.17**
    - File `tests/gameClock.test.ts`
  - [ ]* 15.15 Viết property test cho mái che
    - **Property 31: Ẩn hạt thời tiết dưới mái che**
    - **Validates: Requirements 5.15**
    - File `tests/gameClock.test.ts`
  - [x] 15.16 Hiển thị môi trường trong Debug_Panel
    - Game_Clock, Weather_State Zone hiện tại, `offset` đồng hồ, số hạt thời tiết
    - _Requirements: 5.18, 15.10_

- [x] 16. Địa hình nhiều lớp, đường mòn và đá
  - [x] 16.1 Viết `shared/world/terrainLayers.ts`
    - `LAYERS`, hằng ngưỡng, `layerWeights(h, slopeDeg, trail, snowCover)`, `topLayers(w, k)`
    - _Requirements: 6.1, 6.3, 6.9_
  - [ ]* 16.2 Viết property test cho trọng số lớp
    - **Property 33: Trọng số Terrain_Layer hợp lệ và đúng quy tắc**
    - **Validates: Requirements 6.1, 6.3**
    - File `tests/terrain.test.ts`
  - [ ]* 16.3 Viết property test cho 3 lớp trội
    - **Property 37: Chế độ Thấp giữ 3 lớp địa hình trội**
    - **Validates: Requirements 6.9**
    - File `tests/terrain.test.ts`
  - [x] 16.4 Viết Trail_Network
    - `shared/world/trails.ts`: `Trail`, `TRAILS` (5 đường `ROADS` giữ tọa độ, cộng đường tới lối vào mỗi Zone), `trailMask`, `nearestTrailPoint`; `roadMask` trong `client/src/world/shared.ts` thành bí danh
    - `server/tools/planTrails.ts` chạy một lần bằng `findPath` có phạt dốc, kết quả ghi tay vào `trails.ts`
    - _Phụ thuộc spec lối chơi: task 12 (lối vào Zone); trước đó chỉ có 5 đường hiện có_
    - _Requirements: 6.4, 6.5_
  - [ ]* 16.5 Viết property test cho đường mòn
    - **Property 34: Đường mòn đi được và đúng bề rộng**
    - **Validates: Requirements 6.4**
    - File `tests/terrain.test.ts`
  - [x] 16.6 Viết đá trang trí
    - `shared/world/rockLayout.ts`: `RockSpot`, `computeRockSpots(hf)`, `ROCK_COLLIDE_HEIGHT`; `collidersFor` thêm Collider tròn cho đá cao trên 1,2 m
    - Client dựng 6 kiểu đá bằng `InstancedMesh` với `displace`
    - _Phụ thuộc spec lối chơi: task 3 (cách thêm Collider cây vào `collidersFor`)_
    - _Requirements: 6.6, 6.7_
  - [ ]* 16.7 Viết property test cho vị trí đá
    - **Property 35: Vị trí đá tất định và đặt đúng chỗ**
    - **Validates: Requirements 6.6**
    - File `tests/terrain.test.ts`
  - [ ]* 16.8 Viết property test cho Collider đá
    - **Property 36: Đá cao có Collider**
    - **Validates: Requirements 6.7**
    - File `tests/terrain.test.ts`
  - [x] 16.9 Đổi shader địa hình sang trộn theo điểm ảnh
    - `terrain.ts`: `GLSL_LAYERS` cùng công thức `layerWeights`, texture canvas 512×512 cho 5 lớp, lấy mẫu hai tỉ lệ (4 m và 37 m) trộn nhiễu thấp tần, macro `LAYER_TOPK 3` ở Thấp, uniform `uSnowCover`, bản đồ ướt khi mưa
    - _Requirements: 6.1, 6.2, 6.5, 6.9, 5.12, 5.14_
  - [ ]* 16.10 Viết test đường mòn đi được tới mọi Zone
    - Mô phỏng `shared/movement.ts` dọc mỗi Trail từ quảng trường tới lối vào Zone không bị Collider hay vách dốc chặn
    - File `tests/trailPath.test.ts`
    - _Requirements: 6.8_

- [x] 17. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [x] 18. Nước phản chiếu và thác
  - [x] 18.1 Tách `client/src/world/water.ts`
    - Cao: `Reflector` nửa độ phân giải (địa hình, công trình, nhân vật, vòm trời; bỏ cỏ, hạt, bảng tên), méo UV theo sóng; Thấp: giữ Fresnel màu trời
    - Màu, mặt trời, mặt trăng từ `SkyState`, độ nhám khi mưa; `uRipples[8]` quanh Player lội nước
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.8_
  - [x] 18.2 Viết thác nước
    - `shared/data/waterfalls.ts` tối thiểu 3 thác ở vách dốc cạnh nước; dải nước texture cuộn, đĩa bọt, `Points` bụi nước
    - `client/src/audio/spatial.ts`: `waterfallGain(d)`; tiếng ồn lọc dải thấp trong `audio.ts`
    - _Requirements: 7.5, 7.6, 7.7, 7.8_
  - [ ]* 18.3 Viết property test cho âm lượng thác
    - **Property 38: Âm lượng thác giảm theo khoảng cách và tắt ngoài 60 m**
    - **Validates: Requirements 7.7**
    - File `tests/terrain.test.ts`
  - [ ]* 18.4 Viết unit test cho vị trí thác
    - Tối thiểu 3 thác; đỉnh trên vách dốc, chân ở mặt nước
    - File `tests/terrain.test.ts`
    - _Requirements: 7.5_

- [ ] 19. Structure_Set cho từng Zone
  - [ ] 19.1 Viết `shared/world/structureSets.ts`
    - `SetKind`, `StyleDef`, `Piece`, `StructureSetDef`, `STYLES`, `STRUCTURE_SETS` (tối thiểu 1 mỗi Zone, 2 làng, 2 động, 2 đền; làng có `waypoint` và `villagers`), `pieceBounds`, `structureColliders`, `insideCave`
    - `collidersFor` gộp Collider Structure_Set (cờ `floor` cho bậc và sàn, cờ `roof` cho mái); `isSheltered` thêm điều kiện trong động
    - _Phụ thuộc spec lối chơi: task 12 (Zone), task 3 (Collider và va chạm camera)_
    - _Requirements: 8.1, 8.2, 8.3, 8.9, 5.15_
  - [ ]* 19.2 Viết property test cho loại Collider
    - **Property 39: Collider Structure_Set đúng loại**
    - **Validates: Requirements 8.3**
    - File `tests/structures.test.ts`
  - [ ]* 19.3 Viết property test cho hình trùng Collider
    - **Property 40: Hình Structure_Set trùng Collider**
    - **Validates: Requirements 8.4**
    - File `tests/structures.test.ts`
  - [ ] 19.4 Viết `client/src/world/structureView.ts`
    - Dựng từ `pieces` và `pieceBounds`, trang trí không vượt hình bao quá 0,1 m; gộp lưới theo phong cách bằng `mergeColored`, `InstancedMesh` cho cột và đèn; `nightLights`
    - Trong động: `caveDim` cho `skyState` và `PointLight` theo `caveLight`, trộn 1 giây
    - _Requirements: 8.4, 8.7, 8.8, 8.10, 5.6_
  - [ ]* 19.5 Viết test dữ liệu và đường vào Structure_Set
    - Đếm làng, động, đền, NPC dân làng; không chồng vùng sinh quái, điểm hồi sinh, Waypoint, Trail_Network, nước sâu hơn 0,5 m; lối vào đi được từ Trail_Network bằng `shared/movement.ts`
    - File `tests/structures.test.ts`
    - _Requirements: 8.1, 8.5, 8.6, 8.9_

- [ ] 20. Hậu kỳ god rays và độ sâu trường ảnh
  - [ ] 20.1 Thêm `GodRaysPass`, `DepthBlurPass` vào `postfx.ts`
    - Thứ tự: `RenderPass` → bloom → god rays → độ sâu trường ảnh → chỉnh màu
    - Hàm thuần `godRayVisible(ndc)`, cường độ theo mưa và sương, `cocFactor(viewDist)`, `effectiveFx(quality, toggles)`
    - Bảng tên, Ground_Drop, vòng mục tiêu ở layer 2 vẽ sau pass mờ
    - `settingsUi.ts`: ba ô bật/tắt lưu `vtl.fx`; đo GPU trong Debug_Panel
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_
  - [ ]* 20.2 Viết property test cho god rays
    - **Property 41: God rays chỉ khi nguồn sáng trong hoặc gần khung**
    - **Validates: Requirements 9.2, 9.3**
    - File `tests/postfx.test.ts`
  - [ ]* 20.3 Viết property test cho độ sâu trường ảnh
    - **Property 42: Độ sâu trường ảnh chỉ mờ vật xa**
    - **Validates: Requirements 9.4**
    - File `tests/postfx.test.ts`
  - [ ]* 20.4 Viết property test cho tắt hậu kỳ ở Thấp
    - **Property 43: Chế độ Thấp tắt mọi hậu kỳ**
    - **Validates: Requirements 9.6**
    - File `tests/postfx.test.ts`

- [ ] 21. Showroom môi trường và Benchmark_Scene đầy đủ
  - Bảng Môi trường (kéo 00:00 đến 24:00, chọn thời tiết, cường độ 0 đến 1, dùng chung `Sky` và `WeatherRenderer`), mọi Structure_Set dựng tại gốc, mẫu thác, mặt nước; bảng Đồ họa (Gfx_Quality, ba ô hậu kỳ, Debug_Panel)
  - Benchmark_Scene thêm mưa, 23:00, đặt cạnh thác đầu tiên
  - _Requirements: 17.4, 17.5, 17.6, 17.7, 15.11_

- [ ] 22. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 23. NPC đi lại theo lịch
  - [ ] 23.1 Viết dữ liệu và mô phỏng NPC thuần
    - `shared/data/npcs.ts`: thêm `style`, `services`, `villager`, `ap`, `props`
    - `shared/data/npcSchedules.ts`: `NpcActivity`, `ScheduleSlot`, `NPC_SCHEDULES` (tối đa 30 NPC; NPC dịch vụ chỉ một khung `work` cố định; NPC nhiệm vụ trong 25 m và vùng an toàn)
    - `shared/npcSim.ts`: `buildRoute` (Trail_Network rồi `findPath`), `npcPoseAt`, `NPC_WALK_SPEED`
    - _Requirements: 10.1, 10.2, 10.3, 10.8, 10.9_
  - [ ]* 23.2 Viết property test cho đường đi NPC
    - **Property 44: Vị trí NPC đi được và đúng tốc độ**
    - **Validates: Requirements 10.2**
    - File `tests/npcSim.test.ts`
  - [ ]* 23.3 Viết property test cho NPC tất định
    - **Property 45: Vị trí NPC tất định**
    - **Validates: Requirements 10.3**
    - File `tests/npcSim.test.ts`
  - [ ]* 23.4 Viết property test cho NPC nhiệm vụ
    - **Property 47: NPC nhiệm vụ luôn trong 25 m và vùng an toàn**
    - **Validates: Requirements 10.8, 10.14**
    - File `tests/npcSim.test.ts`, duyệt đủ 1440 phút
  - [ ] 23.5 Viết `server/npcs.ts` (`NpcSystem`)
    - `update`, `pose`, `inRange`, `hold`, `tuples`; `ItemSystem.npcInRange` gọi `NpcSystem.inRange` cho mọi dịch vụ; giữ NPC đứng yên 60 giây sau lần tương tác cuối, đánh thức khi ngủ, rồi `findPath` ngắn về vị trí tất định
    - Snapshot thêm `ns` cho NPC trong 200 m; đo tối đa 1 ms mỗi tick
    - _Requirements: 10.4, 10.5, 10.6, 10.7, 10.11, 10.15_
  - [ ]* 23.6 Viết property test cho khoảng cách tương tác
    - **Property 46: Kiểm khoảng cách tương tác NPC theo vị trí hiện tại**
    - **Validates: Requirements 10.5**
    - File `tests/npcSim.test.ts`
  - [ ] 23.7 Cập nhật NPC phía client
    - `NpcView` nội suy theo `ns`, `AnimState` theo hoạt động (ngủ hiện tư thế ngủ); `questUi.ts` dùng vị trí từ `NpcView`; bấm tên NPC gửi Auto_Approach
    - _Phụ thuộc spec lối chơi: task 4 (Auto_Approach)_
    - _Requirements: 10.10, 10.12, 10.13_
  - [ ]* 23.8 Viết test tích hợp WebSocket cho NPC
    - Snapshot có `ns` trong 200 m; `talk` trong 6 m giữ NPC đứng yên và quay về Player; dịch vụ ngoài 6 m bị từ chối
    - File `tests/npcNet.test.ts`
    - _Requirements: 10.4, 10.5, 10.6_

- [ ] 24. Hội thoại nhiều nhánh
  - [ ] 24.1 Viết dữ liệu và luật hội thoại
    - `shared/data/dialogues.ts`: `Cond`, `Action`, `Choice`, `DNode`, `DialogueTree`, `DIALOGUES` (tối thiểu 12 cây, mỗi cây tối thiểu 3 tầng), `STORY_FLAGS`, `TYPE_SPEED_CPS`
    - `shared/dialogue.ts`: `condsHold`, `treeFor`, `visibleChoices` (tự thêm "Tạm biệt"), `choiceError`, `validateDialogues`
    - _Requirements: 11.1, 11.2, 11.3, 11.8_
  - [ ]* 24.2 Viết property test cho lựa chọn hội thoại
    - **Property 48: Lựa chọn hội thoại hợp lệ đúng điều kiện**
    - **Validates: Requirements 11.3, 11.5, 11.6**
    - File `tests/dialogue.test.ts`
  - [ ]* 24.3 Viết property test cho nút có lối tiếp tục
    - **Property 49: Mọi nút hiển thị có lối tiếp tục**
    - **Validates: Requirements 11.9**
    - File `tests/dialogue.test.ts`
  - [ ]* 24.4 Viết unit test dữ liệu hội thoại thật
    - `validateDialogues(DIALOGUES)` trả rỗng; đủ 12 cây, mỗi cây tối thiểu 3 tầng, tối đa 6 lựa chọn mỗi nút
    - File `tests/dialogue.test.ts`
    - _Requirements: 11.1, 11.2, 11.8_
  - [ ] 24.5 Viết `server/dialogue.ts` (`DialogueSystem`)
    - Tin `dlg`; dựng `DlgCtx`, `choiceError` với khoảng cách từ `NpcSystem.pose`; áp `accept`/`turnin` qua `QuestSystem`, `service` trả `dlg_svc`, `flag` thêm vào `record.flags` rồi `persist`; `welcome.flags`
    - _Requirements: 11.4, 11.5, 11.6, 11.7, 11.11_
  - [ ] 24.6 Viết `client/src/ui/dialogueUi.ts`
    - Thay thân `NpcDialog`: chữ hiện dần theo `TYPE_SPEED_CPS`, bấm để hiện hết, tên, chức danh, chân dung 128×128 chụp từ `CharacterModel` lưu trong `RefCache`; tự duyệt `goto`, chỉ gửi `dlg` khi có hành động; giữ nút nhận/trả nhiệm vụ và dịch vụ ở cuối
    - _Requirements: 11.3, 11.4, 11.10, 11.11_

- [ ] 25. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 26. Schema_Migration #5 và kho đồ tài khoản
  - [ ] 26.1 Thêm Schema_Migration #5
    - Phần tử thứ 5 cuối `MIGRATIONS` trong `server/db.ts`: bảng `account_storage`, `guild_join_requests` và chỉ mục theo thiết kế; không sửa bốn bước trước
    - `server/accountStorageStore.ts` (nạp, lưu); `CharacterStore.saveSync`
    - _Phụ thuộc spec lối chơi: task 1.3 (Schema_Migration #4)_
    - _Requirements: 16.2, 16.3, 16.4_
  - [ ]* 26.2 Viết unit test cho Schema_Migration #5
    - Db tạm ở phiên bản 4 có tài khoản, nhân vật, bang, `server_state`: chạy migration, có file `game.db.before-v5-...`, hai bảng mới tồn tại, dữ liệu cũ giữ nguyên; `MIGRATIONS.length === 5`
    - File `tests/visualStore.test.ts`
    - _Requirements: 16.2, 16.3, 16.4_
  - [ ] 26.3 Viết `shared/storage.ts`
    - `STORAGE_SIZE`, `emptyStorage`, `deposit`, `withdraw` (gộp chồng cùng `id` và `e`, từ chối vật phẩm nhiệm vụ và khi không đủ chỗ), `serializeStorage`, `parseStorage`
    - _Requirements: 12.3, 12.4, 12.5, 12.8_
  - [ ]* 26.4 Viết property test cho bảo toàn vật phẩm
    - **Property 50: Bảo toàn tổng vật phẩm khi cất và lấy kho**
    - **Validates: Requirements 12.3, 12.4, 12.6**
    - File `tests/accountStorage.test.ts` (tên khác `tests/storage.test.ts` của spec lối chơi)
  - [ ]* 26.5 Viết property test cho từ chối thao tác kho
    - **Property 51: Từ chối thao tác kho không hợp lệ**
    - **Validates: Requirements 12.5**
    - File `tests/accountStorage.test.ts`
  - [ ]* 26.6 Viết property test cho khứ hồi kho
    - **Property 52: Khứ hồi Account_Storage**
    - **Validates: Requirements 12.8**
    - File `tests/accountStorage.test.ts`
  - [ ] 26.7 Viết `server/storage.ts` và cửa sổ kho
    - `StorageSystem.open/deposit/withdraw`: kiểm NPC dịch vụ `storage` trong 6 m, không giao dịch, ô hợp lệ; ghi túi và kho trong một `db.transaction`; tin `storage_open`, `storage_put`, `storage_take`, `storage`
    - `client/src/ui/storageUi.ts` 60 ô, kéo thả với túi
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.7, 16.10_
  - [ ]* 26.8 Viết test tích hợp WebSocket cho kho đồ
    - Mở, cất, lấy qua WebSocket; hai nhân vật cùng tài khoản thấy cùng kho; lỗi giữa giao dịch không đổi cả túi lẫn kho
    - File `tests/accountStorage.test.ts`
    - _Requirements: 12.2, 12.7_

- [ ] 27. Waypoint và dịch chuyển
  - [ ] 27.1 Viết dữ liệu và luật dịch chuyển
    - `shared/data/waypoints.ts`: `WaypointDef`, `WAYPOINTS` (`plaza`, mỗi Zone một điểm, điểm làng từ `StructureSetDef.waypoint`), `WAYPOINT_UNLOCK_RADIUS`
    - `shared/teleport.ts`: `TELEPORT_CAST_SEC`, `TELEPORT_COMBAT_SEC`, `teleportCost`, `TeleCtx`, `teleportError`
    - _Phụ thuộc spec lối chơi: task 12 (cấp tối thiểu Zone), task 7 (ngưỡng Karma đỏ)_
    - _Requirements: 12.9, 12.10, 12.11, 12.12_
  - [ ]* 27.2 Viết property test cho chi phí dịch chuyển
    - **Property 53: Chi phí dịch chuyển đúng**
    - **Validates: Requirements 12.10**
    - File `tests/teleport.test.ts`
  - [ ]* 27.3 Viết property test cho điều kiện dịch chuyển
    - **Property 54: Điều kiện dịch chuyển**
    - **Validates: Requirements 12.11, 12.12**
    - File `tests/teleport.test.ts`
  - [ ] 27.4 Viết `server/teleport.ts` và giao diện dịch chuyển
    - Mở Waypoint trong 15 m mỗi giây, lưu `record.waypoints`, gửi `waypoints`; `request` qua `NpcSystem.inRange` và dịch vụ `teleport`, trừ vàng, vận công 3 giây qua cơ chế `cast`; hủy khi di chuyển, nhận sát thương, bị khống chế và hoàn vàng; xong thì xuống Mount, dời Summon và Spirit_Pet, đặt vị trí có `snap`
    - Client: danh sách Waypoint đã mở kèm chi phí trong hội thoại Teleporter
    - _Phụ thuộc spec lối chơi: task 18 (Mount, Spirit_Pet), task 10 (Summon)_
    - _Requirements: 12.1, 12.9, 12.10, 12.11, 12.13, 12.14, 16.10_
  - [ ]* 27.5 Viết test tích hợp WebSocket cho dịch chuyển
    - Mở Waypoint khi tới gần; dịch chuyển trọn vẹn; hủy giữa chừng hoàn đủ vàng; Summon và Spirit_Pet tới cạnh đích
    - File `tests/teleport.test.ts`
    - _Requirements: 12.9, 12.13, 12.14_

- [ ] 28. Xin gia nhập bang qua cửa sổ Bang hội
  - [ ] 28.1 Thêm luật Join_Request vào `shared/guild.ts`
    - `JOIN_REQUEST_TTL_MS`, `JOIN_MAX_PER_PLAYER`, `JOIN_MAX_PER_GUILD`, `GuildListEntry`, `JoinRequestView`, `joinRequestError`, `reviewError` (dùng `canInvite`)
    - _Requirements: 12.18, 12.20, 12.21_
  - [ ]* 28.2 Viết property test cho gửi đơn
    - **Property 55: Điều kiện gửi Join_Request**
    - **Validates: Requirements 12.20**
    - File `tests/guildJoin.test.ts`
  - [ ]* 28.3 Viết property test cho xét đơn
    - **Property 56: Điều kiện duyệt hoặc từ chối Join_Request**
    - **Validates: Requirements 12.18, 12.21**
    - File `tests/guildJoin.test.ts`
  - [ ] 28.4 Mở rộng `GuildSystem`
    - `list`, `detail`, `apply`, `review`, `pruneExpired` mỗi phút; lưu bảng `guild_join_requests`; báo bang chủ và phó bang trực tuyến; duyệt dùng chung đường thêm thành viên với `answer` và xóa mọi đơn khác của người xin; từ chối báo người xin; `GuildView.requests` chỉ cho người có `canInvite`; `create` giữ ở Vân Hạc
    - _Requirements: 12.15, 12.16, 12.17, 12.18, 12.19, 12.20, 12.21, 12.22, 16.10_
  - [ ] 28.5 Cập nhật `client/src/ui/guildUi.ts`
    - Chưa có bang: danh sách bang khi mở phím G, chi tiết, nút "Xin gia nhập", giữ hướng dẫn lập bang ở Vân Hạc; bang chủ và phó bang: mục "Đơn xin gia nhập" với Duyệt/Từ chối
    - _Requirements: 12.15, 12.17_
  - [ ]* 28.6 Viết test tích hợp WebSocket cho Join_Request
    - Gửi đơn từ xa NPC; bang chủ nhận thông báo; duyệt thêm thành viên và xóa đơn khác; từ chối báo người xin; thành viên thường không duyệt được; đơn hết hạn sau 24 giờ
    - File `tests/guildJoin.test.ts`
    - _Requirements: 12.15, 12.16, 12.17, 12.18, 12.19, 12.21_

- [ ] 29. Model NPC đa dạng và NPC chức năng mới
  - [ ] 29.1 Mở rộng kiểu NPC và đặt NPC mới
    - `NpcStyle` 12 kiểu, `NPC_LOOKS` thêm 7 kiểu mới, `NPC_IDLE` cho 7 kiểu mới; `AnimState` `npcWork` (động tác riêng theo kiểu), `npcSit`, `npcSleep`; NPC có tên dùng `def.ap`, dân làng dùng `villagerAppearance`
    - `shared/data/npcs.ts`: Storage_Keeper và Teleporter ở quảng trường, Teleporter cạnh Waypoint mỗi làng, tối thiểu 3 dân làng mỗi làng
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 12.1, 8.9_
  - [ ] 29.2 Thêm biểu tượng chức năng trên bảng tên NPC
    - `nameTag.ts` vẽ biểu tượng kho đồ, dịch chuyển, lập bang, cửa hàng, lò rèn theo `services` cạnh dấu `!`/`?`
    - _Requirements: 13.5_
  - [ ] 29.3 Thêm bảng Showroom NPC
    - 12 kiểu NPC × 5 hoạt động
    - _Requirements: 17.5_

- [ ] 30. Checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

- [ ] 31. Hoàn thiện lưu trữ, kiểm tra dữ liệu và hiệu năng
  - [ ] 31.1 Làm sạch Waypoint và Story_Flag khi nạp
    - `migrateRecord`: `waypoints` thiếu → `['plaza']`, bỏ id lạ, luôn có `plaza`; `flags` thiếu → `[]`, bỏ cờ không có trong `STORY_FLAGS`; ghi log kèm id nhân vật
    - _Requirements: 16.1, 16.5, 16.6_
  - [ ]* 31.2 Viết property test cho khứ hồi Save_Data
    - **Property 61: Khứ hồi Save_Data cho Appearance, Waypoint và Story_Flag**
    - **Validates: Requirements 1.7, 16.1, 16.7**
    - File `tests/visualStore.test.ts`
  - [ ]* 31.3 Viết test dữ liệu tổng
    - Id duy nhất, tham chiếu tồn tại, số hữu hạn trong khoảng cho Appearance_Catalog, Visual_Catalog, Climate_Table, NPC_Schedule, Dialogue_Tree, Waypoint, Waterfall, Structure_Set
    - File `tests/visualData.test.ts`
    - _Requirements: 16.11_
  - [ ]* 31.4 Viết kiểm thử tĩnh import
    - `client/src` không có `TextureLoader`, `GLTFLoader`, `AudioLoader`, `FontLoader` trỏ URL ngoài kho mã, không có `http(s)://` trong chuỗi tải; `game.ts` không import lớp dựng hình; mô phỏng server không import `appearance.ts`, `visuals.ts`, `gameClock.ts`, `waterfalls.ts`
    - File `tests/staticImports.test.ts`
    - _Requirements: 14.1, 14.2, 14.5, 1.13, 2.10, 5.16, 7.8_
  - [ ]* 31.5 Viết test giao thức phiên bản 7 và kiểm tra tin mới
    - `PROTOCOL_VERSION === 7`; client gửi 6 bị từ chối kèm thông báo tải lại; tin `dlg`, `storage_*`, `tele`, `guild_*` với kiểu sai hoặc id không tồn tại bị từ chối và đi qua giới hạn tần suất
    - File `tests/protocolV7.test.ts`
    - _Requirements: 16.8, 16.9, 16.10_
  - [ ]* 31.6 Viết test thời gian tick với 100 bot
    - Mở rộng kịch bản tải trong `tests/helpers.ts`: 100 Player trực tuyến cùng NpcSystem, EnvironmentSystem, StorageSystem, tick trung bình dưới 33 ms
    - File `tests/tickPerf.test.ts`
    - _Requirements: 15.12, 10.15_

- [ ] 32. Final checkpoint - Ensure all tests pass
  - Chạy `npm run typecheck` và `npm test`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Task đánh dấu `*` là tùy chọn (test), có thể bỏ qua để ra MVP nhanh hơn; task cài đặt không có `*` phải làm
- Mỗi property test ứng với đúng một Property trong `design.md`, chạy tối thiểu 100 lần lặp với `fast-check`
- `PROTOCOL_VERSION` chỉ tăng một lần lên 7 ở task 1.2; Schema_Migration #5 chỉ thêm ở task 26.1
- Khi spec lối chơi chưa xong một phần, task phụ thuộc làm phần không phụ thuộc trước và để mục dữ liệu mới cho lần sau; không sửa task hay bước nâng cấp đã phát hành của spec lối chơi
- File test kho đồ đặt tên `tests/accountStorage.test.ts` để không trùng `tests/storage.test.ts` (test Schema_Migration #4) của spec lối chơi
- Tiêu chí kiểm thủ công trong thiết kế (1.2 mục tiêu 100 ms, 1.22, 2.6, 2.11, 4.12, 5.12, 6.2, 7.1 đến 7.6, 8.7, 8.10, 9.7, 11.10, 13.4, 13.5, 15.1 đến 15.4, 15.8, 18.4 đến 18.11 phần hình, 18.29) được hiện thực trong các task tương ứng và kiểm bằng Showroom, Benchmark_Scene và Debug_Panel, không có test tự động

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["1.4"] },
    { "id": 2, "tasks": ["1.5", "1.6"] },
    { "id": 3, "tasks": ["1.7"] },
    { "id": 4, "tasks": ["1.8", "2.1"] },
    { "id": 5, "tasks": ["2.2", "2.8"] },
    { "id": 6, "tasks": ["2.3", "2.10"] },
    { "id": 7, "tasks": ["2.4", "3.1"] },
    { "id": 8, "tasks": ["2.5", "3.4"] },
    { "id": 9, "tasks": ["2.6", "3.5"] },
    { "id": 10, "tasks": ["2.7", "3.6", "3.8"] },
    { "id": 11, "tasks": ["2.9", "3.7", "3.9"] },
    { "id": 12, "tasks": ["3.2"] },
    { "id": 13, "tasks": ["3.3"] },
    { "id": 14, "tasks": ["3.10"] },
    { "id": 15, "tasks": ["4"] },
    { "id": 16, "tasks": ["5.1", "5.4", "5.15"] },
    { "id": 17, "tasks": ["5.2", "5.5", "5.16", "5.8"] },
    { "id": 18, "tasks": ["5.3", "5.6", "5.17", "5.10"] },
    { "id": 19, "tasks": ["5.9", "5.7", "5.18", "5.11"] },
    { "id": 20, "tasks": ["5.12", "5.13"] },
    { "id": 21, "tasks": ["5.14"] },
    { "id": 22, "tasks": ["6"] },
    { "id": 23, "tasks": ["7.1"] },
    { "id": 24, "tasks": ["7.2", "7.4"] },
    { "id": 25, "tasks": ["7.3", "7.6"] },
    { "id": 26, "tasks": ["7.5", "7.10"] },
    { "id": 27, "tasks": ["7.7", "7.12"] },
    { "id": 28, "tasks": ["7.8", "7.13", "7.16"] },
    { "id": 29, "tasks": ["7.9", "7.14", "7.19"] },
    { "id": 30, "tasks": ["7.11", "7.15", "7.22"] },
    { "id": 31, "tasks": ["7.17", "7.24"] },
    { "id": 32, "tasks": ["7.18", "7.25"] },
    { "id": 33, "tasks": ["7.20"] },
    { "id": 34, "tasks": ["7.21"] },
    { "id": 35, "tasks": ["7.23"] },
    { "id": 36, "tasks": ["8"] },
    { "id": 37, "tasks": ["9.1", "9.15"] },
    { "id": 38, "tasks": ["9.2", "9.4", "9.6", "9.9", "9.11"] },
    { "id": 39, "tasks": ["9.3", "9.17"] },
    { "id": 40, "tasks": ["9.5", "9.18"] },
    { "id": 41, "tasks": ["9.7", "9.19", "9.21", "10.1"] },
    { "id": 42, "tasks": ["9.8", "10.2"] },
    { "id": 43, "tasks": ["9.10", "10.3"] },
    { "id": 44, "tasks": ["9.12", "10.4"] },
    { "id": 45, "tasks": ["9.13", "10.5"] },
    { "id": 46, "tasks": ["9.14", "10.6"] },
    { "id": 47, "tasks": ["9.16"] },
    { "id": 48, "tasks": ["9.20"] },
    { "id": 49, "tasks": ["11"] },
    { "id": 50, "tasks": ["12.1", "12.2", "12.4"] },
    { "id": 51, "tasks": ["12.3"] },
    { "id": 52, "tasks": ["13.1", "13.4", "13.8"] },
    { "id": 53, "tasks": ["13.2", "13.5", "13.9"] },
    { "id": 54, "tasks": ["13.3", "13.6", "13.7"] },
    { "id": 55, "tasks": ["13.10", "13.11"] },
    { "id": 56, "tasks": ["14"] },
    { "id": 57, "tasks": ["15.1", "16.1"] },
    { "id": 58, "tasks": ["15.2", "15.7", "16.2", "16.4"] },
    { "id": 59, "tasks": ["15.3", "15.8", "15.9", "16.3", "16.6"] },
    { "id": 60, "tasks": ["15.4", "15.12", "16.5"] },
    { "id": 61, "tasks": ["15.5", "16.7", "16.9"] },
    { "id": 62, "tasks": ["15.6", "16.8", "15.16"] },
    { "id": 63, "tasks": ["15.10", "16.10"] },
    { "id": 64, "tasks": ["15.11"] },
    { "id": 65, "tasks": ["15.13"] },
    { "id": 66, "tasks": ["15.14"] },
    { "id": 67, "tasks": ["15.15"] },
    { "id": 68, "tasks": ["17"] },
    { "id": 69, "tasks": ["18.1", "19.1", "20.1"] },
    { "id": 70, "tasks": ["18.2", "19.2", "20.2"] },
    { "id": 71, "tasks": ["18.3", "19.3", "19.4", "20.3"] },
    { "id": 72, "tasks": ["18.4", "19.5", "20.4"] },
    { "id": 73, "tasks": ["21"] },
    { "id": 74, "tasks": ["22"] },
    { "id": 75, "tasks": ["23.1", "24.1"] },
    { "id": 76, "tasks": ["23.2", "24.2", "23.5"] },
    { "id": 77, "tasks": ["23.3", "24.3", "23.7", "24.5"] },
    { "id": 78, "tasks": ["23.4", "24.4", "23.8", "24.6"] },
    { "id": 79, "tasks": ["23.6"] },
    { "id": 80, "tasks": ["25"] },
    { "id": 81, "tasks": ["26.1", "26.3", "27.1", "28.1"] },
    { "id": 82, "tasks": ["26.2", "26.4", "27.2", "28.2", "28.4"] },
    { "id": 83, "tasks": ["26.5", "27.3", "28.3", "26.7", "28.5"] },
    { "id": 84, "tasks": ["26.6", "27.4", "28.6"] },
    { "id": 85, "tasks": ["26.8", "27.5"] },
    { "id": 86, "tasks": ["29.1"] },
    { "id": 87, "tasks": ["29.2", "29.3"] },
    { "id": 88, "tasks": ["30"] },
    { "id": 89, "tasks": ["31.1", "31.3", "31.4", "31.5", "31.6"] },
    { "id": 90, "tasks": ["31.2"] },
    { "id": 91, "tasks": ["32"] }
  ]
}
```
