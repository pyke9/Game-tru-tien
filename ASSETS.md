# Danh sách hình và model của Vân Tiêu Lục

File này dành cho họa sĩ hoặc người tạo hình bằng công cụ khác. Mỗi mục ghi tên file, kích thước, nền, và mô tả để làm hình.

## Cách thêm một file

1. Đặt file vào `client/public/` theo đúng đường dẫn trong bảng.
2. Khai báo một dòng trong `client/src/assets.ts` (`PORTRAITS` hoặc `MONSTER_MODELS`).
3. Chạy `npm test`. Bài `tests/gltfMonster.test.ts` báo ngay nếu file thiếu hoặc id sai.

Mục chưa khai báo thì game dùng hình tạm: chân dung là thẻ tên theo màu áo, quái là model dựng bằng code. Xóa dòng khai báo là quay lại hình tạm.

## Phong cách chung

- Tiên hiệp thủy mặc pha màu hiện đại: núi mây, linh khí, ánh sáng dịu. Mảng tối ngả xanh mực, điểm nhấn vàng cổ và xanh ngọc.
- Thiết kế gốc. Không dựa theo nhân vật, logo hay trang phục của phim, truyện, game có sẵn.
- Không chữ, không dấu bản quyền, không khung viền trong hình.

| Màu nền tảng | Mã |
|---|---|
| Vàng cổ (viền, tiêu đề) | `#e9cf93` |
| Các màu mực, ngọc, son | xem các biến đầu file `client/src/style.css` |
| Màu năm hệ | xem `ELEMENTS` trong `shared/elements.ts` |

## 1. Chân dung

Tranh dọc 1024 × 1536, PNG hoặc WebP, nền tối đặc (không trong suốt). Người đứng giữa, thấy từ đầu tới gối, mặt ở một phần ba trên, ánh sáng từ trên trái. Nên giữ mỗi file dưới 400 KB.

### Đã có

| File | Đang dùng ở |
|---|---|
| `portraits/elder.png` | Hội thoại Vân Hạc, bộ tranh ở màn đăng nhập |
| `portraits/alchemist.png` | Hội thoại Thanh Y, bộ tranh ở màn đăng nhập |
| `portraits/hero.png` | Bộ tranh ở màn đăng nhập |
| `portraits/ice.png` | Bộ tranh ở màn đăng nhập |
| `portraits/demon.png` | Bộ tranh ở màn đăng nhập |

Năm file này nặng khoảng 2 MB mỗi file. Khi có dịp nên xuất lại bản WebP nhẹ hơn.

### Cần làm

| File | Id khai báo | Mô tả để tạo hình |
|---|---|---|
| `portraits/han_thiet.png` | `han_thiet` | Hàn Thiết, thợ rèn trung niên, vai rộng, đầu cạo, râu ngắn. Áo vải nâu `#5a4636`, tạp dề da, viền cam đồng `#c27a35`. Tay cầm búa rèn, sau lưng là ánh lửa lò và tàn lửa. Nét mặt cương trực. |
| `portraits/ba_to.png` | `ba_to` | Bà Tô, chủ dược điếm, bà lão tóc bạc búi thấp cài trâm gỗ. Áo tím trầm `#7a5a8c`, viền vàng nhạt `#e8c86b`. Tay nâng bình đan nhỏ, sau lưng là tủ thuốc nhiều ngăn. Ánh mắt hiền và tinh. |
| `portraits/ly_tuan_son.png` | `ly_tuan_son` | Lý Tuần Sơn, đội trưởng tuần sơn khoảng ba mươi tuổi, dáng rắn rỏi. Áo xanh rêu `#4a5e3a`, giáp vai da, viền vàng đất `#b8a06b`. Tay đặt lên chuôi đao, sau lưng là đường núi trong sương sớm. Vẻ cảnh giác. |

## 2. Hoa văn vải

| File | Kích thước | Nền | Nội dung |
|---|---|---|---|
| `brocade.png` (đã có) | 1254 × 1254 | Đặc | Năm dải dọc bằng nhau, thứ tự: băng, nam chính, trưởng lão, đan sư, ma tu |
| `npc-brocade.png` (đã có) | 1254 × 1254 | Đặc | Ba dải dọc bằng nhau, thứ tự: thợ rèn, bà lão, tuần sơn |

Thay file thì giữ nguyên số dải và thứ tự. Mỗi dải là vải trải phẳng, chiếu sáng đều, hoa văn dồn về gấu áo ở phía dưới.

## 3. Model sinh vật (GLB): bảng kiểm kê

Trạng thái: bảng kiểm kê và ba mẫu đã duyệt. **Đã chạy trong game**: nam Lăng Tiêu (`nam_lang_tieu.glb`, kèm `kiem.glb`), Vân Hạc (`van_hac.glb`), Tịch Lang (`tich_lang.glb`); động tác người dùng chung `dong_tac_nguoi.glb`. Ảnh chụp trong game: `docs/mau-*.png`. Các mục còn lại vẫn là hình dựng bằng code. Mọi model lấy từ nguồn miễn phí có giấy phép cho dùng trong game, chi phí 0 đồng. Mỗi file khi đưa vào game phải có một dòng trong `CREDITS.md` (tên, tác giả, link, giấy phép, ngày tải, đã sửa gì).

### Nguồn và quy tắc giấy phép

| Mã | Nguồn | Giấy phép | Ghi chú |
|---|---|---|---|
| V | [vinish.dev/free-3d-models](https://vinish.dev/free-3d-models) | CC BY 4.0 (theo trang nguồn) | Tải không cần tài khoản. Dùng thương mại và sửa được, bắt buộc ghi nguồn |
| S | [sketchfab.com](https://sketchfab.com) | Xem từng model, chỉ nhận CC0 và CC BY | Cần tài khoản để tải |

- Không nhận NC (cấm thương mại), ND (cấm sửa), "Free Standard" chưa rõ quyền phát file qua web, và Mixamo (điều khoản không cho phát file rời, game web thì ai cũng tải được file).
- Không nhận model trích từ game khác dù người đăng gắn nhãn CC. Đã loại: Black Myth Wukong, The Elder Scrolls Blades, Dark and Light, Warcraft, Skyrim.

### Quy cách đưa vào game

- GLB 2.0, texture nằm trong file, mét, trục Y hướng lên, nhìn về +Z. File gốc 40.000 đến 125.000 tam giác nên phải giảm lưới.
- Quy ước xương (`tests/rigContract.test.ts` kiểm tra): gốc ở mặt đất giữa hai chân, tay trái ở +X. Người dùng chung 65 xương tên kiểu `Hips`, `Spine2`, `RightHand`; tư thế nghỉ chữ T, hông cao 0,965 m, trục bàn tay trùng trục thế giới để gắn vũ khí. Clip người chỉ xoay khớp và dời `Hips`; đi, chạy tại chỗ. Clip `Attack` của quái đánh tới nơi ở giữa clip (50%).
- Dùng lại clip cho người khác (`tests/clipReuse.test.ts`, mẫu là chào ôm quyền trong `client/src/entities/motion/salute.ts`): 65 xương cùng tên, cùng hướng nghỉ nên góc xoay chép thẳng, không cần ánh xạ. Cần để ý riêng: `Hips.position` tính theo hông cao 0,965 m, file có hông cao khác phải nhân lại; `Arm`, `ForeArm`, `Hand` của nữ ngắn hơn nam (xương vai ra cánh tay 13%, cánh tay 4%, cẳng tay 5%) nên hai tay chạm nhau hoặc chạm vật lệch khoảng 1 cm, cần khít hơn thì giải lại tay theo từng người; `UpLeg`, `Leg`, `Foot` khi đứng trên kiếm hoặc ngồi thú đã giải riêng trong `motion/legPose.ts`; ngón tay phải theo cỡ cán vũ khí. Quái và thú có bộ xương khác, không nhận clip này.
- Mục tiêu sau khi giảm: quái thường 8.000 đến 15.000 tam giác, boss 25.000, người 20.000. Texture 1024, boss và người chơi 2048. Mỗi con thêm một bản nhẹ cho lúc ở xa.
- Quái cần các clip `Idle`, `Walk`, `Run`, `Attack` (chạm đòn ở giữa clip), `Death`; boss thêm `Charge`. Tên clip gốc khác thì đổi khi xử lý.
- Hai chân (H2) và bốn chân (H4) dùng xương. Loài khác ghi riêng ở cột Xương.

### 3.1 Người chơi (12 mục: 6 phái × nam, nữ)

Clip: đứng, đi, chạy, thế thủ, hai đòn đánh, thi triển, thiền, bay, nhảy, trúng đòn, gục. Thư viện động tác của V có 143 clip chung một bộ xương 65 khớp. Bay và thiền phải chỉnh thêm từ tư thế có sẵn.

| Phái | Hệ màu | Ngoại hình | Vũ khí riêng |
|---|---|---|---|
| Lăng Tiêu Kiếm Tông | Xanh `#4f7fd6`, trắng bạc | Kiếm tu, tóc búi đuôi dài, áo giao lĩnh thêu mây | Kiếm |
| Huyền Nham Tự | Vàng đất `#c98f2f`, nâu đỏ | Võ tăng vai rộng, đầu cạo, cà sa, tràng hạt | Trượng |
| Thiên Cơ Các | Tím `#7d5bd0`, vàng nhạt | Trận sư, mũ học sĩ, tay áo rất rộng, dải phù | La bàn, phù |
| Bích Thủy Cung | Ngọc `#35b3a8`, trắng | Nhạc tu, tóc dài, áo lụa nhiều lớp thêu sóng | Quạt |
| U Minh Điện | Lục sẫm `#3f5a3a`, lục sáng | Quỷ tu trùm mũ, áo choàng rách gấu | Phiên |
| Huyết Ảnh Môn | Đỏ `#9e1f33`, đen | Thích khách, khăn che cổ, áo gọn, giáp vai | Song nhận |

**Nguồn: chưa tìm được model miễn phí đạt chuẩn.** Không có người tiên hiệp nào vừa đẹp, vừa có xương, vừa rõ giấy phép. Cách đề xuất: ghép từ các model người của V dùng chung xương 65 khớp, gồm thân áo dài của Old Wizard, đầu trẻ, tóc dài, rồi vẽ lại màu và hoa văn thêu theo phái. Phải mở file ra mới biết có tách được từng phần hay không, nên làm ở bước mẫu.

Tùy chọn ngoại hình trong save giữ nguyên dữ liệu. Màu da, tóc, mắt, chiều cao, vóc dáng áp được lên model mới. Kiểu mặt và kiểu tóc sẽ ít lựa chọn hơn, vài số cũ trỏ chung một kiểu.

### 3.2 NPC (5 mục)

Clip: đứng, chào, nói chuyện, cử chỉ theo nghề. Xương H2.

| Tên | Vai trò | Ngoại hình | Model gốc dự kiến | Độ hợp |
|---|---|---|---|---|
| Vân Hạc | Trưởng lão tiếp dẫn | Lão ông tóc râu trắng, áo dài thêu gấm | V: Old Wizard | Tốt |
| Lý Tuần Sơn | Đội trưởng tuần sơn | Khoảng 30 tuổi, giáp vai da, áo rêu | V: Forest Ranger. Dự phòng S: Ancient Chinese generals | Khá |
| Hàn Thiết | Thợ rèn | Trung niên vai rộng, đầu cạo, tạp dề da | V: thân Heavy Man, ghép tạp dề. Dự phòng S: BlackSmith Free | Trung bình |
| Bà Tô | Chủ dược điếm | Bà lão búi tóc bạc, áo tím trầm | V: thân nữ và áo dài, đổi tóc, thêm nếp nhăn | Yếu |
| Thanh Y | Thảo dược sư | Nữ trẻ, áo lụa hồng nhạt viền vàng | Dùng chung cách ghép với nữ Bích Thủy | Yếu |

Khách qua đường (đợt 11, **đã chạy trong game**, dựng bằng `tools/models/wayfarers.mjs`, ảnh `docs/dot-11-trong-game.png`):

| Tên | File | Xuất hiện ở | Thiết kế |
|---|---|---|---|
| Lão ăn xin | `lao_an_xin.glb` | Kỳ ngộ gậy trúc | Râu tóc bạc rối, áo vải thô vá nhiều màu, gấu rách, gậy trúc sau lưng |
| Hồ Phúc | `ho_phuc.glb` | Kỳ ngộ xe hàng | Thương nhân đẫy đà, ria mép, mũ chỏm viền vàng, áo gấm nâu khoác đỏ, túi và sổ |
| Dân làng bị thương | `dan_lang.glb` | Cốt truyện riêng | Áo vải thô, khăn quấn đầu, băng chéo ngực và tay |
| Thương nhân Ngọc Thảo | `ngoc_thao.glb` | Hành thương | Cô chủ trẻ, hai búi cài trâm, áo cộc gấm xanh ngọc, váy lụa vàng nhạt |

Đệ tử lạc đường dùng model nam Lăng Tiêu; Vân Hạc dẫn đường dùng `van_hac.glb`.

### 3.3 Quái (31 mục)

Cột "Cách làm": **gốc** là dùng thẳng, **biến thể** là chung lưới với con gốc nhưng khác texture và chi tiết. Mọi boss có lưới riêng.

| Tên (`id`) | Hệ | Vai trò | Xương | Model gốc | Cách làm và nét riêng |
|---|---|---|---|---|---|
| Thanh Lang (`thanh_lang`) | Mộc | Thường | H4 | V: Gray Wolf | Gốc, lông xám xanh |
| Hắc Lang (`hac_lang`) | Thủy | Thường | H4 | V: Black Wolf | Gốc, đen ánh lam |
| Sương Lang (`suong_lang`) | Thủy | Thường | H4 | V: Arctic Wolf | Gốc, trắng phớt lam |
| Viêm Lang (`viem_lang`) | Hỏa | Thường | H4 | V: Maned Wolf | Gốc, chân cao, bờm đen, lông đỏ cam |
| Nguyệt Lang (`nguyet_lang`) | Thủy | Thường | H4 | V: Arctic Wolf | Biến thể, tím bạc, vệt trăng trên lưng |
| Vân Lang (`van_lang`) | Mộc | Thường | H4 | V: Gray Wolf | Biến thể, lông sáng, bờm dày |
| Tịch Lang (`tich_lang`) | Kim | Thường | H4 | V: Black Wolf | Biến thể, xanh đen, bụng bạc, mắt hổ phách, sẹo, giáp bạc ở trán, vai, hông |
| Hắc Phong Lang Vương (`hac_phong_vuong`) | Thủy | Boss | H4 | V: Three-Headed Hound | Lưới riêng, ba đầu, đen |
| Huyết Lang Vương (`huyet_vuong`) | Hỏa | Boss | H2 | V: Werewolf (Game Enemies) | Lưới riêng, lang nhân đỏ máu |
| Bạch Nha Lang Hoàng (`bach_nha`) | Kim | Boss thế giới | H2 | V: Werewolf (Monsters) | Lưới riêng, lang nhân bờm trắng bạc |
| Dã Trư (`da_tru`) | Thổ | Thường | H4 | V: Wild Boar | Gốc |
| Hồng Sa Trư (`hong_tru`) | Hỏa | Thường | H4 | V: Wild Boar | Biến thể, lông đỏ cát |
| Kim Mao Trư (`kim_tru`) | Kim | Thường | H4 | V: Wild Boar | Biến thể, bờm vàng |
| Cổ Mộc Trư (`co_tru`) | Mộc | Thường | H4 | V: Wild Boar | Biến thể, rêu và vỏ cây trên lưng |
| Xích Giáp Vương (`xich_vuong`) | Hỏa | Boss | H4 | V: White Rhino | Lưới riêng, da giáp đỏ, hai sừng |
| Liệt Diệm Thú (`liet_diem`) | Hỏa | Boss thế giới | H2 | V: Minotaur | Lưới riêng, đầu thú có sừng, thân nung đỏ |
| Mộc Linh (`moc_linh`) | Mộc | Thường | H2 | V: Treant | Gốc |
| Điệp Linh (`diep_linh`) | Mộc | Thường | H2 | V: Mushroom King | Gốc, thu nhỏ, sắc hồng |
| Âm Linh (`am_linh`) | Thủy | Thường | H2 | V: Antler Wraith | Gốc, tím tro |
| Tàn Tinh Linh (`tan_linh`) | Thủy | Thường | H2 | V: Deep Lurker | Gốc, xanh lam |
| Ngân Linh (`ngan_linh`) | Kim | Thường | Lơ lửng | V: Ghost Knight (Game Enemies) | Gốc, giáp rỗng ánh bạc |
| Thiên Tinh Quân (`tinh_quan`) | Kim | Boss | H2 + cánh | V: Gargoyle | Lưới riêng, có cánh, đá xanh sao |
| Quy Khư Chủ (`quy_khu_chu`) | Thủy | Boss | Xúc tu | V: Kraken | Lưới riêng, thủy quái mười tay |
| Ngân Hà Tinh Chủ (`ngan_ha`) | Thủy | Boss thế giới | Rồng dài | V: Eastern Dragon | Lưới riêng, rồng phương Đông xanh tím |
| Thạch Khôi (`thach_khoi`) | Thổ | Thường | H2 | V: Stone Golem (Monsters) | Gốc |
| Lôi Khôi (`loi_khoi`) | Mộc | Thường | H2 | V: Stone Golem (Monsters) | Biến thể, đá tím, vân sét |
| Ngọc Khôi (`ngoc_khoi`) | Thổ | Thường | H2 | V: Stone Golem (Monsters) | Biến thể, ngọc lục |
| Băng Khôi (`bang_khoi`) | Thủy | Thường | H2 | V: Frost Troll | Gốc, gai băng trên lưng |
| Thực Nhật Khôi (`thuc_khoi`) | Hỏa | Thường | H2 | V: Lava Brute | Gốc |
| Vô Cực Thạch Vương (`vo_cuc_vuong`) | Thổ | Boss | H2 | V: Stone Golem (Boss Monsters) | Lưới riêng, cự nhân phủ rêu |
| Trấn Thiên Cự Linh (`tran_thien`) | Thổ | Boss thế giới | H2 | V: Lava Giant | Lưới riêng, đá nâu, vân vàng |

Sói của V chỉ có Idle, Walk, Trot, Run, Sit, Bark: phải làm thêm `Attack` và `Death` trên xương có sẵn. Game vẫn giữ nguyên cỡ, tầm đánh và chỉ số của từng con.

### 3.4 Triệu hồi và hình bóng (4 mục, **đã chạy trong game**, chất liệu ở `client/src/entities/spectre.ts`)

| Tên | Cách làm |
|---|---|
| Hồn Ma | Model Ngân Linh, chất liệu xanh ngọc trong suốt |
| Phân Thân | Model của chính người chơi, phủ đỏ |
| Tâm ma khi độ kiếp | Model người chơi, chất liệu bóng tối |
| Pháp tướng | Model người chơi phóng lớn, chất liệu phát sáng mờ |

### 3.5 Thú cưỡi và linh thú (6 mục)

| Tên | Xương | Model gốc | Độ hợp |
|---|---|---|---|
| Vân Mã | H4 | V: Arabian Horse | Tốt |
| Ngọc Lộc | H4 | V: Red Deer Stag, khoảng 11.000 tam giác | Trung bình: chân xoay theo khối, không có da co giãn |
| Tử Lân | H4 | **Chưa có kỳ lân nào hợp.** Tạm đề xuất ngựa Friesian của V, thêm sừng và vảy | Yếu |
| Tuyết Thố | H4 | V: Wild Rabbit, lông trắng | Tốt |
| Linh Hồ | H4 | V: Red Fox | Tốt |
| Thanh Điểu | Chim: thân, hai cánh, đuôi | V: Macaw, đổi lông xanh ngọc. Bay dùng clip riêng của chim | Khá |

### 3.6 Vũ khí (7 mục, gắn vào xương bàn tay)

| Vũ khí | Model gốc dự kiến |
|---|---|
| Kiếm | S: Chinese Sword - Han Jian, khoảng 1.000 tam giác. Dự phòng V: Knight Longsword |
| Song nhận | **Đã chạy trong game** (`song_nhan.glb`, ảnh `docs/vu-khi-1-trong-game.png`): V: Rondel Dagger (bậc 1), V: Shadow Dagger (bậc 3 trở lên), S: Hook Swords (bậc 2) |
| Quạt, đàn | **Đã chạy trong game** (`quat.glb`): S: Chinese Hand Fan (bậc 1, 2), Chinese Dragon Fan (bậc 3 trở lên), Guqin đeo lưng từ bậc 2 |
| Trượng | **Đã chạy trong game** (`truong.glb`): S: Bamboo Staff (bậc 1), japanese staff shakujo (bậc 2 trở lên) |
| La bàn, phù giấy | **Đã chạy trong game** (`la_ban.glb`): S: Astrolabi de Barcelona vẽ lại mặt bát quái; lá phù cắt từ vải War Banner |
| Phiên | **Đã chạy trong game** (`phien.glb`): S: War Banner, vẽ lại vải. Ảnh cả năm phái: `docs/vu-khi-2-trong-game.png` |
| Búa rèn | **Đã chạy trong game** (`de_ren.glb`): đe, búa, kìm tự dựng cho dự án, ảnh `docs/tho-ren-han-thiet.jpg` |

### Đợt 1 của Bước 3 (đã chạy trong game: `docs/dot-1-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Thanh Lang | Gray Wolf, 4,2 MB | Sói rừng gầy, lông xám xanh pha rêu, bờm rối dính lá, mắt lục nhạt |
| Hắc Lang | Black Wolf, đã có | Vai dày, lông đen ánh lam, bờm dựng, tai rách, mắt lam lạnh. Không giáp, không sẹo đỏ để khác Tịch Lang |
| Sương Lang | Arctic Wolf, 4,2 MB | Lông trắng phớt lam, bờm dài, sương đóng ở chân và chóp đuôi, mắt xanh băng |
| Viêm Lang | Maned Wolf, 4,2 MB | Chân cao, thân đỏ cam, bờm và chân đen than, vân than hồng sáng dọc lưng |
| Hắc Phong Lang Vương (boss) | Three-Headed Hound, 9,0 MB | Ba đầu, tím đen, thêm bờm lông gió quanh ba cổ, vòng gai thành vòng ấn cổ, mắt tím sáng |

### Đợt 2 của Bước 3 (đã chạy trong game: `docs/dot-2-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Nguyệt Lang | Arctic Wolf, đã có | Thân thon, tím bạc, bờm mượt rủ một bên, vệt trăng khuyết sáng trên lưng, mắt tím nhạt |
| Vân Lang | Gray Wolf, đã có | Lông trắng ngà ánh ngọc, bờm và đuôi xù như mây, chân ngắn lông dày, mắt ngọc |
| Huyết Lang Vương (boss) | Werewolf (Game Enemies), 8,9 MB | Lang nhân đứng hai chân, lưng gù, lông đỏ máu, vuốt dài, vết sẹo sáng ở ngực |
| Bạch Nha Lang Hoàng (boss thế giới) | Werewolf (Monsters), 6,3 MB | Lang nhân cao lớn, bờm trắng bạc phủ vai, nanh dài, vòng ấn vàng ở cổ và tay |
| Dã Trư | Wild Boar, 4,1 MB | Lợn rừng nâu đất, gù vai, bờm cứng dọc lưng, nanh cong, bùn khô ở chân |

### Đợt 3 của Bước 3 (đã chạy trong game: `docs/dot-3-*.png`)

| Tên | File gốc | Thiết kế |
|---|---|---|
| Hồng Sa Trư | Wild Boar, đã có | Lông đỏ cát ngắn, thân thấp dài, sống lưng đóng mảng cát kết, nanh ngắn cong ngược, mắt cam |
| Kim Mao Trư | Wild Boar, đã có | Bờm vàng dài phủ hai vai, thân nâu sẫm, nanh ánh kim, ấn vàng trên trán |
| Cổ Mộc Trư | Wild Boar, đã có | Lớp vỏ cây nứt trên lưng, rêu phủ vai, bờm lẫn lá, nanh như gỗ già, mắt lục |
| Xích Giáp Vương (boss) | White Rhino | Tê giác giáp đỏ, da xếp phiến như giáp trận, hai sừng cháy than, vân nung ở khe giáp |
| Liệt Diệm Thú (boss thế giới) | Minotaur | Thân người đầu thú, sừng rộng, da đen nứt vân lửa, bờm lửa sau gáy, rìu đôi nung đỏ |

### Đợt 4 của Bước 3 (đã chạy trong game: `docs/dot-4-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Mộc Linh | Treant, 3,8 MB | Cây cổ thụ biết đi, vỏ nứt lộ nhựa ngọc sáng, tán lá xanh pha vàng, râu rêu |
| Điệp Linh | Mushroom King, 6,0 MB | Nấm tinh thấp nhỏ, mũ hồng cánh bướm, đốm phấn sáng, thân trắng ngà |
| Âm Linh | Antler Wraith, 3,9 MB | Hồn ma gầy, sọ hươu sừng cao, áo rách tím tro, hốc mắt lửa lam |
| Tàn Tinh Linh | Deep Lurker, 2,6 MB | Thủy quái vảy lam sẫm, đốm sao dọc thân, đèn mồi như mảnh sao vỡ |
| Ngân Linh | Ghost Knight (Game Enemies), 7,5 MB | Bộ giáp bạc rỗng lơ lửng, vân mây khắc trên giáp, ruột là khói sáng trắng |

### Đợt 5 của Bước 3 (đã chạy trong game: `docs/dot-5-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Thạch Khôi | Stone Golem (Monsters), 3,5 MB | Đá xám xếp tảng, rêu ở khe, ấn cổ màu hổ phách trên ngực |
| Lôi Khôi | Stone Golem (Monsters), dùng chung | Đá tím sẫm, vai và lưng mọc tinh thể nhọn, vân sét sáng, dáng gầy |
| Ngọc Khôi | Stone Golem (Monsters), dùng chung | Ngọc lục bóng, phiến ngọc nhẵn viền vàng, dáng đậm |
| Băng Khôi | Frost Troll, 9,4 MB | Thân lam nhạt, gai băng trên lưng, râu băng, tay lớn |
| Thực Nhật Khôi | Lava Brute, 2,7 MB | Đá đen, vân dung nham, vành nhật thực sáng quanh ngực |

### Đợt 6 của Bước 3 (đã chạy trong game: `docs/dot-6-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Thiên Tinh Quân | Gargoyle, 2,9 MB | Tượng đá xanh đen có cánh, chòm sao vàng trên thân, viền cánh sáng bạc |
| Quy Khư Chủ | Kraken, 9,5 MB | Thủy quái nhiều xúc tu, da xanh vực sâu, giác hút phát sáng, mắt xoáy nước |
| Ngân Hà Tinh Chủ | Eastern Dragon, 4,5 MB | Rồng dài phương Đông, vảy lam tím, dải ngân hà chạy dọc lưng, sừng và râu bạc |
| Vô Cực Thạch Vương | Stone Golem (Boss Monsters), 9,2 MB | Cự nhân phủ rêu, vai mang trụ đá cổ, lõi vô cực sáng ở ngực |
| Trấn Thiên Cự Linh | Lava Giant, 10,7 MB | Đá nâu nguyên khối, vân vàng, giáp vai như mái điện, ấn trấn thiên trên trán |

### Đợt 7 của Bước 3 (đã chạy trong game: `docs/dot-7-*.png`)

| Tên | File gốc, dung lượng | Thiết kế |
|---|---|---|
| Vân Mã | Arabian Horse, 4,6 MB | Ngựa trắng ngà, bờm và đuôi dài như mây, yên gấm xanh viền bạc, móng ánh mây |
| Ngọc Lộc | Red Deer Stag, 0,6 MB (đầu, cổ, sừng) ghép thân Arabian Horse để có da co giãn | Hươu xanh ngọc, sừng ngọc trong nhiều nhánh, đốm sáng dọc lưng, vòng cổ bạc |
| Tuyết Thố | Wild Rabbit, 1,6 MB | Thỏ trắng hồng, tai dài, lông cổ xù, mắt hồng ngọc, trăng khuyết trên trán |
| Linh Hồ | Red Fox, 4,4 MB | Cáo cam vàng ba đuôi, đầu đuôi và chân như lửa, ấn đỏ trên trán |
| Thanh Điểu | Macaw, 9,6 MB | Chim xanh ngọc, mào và đuôi dài nhiều lông, viền cánh vàng |

### Đợt 8 của Bước 3 (đã chạy trong game: `docs/dot-8-*.png`)

| Tên | File gốc | Thiết kế |
|---|---|---|
| Tử Lân | Friesian Horse, sừng Eastern Dragon | Kỳ lân tím sẫm, vảy viền vàng ở cổ, vai, lưng, hông; sừng nhiều nhánh, bờm và râu tím, móng vàng |
| Lý Tuần Sơn | Forest Ranger, đầu Casual Man | Khoảng 30 tuổi, áo rêu, giáp vai da, áo choàng, băng trán, đao cong bên hông |
| Hàn Thiết | Heavy Man, đầu Casual Man, râu Forest Ranger | Thợ rèn đầu cạo, râu rậm, tay trần, tạp dề da, cầm búa |
| Bà Tô | Đầu Casual Woman, búi tóc Average Woman | Bà lão tóc bạc cài trâm, áo tím nhiều lớp, khăn vai thêu, mang túi thuốc và sách |
| Thanh Y | Casual Woman | Tóc dài búi nửa, áo hồng ba lớp viền vàng, đai lụa đỏ, ấn đỏ trên trán |

### Đợt 9 của Bước 3 (đã chạy trong game: `docs/dot-9-*.png`)

| Tên | File gốc | Thiết kế |
|---|---|---|
| Lăng Tiêu nữ | Casual Woman, áo Old Wizard | Kiếm tu áo xanh trắng thêu mây, tóc búi đuôi dài, ấn xanh trên trán, kiếm bên hông |
| Huyền Nham nam | Casual Man, hộ uyển Forest Ranger | Võ tăng vai rộng, đầu cạo có sáu chấm hương, cà sa vàng đất may ô, tràng hạt |
| Huyền Nham nữ | Casual Woman, hộ uyển Forest Ranger | Áo nâu đỏ ngoài áo vàng đất, tay bó, tóc búi, tràng hạt |
| Thiên Cơ nam | Casual Man, áo Old Wizard | Mũ học sĩ, áo tím tay rộng, áo khoác thêu chòm sao, dải phù ở đai |
| Thiên Cơ nữ | Casual Woman | Áo tím nhạt ba lớp, tóc búi cao cài trâm, dải phù, ấn sao trên trán |

Mặt nữ (ba người chơi và Thanh Y) đã làm lại theo góp ý: `tools/models/maiden.mjs` nắn mặt, vẽ lại mi, mày, môi, thêm tóc mai (`Hair_Front`); da trong game nhận nắng tán đều (`softLight.ts`).

Tóc của sáu người chơi và Thanh Y dựng lại bằng `tools/models/hair.mjs`: uốn tấm tóc gốc của Old Wizard thành lọn dày ôm sọ, ảnh sợi mới, mái và mai ôm mặt, dải lụa buộc tóc (`Hair_Ribbon`). Mặt nam vẽ lại bằng `gentPaint` trong `maiden.mjs`.

Cả bộ model đã nén từ 111,7 MB xuống 39,5 MB (41,8 MB sau Phần K) bằng `tools/models/pack.mjs` (chạy lại sau mỗi lần dựng model; `tests/modelPack.test.ts` báo lỗi nếu quên hoặc vượt 44 MB).

Trượng và phù của hai phái này vẫn là hình dựng bằng code (`handWeapon.ts`), thay ở đợt vũ khí.

### Đợt 10 của Bước 3 (đã chạy trong game: `docs/dot-10-*.png`)

| Tên | File gốc | Thiết kế |
|---|---|---|
| Bích Thủy nam | Casual Man, áo Old Wizard | Nhạc sư áo ngọc tay rộng, áo khoác trắng thêu sóng, ngọc bội có tua, tóc dài xõa |
| Bích Thủy nữ | Casual Woman, áo Old Wizard | Váy ngọc trắng ba lớp gấu lượn sóng, mắt xanh ngọc, ấn giọt nước |
| U Minh nam | Casual Man, mũ trùm và áo choàng Forest Ranger | Áo lục đen thêu bỉ ngạn lục, áo choàng rách gấu, mũ trùm, chuỗi hạt xương |
| U Minh nữ | Casual Woman, mũ trùm và áo choàng Forest Ranger | Váy lục đen xẻ tà, áo choàng rách gấu, môi sẫm, ấn quỷ hỏa |
| Huyết Ảnh nam | Casual Man, quần, ủng, hộ uyển Forest Ranger | Áo đỏ ngắn xẻ hông, áo ngoài đen thêu bỉ ngạn đỏ, khăn cổ hai đuôi, dao sau hông |
| Huyết Ảnh nữ | Casual Woman, quần, ủng, hộ uyển Forest Ranger | Như bản nam, dáng nữ, mắt đỏ sẫm, ấn lửa |

Kiểu tóc "trùm mũ" bật mảnh `Hood` (U Minh, Huyết Ảnh); phái không có mảnh này hiện tóc dài như trước. Vũ khí thay ở mục 3.6.

### Đợt 11: Phần K của `asset-reference-study` (đã chạy trong game)

| Tên | File | Thiết kế |
|---|---|---|
| Nham Lang | `nham_lang.glb`, 0,62 MB | Sói đá cùng họ Thanh Lang: vai gù phủ phiến đá, gai sống lưng, đuôi ngắn hình chùy |
| Nham Giác Vương | `nham_giac_vuong.glb`, 0,80 MB | Boss hai pha: bốn sừng, mai đá liền; pha hai nứt giáp, lộ tinh thể hổ phách. Ảnh và video hai pha `docs/nham-giac-vuong-hai-pha.*` (quay trước khi đổi thế húc và nứt giáp), ba thế báo đòn `docs/nham-giac-vuong-ba-the.jpg` |
| Lò rèn Hàn Thiết | `de_ren.glb`, 0,03 MB | Gõ đe theo nhịp, tia lửa, dừng tay khi có người nói chuyện |
| Bộ Vân Lộ | `trang_phuc_nam.glb`, `trang_phuc_nu.glb`, 0,41 MB mỗi file | Áo dài nhiều lớp, khăn vai thêu mây, tà nhọn. Hiện ở áo bậc 4 và 7 của Lăng Tiêu |
| Bộ Huyền Nhạc | cùng hai file trên | Áo ngắn, giáp vai và giáp tà ghép phiến, hộ uyển da. Hiện ở áo bậc 5 và 6 của Lăng Tiêu |
| Kiếm hai bộ | `kiem_bo.glb`, 0,04 MB | Kiếm mảnh chắn mây và kiếm bản rộng chắn đá |

So sánh ở cổng tây: `docs/so-sanh-cong-tay.jpg`. Hai con sói đá được tô sáng gấp khoảng 2,5 lần sau lần so này vì bản đầu gần như đen trong game.

### Phần N của `asset-reference-study` (đã chạy trong game)

| Tên | File | Thiết kế |
|---|---|---|
| Ngân Ti Chu | `ngan_ti_chu.glb`, 0,69 MB | Nhện chàm khớp bạc, hoa văn lam sáng trên bụng, tám mắt đỏ, lông tơ. Dựng bằng `tools/models/nhen.mjs`, chân bám dốc bằng `client/src/entities/spiderLegs.ts`. Ảnh `docs/ngan-ti-chu.jpg` |
| Cá chép Vũng Cá | `ca_canh.glb`, 0,01 MB | Chín con cá trắng đỏ, vàng kim, loang mực, bơi giữa hoa súng. Dựng bằng `tools/models/ca-canh.mjs`, bơi trong `client/src/world/koiPond.ts`. Ảnh `docs/vung-ca.jpg` |
| Xà Vương | `xa_vuong.glb`, 0,37 MB | Boss hai pha cùng bộ xương Lôi Xà: vảy tím đen viền vàng, năm sừng, râu dài. Pha đầu khoác xác cũ, pha hai mọc vây sét vàng. Ảnh `docs/xa-vuong-bai-thu.jpg` |
| Lôi Xà | `loi_xa.glb`, 0,28 MB | Rắn cổ bạnh, vảy ngọc sẫm, tia sét dọc sống lưng, sừng ngà. Hình, ảnh vảy và động tác tự dựng (`tools/models/loi-xa.mjs`). Thân bám vết đi bằng `client/src/entities/serpentTail.ts`. Ảnh `docs/loi-xa-bai-thu.jpg` |

### Cảnh quan từ cổng tây tới cửa động (Phần L của `asset-reference-study`, đã chạy trong game)

Không dùng file tải về. Cây, đá, vách sinh hình trong `client/src/world/`. Ảnh lá, hoa, vỏ cây, đá, sỏi và lá rụng vẽ bằng code lúc khởi động. Bảng mẫu ở `.kiro/specs/asset-reference-study/landscape-samples.md`, ảnh ở `docs/canh-quan-*.jpg`.

### 3.7 Tổng kết

- 58 mục sinh vật: 12 người chơi, 5 NPC, 31 quái, 4 hình bóng, 6 thú. Thêm 7 vũ khí.
- Quái dùng 23 model gốc, trong đó 10 boss mỗi con một model.
- Chi phí 0 credit. Dung lượng tải về ước khoảng 200 MB, sau khi giảm lưới và nén mục tiêu dưới 40 MB cho cả game.
- Đủ 12 người chơi. Vũ khí năm phái, 4 hình bóng và khách qua đường đã xong; búa rèn của Hàn Thiết xong ở đợt 11.

## 4. Không cần file

Biểu tượng kỹ năng, vật phẩm, nút menu là hình SVG vẽ trong `client/src/ui/icons.ts`. Âm thanh tổng hợp trực tiếp trong trình duyệt. Cảnh vật, cây, công trình dựng bằng code.

## Tối ưu lệnh vẽ (sau đợt 9)

- `client/src/entities/rig.ts`: khi đọc file, mọi mảnh về chung một bộ xương; mảnh cùng vật liệu vẽ một lần; bóng dùng một lưới nhẹ `ShadowCaster` ghép từ các bản `_LOD1`. Vì vậy mảnh lớn trong file mới nên có bản `_LOD1`.
- `client/src/entities/lazyMonster.ts`: quái tạo lúc file còn đang tải được thay bằng GLB khi tải xong.
- `client/src/world/lodInstances.ts`: cây và đá ở xa dùng hình thưa đỉnh.
- Đo tại quảng trường, 1600×900, Intel Iris Xe, mức Vừa, 5 người + 20 quái: khoảng 1800 lệnh vẽ, 49 FPS trước khi sửa; khoảng 740 lệnh vẽ, 64–67 FPS sau khi sửa.

## Nguồn gốc bản thử chuyển động Dã Trư

| Tệp | Tác giả và nguồn | Quyền phân phối ghi trong GLB | Lệnh dựng từ gốc repo |
|---|---|---|---|
| `client/public/models/da_tru.glb` và ảnh phụ `anh/` được GLB tham chiếu | [vinish.dev](https://vinish.dev/free-3d-models/), `wild-boar.glb` và phần lông từ `black-wolf.glb`, xem các chỉnh sửa ở [CREDITS.md](CREDITS.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), giữ ghi công, liên kết giấy phép và mô tả thay đổi | `node tools/models/boar.mjs "<thư mục nguồn>" da_tru` rồi `node tools/models/pack.mjs da_tru` |

Hai lệnh dựng ghi vào thư mục model của dự án. Khi chỉ cần xem, chạy `node tools/reference/rig.mjs` từ GLB hiện có. Kiểm tra danh sách ảnh dùng chung qua trường images của GLB. Dữ liệu nghiên cứu RAR không thuộc bản thử này.

## Bản thử Lăng Tiêu và Dã Trư

Bốn GLB trong bảng cùng các ảnh phụ mang thông tin tác giả vinish.dev, giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) theo metadata GLB và [ghi công của dự án](CREDITS.md). Giữ ghi công, nguồn, liên kết giấy phép và mô tả thay đổi khi phân phối. Chỉ dùng các bản nguồn đã đối chiếu. Thay SRC bằng đường dẫn thư mục nguồn trong dấu ngoặc kép. Chạy từng lệnh dựng ở bản sao dự án vì công cụ ghi trực tiếp vào client/public/models.

| Đích GLB | Đầu vào gốc | Lệnh dựng |
|---|---|---|
| nam_lang_tieu | old-wizard.glb, man-casual.glb | `node tools/models/human.mjs SRC hero` |
| kiem | knight-longsword.glb, old-wizard.glb | `node tools/models/sword.mjs SRC` |
| da_tru | wild-boar.glb, black-wolf.glb | `node tools/models/boar.mjs SRC da_tru` |
| dong_tac_nguoi | old-wizard.glb và các gói A1, A2, A3, A4, A5, A7, A8 theo CREDITS.md | `node tools/models/clips.mjs SRC` |

Chạy `node tools/models/pack.mjs all` sau khi dựng trọn bộ GLB chưa nén để chia sẻ ảnh giữa các model. Khi chỉ nén bốn file, vị trí lưu ảnh có thể khác. Để truy nguồn từng ảnh, chạy `node tools/reference/model-cost.mjs` rồi tra extras theo id tại nhóm current trong reference/reports/model-cost.json. Không dùng các ảnh mẫu RAR trong bản thử.
