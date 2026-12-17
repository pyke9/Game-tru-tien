# Requirements Document

## Introduction

Tài liệu này mô tả các phần còn thiếu hoặc tạm của game "Vân Tiêu Lục" cần hoàn thiện để chạy thử cho người chơi thật. Phạm vi gồm tám nhóm: mở rộng nội dung, cơ chế riêng của từng môn phái, triệu hồi thật, đồ rơi dưới đất, hình phạt PK, cân bằng số liệu, tự chạy tới mục tiêu và va chạm với vật thể.

Hiện trạng đã kiểm tra trong mã (để tránh làm lại phần đã có):

- **Nội dung**: `MAX_LEVEL` đã là 60 và 4 cảnh giới đã khai báo trong `shared/progression.ts`, nhưng `shared/data/quests.ts` chỉ có 9 nhiệm vụ, `shared/data/monsters.ts` chỉ có 6 loại quái trong 7 vùng sinh quái, cao nhất cấp 12. Chưa có nội dung cho cấp 13 đến 60.
- **Cơ chế phái và triệu hồi**: `shared/data/skills.ts` ghi rõ Chiêu Hồn (U Minh) đang là "U Minh Hỏa" và Phân Thân (Huyết Ảnh) đang là "Đoạn Hầu". Chưa có tài nguyên riêng của phái hay thực thể triệu hồi.
- **Đồ rơi**: `ItemSystem.dropLoot` và `ItemSystem.give` trong `server/items.ts` đưa đồ thẳng vào túi, túi đầy thì mất đồ.
- **PK**: có cờ PK và luật thù địch (`playersHostile`), chưa có sát khí hay rơi đồ khi chết.
- **Chạy tới mục tiêu**: `onClick` trong `client/src/game.ts` chỉ chọn mục tiêu hoặc gửi `auto`. Server có `moveTo` cho kỹ năng lướt nhưng chưa có di chuyển tự động theo mục tiêu.
- **Va chạm**: **đã làm một phần**. `shared/structures.ts` có khối va chạm cho đỉnh hương, cột đèn, cột cờ, cổng, tượng thú, đình, chính điện và bậc đá, được `resolveCollisions` dùng trong `shared/movement.ts`. **Chưa có** va chạm cho cây (thông, trúc và các cây khác) và các vật thể ngoài quảng trường. `client/src/cameraController.ts` chỉ chặn camera chui xuống đất và nước, chưa chặn xuyên công trình hay cây.

### Bổ sung lần 2: mở rộng lối chơi (Yêu cầu 9 đến 13)

Bản cập nhật lớn thêm bốn nhóm: boss thế giới theo giờ, nhiệm vụ hằng ngày và thành tựu, thú cưỡi và linh thú, nhánh Đạo và nâng cấp kỹ năng. Yêu cầu 13 gom các ràng buộc lưu trữ chung cho bốn nhóm này.

Hiện trạng liên quan đã kiểm tra trong mã:

- **Kỹ năng**: `shared/data/skills.ts` có mỗi phái 1 đòn đánh thường (ô 0) và 5 kỹ năng cơ bản (ô 1 đến 5, mở ở cấp 1, 5, 10, 16, 20; riêng Xuân Phong Khúc của Bích Thủy mở ở cấp 1). `SkillDef` chưa có cấp kỹ năng, nhánh Đạo hay hệ số tăng theo cấp. `shared/data/sects.ts` chưa khai báo nhánh Đạo. Tài liệu `docs/design/01-mon-phai.md` mô tả 3 Đạo cho mỗi phái (mỗi Đạo 2 kỹ năng thường và 1 tuyệt kỹ), chọn ở Kim Đan (cấp 31), tuyệt kỹ mở ở Nguyên Anh (cấp 46), đổi Đạo bằng "Tẩy Tủy Đan".
- **Cấp và chỉ số**: `shared/progression.ts` có `MAX_LEVEL = 60`, `FLIGHT_MIN_LEVEL = 20`, `expToNext(level) = round(100 × level^1.8)`, `computeStats` lấy `moveSpeed` từ dữ liệu phái (5,6 đến 6,6). Chưa có điểm kỹ năng.
- **Lưu trữ**: `server/db.ts` nâng cấp lược đồ theo `PRAGMA user_version` và sao lưu file `game.db.before-vN-...` trước khi nâng cấp. `server/characterStore.ts` lưu nhân vật dạng JSON trong cột `data` và bổ sung trường thiếu trong `migrateRecord`.
- **Vòng lặp server**: `World.step` trong `server/world.ts` chạy theo tick, có `broadcast` toàn server và thông báo hệ thống `sys`. Chưa có lịch theo giờ thực, boss thế giới, nhiệm vụ ngày, thành tựu, thú cưỡi hay linh thú.

Các con số đề xuất cho Yêu cầu 9 đến 13 (người dùng duyệt; mọi con số khai báo trong dữ liệu `shared/` để chỉnh sau):

| Nhóm | Hạng mục | Giá trị đề xuất |
|---|---|---|
| Giờ server | Múi giờ mặc định | `Asia/Ho_Chi_Minh` (UTC+7), đổi được bằng cấu hình |
| Boss thế giới | Số boss | 4, mỗi cảnh giới 1 boss (cấp 15, 30, 45, 60) |
| Boss thế giới | Lịch xuất hiện | Luyện Khí 12:00 và 19:00; Trúc Cơ 12:30 và 19:30; Kim Đan 13:00 và 20:00; Nguyên Anh 13:30 và 20:30 |
| Boss thế giới | Thông báo trước | 10 phút, 5 phút, 1 phút và lúc xuất hiện |
| Boss thế giới | Thời gian tồn tại | 30 phút |
| Boss thế giới | Ngưỡng đóng góp tối thiểu nhận thưởng | 0,5% HP tối đa của boss |
| Boss thế giới | Trọng số đóng góp | sát thương × 1; hồi máu hữu hiệu × 1; sát thương boss gây lên mình × 0,5 |
| Boss thế giới | Bậc thưởng | hạng 1 đến 3; hạng 4 đến 10; còn lại |
| Boss thế giới | Giới hạn nhận thưởng | 2 lần mỗi ngày mỗi nhân vật (tính chung mọi boss) |
| Boss thế giới | Chênh cấp | dưới cấp tối thiểu của cảnh giới boss: không nhận thưởng; trên cấp boss quá 10: chỉ nhận vàng |
| Boss thế giới | Phạm vi kéo boss | 40 m quanh điểm xuất hiện |
| Boss thế giới | Bỏ đóng góp khi rời trận | 60 giây không gây đóng góp hoặc rời xa boss quá 100 m |
| Nhiệm vụ ngày | Giờ làm mới | 05:00 giờ server |
| Nhiệm vụ ngày | Số nhiệm vụ mỗi ngày | 5, chọn từ bộ nhiệm vụ theo cảnh giới, mỗi nhiệm vụ hoàn thành 1 lần |
| Nhiệm vụ ngày | Cấp mở | 10 |
| Nhiệm vụ ngày | Thưởng mỗi nhiệm vụ | 8% kinh nghiệm cần để lên cấp kế tiếp và 50 × cấp vàng |
| Nhiệm vụ ngày | Thưởng hoàn thành đủ 5 | 1 rương ngày theo cảnh giới |
| Thành tựu | Số thành tựu lúc phát hành | tối thiểu 30 |
| Thành tựu | Danh hiệu | chỉ để hiển thị, không cộng chỉ số; bật 1 danh hiệu một lúc |
| Thú cưỡi | Cấp mở | 10 |
| Thú cưỡi | Thời gian lên thú | 1,5 giây vận công |
| Thú cưỡi | Tốc chạy cộng thêm | +40% (thường), +60% (hiếm), +80% (truyền thuyết) so với tốc chạy phái |
| Thú cưỡi | Chờ lên lại sau khi bị ngắt | 3 giây |
| Thú cưỡi | Điều kiện lên thú | ngoài giao tranh 6 giây, không ngự kiếm, không ở dưới nước |
| Linh thú | Cấp mở | 15 |
| Linh thú | Số linh thú mang theo | 1 đi theo, tối đa 10 trong kho |
| Linh thú | Cấp linh thú | 1 đến 60, không vượt cấp chủ |
| Linh thú | Kinh nghiệm linh thú | 20% kinh nghiệm chủ nhận từ quái và nhiệm vụ (không trừ của chủ); `petExpToNext(l) = round(50 × l^1.8)` |
| Linh thú | Kỹ năng hỗ trợ | 1 kỹ năng mỗi linh thú, hồi chiêu tối thiểu 30 giây |
| Kỹ năng | Điểm kỹ năng | 1 điểm mỗi lần lên cấp từ cấp 2 đến 60 (tổng 59) |
| Kỹ năng | Cấp kỹ năng | 1 đến 10; cấp tối đa cho phép = min(10, ceil(cấp nhân vật / 6)) |
| Kỹ năng | Chi phí nâng 1 cấp kỹ năng | 1 điểm kỹ năng và 20 × cấp kỹ năng mới × cấp nhân vật vàng |
| Kỹ năng | Hiệu quả mỗi cấp kỹ năng | +4% hệ số sát thương, hồi máu, khiên, sát thương theo thời gian, hồi máu theo thời gian; −5% hồi chiêu ở cấp 4, 7, 10 |
| Kỹ năng | Phần không đổi theo cấp kỹ năng | thời lượng khống chế, lượng Sect_Resource tạo hoặc tiêu hao, linh lực tiêu hao |
| Đạo | Chọn Đạo | cấp 31, 1 trong 3 Đạo của phái |
| Đạo | Mở kỹ năng Đạo | cấp 31, 38 và tuyệt kỹ ở cấp 46 (ô kỹ năng 6, 7, 8) |
| Đạo | Đổi Đạo | tiêu 1 Tẩy Tủy Đan, hoàn điểm đã nâng ở kỹ năng Đạo cũ |
| Kỹ năng | Đặt lại điểm kỹ năng | lần đầu miễn phí, sau đó 200 × cấp nhân vật vàng |

## Glossary

- **Game_Server**: Tiến trình Node.js nắm quyền quyết định mô phỏng, chiến đấu, vật phẩm và lưu trữ.
- **Game_Client**: Ứng dụng Three.js chạy trên trình duyệt của người chơi.
- **Player**: Nhân vật do người chơi điều khiển.
- **Monster**: Quái do Game_Server điều khiển, định nghĩa trong `shared/data/monsters.ts`.
- **Zone**: Vùng bản đồ có tập quái, cấp quái và nhiệm vụ riêng.
- **Quest_System**: Thành phần của Game_Server quản lý nhận, theo dõi và trả nhiệm vụ.
- **Loot_System**: Thành phần của Game_Server sinh và phân phối đồ rơi.
- **Ground_Drop**: Vật phẩm hoặc vàng nằm trên mặt đất, có chủ nhặt trước và thời gian tồn tại.
- **Sect_Resource**: Tài nguyên riêng của một môn phái (Kiếm Ý, Phật Lực, Hồn Lực, Huyết Khí, Linh Phù, Thủy Ý) mà kỹ năng của phái tạo ra hoặc tiêu hao.
- **Deployable**: Vật thể do kỹ năng đặt xuống đất (trận pháp, cờ, bùa) có vị trí, bán kính, hiệu ứng và thời gian tồn tại.
- **Summon**: Thực thể chiến đấu do kỹ năng triệu hồi, thuộc về một Player, do Game_Server điều khiển.
- **Karma**: Điểm sát khí của Player, tăng khi giết người chơi vô tội, giảm theo thời gian.
- **Innocent_Player**: Player không bật PK và không đang trong trạng thái bị khiêu chiến theo luật PK hiện có.
- **Auto_Approach**: Việc Game_Server tự di chuyển Player tới tầm đánh của mục tiêu theo yêu cầu của Player.
- **Collider**: Khối va chạm trong `shared/structures.ts`.
- **Balance_Table**: Bảng số liệu cân bằng (kinh nghiệm, tỉ lệ cường hóa, giá, rơi đồ) nằm trong `shared/`.
- **Save_Data**: Dữ liệu nhân vật lưu trong SQLite (cột `data` của bảng `characters`).
- **Server_Time**: Giờ đồng hồ thật của Game_Server theo múi giờ cấu hình, dùng cho mọi lịch theo giờ.
- **World_Boss**: Monster thủ lĩnh cấp thế giới xuất hiện theo Boss_Schedule, cho nhiều Player cùng đánh.
- **Boss_Schedule**: Bảng khai báo trong `shared/data/` gồm boss, Zone, vị trí và các mốc Server_Time xuất hiện.
- **Boss_System**: Thành phần của Game_Server quản lý Boss_Schedule, thông báo, vòng đời World_Boss và chia thưởng.
- **Contribution**: Điểm đóng góp của một Player vào trận World_Boss, tính từ sát thương, hồi máu hữu hiệu và sát thương chịu thay.
- **Daily_Quest**: Nhiệm vụ hằng ngày có mục tiêu đếm được (giết quái, thu thập, đánh World_Boss, thắng PvP), làm mới ở Daily_Reset.
- **Daily_Reset**: Mốc Server_Time mỗi ngày khi Daily_Quest và giới hạn theo ngày được làm mới.
- **Achievement**: Thành tựu có điều kiện đếm được hoặc mốc trạng thái, cấp phần thưởng và có thể kèm Title khi đạt.
- **Achievement_System**: Thành phần của Game_Server theo dõi tiến độ, cấp Achievement và Title.
- **Title**: Danh hiệu mở bằng Achievement, hiển thị trên bảng tên của Player khi được bật.
- **Mount**: Thú cưỡi tăng tốc chạy trên mặt đất, khác ngự kiếm.
- **Spirit_Pet**: Linh thú đi theo Player, không chiến đấu, không bị chọn làm mục tiêu, cộng chỉ số và có một kỹ năng hỗ trợ, có cấp và kinh nghiệm riêng. Spirit_Pet khác Summon ở Yêu cầu 3: Summon tạm thời, chiến đấu và bị đánh được.
- **Dao_Path**: Nhánh Đạo của một môn phái, gồm 3 kỹ năng Đạo (2 kỹ năng thường và 1 tuyệt kỹ), khai báo trong dữ liệu phái.
- **Skill_Point**: Điểm kỹ năng Player nhận khi lên cấp, dùng để nâng Skill_Level.
- **Skill_Level**: Cấp của một kỹ năng đã mở (1 đến 10), quyết định hệ số và hồi chiêu thực tế.
- **Skill_System**: Thành phần của Game_Server quản lý chọn Dao_Path, nâng Skill_Level và đặt lại Skill_Point.
- **Tay_Tuy_Dan**: Vật phẩm "Tẩy Tủy Đan" dùng để đổi Dao_Path.
- **Schema_Migration**: Bước nâng cấp lược đồ SQLite trong `server/db.ts`, chạy theo `PRAGMA user_version` và sao lưu file cơ sở dữ liệu trước khi chạy.

## Requirements

### Requirement 1: Mở rộng nội dung đến cấp 60

**User Story:** As a Player, I want content that covers levels 13 to 60, so that I do not run out of things to do soon after reaching level 12.

#### Acceptance Criteria

1. THE Game_Server SHALL cung cấp tối thiểu 8 Zone, trong đó mỗi cảnh giới (Luyện Khí, Trúc Cơ, Kim Đan, Nguyên Anh) có ít nhất 2 Zone dành cho cấp trong khoảng cảnh giới đó.
2. THE Game_Server SHALL cung cấp tối thiểu 14 loại Monster mới, mỗi loại có chỉ số theo cấp, bảng rơi đồ và model client riêng hoặc biến thể màu của model sẵn có.
3. THE Game_Server SHALL cung cấp ít nhất một thủ lĩnh Zone cho mỗi cảnh giới từ Trúc Cơ trở đi.
4. THE Quest_System SHALL cung cấp tối thiểu 40 nhiệm vụ chính và nhánh phủ cấp 13 đến 60, mỗi nhiệm vụ có điều kiện cấp, nhiệm vụ tiên quyết, mục tiêu và phần thưởng.
5. WHEN Player hoàn thành nhiệm vụ cuối của một Zone, THE Quest_System SHALL mở nhiệm vụ đầu của Zone kế tiếp.
6. WHEN Player ở cấp 60, THE Game_Server SHALL ngừng cộng kinh nghiệm và hiển thị trạng thái đã đạt cấp tối đa.
7. THE Game_Server SHALL cung cấp trang bị bậc 4 đến bậc 6 cho mỗi ô trang bị và mỗi môn phái, kèm điều kiện cấp tương ứng.
8. THE Game_Server SHALL cung cấp công thức chế tạo cho các bậc trang bị và đan dược mới.
9. WHEN Player chưa đủ cấp mở kỹ năng, THE Game_Server SHALL mở kỹ năng mới của môn phái theo các mốc cấp từ 21 đến 60.
10. THE Game_Server SHALL đặt vùng sinh quái mới trên địa hình cạn, được kiểm thử tự động xác nhận không nằm trong nước và không nằm trong Collider.
11. THE Game_Client SHALL hiển thị mọi Zone mới với địa hình và vật thể đã dựng, đạt tối thiểu 30 khung hình/giây ở chất lượng đồ họa Thấp.

### Requirement 2: Cơ chế riêng của từng môn phái

**User Story:** As a Player, I want each sect to play with its own mechanic, so that choosing a sect changes how I fight and not only which numbers I use.

#### Acceptance Criteria

1. THE Game_Server SHALL cung cấp một Sect_Resource riêng cho mỗi trong 6 môn phái, với giá trị tối thiểu 0, giá trị tối đa khai báo trong dữ liệu phái và quy tắc tăng giảm khai báo trong dữ liệu phái.
2. WHEN Player dùng kỹ năng có hiệu ứng tạo Sect_Resource, THE Game_Server SHALL cộng lượng tài nguyên khai báo trong kỹ năng cho Player đó, không vượt giá trị tối đa.
3. WHEN Player dùng kỹ năng có điều kiện tiêu hao Sect_Resource, THE Game_Server SHALL trừ lượng khai báo và áp dụng hiệu ứng tăng cường của kỹ năng.
4. IF Player dùng kỹ năng cần Sect_Resource mà tài nguyên không đủ, THEN THE Game_Server SHALL từ chối kỹ năng và gửi thông báo nêu rõ tên tài nguyên còn thiếu.
5. WHILE Player ngoài giao tranh, THE Game_Server SHALL giảm Sect_Resource của Player theo tốc độ khai báo trong dữ liệu phái.
6. WHEN Player đặt một Deployable bằng kỹ năng, THE Game_Server SHALL tạo Deployable tại vị trí được chọn trong tầm kỹ năng, áp dụng hiệu ứng lên đơn vị trong bán kính theo từng nhịp, và xóa Deployable khi hết thời gian tồn tại.
7. THE Game_Server SHALL giới hạn số Deployable đang tồn tại của mỗi Player theo giá trị khai báo trong dữ liệu phái.
8. IF Player đặt Deployable khi đã đạt giới hạn, THEN THE Game_Server SHALL xóa Deployable cũ nhất của Player đó trước khi tạo Deployable mới.
9. WHEN Player thoát game hoặc chết, THE Game_Server SHALL xóa mọi Deployable của Player đó.
10. THE Game_Server SHALL tính mọi hiệu ứng của Sect_Resource và Deployable trong mô phỏng của Game_Server, không dựa vào dữ liệu Game_Client gửi.
11. THE Game_Client SHALL hiển thị Sect_Resource của Player trên HUD và hiển thị Deployable bằng hiệu ứng hình ảnh trùng bán kính tác dụng.
12. WHERE kỹ năng khai báo hiệu ứng theo Sect_Resource, THE Game_Server SHALL thể hiện mô tả kỹ năng gửi cho Game_Client khớp với giá trị thực tế dùng trong tính toán.
13. THE Game_Server SHALL lưu Sect_Resource trong Save_Data sao cho tải lại nhân vật cho giá trị bằng giá trị đã lưu, trừ phần suy giảm theo thời gian ngoài giao tranh.

### Requirement 3: Triệu hồi thật

**User Story:** As a U Minh or Huyết Ảnh Player, I want real summons, so that Chiêu Hồn and Phân Thân work as their names say.

#### Acceptance Criteria

1. WHEN Player dùng kỹ năng Chiêu Hồn, THE Game_Server SHALL tạo một Summon hồn ma thuộc Player đó với chỉ số suy ra từ chỉ số và cấp của Player.
2. WHEN Player dùng kỹ năng Phân Thân, THE Game_Server SHALL tạo một Summon phân thân thuộc Player đó với chỉ số suy ra từ chỉ số và cấp của Player.
3. THE Game_Server SHALL giới hạn số Summon đồng thời của mỗi Player theo giá trị khai báo trong kỹ năng.
4. WHILE Summon còn sống, THE Game_Server SHALL điều khiển Summon theo quy tắc: đi theo chủ khi chủ di chuyển, tấn công mục tiêu của chủ hoặc kẻ đang đánh chủ, và quay về cạnh chủ khi khoảng cách tới chủ vượt 30 m.
5. WHEN thời gian tồn tại của Summon kết thúc, THE Game_Server SHALL xóa Summon và gửi sự kiện biến mất cho Game_Client.
6. WHEN Player chết, thoát game hoặc về chọn nhân vật, THE Game_Server SHALL xóa mọi Summon của Player đó.
7. WHEN Summon bị tiêu diệt, THE Game_Server SHALL gửi sự kiện chết cho Game_Client và không phát kinh nghiệm hay đồ rơi.
8. WHEN Summon gây sát thương làm Monster chết, THE Game_Server SHALL tính kinh nghiệm, tiến độ nhiệm vụ và đồ rơi như thể chủ của Summon là người hạ quái.
9. THE Game_Server SHALL áp dụng luật thù địch và vùng an toàn cho Summon giống như áp dụng cho chủ của Summon.
10. IF Summon của Player A tấn công Player B trong trường hợp luật PK không cho phép A tấn công B, THEN THE Game_Server SHALL từ chối đòn đánh đó.
11. THE Game_Client SHALL hiển thị Summon với model, thanh máu và tên có ghi tên chủ, và cho phép chọn Summon làm mục tiêu.
12. THE Game_Server SHALL loại Summon khỏi giới hạn thực thể trong snapshot theo bán kính 200 m giống các đơn vị khác.

### Requirement 4: Đồ rơi dưới đất, không mất đồ

**User Story:** As a Player, I want loot to drop on the ground when my bag is full, so that I never silently lose items.

#### Acceptance Criteria

1. WHEN Monster chết, THE Loot_System SHALL tạo Ground_Drop tại vị trí Monster cho mỗi vật phẩm và khoản vàng rơi ra.
2. THE Loot_System SHALL gán cho mỗi Ground_Drop một chủ nhặt trước (người hạ quái hoặc người gây thù nhiều nhất, hoặc theo quy tắc tổ đội ở tiêu chí 7) trong 30 giây đầu.
3. WHEN 30 giây trôi qua kể từ lúc tạo Ground_Drop, THE Loot_System SHALL cho phép mọi Player nhặt Ground_Drop đó.
4. WHEN Ground_Drop tồn tại 120 giây, THE Loot_System SHALL xóa Ground_Drop đó.
5. WHEN Player có quyền nhặt gửi yêu cầu nhặt Ground_Drop trong khoảng cách 4 m, THE Game_Server SHALL chuyển vật phẩm vào túi Player và xóa Ground_Drop.
6. IF túi Player không đủ chỗ cho vật phẩm khi nhặt, THEN THE Game_Server SHALL giữ nguyên Ground_Drop trên đất và gửi thông báo "Túi đầy".
7. WHILE Player thuộc tổ đội, THE Loot_System SHALL chia quyền nhặt vật phẩm cho thành viên tổ đội gần Monster trong 100 m theo thứ tự lượt luân phiên.
8. WHEN vàng rơi ra, THE Loot_System SHALL chia vàng đều cho các thành viên tổ đội trong 100 m và cộng thẳng vào Player không qua túi.
9. WHERE vật phẩm nhiệm vụ rơi, THE Loot_System SHALL tạo Ground_Drop riêng chỉ nhìn thấy và nhặt được bởi Player đang cần vật phẩm đó.
10. THE Game_Client SHALL hiển thị Ground_Drop trong thế giới với tên vật phẩm, màu theo độ hiếm, và cho phép nhặt bằng click chuột hoặc phím nhặt.
11. THE Game_Server SHALL đảm bảo mỗi Ground_Drop chỉ nhặt được đúng một lần, kể cả khi hai Player gửi yêu cầu nhặt trong cùng một tick.
12. THE Game_Server SHALL gửi Ground_Drop cho Game_Client chỉ trong bán kính 60 m quanh Player.
13. WHEN Player chết do Monster, THE Game_Server SHALL giữ nguyên túi đồ và trang bị của Player đó.
14. WHEN Player thoát game, THE Game_Server SHALL không lưu Ground_Drop và không phát sinh mất đồ của Player.

### Requirement 5: Hình phạt PK

**User Story:** As a Player, I want killing innocent players to carry a cost, so that PK is not free.

#### Acceptance Criteria

1. WHEN Player giết một Innocent_Player ngoài vùng an toàn, THE Game_Server SHALL cộng Karma cho kẻ giết theo giá trị khai báo trong Balance_Table.
2. THE Game_Server SHALL giảm Karma của mỗi Player 1 điểm cho mỗi 60 giây thời gian trực tuyến, tối thiểu 0.
3. WHILE Karma của Player lớn hơn 0, THE Game_Client SHALL hiển thị tên Player đó theo màu thể hiện mức Karma (vàng, cam, đỏ theo ngưỡng khai báo).
4. WHEN Player có Karma từ ngưỡng đỏ trở lên chết do một Player khác, THE Game_Server SHALL làm rơi ngẫu nhiên tối đa 2 vật phẩm chưa mặc trong túi (không phải vật phẩm nhiệm vụ) thành Ground_Drop tại chỗ chết, và làm rơi một phần vàng theo tỉ lệ khai báo trong Balance_Table.
5. WHEN Player có Karma từ ngưỡng đỏ trở lên chết, THE Game_Server SHALL trừ kinh nghiệm theo tỉ lệ khai báo trong Balance_Table, không để cấp giảm.
6. WHEN Player giết Player đang có Karma lớn hơn 0, THE Game_Server SHALL không cộng Karma cho kẻ giết.
7. WHEN Player giết Player khác do cả hai cùng bật PK và cùng chủ động đánh nhau, THE Game_Server SHALL không coi nạn nhân là Innocent_Player.
8. IF Player có Karma từ ngưỡng đỏ trở lên, THEN THE Game_Server SHALL từ chối Player đó vào vùng an toàn quảng trường cho tới khi Karma xuống dưới ngưỡng đỏ.
9. THE Game_Server SHALL lưu Karma trong Save_Data và khôi phục khi nạp nhân vật.
10. THE Game_Server SHALL ghi log mỗi lần cộng Karma và mỗi lần rơi đồ do PK, kèm id nhân vật của kẻ giết và nạn nhân.
11. THE Game_Server SHALL không áp dụng hình phạt Karma cho cùng một cặp kẻ giết và nạn nhân quá một lần trong 10 phút.
12. WHILE Player thuộc cùng tổ đội hoặc cùng bang với nhau, THE Game_Server SHALL tiếp tục từ chối mọi đòn đánh giữa các Player đó theo luật hiện có.

### Requirement 6: Rà soát và cân bằng số liệu

**User Story:** As a designer, I want a single reviewed balance table, so that experience, enhancement odds and prices fit content from level 1 to 60.

#### Acceptance Criteria

1. THE Game_Server SHALL đọc mọi hằng số cân bằng (đường kinh nghiệm, tỉ lệ và chi phí cường hóa, giá mua bán, tỉ lệ rơi đồ, hình phạt Karma) từ `shared/` thay vì mã hóa trong logic.
2. THE Balance_Table SHALL xác định đường kinh nghiệm sao cho thời gian lên cấp ước tính (đã cho phép chênh lệch ±20%) nằm trong khoảng mục tiêu khai báo cho từng cảnh giới.
3. THE Balance_Table SHALL xác định kinh nghiệm quái và phần thưởng nhiệm vụ sao cho một Player làm hết nhiệm vụ của một Zone đạt ít nhất 60% kinh nghiệm cần để qua Zone kế tiếp.
4. THE Balance_Table SHALL xác định giá mua và giá bán vật phẩm sao cho giá bán không vượt giá mua, và tổng vàng kiếm được trong một Zone đủ mua đan dược và nâng cấp trang bị của bậc tương ứng.
5. THE Balance_Table SHALL xác định tỉ lệ và chi phí cường hóa cho +1 đến +10 trên mọi bậc trang bị, kèm bảng giá trị kỳ vọng số lần thử và tổng chi phí tới từng cấp.
6. THE Game_Server SHALL có kiểm thử tự động xác nhận mỗi Monster đồng cấp gây và nhận sát thương trong khoảng khai báo (số đòn để hạ quái thường, số đòn để quái hạ Player) cho mỗi môn phái ở các mốc cấp 10, 20, 30, 40, 50, 60.
7. THE Game_Server SHALL có kiểm thử tự động xác nhận không môn phái nào có sát thương mỗi giây trung bình lệch quá 25% so với trung bình của 6 phái ở cùng cấp.
8. THE Game_Server SHALL có công cụ dòng lệnh in bảng cân bằng (kinh nghiệm theo cấp, thời gian ước tính, chi phí cường hóa) để người thiết kế rà soát.
9. IF dữ liệu cân bằng khai báo giá trị âm, không phải số hữu hạn hoặc không tăng dần theo cấp ở những bảng yêu cầu tăng dần, THEN THE Game_Server SHALL báo lỗi khi chạy kiểm thử dữ liệu.
10. WHEN số liệu cân bằng thay đổi, THE Game_Server SHALL giữ nguyên cấp và vật phẩm của nhân vật đã lưu.

### Requirement 7: Tự chạy tới mục tiêu

**User Story:** As a Player, I want my character to run into range after I click an enemy, so that I do not have to position manually.

#### Acceptance Criteria

1. WHEN Player click chuột phải vào kẻ địch ngoài tầm đánh, THE Game_Server SHALL đặt kẻ địch đó làm mục tiêu, bật đánh thường và thực hiện Auto_Approach tới tầm đánh thường của Player.
2. WHEN Player dùng kỹ năng lên mục tiêu ngoài tầm kỹ năng, THE Game_Server SHALL thực hiện Auto_Approach tới tầm kỹ năng rồi tung kỹ năng đó nếu hồi chiêu và linh lực còn đủ.
3. WHILE Auto_Approach đang chạy, THE Game_Server SHALL di chuyển Player bằng cùng mô phỏng di chuyển của `shared/movement.ts` và cùng tốc độ như khi Player tự chạy.
4. WHEN Player gửi bất kỳ input di chuyển nào trong lúc Auto_Approach, THE Game_Server SHALL hủy Auto_Approach.
5. WHEN Player bị choáng hoặc bị trói, THE Game_Server SHALL tạm dừng Auto_Approach cho tới khi hiệu ứng kết thúc.
6. IF mục tiêu chết, biến mất hoặc rời tầm nhìn 200 m, THEN THE Game_Server SHALL hủy Auto_Approach và thông báo cho Game_Client.
7. IF Player vào vùng an toàn trong khi mục tiêu là kẻ địch không đánh được tại đó, THEN THE Game_Server SHALL hủy Auto_Approach và đánh thường.
8. IF không có đường đi tới tầm đánh trong 5 giây (do vật cản hoặc địa hình), THEN THE Game_Server SHALL hủy Auto_Approach và gửi thông báo "Không tới được mục tiêu".
9. WHEN Player click trái vào kẻ địch, THE Game_Client SHALL chỉ chọn mục tiêu và không tự di chuyển.
10. WHEN Player click vào NPC ngoài tầm nói chuyện 6 m, THE Game_Server SHALL thực hiện Auto_Approach tới tầm nói chuyện rồi mở hội thoại.
11. THE Game_Client SHALL hiển thị nhân vật đang chạy với animation chạy và hiển thị Auto_Approach bằng đường tới mục tiêu hoặc dấu hiệu tương đương trong Game_Client.
12. WHILE Player đang ngự kiếm, THE Game_Server SHALL từ chối Auto_Approach tới kẻ địch mặt đất và thông báo cho Player.

### Requirement 8: Va chạm với cây, công trình và camera

**User Story:** As a Player, I want trees and buildings to block me and the camera, so that the world feels solid.

#### Acceptance Criteria

1. THE Game_Server SHALL dùng Collider cho mọi công trình quảng trường hiện có trong `shared/structures.ts` (đã có), và kiểm thử tự động SHALL xác nhận mỗi Collider chặn Player đi xuyên theo cả hai hướng.
2. THE Game_Server SHALL tạo Collider hình tròn cho mỗi cây thân cứng (thông, trúc, cây lớn) và vật thể cứng khác (đá lớn, cột, tường) được dựng ở ngoài quảng trường, với bán kính theo thân cây.
3. THE Game_Client SHALL lấy vị trí và bán kính cây từ cùng nguồn dữ liệu sinh ra Collider của Game_Server, sao cho vị trí cây dựng hình và vị trí Collider trùng nhau.
4. WHEN Player đi vào Collider, THE Game_Server SHALL đẩy Player ra theo pháp tuyến để Player trượt dọc vật thể, và Game_Client dự đoán kết quả trùng với Game_Server.
5. WHILE Player di chuyển trong Zone có nhiều cây, THE Game_Server SHALL xử lý va chạm trong thời gian tick ngân sách: tối đa 0,5 ms cho mỗi Player mỗi tick ở 100 Player trực tuyến.
6. THE Game_Server SHALL đặt Monster sinh ra và điểm hồi sinh ở vị trí không nằm trong Collider.
7. WHEN Monster di chuyển vào Collider, THE Game_Server SHALL đẩy Monster ra theo cách giống Player để Monster không đi xuyên cây và công trình.
8. IF Monster bị kẹt không tiến được tới mục tiêu quá 3 giây, THEN THE Game_Server SHALL cho Monster đổi hướng hoặc quay về điểm sinh.
9. WHEN đường thẳng từ điểm nhìn của Player tới camera cắt Collider, THE Game_Client SHALL đưa camera về phía Player ngay trước điểm cắt, không nhỏ hơn khoảng cách tối thiểu 1,5 m.
10. WHILE camera ở khoảng cách tối thiểu 1,5 m mà vẫn bị Collider che, THE Game_Client SHALL làm mờ công trình hoặc cây che khuất Player.
11. WHEN Player nhảy hoặc ngự kiếm, THE Game_Server SHALL so chiều cao chân Player với khoảng bottom và top của Collider để cho phép bay qua phía trên và đáp lên mặt có cờ `floor`.
12. THE Game_Client SHALL không để camera chui vào trong Collider trong mọi góc xoay và mức zoom.

### Requirement 9: Boss thế giới theo giờ

**User Story:** As a Player, I want world bosses that appear on a fixed schedule and reward everyone who helps, so that many players gather to fight together and no single player can keep the boss to themselves.

#### Acceptance Criteria

1. THE Boss_System SHALL đọc danh sách World_Boss, Zone, vị trí xuất hiện, cấp, bảng thưởng và các mốc Server_Time từ Boss_Schedule trong `shared/data/`.
2. THE Boss_Schedule SHALL khai báo 4 World_Boss, mỗi cảnh giới 1 World_Boss ở cấp 15, 30, 45 và 60, mỗi World_Boss xuất hiện 2 lần mỗi ngày theo các mốc trong bảng con số đề xuất.
3. WHEN Server_Time còn 10 phút, 5 phút và 1 phút tới một mốc xuất hiện, THE Boss_System SHALL gửi thông báo toàn server nêu tên World_Boss, tên Zone và thời gian còn lại.
4. WHEN Server_Time tới một mốc xuất hiện, THE Boss_System SHALL tạo World_Boss tại vị trí khai báo và gửi thông báo toàn server rằng World_Boss đã xuất hiện.
5. IF World_Boss của cùng mục lịch vẫn còn sống khi tới mốc xuất hiện tiếp theo, THEN THE Boss_System SHALL giữ World_Boss hiện tại và bỏ qua lần tạo mới.
6. WHEN World_Boss tồn tại đủ 30 phút mà chưa bị hạ, THE Boss_System SHALL xóa World_Boss, gửi thông báo toàn server rằng World_Boss đã rời đi, và không phát thưởng.
7. WHEN Game_Server khởi động lại trong khoảng tồn tại của một mốc xuất hiện, THE Boss_System SHALL tạo lại World_Boss với thời gian tồn tại còn lại tính từ mốc xuất hiện, trừ khi World_Boss của mốc đó đã bị hạ.
8. WHILE World_Boss còn sống, THE Boss_System SHALL ghi Contribution cho mỗi Player bằng tổng sát thương gây lên World_Boss, cộng hồi máu hữu hiệu lên Player đang có Contribution lớn hơn 0, cộng 0,5 lần sát thương World_Boss gây lên Player đó.
9. WHEN Summon gây sát thương lên World_Boss, THE Boss_System SHALL cộng sát thương đó vào Contribution của chủ Summon.
10. THE Boss_System SHALL cho mọi Player đánh được World_Boss theo luật thù địch hiện có, không gán quyền sở hữu World_Boss cho Player, tổ đội hay bang hội đánh trước.
11. WHEN World_Boss bị hạ, THE Boss_System SHALL xếp hạng Player theo Contribution và phát thưởng theo 3 bậc: hạng 1 đến 3, hạng 4 đến 10, các hạng còn lại.
12. THE Boss_System SHALL chỉ phát thưởng cho Player có Contribution từ 0,5% HP tối đa của World_Boss trở lên.
13. WHEN World_Boss bị hạ, THE Boss_System SHALL tính thưởng cho từng Player đủ điều kiện độc lập với người ra đòn cuối và độc lập với tổ đội.
14. WHEN World_Boss bị hạ, THE Loot_System SHALL quay bảng đồ hiếm riêng cho từng Player đủ điều kiện theo tỉ lệ của bậc thưởng, và tạo Ground_Drop riêng chỉ Player đó nhìn thấy và nhặt được.
15. IF Player đã nhận thưởng World_Boss 2 lần trong cùng ngày (tính theo Daily_Reset), THEN THE Boss_System SHALL không phát thêm thưởng cho Player đó và gửi thông báo đã đạt giới hạn ngày.
16. IF Player có cấp thấp hơn cấp tối thiểu của cảnh giới World_Boss, THEN THE Boss_System SHALL không phát thưởng cho Player đó.
17. IF Player có cấp cao hơn cấp World_Boss quá 10 cấp, THEN THE Boss_System SHALL chỉ phát phần thưởng vàng cho Player đó.
18. IF Player không gây Contribution trong 60 giây hoặc ở xa World_Boss quá 100 m, THEN THE Boss_System SHALL xóa Contribution của Player đó.
19. IF World_Boss bị kéo ra xa điểm xuất hiện quá 40 m, THEN THE Boss_System SHALL đưa World_Boss về điểm xuất hiện, giữ nguyên HP hiện có và giữ nguyên Contribution đã ghi.
20. THE Game_Client SHALL hiển thị thanh máu lớn của World_Boss cho Player trong bán kính 200 m, kèm bảng xếp hạng Contribution 10 hạng đầu và hạng của chính Player.
21. THE Game_Client SHALL hiển thị lịch World_Boss trong ngày kèm thời gian còn lại tới lần xuất hiện kế tiếp, lấy từ dữ liệu Game_Server gửi.
22. THE Game_Server SHALL ghi log mỗi lần World_Boss xuất hiện, bị hạ, rời đi, và mỗi phần thưởng phát ra kèm id nhân vật và Contribution.

### Requirement 10: Nhiệm vụ hằng ngày và thành tựu

**User Story:** As a Player, I want daily tasks and long-term achievements with titles, so that I have a reason to log in every day and goals to work toward.

#### Acceptance Criteria

1. THE Quest_System SHALL đọc bộ Daily_Quest (mục tiêu, số lượng, cảnh giới áp dụng, phần thưởng) từ `shared/data/`.
2. WHEN Server_Time qua mốc Daily_Reset 05:00, THE Quest_System SHALL cấp cho mỗi Player từ cấp 10 trở lên 5 Daily_Quest mới chọn từ bộ Daily_Quest của cảnh giới hiện tại, và xóa Daily_Quest chưa hoàn thành của ngày trước.
3. WHEN Player nạp nhân vật sau một mốc Daily_Reset mà Player chưa nhận danh sách của ngày đó, THE Quest_System SHALL cấp danh sách Daily_Quest của ngày hiện tại cho Player đó.
4. THE Quest_System SHALL cho mỗi Daily_Quest hoàn thành 1 lần trong ngày.
5. THE Quest_System SHALL hỗ trợ các loại mục tiêu Daily_Quest: giết số lượng Monster thuộc loại khai báo, thu thập số lượng vật phẩm, tham gia hạ World_Boss với Contribution đủ điều kiện, thắng PvP.
6. WHEN Player giết một Player khác không phải Innocent_Player, hoặc giết đối thủ trong trận chiến bang, THE Quest_System SHALL tính 1 lần thắng PvP cho Daily_Quest.
7. IF Player giết cùng một nạn nhân nhiều lần trong 10 phút, THEN THE Quest_System SHALL chỉ tính lần thắng PvP đầu tiên trong 10 phút đó.
8. WHEN Player hoàn thành một Daily_Quest, THE Quest_System SHALL phát kinh nghiệm bằng 8% kinh nghiệm cần để lên cấp kế tiếp và số vàng bằng 50 nhân cấp Player.
9. WHEN Player hoàn thành đủ 5 Daily_Quest trong ngày, THE Quest_System SHALL phát 1 rương ngày theo cảnh giới của Player.
10. IF túi Player không đủ chỗ cho vật phẩm thưởng của Daily_Quest hoặc Achievement, THEN THE Game_Server SHALL tạo Ground_Drop riêng của Player đó tại chỗ đứng và gửi thông báo "Túi đầy".
11. THE Achievement_System SHALL đọc danh sách Achievement (điều kiện, ngưỡng, phần thưởng, Title kèm theo) từ `shared/data/`, gồm tối thiểu 30 Achievement thuộc các nhóm: mốc cấp, số Monster đã hạ, mốc cường hóa, bang hội, World_Boss, nhiệm vụ, Daily_Quest.
12. WHEN tiến độ của Player đạt ngưỡng một Achievement, THE Achievement_System SHALL cấp Achievement đó 1 lần, phát phần thưởng, mở Title kèm theo và gửi thông báo cho Player.
13. WHEN Player nạp nhân vật, THE Achievement_System SHALL kiểm tra các Achievement dựa trên trạng thái hiện có (cấp, mốc cường hóa của trang bị đang mặc, bang hội) và cấp bù những Achievement đã đủ điều kiện.
14. WHEN Player chọn một Title đã mở, THE Game_Server SHALL đặt Title đó làm danh hiệu đang bật và gửi Title cho mọi Game_Client trong bán kính 200 m.
15. IF Player yêu cầu bật Title chưa mở, THEN THE Game_Server SHALL từ chối yêu cầu và gửi thông báo cho Player.
16. THE Game_Server SHALL cho mỗi Player bật tối đa 1 Title cùng lúc và cho phép tắt Title.
17. THE Game_Server SHALL dùng Title chỉ để hiển thị, không cộng chỉ số chiến đấu.
18. THE Game_Client SHALL hiển thị Title đang bật trên bảng tên phía trên tên Player.
19. THE Game_Client SHALL hiển thị cửa sổ Daily_Quest (tiến độ, phần thưởng, thời gian tới Daily_Reset kế tiếp) và cửa sổ Achievement (đã đạt, tiến độ chưa đạt, Title đã mở).
20. THE Game_Server SHALL tính mọi tiến độ Daily_Quest và Achievement từ sự kiện trong mô phỏng của Game_Server, không dựa vào số liệu Game_Client gửi.

### Requirement 11: Thú cưỡi và linh thú

**User Story:** As a Player, I want a mount to travel faster on the ground and a spirit pet that follows and supports me, so that travel is quicker and my character grows in another way.

#### Acceptance Criteria

1. THE Game_Server SHALL đọc danh sách Mount (tên, độ hiếm, tốc chạy cộng thêm, model) và Spirit_Pet (tên, chỉ số cộng theo cấp, kỹ năng hỗ trợ, model) từ `shared/data/`.
2. THE Game_Server SHALL cung cấp Mount và Spirit_Pet qua phần thưởng nhiệm vụ, đồ rơi World_Boss và công thức chế tạo, mỗi nguồn có ít nhất 1 Mount và 1 Spirit_Pet.
3. WHEN Player từ cấp 10 trở lên yêu cầu lên một Mount đang sở hữu, THE Game_Server SHALL bắt đầu vận công 1,5 giây rồi đặt Player vào trạng thái đang cưỡi Mount đó.
4. IF Player yêu cầu lên Mount khi đang giao tranh trong 6 giây gần nhất, đang ngự kiếm, đang ở dưới nước, đang chết hoặc đang bị khống chế, THEN THE Game_Server SHALL từ chối yêu cầu và gửi thông báo nêu lý do.
5. WHILE Player đang cưỡi Mount trên mặt đất, THE Game_Server SHALL tăng tốc chạy của Player theo phần trăm khai báo của Mount (40% thường, 60% hiếm, 80% truyền thuyết) qua cùng mô phỏng di chuyển của `shared/movement.ts`, và Game_Client dự đoán cùng tốc độ.
6. WHEN Player đang cưỡi Mount nhận sát thương, dùng kỹ năng, đánh thường, bắt đầu ngự kiếm, xuống nước hoặc bị khống chế, THE Game_Server SHALL cho Player xuống Mount ngay trong tick đó.
7. WHEN Player bị buộc xuống Mount do nhận sát thương hoặc bị khống chế, THE Game_Server SHALL từ chối lên Mount lại trong 3 giây.
8. WHEN Player yêu cầu xuống Mount, THE Game_Server SHALL cho Player xuống Mount ngay.
9. THE Game_Server SHALL dùng tốc độ ngự kiếm hiện có cho Player đang ngự kiếm, không cộng tốc chạy của Mount.
10. THE Game_Client SHALL hiển thị Player đang cưỡi Mount bằng model Mount và tư thế ngồi cho mọi Game_Client trong bán kính 200 m.
11. WHEN Player từ cấp 15 trở lên chọn một Spirit_Pet đang sở hữu để đi theo, THE Game_Server SHALL đặt Spirit_Pet đó đi theo Player và cất Spirit_Pet đang đi theo trước đó.
12. THE Game_Server SHALL cho mỗi Player có tối đa 1 Spirit_Pet đi theo và tối đa 10 Spirit_Pet trong kho.
13. IF Player nhận Spirit_Pet mới khi kho đã có 10 Spirit_Pet, THEN THE Game_Server SHALL giữ Spirit_Pet ở dạng vật phẩm trong túi và gửi thông báo kho linh thú đầy.
14. WHILE Spirit_Pet đi theo Player, THE Game_Server SHALL cộng chỉ số khai báo theo cấp của Spirit_Pet vào chỉ số chiến đấu của Player.
15. WHILE Spirit_Pet đi theo Player, THE Game_Server SHALL kích hoạt kỹ năng hỗ trợ của Spirit_Pet theo điều kiện khai báo (ví dụ HP chủ dưới 30%) với hồi chiêu từ 30 giây trở lên.
16. THE Game_Server SHALL giữ Spirit_Pet ngoài chiến đấu: Spirit_Pet không bị chọn làm mục tiêu, không nhận sát thương, không gây sát thương và không tạo thù hận.
17. WHEN Player nhận kinh nghiệm từ Monster hoặc nhiệm vụ, THE Game_Server SHALL cộng cho Spirit_Pet đang đi theo lượng kinh nghiệm bằng 20% lượng Player nhận, không trừ kinh nghiệm của Player.
18. WHEN kinh nghiệm của Spirit_Pet đạt `petExpToNext(cấp)`, THE Game_Server SHALL tăng cấp Spirit_Pet thêm 1, tối đa bằng cấp của Player và tối đa 60.
19. WHILE cấp Spirit_Pet bằng cấp của Player, THE Game_Server SHALL ngừng cộng kinh nghiệm cho Spirit_Pet.
20. WHEN Player chết, THE Game_Server SHALL cất Spirit_Pet đang đi theo và cho Spirit_Pet đi theo lại khi Player hồi sinh.
21. THE Game_Client SHALL hiển thị Spirit_Pet đang đi theo bằng model riêng và tên có ghi tên chủ, phân biệt với Summon ở Yêu cầu 3.
22. THE Game_Client SHALL hiển thị cửa sổ Mount và Spirit_Pet gồm danh sách sở hữu, cấp và kinh nghiệm Spirit_Pet, chỉ số cộng thêm và kỹ năng hỗ trợ.

### Requirement 12: Nhánh Đạo và nâng cấp kỹ năng

**User Story:** As a Player, I want to choose a Đạo path and spend skill points on my skills, so that two players of the same sect can build their characters differently.

#### Acceptance Criteria

1. THE Game_Server SHALL đọc 3 Dao_Path cho mỗi trong 6 môn phái từ dữ liệu phái trong `shared/data/`, theo tên Đạo và tên kỹ năng trong `docs/design/01-mon-phai.md`.
2. THE Game_Server SHALL khai báo mỗi Dao_Path gồm 3 kỹ năng ở ô 6, 7 và 8, mở ở cấp 31, 38 và 46, trong đó kỹ năng ô 8 là tuyệt kỹ.
3. WHEN Player từ cấp 31 trở lên chưa có Dao_Path chọn một Dao_Path của môn phái mình, THE Skill_System SHALL ghi Dao_Path đó cho Player và mở các kỹ năng Đạo đã đủ cấp.
4. IF Player yêu cầu chọn Dao_Path khi chưa đủ cấp 31, đã có Dao_Path, hoặc Dao_Path không thuộc môn phái của Player, THEN THE Skill_System SHALL từ chối yêu cầu và gửi thông báo nêu lý do.
5. IF Player dùng kỹ năng Đạo không thuộc Dao_Path đã chọn hoặc chưa đủ cấp mở, THEN THE Game_Server SHALL từ chối kỹ năng đó.
6. WHEN Player lên cấp, THE Skill_System SHALL cộng 1 Skill_Point cho mỗi cấp tăng thêm, tổng cộng 59 Skill_Point ở cấp 60.
7. WHEN Player mở một kỹ năng mới, THE Skill_System SHALL đặt Skill_Level của kỹ năng đó bằng 1 mà không tiêu Skill_Point.
8. WHEN Player yêu cầu nâng một kỹ năng đã mở lên 1 Skill_Level, THE Skill_System SHALL trừ 1 Skill_Point và số vàng bằng 20 nhân Skill_Level mới nhân cấp Player, rồi tăng Skill_Level thêm 1.
9. IF Player yêu cầu nâng kỹ năng khi thiếu Skill_Point, thiếu vàng, Skill_Level đã đạt min(10, ceil(cấp Player / 6)), kỹ năng chưa mở hoặc kỹ năng là đòn đánh thường ô 0, THEN THE Skill_System SHALL từ chối yêu cầu và gửi thông báo nêu lý do.
10. THE Game_Server SHALL tính hệ số thực tế của hiệu ứng sát thương, hồi máu, khiên, sát thương theo thời gian và hồi máu theo thời gian bằng hệ số gốc nhân (1 + 0,04 × (Skill_Level − 1)).
11. THE Game_Server SHALL giảm hồi chiêu thực tế của kỹ năng 5% ở mỗi mốc Skill_Level 4, 7 và 10, tổng tối đa 15%.
12. THE Game_Server SHALL giữ nguyên theo Skill_Level các giá trị: thời lượng khống chế, linh lực tiêu hao, lượng Sect_Resource tạo ra hoặc tiêu hao, giới hạn Deployable và giới hạn Summon.
13. WHERE kỹ năng Đạo khai báo hiệu ứng tạo, tiêu hao hoặc tăng cường theo Sect_Resource, THE Game_Server SHALL xử lý kỹ năng Đạo đó theo cùng quy tắc của Yêu cầu 2.
14. THE Game_Server SHALL gửi cho Game_Client mô tả kỹ năng có hệ số và hồi chiêu khớp với giá trị thực tế theo Skill_Level hiện tại, và theo Sect_Resource như Yêu cầu 2.12.
15. WHEN Player dùng 1 Tay_Tuy_Dan để đổi sang Dao_Path khác của môn phái, THE Skill_System SHALL ghi Dao_Path mới, hoàn toàn bộ Skill_Point đã tiêu cho kỹ năng Đạo cũ và đặt Skill_Level của kỹ năng Đạo mới đã đủ cấp bằng 1.
16. WHEN Player yêu cầu đặt lại Skill_Point, THE Skill_System SHALL hoàn toàn bộ Skill_Point đã tiêu, đặt mọi kỹ năng đã mở về Skill_Level 1, miễn phí ở lần đặt lại đầu tiên và thu 200 nhân cấp Player vàng ở các lần sau.
17. IF Player yêu cầu đổi Dao_Path hoặc đặt lại Skill_Point khi đang giao tranh trong 6 giây gần nhất, đang vận công hoặc thiếu chi phí, THEN THE Skill_System SHALL từ chối yêu cầu và gửi thông báo nêu lý do.
18. WHEN Player đổi Dao_Path hoặc đặt lại Skill_Point, THE Game_Server SHALL xóa Deployable và Summon do kỹ năng Đạo cũ tạo ra và giữ hồi chiêu đang chạy của các kỹ năng còn dùng được.
19. THE Skill_System SHALL bảo đảm bất biến: Skill_Point chưa tiêu cộng tổng (Skill_Level − 1) của mọi kỹ năng bằng (cấp Player − 1) sau mọi thao tác chọn Đạo, nâng cấp, đổi Đạo và đặt lại.
20. THE Game_Client SHALL hiển thị cửa sổ kỹ năng gồm 3 Dao_Path của phái, kỹ năng đã mở và chưa mở kèm cấp mở, Skill_Level, Skill_Point còn lại và chi phí nâng cấp, và thanh phím tắt có 8 ô kỹ năng.

### Requirement 13: Lưu trữ và tương thích dữ liệu cho bản mở rộng

**User Story:** As an operator, I want every new system to be saved safely and old characters to load without manual fixes, so that the update can deploy over the existing database without data loss.

#### Acceptance Criteria

1. THE Game_Server SHALL lưu trạng thái mới của từng nhân vật (Daily_Quest, tiến độ và danh sách Achievement, Title đang bật, Mount và Spirit_Pet sở hữu, cấp và kinh nghiệm Spirit_Pet, Dao_Path, Skill_Point, Skill_Level, số lần đặt lại, số lần nhận thưởng World_Boss trong ngày) trong Save_Data.
2. THE Game_Server SHALL lưu trạng thái dùng chung toàn server (mốc World_Boss đã xuất hiện, đã bị hạ hoặc đã rời đi) trong bảng SQLite tạo bằng một Schema_Migration mới.
3. WHEN Game_Server chạy Schema_Migration mới trên cơ sở dữ liệu đã có dữ liệu, THE Game_Server SHALL sao lưu file cơ sở dữ liệu trước khi chạy và giữ nguyên mọi tài khoản, nhân vật, bang hội và trận chiến bang hiện có.
4. WHEN Game_Server nạp nhân vật thiếu các trường mới, THE Game_Server SHALL bổ sung giá trị mặc định: không Daily_Quest đang làm, không Achievement, không Title, không Mount, không Spirit_Pet, không Dao_Path, Skill_Level 1 cho mọi kỹ năng đã mở theo cấp, và Skill_Point chưa tiêu bằng (cấp − 1).
5. IF Save_Data chứa id Daily_Quest, Achievement, Title, Mount, Spirit_Pet, Dao_Path hoặc kỹ năng không còn trong dữ liệu `shared/data/`, THEN THE Game_Server SHALL loại bỏ mục đó khi nạp, hoàn Skill_Point đã tiêu cho kỹ năng bị loại và ghi log cảnh báo kèm id nhân vật.
6. IF Save_Data chứa Skill_Level ngoài khoảng 1 đến 10 hoặc tổng Skill_Point sai bất biến ở Yêu cầu 12.19, THEN THE Game_Server SHALL đặt lại Skill_Point của nhân vật đó về trạng thái hợp lệ, miễn phí, và ghi log cảnh báo.
7. FOR ALL nhân vật hợp lệ, THE Game_Server SHALL bảo đảm lưu rồi nạp lại cho trạng thái mới tương đương trạng thái trước khi lưu (thuộc tính khứ hồi).
8. THE Game_Server SHALL xử lý mọi yêu cầu mới từ Game_Client (chọn Đạo, nâng kỹ năng, đặt lại, lên xuống Mount, chọn Spirit_Pet, bật Title, nhận thưởng) như yêu cầu cần kiểm tra, từ chối id không tồn tại hoặc không thuộc Player, và áp dụng giới hạn tần suất input hiện có.
9. THE Game_Server SHALL có kiểm thử dữ liệu tự động xác nhận mọi id trong dữ liệu mới là duy nhất, mọi tham chiếu (kỹ năng của Dao_Path, vật phẩm thưởng, Monster của Boss_Schedule, Zone) tồn tại, và mọi con số là số hữu hạn không âm.
10. THE Game_Server SHALL tính mọi mốc Boss_Schedule và Daily_Reset theo Server_Time với múi giờ cấu hình, mặc định `Asia/Ho_Chi_Minh`.
