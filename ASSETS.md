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

## 3. Model quái (GLB)

Game đọc được ngay khi khai báo. Yêu cầu chung:

- GLB 2.0, mọi texture đóng gói bên trong. Nén Meshopt được, không dùng Draco hoặc KTX2.
- Đơn vị mét, trục Y hướng lên, nhìn về +Z. File nhìn hướng khác thì khai báo thêm `yaw`.
- Game tự co về `height` và đặt chân chạm đất. Boss dùng chung cách khai báo, game nhân thêm hệ số cỡ của boss.
- Tối đa khoảng 8.000 tam giác cho quái thường, 25.000 cho boss. Một đến hai vật liệu, texture 1024 (boss 2048). Có tối đa vài chục con cùng lúc trên màn hình.
- Vật liệu PBR chuẩn. Mép lông, lá dùng alpha cắt (mask), không dùng trong suốt pha trộn.

Tên clip (đúng chữ hoa, chữ thường), clip chạy tại chỗ:

| Clip | Bắt buộc | Ghi chú |
|---|---|---|
| `Idle` | Có | Lặp, thở nhẹ |
| `Attack` | Có | Không lặp. Khoảnh khắc chạm đòn phải nằm đúng giữa clip (50%) |
| `Walk`, `Run` | Không | Lặp. Thiếu thì dùng clip gần nhất |
| `Charge` | Không | Tụ lực trước đại chiêu, game kéo dãn theo thời gian cảnh báo. Boss nên có |
| `Death` | Không | Gục xuống và giữ tư thế cuối. Thiếu thì game ngả cả thân |

### Bốn loài gốc, nên làm trước

| File | Id | `height` | Mô tả |
|---|---|---|---|
| `models/da_tru.glb` | `da_tru` | 1.44 | Dã Trư: lợn rừng vai u, lông nâu `#6b4a32` dựng dọc sống lưng, nanh cong ngà vàng |
| `models/thanh_lang.glb` | `thanh_lang` | 1.42 | Thanh Lang: sói xám xanh `#5d7f8a`, thân gọn, đuôi xù, mắt sáng nhạt |
| `models/moc_linh.glb` | `moc_linh` | 2.35 | Mộc Linh: tinh linh thân gỗ lơ lửng, tán lá xanh `#7ed36b`, rễ buông thay chân, lõi sáng giữa ngực |
| `models/thach_khoi.glb` | `thach_khoi` | 2.55 | Thạch Khôi: người đá ghép từ tảng xám `#8b8a84`, tay to chạm gối, khe nứt phát sáng |

### Biến thể và boss

Làm bằng cách đổi màu, đổi texture hoặc thêm chi tiết trên bốn loài gốc. `height` giữ như loài gốc.

| Loài | Quái thường (id) | Boss (id) |
|---|---|---|
| Sói | Hắc Lang (`hac_lang`), Sương Lang (`suong_lang`), Viêm Lang (`viem_lang`), Nguyệt Lang (`nguyet_lang`), Vân Lang (`van_lang`) | Hắc Phong Lang Vương (`hac_phong_vuong`): sừng, gai lưng, mắt đỏ. Huyết Lang Vương (`huyet_vuong`). Bạch Nha Lang Hoàng (`bach_nha`) |
| Lợn rừng | Hồng Sa Trư (`hong_tru`), Kim Mao Trư (`kim_tru`) | Xích Giáp Vương (`xich_vuong`): giáp vảy đỏ. Liệt Diệm Thú (`liet_diem`): bờm lửa |
| Tinh linh | Ngân Linh (`ngan_linh`), Điệp Linh (`diep_linh`), Âm Linh (`am_linh`) | Thiên Tinh Quân (`tinh_quan`): vòng sao quanh thân. Ngân Hà Tinh Chủ (`ngan_ha`) |
| Người đá | Lôi Khôi (`loi_khoi`), Ngọc Khôi (`ngoc_khoi`), Băng Khôi (`bang_khoi`) | Vô Cực Thạch Vương (`vo_cuc_vuong`). Trấn Thiên Cự Linh (`tran_thien`) |

Màu chủ đạo từng con: trường `color` trong `shared/data/monsters.ts`.

## 4. Model nhân vật và NPC (GLB)

Chưa nạp được vào game. Nhân vật cần thay trang phục, vũ khí, khuôn mặt và phối chuyển động nên phải có một mẫu đạt chuẩn trước rồi mới viết phần ghép vào. Quy cách bàn giao và cách duyệt mẫu: [docs/realistic-hero.md](docs/realistic-hero.md). Mở `/hero.html` để xem thử file.

## 5. Không cần file

Biểu tượng kỹ năng, vật phẩm, nút menu là hình SVG vẽ trong `client/src/ui/icons.ts`. Âm thanh tổng hợp trực tiếp trong trình duyệt. Cảnh vật, cây, công trình dựng bằng code.
