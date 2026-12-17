# Requirements Document

## Introduction

Tài liệu này mô tả đợt nâng cấp hình ảnh, nhân vật và NPC của game "Vân Tiêu Lục". Phạm vi gồm ba nhóm, **xếp theo thứ tự ưu tiên người dùng đã chốt**. Các yêu cầu trong tài liệu cũng xếp theo đúng thứ tự này; khi thiếu thời gian, làm xong nhóm trên rồi mới làm nhóm dưới.

| Ưu tiên | Nhóm | Yêu cầu |
|---|---|---|
| 1 (cao nhất) | Nhân vật và kỹ năng: tùy chỉnh ngoại hình, biểu cảm, bóng đổ, trang bị hiện trên người và phản ứng theo gió, vũ khí cường hóa phát sáng, animation (idle theo phái, IK chân, lên/xuống thú cưỡi và ngự kiếm) và cảm giác đòn đánh, hiệu ứng kỹ năng chia pha | 1 đến 4 và 18 |
| 2 | Đồ họa thế giới: ngày/đêm và thời tiết, địa hình nhiều lớp, nước và thác, vùng đất có kiến trúc riêng, hậu kỳ | 5 đến 9 |
| 3 | NPC: sinh hoạt theo giờ, hội thoại nhiều nhánh, NPC chức năng mới (kho đồ, dịch chuyển), xin gia nhập bang qua cửa sổ Bang hội (phím G), model NPC đa dạng | 10 đến 13 |
| Ràng buộc chung (áp cho cả ba nhóm) | Asset tự làm, ngân sách hiệu năng, lưu trữ và giao thức, showroom | 14 đến 17 |

Yêu cầu 18 (Hiệu ứng kỹ năng chỉn chu) thuộc nhóm ưu tiên 1 và đặt ngay sau Yêu cầu 4 trong tài liệu. Yêu cầu này mang số 18 để không phải đánh lại số các yêu cầu đã duyệt.

### Quan hệ với spec lối chơi `gameplay-polish-pre-deploy`

Spec này **không sửa** spec lối chơi, dùng lại thuật ngữ của spec đó (Zone, Server_Time, Mount, Spirit_Pet, Summon, Collider, Schema_Migration, Save_Data, Ground_Drop, Karma) và phụ thuộc vào các điểm sau:

- **Zone**: Yêu cầu 8 dựng kiến trúc cho các Zone do Yêu cầu 1 của spec lối chơi tạo ra (tối thiểu 8 Zone, mỗi cảnh giới 2 Zone). Spec này không tự thêm Zone chiến đấu mới.
- **Collider**: kiến trúc mới dùng `shared/structures.ts` và quy tắc va chạm, camera của Yêu cầu 8 spec lối chơi.
- **Server_Time**: lịch ngày/đêm, thời tiết và lịch NPC suy ra từ Server_Time (múi giờ cấu hình, mặc định `Asia/Ho_Chi_Minh`) như Yêu cầu 13.10 spec lối chơi.
- **Mount, Spirit_Pet, Summon**: model của các thực thể này (Yêu cầu 3, 11 spec lối chơi) tuân theo ràng buộc asset ở Yêu cầu 14 và tư thế cưỡi ở Yêu cầu 1.11 của spec này.
- **Lưu trữ và giao thức**: spec lối chơi dự kiến Schema_Migration #4 và `PROTOCOL_VERSION` = 6. Spec này dùng **Schema_Migration #5** và **`PROTOCOL_VERSION` = 7**, chỉ được phát hành sau khi #4 và phiên bản 6 đã có trong `server/db.ts` và `shared/protocol.ts`. Nếu thứ tự phát hành đổi, hai spec phải đánh lại số cho liên tiếp; bước nâng cấp đã phát hành không được sửa.
- **Karma**: Player có Karma từ ngưỡng đỏ bị từ chối dịch chuyển tới vùng an toàn, cho khớp Yêu cầu 5.8 spec lối chơi.
- **Sect_Resource, Deployable, Summon, Dao_Path, Skill_Level**: Yêu cầu 18 vẽ hiệu ứng cho các cơ chế của Yêu cầu 2, 3 và 12 spec lối chơi, không đổi luật tính toán của chúng. Hiệu ứng kỹ năng Đạo ô 6 đến 8 chỉ làm được sau khi dữ liệu Dao_Path có trong `shared/data/`.
- **Chiêu đặc biệt của quái và boss**: hiện tại `monsterSpecial` trong `server/combat.ts` gây sát thương ngay khi phát `use`. Yêu cầu 18.12 đến 18.14 thêm thời gian báo trước trên Game_Server. Đây là thay đổi lối chơi duy nhất của spec này; nếu spec lối chơi đã khai báo thời gian báo trước riêng cho boss thế giới thì dùng giá trị đó.

### Hiện trạng đã kiểm tra trong mã (để không làm lại phần đã có)

- **Model nhân vật** (`client/src/entities/characterModel.ts`, `characterParts.ts`, `characterTextures.ts`): khung xương dựng bằng code, vải biến dạng trên CPU, texture vẽ canvas, viền sáng Fresnel. API công khai: `root`, `update(dt, AnimInput, time)`, `playAttack()`, `flashHit()`.
- **Ngoại hình** (`characterLooks.ts`): kiểu `Look` đã có các tham số `hair` (8 kiểu), `hairColor`, `skin`, `eye`, `build`, `soft`, `sleeve`, `skirt`, `motif`, `extras`. Ngoại hình hiện **cố định theo môn phái** (`SECT_LOOKS`) và theo 5 kiểu NPC (`NPC_LOOKS`: elder, smith, granny, guard, healer). Người chơi chưa chọn được ngoại hình; server chưa lưu ngoại hình. Tin `char_create` (`shared/protocol.ts`, `server/lobby.ts`, `client/src/ui/login.ts`) chỉ gửi `name` và `sectId`.
- **Trang bị** (`shared/data/items.ts`): 5 ô `weapon | head | body | feet | ring`, 3 bậc (cấp 1, 6, 12) cộng vài món hiếm. Mặc đồ chưa đổi hình dáng nhân vật; vũ khí trên model cố định theo phái. Cường hóa tối đa `MAX_ENHANCE = 10` (`shared/forge.ts`), chưa có hiệu ứng phát sáng.
- **Animation**: tư thế tính trực tiếp theo trạng thái trong `CharacterModel.update` (thở, chạy, nhảy, ngự kiếm, vận công, đòn đánh, trọng thương). Chưa có pha lấy đà, dừng hình khi trúng đòn, rung camera hay trộn chuyển trạng thái có thời lượng khai báo. Mặt không có biểu cảm, đầu không nhìn theo mục tiêu, chân không bám địa hình, tư thế đứng chờ giống nhau giữa các phái, lên/xuống ngự kiếm đổi tư thế tức thì.
- **Hiệu ứng kỹ năng** (`client/src/fx/effects.ts`, `FxManager`): đã có `ParticlePool` và khoảng 35 bộ dựng (`swordQi`, `flyingSword`, `bell`, `talisman`, `lightning`, `ghostWisp`, `runeCircle`...). `game.ts` gọi `fx.playSkill(...)` một lần khi nhận sự kiện `use`, vẽ `castCircle` khi nhận `cast`; trường `fx` của `SkillDef` chỉ có 9 loại (`slash`, `heavy_slash`, `bolt`, `ring`, `heal`, `shield`, `dash`, `buff`, `stun`). Hiệu ứng chưa chia pha, chưa đổi theo Skill_Level hay Dao_Path, hiệu ứng trúng chưa phân biệt bạo kích, khiên, né. Âm thanh (`client/src/audio/audio.ts`) phát một tiếng theo âm sắc phái lúc `use`. Sự kiện server: `use` (`s`, `sk`, `d`), `cast` (`s`, `sk`, `end`), `int`, `hit` (`s`, `d`, `a`, `h`, `c`, `p`), `die`; với kỹ năng tức thời, `use` và `hit` tới cùng một tick. Chiêu đặc biệt của quái (`mon_special`) gây sát thương ngay, chỉ vẽ một vòng đỏ 0,7 giây.
- **Thế giới** (`client/src/world/*`): địa hình tô màu theo đỉnh lưới (cỏ, rừng, đá, tuyết trên 105 m, cát, đường) cộng nhiễu trong shader; đã có `roadMask` cho đường đất. Nước đã có sóng tổng sin, Fresnel phản chiếu **màu trời**, ánh mặt trời và bọt ven bờ, chưa phản chiếu địa hình hay vật thể, chưa có thác. Mặt trời cố định (`SUN_DIR` trong `sky.ts`), chưa có ngày/đêm hay thời tiết. Có `ambient.ts` (hạt môi trường), `grass.ts`, `vegetation.ts`, `architecture.ts` (công trình quảng trường).
- **Hậu kỳ** (`postfx.ts`): đã có bloom (`UnrealBloomPass`, tắt ở Thấp), chỉnh màu, vignette, MSAA 4x. Chưa có god rays hay độ sâu trường ảnh.
- **Chất lượng đồ họa**: `GfxQuality = 'high' | 'low'`, đổi bằng F4, lưu `localStorage` `vtl.gfx`. Thấp giảm cỏ còn 35%, hoa 40%, hạt hiệu ứng 45%, tắt bóng cây, bóng 1024. Bảng F3 (`client/src/ui/debug.ts`) đã hiện số hạt hiệu ứng.
- **NPC** (`shared/data/npcs.ts`, `client/src/entities/npcView.ts`): 5 NPC đứng cố định ở quảng trường (`x`, `z`), quay mặt vào giữa, phạm vi tương tác `NPC_INTERACT_RANGE = 6`. Hội thoại (`client/src/ui/questUi.ts`, `NpcDialog`) một trang: lời chào, danh sách nhận/trả nhiệm vụ, nút dịch vụ (cửa hàng, lò rèn, chế tạo, bang hội). Chưa có NPC kho đồ, dịch chuyển; lập bang đang ở Vân Hạc (`GUILD_NPC = 'van_hac'` trong `shared/guild.ts`).
- **Bang hội** (`shared/guild.ts`, `server/guild.ts`, `client/src/ui/guildUi.ts`): cửa sổ Bang hội mở bằng phím G chỉ hiện bang của người chơi (thành viên, thông báo, bang chiến). Người chưa có bang chỉ vào bang được qua lời mời của bang chủ hoặc phó bang (`canInvite`), lời mời hết hạn sau 60 giây. Chưa có danh sách bang hay đơn xin gia nhập. Bang chưa có cấp; giới hạn `GUILD_MAX_MEMBERS = 30`.
- **Showroom** (`client/showroom.html`, `client/src/showroom.ts`): xem 6 phái, NPC, quái ở mọi trạng thái và hiệu ứng kỹ năng, không cần server. Mặt trời cố định.
- **Lưu trữ**: `server/db.ts` nâng cấp lược đồ theo `PRAGMA user_version`, sao lưu `game.db.before-vN-...`. Nhân vật lưu JSON trong cột `data`, trường thiếu bổ sung trong `migrateRecord` (`server/characterStore.ts`).

### Ngoài phạm vi

- Đổi ngoại hình sau khi tạo nhân vật, ẩn mũ, nhuộm màu trang bị.
- Model glTF có skinning (chỉ giữ API để thay sau, xem Yêu cầu 14).
- Thời tiết ảnh hưởng chỉ số chiến đấu hay di chuyển.
- Lồng tiếng NPC.

### Bảng con số đề xuất (người dùng duyệt; mọi con số khai báo trong dữ liệu `shared/` để chỉnh sau)

| Nhóm | Hạng mục | Giá trị đề xuất |
|---|---|---|
| Ngoại hình | Giới tính | 2: nam, nữ |
| Ngoại hình | Khuôn mặt | 8 mẫu mỗi giới tính |
| Ngoại hình | Kiểu tóc | 10 kiểu mỗi giới tính, trong đó có kiểu đặc trưng của từng môn phái (ví dụ đầu trọc Huyền Nham, mũ trùm U Minh) |
| Ngoại hình | Màu tóc / màu da / màu mắt | bảng 16 / 10 / 12 màu cố định |
| Ngoại hình | Chiều cao | hệ số 0,92 đến 1,08, bước 0,01 |
| Ngoại hình | Vóc dáng | hệ số 0,85 đến 1,15, bước 0,01 |
| Ngoại hình | Kích thước mã hóa | tối đa 16 byte mỗi nhân vật trên mạng |
| Ngoại hình | Ngoại hình mặc định cho nhân vật cũ | suy từ `SECT_LOOKS` hiện có; Bích Thủy giới tính nữ, các phái khác nam; chiều cao 1,00, vóc dáng bằng `build` của phái |
| Ngoại hình | Hộp va chạm | không đổi theo chiều cao, vóc dáng (dùng `BODY_HEIGHT` hiện có) |
| Trang bị | Bậc có hình riêng | 6 bậc (bậc 1 đến 3 hiện có, bậc 4 đến 6 của Yêu cầu 1.7 spec lối chơi) cho vũ khí, mũ, áo, giày |
| Trang bị | Nhẫn | không đổi hình dáng (quá nhỏ ở khoảng cách camera 4 đến 12 m); nhẫn độ hiếm `epic` thêm đốm sáng nhỏ ở tay |
| Trang bị | Món hiếm có tên riêng | mỗi món có hình riêng hoặc biến thể màu, vật liệu của bậc gần nhất |
| Phát sáng vũ khí | Mốc | +4: viền sáng nhẹ; +7: phát sáng rõ và hạt bay; +10: hào quang, vệt sáng khi vung |
| Phát sáng vũ khí | Màu | theo môn phái, khai báo trong dữ liệu phái |
| Animation | Thời lượng trộn chuyển trạng thái | 0,12 đến 0,25 giây tùy cặp trạng thái |
| Animation | Pha lấy đà đòn đánh | 80 đến 150 ms, nằm trong hồi chiêu hiện có, không làm chậm đòn trên server |
| Animation | Độ trễ từ sự kiện trúng đòn của server tới số sát thương | tối đa 150 ms |
| Cảm giác đòn | Dừng hình (hit-stop) | 50 ms đòn thường, 80 ms bạo kích; chỉ cho đòn do hoặc lên nhân vật của chính người chơi |
| Cảm giác đòn | Rung camera | biên độ tối đa 0,15 m, tối đa 0,25 giây; bật/tắt trong cửa sổ Hệ thống, mặc định bật |
| Biểu cảm | Nét mặt | 6 nét: bình thường, nhắm (chớp mắt), đau, quát, tập trung, trọng thương; ưu tiên trọng thương > đau > quát > tập trung > bình thường |
| Biểu cảm | Chớp mắt | mỗi 2 đến 6 giây ngẫu nhiên theo seed id nhân vật, mỗi lần 0,12 đến 0,18 giây |
| Biểu cảm | Nét đau khi trúng đòn | 0,4 giây |
| Biểu cảm | Nét quát | kỹ năng ô 5 và ô 8 (tuyệt kỹ), từ đầu pha lấy đà tới hết pha phóng |
| Nhìn theo | Mục tiêu | mục tiêu đang chọn trong 15 m; nếu không có: NPC đang hội thoại, rồi Player gần nhất trong 4 m |
| Nhìn theo | Giới hạn góc | đầu 70° ngang, 30° dọc; mắt thêm tối đa 15°; tốc độ quay tối đa 240°/giây |
| Thân trên | Quay về mục tiêu khi ra đòn | tối đa 60° so với hông; lệch hơn thì hông quay theo trong 0,15 giây |
| IK chân | Sai số bàn chân chạm mặt đỡ | tối đa 0,03 m trên địa hình, bậc thang, sàn Collider cờ `floor` |
| IK chân | Hạ hông tối đa | 0,35 m; chân chênh quá 0,5 m thì bỏ IK chân đó |
| Đứng chờ | Tư thế chờ | 1 tư thế riêng mỗi môn phái (6) và mỗi kiểu NPC |
| Đứng chờ | Động tác ngẫu nhiên | tối thiểu 3 mỗi môn phái, phát sau 8 đến 15 giây đứng yên ngoài giao tranh |
| Thủ thế | Thời gian giữ tư thế thủ thế | trong giao tranh và 6 giây sau đòn cuối; cất vũ khí 0,4 giây |
| Thú cưỡi | Lên / xuống | 0,6 giây / 0,5 giây; xuống nhanh 0,2 giây khi Game_Server bắt xuống (bị đánh, dịch chuyển) |
| Ngự kiếm | Bay lên / hạ xuống | 0,4 giây / 0,4 giây, vật ngự bay từ lưng ra dưới chân và ngược lại |
| Gió | Sức gió theo thời tiết (0 đến 1) | quang 0,2; nhiều mây 0,4; mưa 0,7; tuyết 0,5; sương mù 0,1; dưới mái che nhân 0,2 |
| Gió | Hướng gió | hàm tất định từ Server_Time, đổi chậm tối đa 30° mỗi phút |
| Bóng đổ | Cao | tầng bóng gần 2048×2048 phủ 20 m cho nhân vật trong 15 m quanh camera, có bóng tự đổ; tối đa 1,5 ms GPU |
| Bóng đổ | Thấp | bóng chung hiện có (1024) cộng bóng tròn mềm dưới chân |
| Kỹ năng | Số Skill_Fx_Def | 36 kỹ năng hiện có + 54 kỹ năng Đạo (6 phái × 3 Dao_Path × 3) + đòn của mọi Summon + mọi Deployable + chiêu đặc biệt của mọi quái và boss |
| Kỹ năng | Pha | vận công/lấy đà → phóng → bay → trúng → dư âm |
| Kỹ năng | Thời lượng lấy đà | kỹ năng tức thời 80 đến 150 ms; kỹ năng vận công bằng `castTime` |
| Kỹ năng | Thời lượng phóng | 50 đến 150 ms |
| Kỹ năng | Thời lượng bay | rút ngắn để vật bay chạm mục tiêu không trễ quá 150 ms sau sự kiện `hit` |
| Kỹ năng | Thời lượng dư âm | 0,3 đến 1,5 giây; Deployable: suốt thời gian tồn tại |
| Kỹ năng | Dự đoán lấy đà của chính mình | bắt đầu ngay khi bấm phím; hủy nếu không nhận `use` trong 300 ms |
| Kỹ năng | Hủy vận công | hiệu ứng tan 0,2 giây, trộn về tư thế chờ 0,15 giây |
| Kỹ năng | Bậc hiệu ứng theo Skill_Level | 4 bậc: 1–3, 4–6, 7–9, 10; số hạt ×1 / 1,15 / 1,3 / 1,5; kích thước ×1 / 1,07 / 1,14 / 1,2; bậc 10 thêm 1 lớp hiệu ứng phụ |
| Kỹ năng | Bạo kích | hiệu ứng trúng to tối thiểu 1,5 lần đòn thường, thêm tia sáng, âm cao hơn |
| Kỹ năng | Độ sáng hiệu ứng | của mình và nhắm vào mình 100%; đồng đội 60%; người khác 35% (tùy chọn: đầy đủ / giảm / tối thiểu 15%, mặc định giảm) |
| Kỹ năng | Ngân sách hạt kỹ năng | tổng: Cao 6000, Thấp 2500; mỗi lần dùng: Cao 400, Thấp 150; dành tối thiểu 40% cho hiệu ứng của mình và nhắm vào mình |
| Kỹ năng | Đèn động từ kỹ năng | Cao tối đa 4; Thấp 0 |
| Kỹ năng | Chế độ Thấp | hạt ×0,45, tắt đèn động và méo không gian, giữ decal và hình dạng chính |
| Kỹ năng | Âm thanh | mỗi pha một âm, lệch tối đa 20 ms so với pha; âm của người khác ×0,5; tối đa 24 giọng đồng thời; tắt ngoài 60 m |
| Kỹ năng | Decal vùng ảnh hưởng | bán kính trùng `radius` khai báo, sai số 0,1 m; thù địch đỏ cam, đồng minh và mình màu phái |
| Báo trước | Thời gian báo trước chiêu đặc biệt | quái 1,0 giây; boss 1,5 giây |
| Báo trước | Hình dạng | tròn, quạt, đường thẳng |
| Báo trước | Sai số lấp đầy decal so với thời điểm nổ | tối đa 100 ms |
| Sect_Resource | Mức hiển thị | 4 mức: 0, dưới 50%, 50% đến dưới 100%, đầy |
| Sect_Resource | Gửi mức cho người khác | khi mức đổi, tối đa 2 lần mỗi giây mỗi Player, trong 200 m |
| Kỹ năng | Cảnh đông người đo chuẩn | 20 Player tung kỹ năng diện rộng liên tục trong Benchmark_Scene |
| Ngày/đêm | Độ dài 1 ngày trong game | 120 phút Server_Time (đổi được bằng cấu hình; đặt 1440 phút để trùng giờ thật) |
| Ngày/đêm | Tỉ lệ | ngày 05:00 đến 18:00 giờ game, hoàng hôn và bình minh mỗi lần 1 giờ game, đêm 19:00 đến 04:00 |
| Ngày/đêm | Độ sáng tối thiểu ban đêm | 25% độ sáng ban ngày, đủ thấy địa hình trong 40 m |
| Thời tiết | Loại | quang, nhiều mây, mưa, sương mù, tuyết |
| Thời tiết | Theo vùng | mỗi Zone một bảng khí hậu (tỉ lệ từng loại); tuyết chỉ ở Zone có khí hậu lạnh hoặc độ cao trên 105 m |
| Thời tiết | Thời gian mỗi đợt | 20 đến 40 phút Server_Time |
| Thời tiết | Chuyển đổi | 30 giây trộn dần |
| Thời tiết | Đồng bộ | mọi Game_Client lệch tối đa 2 giây so với Game_Server |
| Địa hình | Lớp texture | 5 lớp: cỏ, đất, đá, cát, tuyết |
| Địa hình | Đá trang trí | tối thiểu 6 kiểu; đá cao trên 1,2 m có Collider |
| Địa hình | Đường mòn | nối quảng trường với lối vào của mọi Zone, rộng 3 đến 5 m |
| Nước | Phản chiếu | Cao: phản chiếu phẳng trời, địa hình, công trình, nhân vật ở nửa độ phân giải; Thấp: chỉ màu trời Fresnel như hiện có |
| Nước | Thác | tối thiểu 3 thác, có hạt bụi nước và âm thanh nhỏ dần theo khoảng cách (tắt ngoài 60 m) |
| Kiến trúc | Cụm kiến trúc | tối thiểu 1 cụm cho mỗi Zone của spec lối chơi; tối thiểu 2 làng, 2 động, 2 đền trên toàn bản đồ |
| Hậu kỳ | Hiệu ứng ở Cao | bloom (đã có), god rays, độ sâu trường ảnh nhẹ |
| Hậu kỳ | Hiệu ứng ở Thấp | tắt bloom, god rays, độ sâu trường ảnh |
| NPC | Tốc độ đi bộ | 1,6 m/giây |
| NPC | Bán kính hoạt động của NPC nhiệm vụ | 25 m quanh điểm gốc, luôn trong vùng an toàn |
| NPC | Dừng khi được nói chuyện | đứng yên và quay về phía Player khi có Player trong 6 m mở hội thoại; đứng tối đa 60 giây sau lần tương tác cuối |
| NPC | Số NPC đi lại tối đa | 30 trên toàn bản đồ |
| Hội thoại | Số lựa chọn mỗi nút | tối đa 6 |
| Hội thoại | Nội dung cốt truyện | tối thiểu 12 cây hội thoại, mỗi cây tối thiểu 3 tầng lựa chọn |
| Kho đồ | Phạm vi | theo tài khoản, dùng chung mọi nhân vật của tài khoản |
| Kho đồ | Sức chứa | 60 ô |
| Dịch chuyển | Điểm đến | điểm dịch chuyển của Zone mà nhân vật đã từng đến, cộng quảng trường |
| Dịch chuyển | Chi phí | 10 × cấp tối thiểu của Zone đích vàng; về quảng trường miễn phí |
| Dịch chuyển | Vận công | 3 giây, bị ngắt khi di chuyển, nhận sát thương hoặc bị khống chế |
| Dịch chuyển | Điều kiện | ngoài giao tranh 6 giây, không ngự kiếm, không đang giao dịch |
| Bang hội | Nơi xem danh sách bang và xin gia nhập | cửa sổ Bang hội (phím G), không cần đến gần NPC; lập bang vẫn ở NPC Vân Hạc |
| Bang hội | Thời hạn đơn xin gia nhập | 24 giờ Server_Time |
| Bang hội | Số đơn đang chờ | tối đa 3 đơn mỗi Player, tối đa 30 đơn mỗi bang |
| Bang hội | Người duyệt đơn | bang chủ và phó bang (cùng quyền `canInvite` trong `shared/guild.ts`) |
| NPC đa dạng | Kiểu NPC | tối thiểu 12 kiểu (5 hiện có cộng ít nhất 7 mới), dân làng sinh ngẫu nhiên theo seed từ tham số ngoại hình |
| Hiệu năng | Máy tầm trung tham chiếu (Cao) | GPU GTX 1650 hoặc tương đương, CPU 4 nhân, 1920×1080 |
| Hiệu năng | Máy yếu tham chiếu (Thấp) | GPU tích hợp Intel UHD 620 hoặc tương đương, 1920×1080 |
| Hiệu năng | FPS mục tiêu | Cao: trung bình từ 60, 1% thấp nhất từ 40; Thấp: trung bình từ 30 (khớp Yêu cầu 1.11 spec lối chơi) |
| Hiệu năng | Draw call mỗi khung hình | Cao: tối đa 600; Thấp: tối đa 300 |
| Hiệu năng | Tam giác mỗi khung hình | Cao: tối đa 1.500.000; Thấp: tối đa 600.000 |
| Hiệu năng | Nhân vật hiển thị đầy đủ | Cao: 40 trong 60 m; Thấp: 20 trong 40 m; xa hơn dùng mức chi tiết thấp |
| Hiệu năng | Mức chi tiết (LOD) nhân vật | 3 mức: đầy đủ, giản lược (không biến dạng vải, không hạt), khối đơn giản; ẩn ngoài 200 m |
| Hiệu năng | Thời gian dựng một model nhân vật | tối đa 8 ms mỗi khung hình (chia nhiều khung nếu cần) |
| Hiệu năng | Bộ nhớ texture GPU | Cao: tối đa 512 MB; Thấp: tối đa 256 MB |
| Hiệu năng | Cảnh đo chuẩn | 50 nhân vật ngoại hình ngẫu nhiên, đủ trang bị bậc 6 cường hóa +10, mưa, đêm, cạnh thác |
| Lưu trữ | Bước nâng cấp lược đồ | Schema_Migration #5 (sau #4 của spec lối chơi) |
| Giao thức | Phiên bản | `PROTOCOL_VERSION` = 7 (sau 6 của spec lối chơi) |

## Glossary

- **Game_Server**: Tiến trình Node.js nắm quyền quyết định mô phỏng, chiến đấu, vật phẩm và lưu trữ (như spec lối chơi).
- **Game_Client**: Ứng dụng Three.js chạy trên trình duyệt của người chơi (như spec lối chơi).
- **Player**: Nhân vật do người chơi điều khiển.
- **Lobby**: Thành phần của Game_Server trong `server/lobby.ts` xử lý tài khoản, tạo, xóa và chọn nhân vật.
- **Character_Creator**: Màn hình tạo nhân vật trong `client/src/ui/login.ts`.
- **Appearance**: Bộ tham số ngoại hình của một Player do người chơi chọn: giới tính, khuôn mặt, kiểu tóc, màu tóc, màu da, màu mắt, chiều cao, vóc dáng.
- **Appearance_Catalog**: Dữ liệu trong `shared/data/` khai báo các lựa chọn hợp lệ của Appearance (danh sách mẫu, bảng màu, khoảng giá trị).
- **Appearance_Codec**: Hàm thuần trong `shared/` mã hóa Appearance thành chuỗi byte gọn để gửi qua mạng và giải mã ngược lại.
- **Default_Appearance**: Appearance suy từ môn phái theo `SECT_LOOKS`, gán cho nhân vật không có Appearance hợp lệ.
- **Character_Model**: Lớp `CharacterModel` dựng model nhân vật và NPC trong Game_Client, giữ API `root`, `update`, `playAttack`, `flashHit`.
- **Monster_Model**: Lớp `MonsterModel` dựng model quái trong Game_Client, giữ API hiện có.
- **Equipment_Visual**: Phần hình dáng trên Character_Model do món trang bị đang mặc quyết định (vũ khí, mũ, áo, giày).
- **Visual_Catalog**: Dữ liệu trong `shared/data/` gán mỗi món trang bị với một mã hình dáng, vật liệu và màu.
- **Enhance_Glow**: Hiệu ứng phát sáng của vũ khí theo cấp cường hóa.
- **Anim_State**: Trạng thái animation của Character_Model (đứng, chạy, nhảy, rơi, ngự kiếm, cưỡi, vận công, đánh, trúng đòn, trọng thương).
- **Anim_Blender**: Thành phần của Character_Model trộn tư thế giữa hai Anim_State theo thời lượng khai báo.
- **Hit_Feedback**: Phản hồi hình ảnh khi trúng đòn ở Game_Client: dừng hình, rung camera, chớp sáng.
- **Expression**: Nét mặt của Character_Model (bình thường, nhắm, đau, quát, tập trung, trọng thương).
- **Look_At**: Thành phần của Character_Model quay đầu và mắt về phía một điểm nhìn trong giới hạn góc khai báo.
- **Foot_IK**: Thành phần của Character_Model đặt bàn chân lên mặt đỡ (địa hình, bậc, sàn Collider) bằng IK hai khớp và hạ hông khi cần.
- **Wind_Field**: Hàm thuần trong `shared/` cho hướng và sức gió tại một Server_Time và Weather_State, dùng cho tóc, vải và phụ kiện.
- **Near_Shadow**: Tầng bóng đổ gần độ phân giải cao cho Character_Model gần camera ở Gfx_Quality Cao.
- **Skill_Level**, **Dao_Path**, **Sect_Resource**, **Deployable**: như định nghĩa trong spec lối chơi.
- **Fx_Phase**: Một pha của hiệu ứng kỹ năng: vận công/lấy đà (`windup`), phóng (`release`), bay (`travel`), trúng (`impact`), dư âm (`linger`).
- **Skill_Fx_Def**: Dữ liệu trong Game_Client khai báo cho một kỹ năng các Fx_Phase, bộ dựng hiệu ứng, animation cơ thể, âm thanh, biến thể theo Skill_Level và Dao_Path.
- **Skill_Fx_Player**: Thành phần của Game_Client phát Skill_Fx_Def theo sự kiện `cast`, `use`, `int`, `hit` của Game_Server.
- **Ground_Decal**: Hình vẽ phẳng bám mặt đất chỉ vùng ảnh hưởng của kỹ năng diện rộng hoặc chiêu báo trước.
- **Telegraph**: Sự kiện báo trước của Game_Server cho chiêu đặc biệt của quái hoặc boss, gồm tâm, hình dạng, kích thước và thời điểm nổ.
- **Fx_Budget**: Giới hạn số hạt, đèn động và giọng âm thanh của hiệu ứng kỹ năng, chia ưu tiên theo người gây.
- **Server_Time**: Giờ đồng hồ thật của Game_Server theo múi giờ cấu hình (như spec lối chơi).
- **Game_Clock**: Giờ trong game (0:00 đến 24:00) tính bằng hàm thuần trong `shared/` từ Server_Time và độ dài 1 ngày game.
- **Weather_State**: Loại thời tiết hiện tại của một Zone, cường độ và mốc Server_Time bắt đầu, do Game_Server quyết định.
- **Climate_Table**: Dữ liệu trong `shared/data/` khai báo tỉ lệ các loại thời tiết của từng Zone.
- **Environment_System**: Thành phần của Game_Server tính Game_Clock, Weather_State của mọi Zone và gửi cho Game_Client.
- **Sky_Renderer**: Thành phần của Game_Client vẽ trời, mặt trời, mặt trăng, sao, ánh sáng và sương mù theo Game_Clock và Weather_State.
- **Weather_Renderer**: Thành phần của Game_Client vẽ mưa, tuyết, sương mù, mây bằng hạt và shader.
- **Terrain_Renderer**: Thành phần của Game_Client vẽ địa hình (`client/src/world/terrain.ts`).
- **Terrain_Layer**: Một lớp vật liệu địa hình (cỏ, đất, đá, cát, tuyết) có texture tự sinh.
- **Trail_Network**: Dữ liệu trong `shared/` khai báo đường mòn dạng chuỗi điểm, dùng chung cho Terrain_Renderer, đường đi NPC và kiểm thử.
- **Water_Renderer**: Thành phần của Game_Client vẽ mặt nước và thác.
- **Waterfall**: Thác nước khai báo trong `shared/data/` với vị trí đỉnh, chân và độ rộng.
- **Zone**: Vùng bản đồ có tập quái, cấp quái và nhiệm vụ riêng (như spec lối chơi).
- **Structure_Set**: Cụm kiến trúc (làng, động, đền) gắn với một Zone, khai báo trong `shared/` cùng Collider trong `shared/structures.ts`.
- **Collider**: Khối va chạm trong `shared/structures.ts` (như spec lối chơi).
- **Post_Pipeline**: Chuỗi hậu kỳ trong `client/src/world/postfx.ts`.
- **Gfx_Quality**: Chế độ đồ họa Cao hoặc Thấp (`GfxQuality`), đổi bằng F4.
- **Debug_Panel**: Bảng số liệu bật bằng F3 (`client/src/ui/debug.ts`).
- **NPC**: Nhân vật không do người chơi điều khiển, khai báo trong `shared/data/npcs.ts`.
- **NPC_Schedule**: Dữ liệu trong `shared/data/` khai báo các khung giờ Game_Clock, địa điểm và hoạt động của một NPC.
- **NPC_System**: Thành phần của Game_Server mô phỏng vị trí, hướng và hoạt động của NPC theo NPC_Schedule.
- **Dialogue_Tree**: Cây hội thoại khai báo trong `shared/data/`, gồm các nút lời thoại, lựa chọn, điều kiện và hành động.
- **Dialogue_System**: Thành phần của Game_Server kiểm tra lựa chọn hội thoại, áp dụng hành động và lưu Story_Flag.
- **Story_Flag**: Cờ cốt truyện của một Player, đặt bởi hành động hội thoại và dùng làm điều kiện hội thoại.
- **Account_Storage**: Kho đồ cá nhân 60 ô dùng chung cho mọi nhân vật của một tài khoản.
- **Storage_Keeper**: NPC mở Account_Storage.
- **Teleporter**: NPC dịch chuyển Player giữa quảng trường và các Waypoint.
- **Waypoint**: Điểm dịch chuyển của một Zone, khai báo trong `shared/data/`, mở khi Player đến gần lần đầu.
- **Guild_Window**: Cửa sổ Bang hội mở bằng phím G (`client/src/ui/guildUi.ts`). Với Player chưa có bang: danh sách bang, chi tiết bang, gửi Join_Request. Với bang chủ và phó bang: thêm danh sách Join_Request đang chờ để duyệt hoặc từ chối.
- **Join_Request**: Đơn xin gia nhập bang của một Player gửi tới một bang, lưu trên Game_Server và hết hạn sau 24 giờ Server_Time.
- **Mount**, **Spirit_Pet**, **Summon**: như định nghĩa trong spec lối chơi.
- **Karma**: Điểm sát khí của Player (như spec lối chơi).
- **Save_Data**: Dữ liệu nhân vật lưu trong cột `data` của bảng `characters` (như spec lối chơi).
- **Schema_Migration**: Bước nâng cấp lược đồ SQLite trong `server/db.ts` (như spec lối chơi).
- **Showroom**: Trang `client/showroom.html` xem model, animation, hiệu ứng không cần Game_Server.
- **Benchmark_Scene**: Cảnh đo hiệu năng cố định trong Showroom theo bảng con số đề xuất.

## Requirements

### Requirement 1: Tùy chỉnh ngoại hình khi tạo nhân vật (ưu tiên 1)

**User Story:** As a Player, I want to choose my character's gender, face, hair, colors, height and build when I create the character, so that my character looks like mine and other players see it the same way.

#### Acceptance Criteria

1. THE Appearance_Catalog SHALL khai báo 2 giới tính, 8 khuôn mặt mỗi giới tính, 10 kiểu tóc mỗi giới tính, 16 màu tóc, 10 màu da, 12 màu mắt, khoảng chiều cao 0,92 đến 1,08 và khoảng vóc dáng 0,85 đến 1,15 với bước 0,01.
2. THE Character_Creator SHALL hiển thị ô chọn cho mọi tham số Appearance và xem trước Character_Model của môn phái đang chọn, xoay được bằng chuột, cập nhật trong vòng 100 ms sau mỗi lần đổi tham số.
3. WHEN người chơi bấm "Ngẫu nhiên" trong Character_Creator, THE Character_Creator SHALL chọn một Appearance ngẫu nhiên nằm trong Appearance_Catalog.
4. WHEN người chơi đổi môn phái trong Character_Creator, THE Character_Creator SHALL giữ các tham số Appearance đã chọn và đặt kiểu tóc về kiểu đặc trưng của môn phái mới chỉ khi người chơi chưa tự chọn kiểu tóc.
5. WHEN Lobby nhận tin `char_create` kèm Appearance, THE Lobby SHALL kiểm tra từng tham số nằm trong Appearance_Catalog trước khi tạo nhân vật.
6. IF Appearance trong tin `char_create` thiếu trường, có giá trị ngoài Appearance_Catalog hoặc giải mã lỗi, THEN THE Lobby SHALL từ chối tạo nhân vật và gửi `lobby_error` nêu tham số không hợp lệ.
7. WHEN Lobby tạo nhân vật thành công, THE Game_Server SHALL lưu Appearance vào Save_Data của nhân vật đó.
8. WHEN Game_Server gửi thông tin một Player cho Game_Client (danh sách nhân vật ở Lobby, Player xuất hiện trong tầm nhìn), THE Game_Server SHALL gửi kèm Appearance đã mã hóa bằng Appearance_Codec.
9. THE Game_Server SHALL gửi Appearance của mỗi Player một lần khi Player đó vào tầm nhìn của Game_Client, không gửi lại trong từng snapshot.
10. THE Appearance_Codec SHALL mã hóa mọi Appearance hợp lệ thành tối đa 16 byte.
11. FOR ALL Appearance hợp lệ, THE Appearance_Codec SHALL bảo đảm giải mã sau khi mã hóa cho Appearance bằng Appearance ban đầu (thuộc tính khứ hồi).
12. THE Character_Model SHALL dựng nhân vật theo Appearance sao cho cùng Appearance, cùng môn phái và cùng trang bị cho cùng hình dáng trên mọi Game_Client.
13. THE Game_Server SHALL dùng cùng hộp va chạm, tầm đánh và tốc độ cho mọi Player bất kể chiều cao và vóc dáng trong Appearance.
14. WHEN Game_Server nạp nhân vật không có Appearance hoặc có Appearance không hợp lệ, THE Game_Server SHALL gán Default_Appearance của môn phái nhân vật đó và ghi log cảnh báo kèm id nhân vật khi Appearance có nhưng không hợp lệ.
15. THE Default_Appearance SHALL cho Character_Model có kiểu tóc, màu tóc, màu da, màu mắt và vóc dáng giống `SECT_LOOKS` hiện có của môn phái.
16. WHILE Player đang cưỡi Mount, THE Character_Model SHALL đặt hông Player lên yên Mount và đặt chân Player vào vị trí bàn đạp cho mọi chiều cao và vóc dáng trong Appearance_Catalog.
17. THE Character_Model SHALL dựng tóc, mũ và khuôn mặt sao cho tóc không xuyên qua mặt và mũ không để lộ tóc xuyên qua mũ với mọi tổ hợp kiểu tóc và mũ trang bị.
18. THE Character_Model SHALL dựng đủ 6 Expression (bình thường, nhắm, đau, quát, tập trung, trọng thương) cho mọi tổ hợp giới tính và khuôn mặt trong Appearance_Catalog, với mắt, lông mày và miệng nằm trong vùng mặt và không bị tóc hay mũ che xuyên.
19. THE Character_Model SHALL cho mắt có con ngươi xoay được trong hốc mắt để Look_At (Yêu cầu 4.17) dùng, với mọi khuôn mặt trong Appearance_Catalog.
20. WHILE Gfx_Quality là Cao, THE Game_Client SHALL vẽ bóng của Character_Model trong 15 m quanh camera bằng Near_Shadow 2048×2048 phủ vùng 20 m, có bóng tự đổ lên chính model (tay lên thân, tóc và mũ lên mặt), và vẽ bóng các Character_Model xa hơn bằng bóng chung hiện có.
21. WHILE Gfx_Quality là Thấp, THE Game_Client SHALL giữ bóng chung hiện có (1024) và vẽ bóng tròn mềm dưới chân cho Character_Model nằm ngoài vùng bóng chung.
22. THE Near_Shadow SHALL thêm tối đa 1,5 ms thời gian GPU mỗi khung hình trên máy tầm trung tham chiếu ở 1920×1080 trong Benchmark_Scene.

### Requirement 2: Trang bị hiện hình dáng trên người (ưu tiên 1)

**User Story:** As a Player, I want the gear I wear to change how my character looks, so that better gear is visible to me and to others.

#### Acceptance Criteria

1. THE Visual_Catalog SHALL gán mỗi món trang bị ô vũ khí, mũ, áo và giày với một mã hình dáng, vật liệu và bảng màu, gồm 6 bậc trang bị và mọi món hiếm có tên riêng.
2. THE Visual_Catalog SHALL khai báo hình vũ khí khác nhau cho mỗi môn phái ở mỗi bậc, giữ loại vũ khí của môn phái (kiếm, thiền trượng, bùa, quạt, cờ hồn, song đao).
3. WHEN Player mặc hoặc tháo một món trang bị, THE Game_Server SHALL gửi mã hình dáng các ô trang bị đang mặc của Player đó cho mọi Game_Client trong bán kính 200 m.
4. WHEN Game_Client nhận mã hình dáng trang bị mới của một Player, THE Character_Model SHALL thay Equipment_Visual của ô tương ứng trong vòng 1 khung hình sau khi phần hình đã dựng xong, không dựng lại toàn bộ Character_Model.
5. WHILE ô trang bị đang trống, THE Character_Model SHALL hiển thị trang phục cơ bản của môn phái cho ô đó (áo phái, tóc theo Appearance, giày vải, vũ khí bậc 1 cất sau lưng khi ô vũ khí trống).
6. THE Character_Model SHALL dựng áo và mũ theo giới tính trong Appearance và co giãn theo chiều cao, vóc dáng trong Appearance.
7. WHERE món nhẫn có độ hiếm `epic`, THE Character_Model SHALL hiển thị một đốm sáng nhỏ ở bàn tay đeo nhẫn; các nhẫn khác không đổi hình dáng.
8. IF Player mặc một món mà Visual_Catalog không có mã hình dáng, THEN THE Character_Model SHALL dùng hình dáng của bậc gần nhất cùng ô và ghi log cảnh báo ở Game_Client kèm id vật phẩm.
9. THE Game_Server SHALL có kiểm thử dữ liệu tự động xác nhận mọi món trang bị ô vũ khí, mũ, áo, giày trong `shared/data/items.ts` có mục trong Visual_Catalog.
10. THE Game_Server SHALL tính chỉ số trang bị độc lập với Equipment_Visual.
11. THE Character_Model SHALL cho tóc, vạt áo, tay áo, dải lụa, tua mũ và phụ kiện treo (chuông, bùa, cờ hồn) lay theo Wind_Field của Zone hiện tại cộng quán tính theo chuyển động của nhân vật.
12. THE Wind_Field SHALL tính hướng và sức gió bằng hàm thuần trong `shared/` từ Server_Time và Weather_State theo bảng con số, sao cho mọi Game_Client thấy cùng hướng và sức gió tại cùng Server_Time.
13. WHILE nhân vật đứng dưới mái che theo `isSheltered` (Yêu cầu 5.15), THE Character_Model SHALL nhân sức gió tác động lên nhân vật đó với 0,2.
14. THE Character_Model SHALL giữ tóc, vải và phụ kiện không xuyên qua thân, đùi và Mount trong mọi Anim_State bằng khối va chạm đơn giản (cầu, viên nang) gắn theo xương.
15. WHILE Character_Model ở mức giản lược (Yêu cầu 15.6), THE Character_Model SHALL thay phản ứng gió và quán tính bằng dao động tuần hoàn rẻ theo sức gió, không tính va chạm vải.

### Requirement 3: Vũ khí cường hóa phát sáng (ưu tiên 1)

**User Story:** As a Player, I want a highly enhanced weapon to glow, so that my enhancement work shows in the world.

#### Acceptance Criteria

1. THE Game_Server SHALL gửi cấp cường hóa của vũ khí đang mặc kèm mã hình dáng trang bị cho mọi Game_Client trong bán kính 200 m.
2. WHILE vũ khí đang mặc có cấp cường hóa từ +4 đến +6, THE Character_Model SHALL hiển thị viền sáng nhẹ trên lưỡi hoặc thân vũ khí theo màu khai báo của môn phái.
3. WHILE vũ khí đang mặc có cấp cường hóa từ +7 đến +9, THE Character_Model SHALL hiển thị vũ khí phát sáng rõ đủ sáng để Post_Pipeline tạo bloom ở Gfx_Quality Cao, kèm hạt sáng bay quanh vũ khí.
4. WHILE vũ khí đang mặc có cấp cường hóa +10, THE Character_Model SHALL hiển thị hào quang quanh vũ khí và vệt sáng theo đường vung trong mỗi đòn đánh.
5. WHEN cấp cường hóa của vũ khí đang mặc đổi, THE Character_Model SHALL đổi Enhance_Glow theo mốc mới trong vòng 1 khung hình sau khi nhận dữ liệu.
6. WHILE Player đang tàng hình, THE Character_Model SHALL ẩn Enhance_Glow cùng Character_Model.
7. WHILE Gfx_Quality là Thấp, THE Character_Model SHALL giữ viền sáng và độ sáng vũ khí của mọi mốc, giảm số hạt Enhance_Glow theo hệ số hạt của chế độ Thấp và tắt vệt sáng theo đường vung.
8. WHEN cường hóa thành công lên một mốc Enhance_Glow mới, THE Game_Client SHALL phát hiệu ứng hình ảnh và âm thanh lên cấp trên vũ khí trong cửa sổ lò rèn và trên Character_Model.
9. WHILE vũ khí đang cất sau lưng, đang làm vật ngự dưới chân khi ngự kiếm hoặc đang được cầm khi vận công, THE Character_Model SHALL giữ Enhance_Glow đúng mốc trên vũ khí ở vị trí đó.
10. WHEN Player bước vào Fx_Phase phóng của một kỹ năng (Yêu cầu 18), THE Character_Model SHALL tăng tạm thời độ sáng Enhance_Glow lên tối đa 1,5 lần rồi trả về mức của mốc trong 0,3 giây.

### Requirement 4: Animation mượt và đòn đánh có trọng lượng (ưu tiên 1)

**User Story:** As a Player, I want smooth movement and attacks that feel heavy, so that combat feels satisfying.

#### Acceptance Criteria

1. WHEN Character_Model đổi Anim_State, THE Anim_Blender SHALL trộn tư thế cũ sang tư thế mới trong thời lượng khai báo cho cặp trạng thái, từ 0,12 đến 0,25 giây.
2. THE Anim_Blender SHALL giữ góc mọi khớp liên tục (không nhảy góc quá 15° giữa hai khung hình liên tiếp ở 60 FPS) trong mọi lần chuyển Anim_State, trừ lúc Player bị dịch chuyển tức thời bởi Game_Server.
3. WHEN Player bắt đầu một đòn đánh, THE Character_Model SHALL thực hiện pha lấy đà 80 đến 150 ms, pha ra đòn và pha thu đòn, với khung trúng đòn là điểm cuối pha ra đòn.
4. THE Game_Client SHALL hiển thị số sát thương và hiệu ứng trúng đòn trong vòng 150 ms sau khi nhận sự kiện trúng đòn của Game_Server, và khớp khung trúng đòn của Character_Model với thời điểm hiển thị đó.
5. THE Game_Server SHALL giữ nguyên thời điểm tính sát thương, hồi chiêu và hồi chiêu chung hiện có bất kể thời lượng animation ở Game_Client.
6. WHEN đòn đánh do Player của người chơi gây ra hoặc nhận vào trúng mục tiêu, THE Game_Client SHALL dừng hình Character_Model và Monster_Model liên quan 50 ms với đòn thường và 80 ms với bạo kích.
7. WHEN Player của người chơi gây bạo kích hoặc nhận đòn từ 10% HP tối đa trở lên, THE Game_Client SHALL rung camera với biên độ tối đa 0,15 m trong tối đa 0,25 giây.
8. WHERE người chơi tắt "Rung camera" trong cửa sổ Hệ thống, THE Game_Client SHALL bỏ rung camera và giữ các Hit_Feedback khác.
9. THE Game_Client SHALL lưu lựa chọn "Rung camera" trong `localStorage` và khôi phục khi mở lại game.
10. WHEN Monster_Model hoặc Character_Model nhận đòn, THE Game_Client SHALL đẩy lùi phần thân trên của model theo hướng đòn tối đa 0,1 m rồi trả về trong 0,2 giây, không đổi vị trí do Game_Server quyết định.
11. WHILE Player chạy, THE Character_Model SHALL khớp nhịp bước chân với tốc độ di chuyển thực tế sao cho bàn chân chạm đất trượt tối đa 0,05 m mỗi bước.
12. WHEN Player chạy trên dốc, THE Character_Model SHALL nghiêng thân và chỉnh độ cao bàn chân theo độ dốc địa hình.
13. THE Character_Model SHALL áp dụng Anim_Blender, pha lấy đà và Hit_Feedback cho mọi môn phái và mọi loại vũ khí, kể cả NPC có tư thế riêng.
14. THE Character_Model SHALL có tư thế đứng chờ riêng cho mỗi môn phái và mỗi kiểu NPC, cùng tối thiểu 3 động tác chờ ngẫu nhiên mỗi môn phái (ví dụ lau kiếm, xoay trượng, phe phẩy quạt).
15. WHILE Player đứng yên ngoài giao tranh, THE Character_Model SHALL phát một động tác chờ ngẫu nhiên của môn phái sau mỗi 8 đến 15 giây, và hủy động tác đó bằng Anim_Blender khi Player di chuyển, dùng kỹ năng hoặc vào giao tranh.
16. WHILE Player trong giao tranh hoặc trong 6 giây sau đòn cuối, THE Character_Model SHALL giữ tư thế thủ thế theo loại vũ khí với vũ khí cầm trên tay; WHEN hết 6 giây, THE Character_Model SHALL cất vũ khí ra sau lưng bằng động tác 0,4 giây.
17. THE Character_Model SHALL cho đầu và mắt nhìn theo điểm nhìn bằng Look_At theo thứ tự ưu tiên: mục tiêu đang chọn trong 15 m, NPC đang hội thoại, Player gần nhất trong 4 m; đầu quay tối đa 70° ngang và 30° dọc, mắt thêm tối đa 15°, tốc độ quay tối đa 240°/giây, ngoài giới hạn thì trả về nhìn thẳng.
18. THE Character_Model SHALL chớp mắt mỗi 2 đến 6 giây với mỗi lần 0,12 đến 0,18 giây, khoảng cách lấy từ bộ sinh ngẫu nhiên có seed theo id nhân vật để các nhân vật không chớp đồng loạt.
19. WHEN Character_Model nhận đòn, tung kỹ năng ô 5 hoặc ô 8, vận công hoặc bị trọng thương, THE Character_Model SHALL đổi Expression tương ứng (đau 0,4 giây; quát từ đầu pha lấy đà tới hết pha phóng; tập trung suốt thời gian vận công; trọng thương tới khi hồi sinh), với Expression ưu tiên cao hơn đè Expression thấp hơn theo bảng con số.
20. WHEN Player dùng đòn đánh hoặc kỹ năng có mục tiêu, THE Character_Model SHALL quay thân trên về phía mục tiêu tối đa 60° so với hông, và quay hông theo trong 0,15 giây khi góc lệch lớn hơn 60°, không đổi hướng của Player do Game_Server quyết định.
21. WHILE Player đứng, đi hoặc chạy trên địa hình, bậc thang hoặc sàn Collider cờ `floor`, THE Foot_IK SHALL đặt mỗi bàn chân đang chạm đất lên mặt đỡ trong sai số 0,03 m, hạ hông tối đa 0,35 m, và bỏ IK cho chân có độ chênh mặt đỡ lớn hơn 0,5 m.
22. WHEN Player lên hoặc xuống Mount, THE Character_Model SHALL phát động tác lên yên 0,6 giây hoặc xuống yên 0,5 giây không xuyên qua Mount; WHEN Game_Server bắt Player xuống Mount (bị đánh rơi, dịch chuyển), THE Character_Model SHALL dùng động tác xuống nhanh 0,2 giây.
23. WHEN Player bắt đầu hoặc kết thúc ngự kiếm, THE Character_Model SHALL cho vật ngự của môn phái bay từ lưng ra dưới chân trong 0,4 giây khi bay lên và bay từ dưới chân về lưng trong 0,4 giây khi chạm đất, giữ góc khớp liên tục theo 4.2.
24. THE Game_Client SHALL phát động tác lên/xuống Mount và ngự kiếm chỉ ở phần hình, không làm chậm thay đổi trạng thái và tốc độ do Game_Server quyết định.
25. WHILE Character_Model ở mức giản lược, THE Character_Model SHALL giữ tư thế chờ, thủ thế, lên/xuống Mount và ngự kiếm, và tắt Foot_IK, Look_At, Expression và động tác chờ ngẫu nhiên.

### Requirement 18: Hiệu ứng kỹ năng chỉn chu (ưu tiên 1)

**User Story:** As a Player, I want every skill to have its own wind-up, release, flight, impact and aftermath with matching body motion and sound, and enemy area attacks that I can see coming, so that combat looks polished and stays readable in crowds.

#### Acceptance Criteria

1. THE Game_Client SHALL khai báo một Skill_Fx_Def cho mọi kỹ năng trong `shared/data/skills.ts` (36 kỹ năng hiện có), mọi kỹ năng Đạo ô 6 đến 8 của 18 Dao_Path, mọi đòn của Summon, mọi Deployable của spec lối chơi và chiêu đặc biệt của mọi quái và boss.
2. THE Skill_Fx_Def SHALL chia hiệu ứng thành các Fx_Phase theo thứ tự vận công/lấy đà, phóng, bay, trúng, dư âm; mỗi pha khai báo thời lượng, bộ dựng hiệu ứng, animation cơ thể và âm thanh; pha bay chỉ có ở kỹ năng có vật bay; dư âm dài 0,3 đến 1,5 giây, riêng Deployable kéo dài suốt thời gian tồn tại.
3. THE Skill_Fx_Def SHALL cho mỗi kỹ năng trong cùng môn phái một tổ hợp (bộ dựng pha phóng, bộ dựng pha trúng, animation cơ thể) khác mọi kỹ năng khác của môn phái đó.
4. WHEN Game_Client nhận sự kiện `cast` của kỹ năng có `castTime` lớn hơn 0, THE Skill_Fx_Player SHALL phát animation vận công riêng của kỹ năng lặp suốt `castTime`, kèm hiệu ứng tụ khí và âm thanh vận công.
5. WHEN Game_Client nhận sự kiện `int` của một Player đang vận công, THE Skill_Fx_Player SHALL cho hiệu ứng vận công tan trong 0,2 giây, dừng âm thanh vận công và trộn Character_Model về tư thế chờ trong 0,15 giây.
6. WHEN Game_Client nhận sự kiện `use` của kỹ năng, THE Skill_Fx_Player SHALL phát pha lấy đà 80 đến 150 ms (bỏ qua nếu đã vận công) rồi pha phóng 50 đến 150 ms, với khung cuối pha phóng khớp lịch trúng đòn của Yêu cầu 4.3 và 4.4.
7. WHEN người chơi bấm một kỹ năng tức thời mà Game_Client thấy đã hết hồi chiêu và đủ linh lực, THE Skill_Fx_Player SHALL bắt đầu pha lấy đà trên Player của người chơi ngay lúc bấm, trước khi nhận `use`.
8. IF Game_Client không nhận `use` của kỹ năng đã dự đoán trong 300 ms hoặc nhận thông báo từ chối kỹ năng, THEN THE Skill_Fx_Player SHALL trộn Player về tư thế trước trong 0,15 giây và không phát pha phóng cùng âm thanh pha phóng.
9. WHERE kỹ năng có vật bay, THE Skill_Fx_Player SHALL cho vật bay bám theo vị trí hiển thị của mục tiêu và rút ngắn pha bay để vật bay chạm mục tiêu không trễ quá 150 ms sau sự kiện `hit` tương ứng.
10. WHEN Game_Client nhận sự kiện `hit`, THE Skill_Fx_Player SHALL phát pha trúng theo loại kết quả: đòn thường; bạo kích (to tối thiểu 1,5 lần đòn thường, thêm tia sáng, âm cao hơn); bị khiên hấp thụ (vỡ vụn trên vỏ khiên theo màu khiên); trượt hoặc né (vệt lướt qua, không chớp đỏ); miễn nhiễm (vòng chặn); hồi máu.
11. THE Skill_Fx_Player SHALL tăng hiệu ứng theo 4 bậc Skill_Level (1–3, 4–6, 7–9, 10) với số hạt và kích thước theo bảng con số, thêm 1 lớp hiệu ứng phụ ở bậc 10, và giữ bán kính Ground_Decal bằng bán kính tác dụng thật.
12. WHEN quái hoặc boss bắt đầu chiêu đặc biệt, THE Game_Server SHALL gửi Telegraph gồm tâm, hình dạng (tròn, quạt, đường thẳng), kích thước và thời điểm nổ, và chỉ tính sát thương tại thời điểm nổ (quái 1,0 giây, boss 1,5 giây sau Telegraph) theo vị trí Player lúc nổ.
13. WHILE quái hoặc boss đang trong thời gian Telegraph, THE Game_Server SHALL giữ quái đó đứng yên và không ra đòn khác.
14. IF quái hoặc boss chết hoặc bị choáng trong thời gian Telegraph, THEN THE Game_Server SHALL hủy chiêu đặc biệt, không gây sát thương và gửi sự kiện hủy Telegraph cho Game_Client.
15. WHEN Game_Client nhận Telegraph, THE Game_Client SHALL vẽ Ground_Decal đúng hình dạng và kích thước, lấp đầy dần và đầy đúng thời điểm nổ trong sai số 100 ms, cho quái phát animation tụ lực suốt thời gian đó, và xóa Ground_Decal khi nhận sự kiện hủy.
16. WHERE kỹ năng có vùng tác dụng (`enemy_area`, `self_area`, `ally_area`, Deployable), THE Skill_Fx_Player SHALL vẽ Ground_Decal bám mặt đất với bán kính bằng `radius` khai báo trong sai số 0,1 m, từ đầu vận công (hoặc đầu pha phóng với kỹ năng tức thời) tới hết thời gian tác dụng, màu đỏ cam với kỹ năng thù địch và màu phái với kỹ năng của mình hoặc đồng minh.
17. WHERE Player đã chọn Dao_Path, THE Skill_Fx_Player SHALL đổi màu chủ đạo và tối thiểu 1 lớp hình dáng của đánh thường và kỹ năng ô 1 đến 5 theo Dao_Path, và dùng hình riêng của Dao_Path cho kỹ năng Đạo ô 6 đến 8.
18. THE Game_Server SHALL gửi Skill_Level của kỹ năng trong sự kiện `use` và gửi Dao_Path của Player kèm mã hình dáng trang bị (Yêu cầu 2.3), sao cho mọi Game_Client trong 200 m thấy cùng biến thể hiệu ứng.
19. THE Character_Model SHALL hiển thị Sect_Resource trên người theo 4 mức (0, dưới 50%, 50% đến dưới 100%, đầy) bằng hiệu ứng riêng của mỗi môn phái (ví dụ kiếm khí lơ lửng sau lưng cho Kiếm Ý, vầng sáng sau đầu cho Phật Lực), và phát hiệu ứng tiêu tài nguyên khi kỹ năng tiêu hao Sect_Resource được dùng.
20. THE Game_Client SHALL hiển thị thanh Sect_Resource trên HUD theo kiểu riêng của môn phái, nhấp sáng khi đầy, hiện trước lượng sắp tiêu khi người chơi trỏ vào kỹ năng tiêu hao, và phát hiệu ứng tiêu cùng lúc với hiệu ứng tiêu trên người.
21. WHEN mức hiển thị Sect_Resource của một Player đổi, THE Game_Server SHALL gửi mức mới cho Game_Client trong 200 m, tối đa 2 lần mỗi giây cho mỗi Player.
22. THE Skill_Fx_Player SHALL đặt độ sáng và độ đục hiệu ứng: 100% với hiệu ứng của Player người chơi và hiệu ứng nhắm vào Player người chơi, 60% với đồng đội, 35% với người khác; Ground_Decal và Telegraph thù địch có vùng chứa Player người chơi luôn ở 100%.
23. THE Game_Client SHALL cho chọn "Hiệu ứng người khác" (đầy đủ, giảm, tối thiểu) trong cửa sổ Hệ thống, mặc định "giảm", lưu trong `localStorage`; "đầy đủ" dùng 100% cho mọi người, "tối thiểu" dùng 15% cho người khác và tắt hạt của họ.
24. THE Skill_Fx_Player SHALL giữ Fx_Budget: tổng hạt kỹ năng tối đa 6000 ở Cao và 2500 ở Thấp, tối đa 400 hạt mỗi lần dùng ở Cao và 150 ở Thấp, đèn động tối đa 4 ở Cao và 0 ở Thấp, dành tối thiểu 40% ngân sách hạt cho hiệu ứng của Player người chơi và nhắm vào Player người chơi, và cắt hạt của người gây ở xa nhất trước khi vượt ngân sách.
25. WHILE Gfx_Quality là Thấp, THE Skill_Fx_Player SHALL nhân số hạt với 0,45, tắt đèn động và méo không gian, giữ Ground_Decal, Telegraph và hình dạng chính đủ để nhận ra kỹ năng.
26. THE Game_Client SHALL phát âm thanh tổng hợp trong `client/src/audio/audio.ts` cho mỗi Fx_Phase, bắt đầu lệch tối đa 20 ms so với pha, âm lượng giảm theo khoảng cách và tắt ngoài 60 m, âm của người khác nhân 0,5, tối đa 24 giọng đồng thời và cắt giọng ưu tiên thấp trước (mình > nhắm vào mình > đồng đội > người khác).
27. THE Game_Server SHALL giữ nguyên thời điểm tính sát thương, hồi chiêu, tầm và bán kính của kỹ năng Player bất kể Skill_Fx_Def, trừ thời gian Telegraph của chiêu đặc biệt quái và boss ở 18.12.
28. THE Game_Server SHALL có kiểm thử dữ liệu tự động xác nhận mọi kỹ năng, Summon, Deployable và chiêu đặc biệt ở 18.1 có Skill_Fx_Def, mọi thời lượng pha nằm trong khoảng của bảng con số, mọi bộ dựng hiệu ứng được tham chiếu tồn tại và số hạt mỗi lần dùng ở mọi Skill_Level không vượt giới hạn mỗi lần dùng.
29. WHILE Benchmark_Scene có 20 Player tung kỹ năng diện rộng liên tục, THE Game_Client SHALL giữ các ngưỡng FPS, draw call và tam giác của Yêu cầu 15.1 đến 15.4.
30. THE Showroom SHALL cho chọn từng kỹ năng của mọi môn phái, Dao_Path, Summon, Deployable và chiêu đặc biệt của quái; phát cả chuỗi hoặc từng Fx_Phase; tốc độ 1, 0,25 và 0,1 lần; Skill_Level 1 đến 10; mọi loại kết quả trúng; mọi mức Sect_Resource; cảnh 20 người cùng tung kỹ năng kèm số hạt hiện tại.
31. THE Game_Server SHALL đưa mọi trường và tin mới của Yêu cầu 18 (Skill_Level trong `use`, Telegraph và hủy Telegraph, mức Sect_Resource, Dao_Path kèm hình trang bị) vào `PROTOCOL_VERSION` = 7 của Yêu cầu 16.8.

### Requirement 5: Ngày/đêm và thời tiết đồng bộ (ưu tiên 2)

**User Story:** As a Player, I want day, night and weather that change over time and look the same for everyone, so that the world feels alive and shared.

#### Acceptance Criteria

1. THE Environment_System SHALL tính Game_Clock bằng hàm thuần trong `shared/` từ Server_Time và độ dài 1 ngày game khai báo trong cấu hình, mặc định 120 phút.
2. WHEN Game_Client vào game, THE Environment_System SHALL gửi Server_Time hiện tại, độ dài 1 ngày game và Weather_State của mọi Zone cho Game_Client đó.
3. THE Game_Client SHALL tính Game_Clock bằng cùng hàm thuần trong `shared/` từ Server_Time đã đồng bộ, lệch tối đa 2 giây so với Game_Server.
4. THE Sky_Renderer SHALL đổi hướng mặt trời, mặt trăng, màu trời, màu sương mù và cường độ ánh sáng liên tục theo Game_Clock, với ngày từ 05:00 đến 18:00, bình minh và hoàng hôn mỗi lần 1 giờ game, đêm từ 19:00 đến 04:00.
5. WHILE Game_Clock trong khoảng đêm, THE Sky_Renderer SHALL hiển thị sao và mặt trăng, giữ độ sáng cảnh tối thiểu 25% độ sáng ban ngày.
6. WHILE Game_Clock trong khoảng đêm, THE Game_Client SHALL bật ánh sáng đèn lồng, cửa sổ và đỉnh hương trên công trình.
7. THE Environment_System SHALL chọn Weather_State cho mỗi Zone theo Climate_Table, mỗi đợt kéo dài 20 đến 40 phút Server_Time.
8. THE Environment_System SHALL tính Weather_State bằng hàm tất định từ Server_Time và seed thế giới, sao cho Game_Server khởi động lại cho cùng Weather_State tại cùng Server_Time.
9. IF Climate_Table của một Zone không cho phép tuyết, THEN THE Environment_System SHALL loại tuyết khỏi các lựa chọn thời tiết của Zone đó.
10. WHEN Weather_State của một Zone đổi, THE Environment_System SHALL gửi Weather_State mới cho mọi Game_Client đang trực tuyến.
11. WHEN Weather_State đổi hoặc Player đi sang Zone khác, THE Weather_Renderer SHALL trộn dần từ thời tiết cũ sang thời tiết mới trong 30 giây.
12. WHILE thời tiết là mưa, THE Weather_Renderer SHALL vẽ hạt mưa quanh camera, vệt nước trên mặt đất, vòng gợn trên mặt nước và phát âm thanh mưa.
13. WHILE thời tiết là sương mù, THE Sky_Renderer SHALL giảm tầm nhìn sương mù xuống 60 m đến 120 m tùy cường độ.
14. WHILE thời tiết là tuyết, THE Weather_Renderer SHALL vẽ hạt tuyết quanh camera và tăng độ phủ trắng của Terrain_Layer tuyết trên mặt phẳng.
15. WHILE camera nằm dưới mái công trình có Collider mái hoặc trong Structure_Set dạng động, THE Weather_Renderer SHALL ẩn hạt mưa và tuyết trong vùng có mái che.
16. THE Game_Server SHALL dùng Game_Clock và Weather_State chỉ cho hình ảnh, âm thanh và lịch NPC, không thay đổi chỉ số chiến đấu, tốc độ hay tầm nhìn mô phỏng.
17. WHILE Gfx_Quality là Thấp, THE Weather_Renderer SHALL giảm số hạt thời tiết còn tối đa 30% so với Cao và tắt vệt nước trên mặt đất.
18. THE Debug_Panel SHALL hiển thị Game_Clock, Weather_State của Zone hiện tại và độ lệch Server_Time so với Game_Server.

### Requirement 6: Địa hình nhiều lớp, đá trang trí và đường mòn (ưu tiên 2)

**User Story:** As a Player, I want ground that looks like grass, dirt, rock, sand and snow in the right places, with rocks and trails, so that the world looks natural and I can follow paths to each zone.

#### Acceptance Criteria

1. THE Terrain_Renderer SHALL trộn 5 Terrain_Layer (cỏ, đất, đá, cát, tuyết) theo độ cao, độ dốc và Trail_Network, với trọng số tính theo từng điểm ảnh.
2. THE Terrain_Renderer SHALL dùng texture tự sinh bằng code cho mỗi Terrain_Layer, có chi tiết thấy được ở khoảng cách 2 m và không lộ lặp lại rõ ở khoảng cách 50 m.
3. THE Terrain_Renderer SHALL đặt lớp đá ở mặt dốc hơn 35°, lớp cát ở dải ven nước tới 1,4 m trên mực nước, lớp tuyết ở độ cao trên 105 m và mặt dốc dưới 45°, khớp quy tắc tô màu hiện có.
4. THE Trail_Network SHALL khai báo đường mòn nối quảng trường với lối vào của mọi Zone trong spec lối chơi, rộng 3 đến 5 m, không đi qua nước sâu hơn 0,5 m và không đi qua mặt dốc hơn 30°.
5. THE Terrain_Renderer SHALL vẽ đường mòn từ Trail_Network bằng Terrain_Layer đất có viền chuyển dần sang cỏ, thay cho `roadMask` hiện có và giữ đường đã có.
6. THE Game_Client SHALL đặt đá trang trí tối thiểu 6 kiểu bằng vị trí tất định từ seed thế giới, không đặt trên đường mòn, trong quảng trường hoặc trong nước sâu.
7. WHERE đá trang trí cao trên 1,2 m, THE Game_Server SHALL tạo Collider cho đá đó từ cùng nguồn dữ liệu vị trí mà Game_Client dùng để dựng hình, theo quy tắc Yêu cầu 8.3 spec lối chơi.
8. THE Game_Server SHALL có kiểm thử tự động xác nhận mỗi Zone có đường mòn từ quảng trường tới lối vào Zone đi được bằng mô phỏng di chuyển trong `shared/movement.ts` mà không bị Collider hay vách dốc chặn.
9. WHILE Gfx_Quality là Thấp, THE Terrain_Renderer SHALL giảm số lần lấy mẫu texture mỗi điểm ảnh xuống tối đa 3 Terrain_Layer gần nhất và giữ đúng màu chủ đạo của từng vùng.

### Requirement 7: Nước phản chiếu, sóng và thác (ưu tiên 2)

**User Story:** As a Player, I want lakes and seas that reflect the world and waterfalls that move, so that water looks real.

#### Acceptance Criteria

1. WHILE Gfx_Quality là Cao, THE Water_Renderer SHALL phản chiếu trời, địa hình, công trình và nhân vật trên mặt nước bằng ảnh phản chiếu ở nửa độ phân giải màn hình, méo theo sóng.
2. WHILE Gfx_Quality là Thấp, THE Water_Renderer SHALL dùng phản chiếu màu trời Fresnel hiện có, không vẽ ảnh phản chiếu.
3. THE Water_Renderer SHALL đổi màu phản chiếu, ánh mặt trời hoặc mặt trăng trên mặt nước theo Game_Clock và Weather_State.
4. THE Water_Renderer SHALL giữ sóng, bọt ven bờ và độ trong theo độ sâu hiện có, và thêm gợn sóng quanh Player đang lội nước.
5. THE Game_Server SHALL khai báo tối thiểu 3 Waterfall trong `shared/data/` tại nơi địa hình có vách dốc cạnh nước.
6. THE Water_Renderer SHALL vẽ mỗi Waterfall bằng dải nước chảy có texture cuộn, bọt ở chân thác và hạt bụi nước.
7. WHILE Player trong 60 m quanh một Waterfall, THE Game_Client SHALL phát âm thanh thác nhỏ dần theo khoảng cách và tắt âm thanh ngoài 60 m.
8. THE Game_Server SHALL dùng mặt nước và Waterfall chỉ cho hình ảnh và âm thanh, giữ nguyên luật lội nước hiện có theo `WATER_LEVEL`.

### Requirement 8: Vùng đất có kiến trúc riêng (ưu tiên 2)

**User Story:** As a Player, I want each zone to have its own villages, caves and temples, so that exploring feels varied.

#### Acceptance Criteria

1. THE Game_Server SHALL khai báo ít nhất 1 Structure_Set cho mỗi Zone của Yêu cầu 1 spec lối chơi, tổng cộng tối thiểu 2 làng, 2 động và 2 đền trên toàn bản đồ.
2. THE Structure_Set SHALL dùng phong cách kiến trúc riêng theo chủ đề Zone (vật liệu, màu mái, kiểu cột), khai báo trong dữ liệu Structure_Set.
3. THE Game_Server SHALL tạo Collider trong `shared/structures.ts` cho tường, cột, mái thấp, vách động và bậc đá của mọi Structure_Set, dùng cờ `floor` cho sàn và bậc có thể đứng lên.
4. THE Game_Client SHALL dựng hình Structure_Set từ cùng dữ liệu sinh Collider, sao cho vị trí và kích thước hình vẽ trùng Collider trong sai số 0,1 m.
5. THE Game_Server SHALL có kiểm thử tự động xác nhận Structure_Set không chồng lên vùng sinh quái, điểm hồi sinh, Waypoint, Trail_Network và không nằm trong nước sâu hơn 0,5 m.
6. THE Game_Server SHALL có kiểm thử tự động xác nhận mỗi lối vào làng, động và đền đi được từ Trail_Network bằng mô phỏng di chuyển trong `shared/movement.ts`.
7. WHEN camera bị Collider của Structure_Set che, THE Game_Client SHALL xử lý camera theo Yêu cầu 8.9 và 8.10 spec lối chơi.
8. WHILE Player ở trong Structure_Set dạng động, THE Sky_Renderer SHALL giảm ánh sáng mặt trời và sương mù ngoài trời, dùng ánh sáng riêng của động khai báo trong dữ liệu.
9. WHERE Structure_Set là làng, THE Game_Server SHALL đặt Waypoint và tối thiểu 3 NPC dân làng trong làng đó.
10. THE Game_Client SHALL dùng lại hình học và vật liệu giữa các Structure_Set cùng phong cách bằng instancing hoặc gộp lưới để giữ ngân sách draw call ở Yêu cầu 15.

### Requirement 9: Hậu kỳ bloom, god rays và độ sâu trường ảnh (ưu tiên 2)

**User Story:** As a Player, I want glowing light, sun shafts and soft depth blur, so that scenes look cinematic without hurting readability.

#### Acceptance Criteria

1. WHILE Gfx_Quality là Cao, THE Post_Pipeline SHALL áp dụng bloom (đã có), god rays và độ sâu trường ảnh theo thứ tự trước bước chỉnh màu hiện có.
2. WHILE mặt trời hoặc mặt trăng nằm trong khung hình hoặc cách mép khung hình tối đa 20% chiều rộng, THE Post_Pipeline SHALL vẽ god rays từ vị trí nguồn sáng, bị che bởi địa hình, cây và công trình.
3. WHILE thời tiết là mưa hoặc sương mù dày, THE Post_Pipeline SHALL giảm cường độ god rays theo cường độ thời tiết.
4. THE Post_Pipeline SHALL lấy nét độ sâu trường ảnh vào Player của người chơi và chỉ làm mờ vật ở xa hơn 40 m khỏi camera, giữ rõ nét bảng tên, Ground_Drop và mục tiêu đang chọn.
5. THE Game_Client SHALL cho bật/tắt riêng bloom, god rays và độ sâu trường ảnh trong cửa sổ Hệ thống và lưu lựa chọn trong `localStorage`.
6. WHILE Gfx_Quality là Thấp, THE Post_Pipeline SHALL tắt bloom, god rays và độ sâu trường ảnh bất kể lựa chọn bật/tắt riêng.
7. THE Post_Pipeline SHALL thêm tối đa 4 ms thời gian GPU mỗi khung hình cho god rays và độ sâu trường ảnh cộng lại trên máy tầm trung tham chiếu ở 1920×1080.

### Requirement 10: NPC đi lại và sinh hoạt theo giờ (ưu tiên 3)

**User Story:** As a Player, I want NPCs that walk around and follow a daily routine but are still easy to find, so that the town feels lived in without making quests annoying.

#### Acceptance Criteria

1. THE NPC_Schedule SHALL khai báo cho mỗi NPC đi lại các khung giờ Game_Clock, mỗi khung gồm địa điểm, hoạt động (đứng, đi dạo, làm việc, ngồi, ngủ) và tư thế.
2. THE NPC_System SHALL mô phỏng vị trí và hướng NPC trên Game_Server theo NPC_Schedule, đi theo Trail_Network hoặc đường đi trong `shared/pathfinding.ts` với tốc độ 1,6 m/giây, chịu Collider như Player.
3. THE NPC_System SHALL tính vị trí NPC bằng hàm tất định từ Game_Clock và NPC_Schedule, sao cho Game_Server khởi động lại cho cùng vị trí NPC tại cùng Server_Time khi không có Player tương tác.
4. THE Game_Server SHALL gửi vị trí, hướng và hoạt động NPC trong snapshot cho Game_Client trong bán kính 200 m.
5. THE Game_Server SHALL kiểm tra khoảng cách tương tác `NPC_INTERACT_RANGE` (6 m) theo vị trí NPC do NPC_System tính, cho mọi yêu cầu nói chuyện, nhận và trả nhiệm vụ, mua bán, cường hóa, chế tạo, kho đồ, dịch chuyển và lập bang.
6. WHEN Player mở hội thoại với NPC trong 6 m, THE NPC_System SHALL cho NPC đó dừng lại, quay về phía Player và đứng yên cho tới 60 giây sau lần tương tác cuối của mọi Player trong 6 m.
7. WHEN NPC hết thời gian đứng yên, THE NPC_System SHALL cho NPC quay lại hoạt động đúng theo khung giờ hiện tại của NPC_Schedule.
8. THE NPC_Schedule SHALL giữ mỗi NPC giao hoặc trả nhiệm vụ trong 25 m quanh điểm gốc và trong vùng an toàn ở mọi khung giờ.
9. THE NPC_Schedule SHALL giữ NPC có cửa hàng, lò rèn, kho đồ, dịch chuyển hoặc lập bang đứng tại vị trí làm việc cố định ở mọi khung giờ.
10. WHILE NPC trong hoạt động ngủ, THE Game_Client SHALL hiển thị NPC ở tư thế ngủ.
11. WHEN Player mở hội thoại với NPC đang ngủ, THE NPC_System SHALL đánh thức NPC và cho tương tác như bình thường.
12. THE Game_Client SHALL dùng vị trí NPC hiện tại từ Game_Server cho mũi tên và khoảng cách trong bảng theo dõi nhiệm vụ.
13. WHEN Player bấm tên NPC trong bảng theo dõi nhiệm vụ, THE Game_Client SHALL gửi yêu cầu Auto_Approach tới NPC đó theo Yêu cầu 7.10 spec lối chơi.
14. THE Game_Server SHALL có kiểm thử tự động xác nhận mọi NPC giao hoặc trả nhiệm vụ nằm trong vùng an toàn và trong 25 m quanh điểm gốc ở mọi phút của một ngày Game_Clock.
15. THE NPC_System SHALL giới hạn tối đa 30 NPC đi lại trên toàn bản đồ và dùng tối đa 1 ms mỗi tick cho toàn bộ NPC.

### Requirement 11: Hội thoại nhiều nhánh và cốt truyện (ưu tiên 3)

**User Story:** As a Player, I want conversations with choices and a story that remembers what I chose, so that NPCs feel like characters rather than quest boards.

#### Acceptance Criteria

1. THE Dialogue_Tree SHALL khai báo nút lời thoại, tối đa 6 lựa chọn mỗi nút, điều kiện hiển thị lựa chọn (cấp, môn phái, phe, trạng thái nhiệm vụ, Story_Flag, khung giờ Game_Clock) và hành động (nhận nhiệm vụ, trả nhiệm vụ, mở dịch vụ, đặt Story_Flag, kết thúc).
2. THE Game_Server SHALL cung cấp tối thiểu 12 Dialogue_Tree cốt truyện, mỗi cây tối thiểu 3 tầng lựa chọn, gắn với các NPC ở quảng trường và các làng.
3. WHEN Player mở hội thoại với NPC, THE Game_Client SHALL hiển thị nút đầu của Dialogue_Tree phù hợp điều kiện của Player, kèm các lựa chọn nhận và trả nhiệm vụ cùng các nút dịch vụ hiện có.
4. WHEN Player chọn một lựa chọn có hành động, THE Game_Client SHALL gửi id cây, id nút và id lựa chọn cho Game_Server.
5. WHEN Dialogue_System nhận một lựa chọn, THE Dialogue_System SHALL kiểm tra Player trong 6 m quanh NPC, nút thuộc cây của NPC đó và điều kiện của lựa chọn đúng với trạng thái Player trên Game_Server trước khi áp dụng hành động.
6. IF lựa chọn không tồn tại, không thuộc NPC, sai điều kiện hoặc Player ngoài 6 m, THEN THE Dialogue_System SHALL từ chối lựa chọn, không áp dụng hành động và gửi thông báo cho Game_Client.
7. WHEN hành động của lựa chọn đặt Story_Flag, THE Dialogue_System SHALL lưu Story_Flag vào Save_Data của Player.
8. THE Game_Server SHALL có kiểm thử dữ liệu tự động xác nhận trong mọi Dialogue_Tree: mọi id nút được tham chiếu đều tồn tại, mọi nút đều tới được từ nút đầu, mọi nút không phải nút kết thúc có ít nhất 1 lựa chọn, và mọi id nhiệm vụ, NPC, Story_Flag được tham chiếu đều tồn tại.
9. THE Game_Server SHALL có kiểm thử tự động xác nhận với mọi trạng thái Player, mỗi nút đang hiển thị có ít nhất 1 lựa chọn dùng được hoặc là nút kết thúc.
10. THE Game_Client SHALL hiển thị lời thoại từng chữ với tốc độ khai báo, cho phép bấm để hiện hết, và hiển thị tên, chức danh NPC cùng khung chân dung vẽ từ Character_Model.
11. WHEN Player đóng hội thoại giữa chừng, THE Dialogue_System SHALL giữ nguyên mọi Story_Flag đã đặt và cho mở lại từ nút đầu.

### Requirement 12: NPC chức năng mới (kho đồ, dịch chuyển) và xin gia nhập bang qua cửa sổ Bang hội (ưu tiên 3)

**User Story:** As a Player, I want NPCs for storing items and traveling between zones, and a guild window where I can browse guilds and apply to join from anywhere, so that common tasks are quick.

#### Acceptance Criteria

1. THE Game_Server SHALL đặt 1 Storage_Keeper và 1 Teleporter ở quảng trường và 1 Teleporter cạnh Waypoint của mỗi làng.
2. WHEN Player trong 6 m quanh Storage_Keeper mở kho, THE Game_Server SHALL gửi nội dung Account_Storage 60 ô của tài khoản Player đó cho Game_Client.
3. WHEN Player gửi yêu cầu cất một ô túi vào Account_Storage, THE Game_Server SHALL chuyển vật phẩm, số lượng và cấp cường hóa từ túi sang Account_Storage, gộp chồng theo luật túi hiện có.
4. WHEN Player gửi yêu cầu lấy một ô từ Account_Storage, THE Game_Server SHALL chuyển vật phẩm, số lượng và cấp cường hóa từ Account_Storage sang túi theo luật túi hiện có.
5. IF ô đích đầy, Player ngoài 6 m quanh Storage_Keeper, Player đang giao dịch hoặc vật phẩm là vật phẩm nhiệm vụ, THEN THE Game_Server SHALL từ chối yêu cầu kho đồ, giữ nguyên túi và Account_Storage, và gửi thông báo nêu lý do.
6. FOR ALL chuỗi thao tác cất và lấy hợp lệ, THE Game_Server SHALL bảo đảm tổng số lượng mỗi loại vật phẩm theo từng cấp cường hóa trong túi cộng Account_Storage không đổi (bất biến bảo toàn).
7. THE Game_Server SHALL ghi mỗi thao tác kho đồ vào SQLite trong một giao dịch gồm cả Save_Data túi đồ và Account_Storage, sao cho Game_Server dừng đột ngột không làm nhân đôi hay mất vật phẩm.
8. FOR ALL Account_Storage hợp lệ, THE Game_Server SHALL bảo đảm lưu rồi nạp lại cho Account_Storage bằng nội dung trước khi lưu (thuộc tính khứ hồi).
9. WHEN Player lần đầu đến trong 15 m quanh một Waypoint, THE Game_Server SHALL mở Waypoint đó cho Player, lưu vào Save_Data và gửi thông báo.
10. WHEN Player trong 6 m quanh Teleporter chọn một Waypoint đã mở, THE Game_Server SHALL trừ chi phí bằng 10 × cấp tối thiểu của Zone đích vàng (miễn phí khi đích là quảng trường), vận công 3 giây rồi đặt Player tại Waypoint đích.
11. IF Player yêu cầu dịch chuyển khi Waypoint chưa mở, thiếu vàng, giao tranh trong 6 giây gần nhất, đang ngự kiếm, đang giao dịch, đang chết hoặc bị khống chế, THEN THE Game_Server SHALL từ chối yêu cầu và gửi thông báo nêu lý do.
12. IF Player có Karma từ ngưỡng đỏ trở lên yêu cầu dịch chuyển tới Waypoint nằm trong vùng an toàn, THEN THE Game_Server SHALL từ chối yêu cầu theo Yêu cầu 5.8 spec lối chơi.
13. WHEN Player đang vận công dịch chuyển di chuyển, nhận sát thương hoặc bị khống chế, THE Game_Server SHALL hủy dịch chuyển và hoàn chi phí đã trừ.
14. WHEN dịch chuyển hoàn tất, THE Game_Server SHALL cho Player xuống Mount, đưa Summon và Spirit_Pet của Player tới cạnh Waypoint đích và gửi vị trí mới cho mọi Game_Client liên quan.
15. WHEN Player chưa có bang mở Guild_Window bằng phím G ở bất kỳ đâu trong thế giới, THE Guild_Window SHALL hiển thị danh sách bang (tên, số thành viên trên `GUILD_MAX_MEMBERS`, tên bang chủ, thông báo) do Game_Server gửi, cho xem chi tiết một bang và gửi Join_Request, không yêu cầu Player đứng gần NPC.
16. WHEN Game_Server nhận Join_Request hợp lệ, THE Game_Server SHALL lưu Join_Request trong 24 giờ Server_Time và gửi thông báo cho bang chủ và phó bang đang trực tuyến của bang đó.
17. WHILE Player là bang chủ hoặc phó bang, THE Guild_Window SHALL hiển thị danh sách Join_Request đang chờ của bang (tên, cấp, môn phái của người xin, thời điểm gửi) với nút duyệt và từ chối.
18. WHEN bang chủ hoặc phó bang duyệt một Join_Request, THE Game_Server SHALL kiểm tra người duyệt có quyền `canInvite` theo `shared/guild.ts`, rồi thêm người xin vào bang theo luật mời hiện có (giới hạn `GUILD_MAX_MEMBERS` 30 người, người xin chưa có bang) và xóa mọi Join_Request khác của người xin đó.
19. WHEN bang chủ hoặc phó bang từ chối một Join_Request, THE Game_Server SHALL xóa Join_Request đó và gửi thông báo cho người xin nếu đang trực tuyến.
20. IF Player gửi Join_Request khi đã có bang, đã có Join_Request đang chờ ở bang đó, đã có 3 Join_Request đang chờ, bang không tồn tại, bang đã đủ 30 người hoặc bang đã có 30 Join_Request đang chờ, THEN THE Game_Server SHALL từ chối Join_Request và gửi thông báo nêu lý do.
21. IF yêu cầu duyệt hoặc từ chối Join_Request đến từ Player không có quyền `canInvite` trong bang đó, Join_Request không tồn tại hoặc đã hết hạn, hoặc người xin đã vào bang khác, THEN THE Game_Server SHALL từ chối yêu cầu, không đổi thành viên bang và gửi thông báo nêu lý do.
22. THE Game_Server SHALL giữ chức năng lập bang ở NPC Vân Hạc (`GUILD_NPC`) theo luật Milestone 6 hiện có, không đổi điều kiện lập bang.

### Requirement 13: Model NPC đa dạng (ưu tiên 3)

**User Story:** As a Player, I want NPCs that look different from each other, so that I can recognize them and the world does not feel copy-pasted.

#### Acceptance Criteria

1. THE Character_Model SHALL hỗ trợ tối thiểu 12 kiểu NPC, gồm 5 kiểu hiện có (trưởng lão, thợ rèn, bà cụ, hộ vệ, y sư) và tối thiểu 7 kiểu mới (thủ kho, sư dịch chuyển, nông dân, thương nhân, đạo sĩ, thiếu nữ dân làng, tiều phu).
2. THE Character_Model SHALL dựng mỗi NPC từ Appearance, trang phục và đạo cụ khai báo trong dữ liệu NPC, dùng cùng đường dựng hình với Player.
3. WHERE NPC là dân làng không có tên riêng, THE Game_Client SHALL sinh Appearance và trang phục bằng hàm tất định từ id NPC, sao cho mọi Game_Client thấy cùng hình dáng.
4. THE Character_Model SHALL cung cấp tư thế và animation riêng cho mỗi hoạt động trong NPC_Schedule (đứng, đi dạo, làm việc, ngồi, ngủ) và cho từng kiểu NPC chức năng.
5. THE Game_Client SHALL hiển thị biểu tượng chức năng (kho đồ, dịch chuyển, lập bang, cửa hàng, lò rèn) trên bảng tên NPC chức năng cùng dấu nhiệm vụ ! / ? hiện có.

### Requirement 14: Asset tự làm và giữ API model (ràng buộc chung)

**User Story:** As the developer, I want every model and texture to be made by us in code, with stable model APIs, so that the game has no licensing risk and can later swap to our own glTF models.

#### Acceptance Criteria

1. THE Game_Client SHALL dựng mọi model, texture, hạt và âm thanh mới của spec này bằng code trong dự án hoặc từ file do nhóm phát triển tự vẽ, tự làm và lưu trong kho mã.
2. THE Game_Client SHALL chỉ tải model, texture, âm thanh và font từ mã nguồn và file nằm trong kho mã của dự án, loại trừ tài nguyên của game khác và thư viện asset bên ngoài.
3. THE Character_Model SHALL giữ API công khai `root`, `update(dt, AnimInput, time)`, `playAttack()`, `flashHit()` và thêm các hàm mới (đặt Appearance, đặt Equipment_Visual, đặt Enhance_Glow) qua một giao diện TypeScript dùng chung được với bản dựng glTF.
4. THE Monster_Model SHALL giữ API công khai hiện có và nhận Hit_Feedback qua cùng giao diện TypeScript với Character_Model.
5. THE Game_Client SHALL tách mã gọi Character_Model và Monster_Model khỏi cách dựng hình bên trong, sao cho thay bằng bản dựng glTF chỉ cần đổi lớp dựng hình mà không sửa `client/src/game.ts`.
6. THE Game_Client SHALL dùng chung texture canvas và hình học giữa các Character_Model có cùng tham số qua bộ nhớ đệm, giải phóng khi không còn model nào dùng.

### Requirement 15: Ngân sách hiệu năng và số liệu F3 (ràng buộc chung)

**User Story:** As a Player on a mid-range or weak PC, I want the game to stay smooth after the visual upgrade, so that better graphics do not make it unplayable.

#### Acceptance Criteria

1. WHILE Gfx_Quality là Cao, THE Game_Client SHALL đạt FPS trung bình từ 60 và FPS 1% thấp nhất từ 40 trong Benchmark_Scene trên máy tầm trung tham chiếu ở 1920×1080.
2. WHILE Gfx_Quality là Thấp, THE Game_Client SHALL đạt FPS trung bình từ 30 trong Benchmark_Scene trên máy yếu tham chiếu ở 1920×1080.
3. WHILE Gfx_Quality là Cao, THE Game_Client SHALL giữ tối đa 600 draw call và 1.500.000 tam giác mỗi khung hình trong Benchmark_Scene.
4. WHILE Gfx_Quality là Thấp, THE Game_Client SHALL giữ tối đa 300 draw call và 600.000 tam giác mỗi khung hình trong Benchmark_Scene.
5. THE Game_Client SHALL hiển thị Character_Model ở mức chi tiết đầy đủ cho tối đa 40 nhân vật trong 60 m ở Cao và 20 nhân vật trong 40 m ở Thấp, gần camera ưu tiên trước, các nhân vật còn lại ở mức giản lược hoặc khối đơn giản, và ẩn nhân vật ngoài 200 m.
6. WHILE Character_Model ở mức giản lược, THE Character_Model SHALL tắt biến dạng vải trên CPU, hạt Enhance_Glow và vệt sáng theo đường vung.
7. WHEN Game_Client cần dựng nhiều Character_Model mới cùng lúc, THE Game_Client SHALL chia việc dựng qua nhiều khung hình, tối đa 8 ms mỗi khung hình.
8. THE Game_Client SHALL giữ bộ nhớ texture GPU tối đa 512 MB ở Cao và 256 MB ở Thấp trong Benchmark_Scene.
9. WHEN người chơi đổi Gfx_Quality bằng F4 hoặc cửa sổ Hệ thống, THE Game_Client SHALL áp dụng mọi giới hạn của chế độ mới trong vòng 1 giây, không cần tải lại trang.
10. THE Debug_Panel SHALL hiển thị FPS, thời gian khung hình, draw call, số tam giác, số hình học, số texture, bộ nhớ texture ước tính, số nhân vật theo từng mức chi tiết, số hạt hiệu ứng và thời tiết, Game_Clock và Gfx_Quality hiện tại.
11. THE Showroom SHALL có Benchmark_Scene chạy 60 giây và in FPS trung bình, FPS 1% thấp nhất, draw call và tam giác lớn nhất ra màn hình và console.
12. THE Game_Server SHALL giữ thời gian tick trung bình dưới 33 ms với 100 Player trực tuyến sau khi thêm NPC_System, Environment_System và Account_Storage.

### Requirement 16: Lưu trữ, giao thức và tương thích dữ liệu (ràng buộc chung)

**User Story:** As an operator, I want the new data saved safely with a backed-up schema upgrade and old characters loading with defaults, so that the update deploys over the existing database without data loss.

#### Acceptance Criteria

1. THE Game_Server SHALL lưu Appearance, Waypoint đã mở và Story_Flag của từng nhân vật trong Save_Data.
2. THE Game_Server SHALL lưu Account_Storage và đơn xin gia nhập bang trong bảng SQLite tạo bằng Schema_Migration #5, có khóa ngoại tới tài khoản, nhân vật và bang hội.
3. THE Game_Server SHALL chỉ chạy Schema_Migration #5 khi `PRAGMA user_version` đã bằng 4 (Schema_Migration #4 của spec lối chơi đã chạy), thêm bước mới vào cuối mảng nâng cấp và không sửa bước đã phát hành.
4. WHEN Game_Server chạy Schema_Migration #5 trên cơ sở dữ liệu đã có dữ liệu, THE Game_Server SHALL sao lưu file `game.db.before-v5-...` trước khi chạy, chạy trong một giao dịch có kiểm tra khóa ngoại và giữ nguyên mọi tài khoản, nhân vật, bang hội và dữ liệu của spec lối chơi.
5. WHEN Game_Server nạp nhân vật thiếu các trường mới, THE Game_Server SHALL bổ sung Default_Appearance, danh sách Waypoint đã mở chỉ gồm quảng trường và danh sách Story_Flag rỗng.
6. IF Save_Data chứa id Waypoint, Story_Flag hoặc giá trị Appearance không còn trong dữ liệu `shared/data/`, THEN THE Game_Server SHALL loại bỏ mục đó (với Appearance: thay bằng Default_Appearance) khi nạp và ghi log cảnh báo kèm id nhân vật.
7. FOR ALL nhân vật hợp lệ, THE Game_Server SHALL bảo đảm lưu rồi nạp lại cho Appearance, Waypoint đã mở và Story_Flag tương đương trước khi lưu (thuộc tính khứ hồi).
8. THE Game_Server SHALL đặt `PROTOCOL_VERSION` = 7 cho mọi trường và tin mới của spec này (Appearance, mã hình dáng trang bị, cấp cường hóa vũ khí, Game_Clock, Weather_State, vị trí NPC, hội thoại, kho đồ, dịch chuyển, đơn xin gia nhập bang).
9. IF Game_Client gửi `PROTOCOL_VERSION` khác 7, THEN THE Lobby SHALL từ chối kết nối và gửi thông báo yêu cầu tải lại Game_Client theo cơ chế kiểm tra phiên bản hiện có.
10. THE Game_Server SHALL xử lý mọi yêu cầu mới từ Game_Client (Appearance khi tạo nhân vật, lựa chọn hội thoại, kho đồ, dịch chuyển, đơn xin gia nhập) như yêu cầu cần kiểm tra, từ chối id không tồn tại hoặc không thuộc Player, và áp dụng giới hạn tần suất input hiện có.
11. THE Game_Server SHALL có kiểm thử dữ liệu tự động xác nhận mọi id trong Appearance_Catalog, Visual_Catalog, Climate_Table, NPC_Schedule, Dialogue_Tree, Waypoint, Waterfall và Structure_Set là duy nhất, mọi tham chiếu (Zone, NPC, nhiệm vụ, vật phẩm) tồn tại và mọi con số là số hữu hạn trong khoảng khai báo.

### Requirement 17: Showroom xem mọi tùy chọn mới (ràng buộc chung)

**User Story:** As the developer, I want the showroom to show every appearance option, gear, enhancement glow, time of day and weather, so that I can check visuals without running the server.

#### Acceptance Criteria

1. THE Showroom SHALL cho chọn mọi tham số Appearance trong Appearance_Catalog, nút ngẫu nhiên và hiển thị chuỗi Appearance đã mã hóa bằng Appearance_Codec.
2. THE Showroom SHALL cho chọn món trang bị của từng ô theo môn phái, bậc và món hiếm, và cấp cường hóa vũ khí từ +0 đến +10.
3. THE Showroom SHALL cho chọn mọi Anim_State, đòn đánh của từng loại vũ khí, Hit_Feedback và tốc độ phát chậm 0,25 lần để kiểm tra trộn chuyển trạng thái.
4. THE Showroom SHALL cho kéo Game_Clock từ 00:00 đến 24:00 và chọn mọi loại thời tiết với cường độ 0 đến 1, dùng cùng Sky_Renderer và Weather_Renderer với game.
5. THE Showroom SHALL hiển thị mọi kiểu NPC với mọi hoạt động trong NPC_Schedule, mọi Structure_Set, mẫu Waterfall và mặt nước.
6. THE Showroom SHALL cho đổi Gfx_Quality và bật/tắt riêng bloom, god rays, độ sâu trường ảnh, và hiển thị Debug_Panel.
7. THE Showroom SHALL chạy hoàn toàn trên Game_Client, không kết nối Game_Server.
