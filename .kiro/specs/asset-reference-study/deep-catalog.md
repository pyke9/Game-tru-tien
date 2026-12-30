# Khảo sát danh mục TruTienJade15

[Mở trang tra cứu cục bộ](../../../reference/reports/TruTienJade15/catalog/index.html). Tìm “rắn cát”, mở chi tiết để xem khoảng khung hình, bấm Map 53 hoặc Map 353. Chọn “Khoảng khung hình v6” để tìm sâu cát, nhện đen và rắn chín đuôi. Chọn “Tất cả trạng thái” nếu muốn thấy cả các mục chưa khớp.

## Phạm vi và độ tin cậy

Đọc 13 danh mục với 242.495 mục tệp. Mỗi danh mục được kiểm tra theo số bản ghi ở cuối gói, độ dài bản ghi sau giải nén, khoảng cách giữa các bản ghi và vị trí cuối. Không cộng các danh mục cũ nằm rải rác trong gói. Đây chưa phải toàn bộ mọi gói trong RAR.

Danh mục cuối models.pkx có 98.407 mục, dùng vị trí tính từ đầu models.pck. Có một mục vắt qua ranh giới hai tệp. Đọc theo luồng nối tiếp, đối chiếu kích thước nén và giải nén cho 33.999 mục thuộc bảy định dạng trong nhánh models/npcs. Không chạy chương trình trong kho.

| Định dạng | Số tệp | Đã kiểm tra |
|---|---:|---|
| SMD | 1.802 | 1.685 bảng đọc hết tới byte cuối theo cấu trúc v6, v8 và v9. 117 mục còn lại đã đọc được ở [P8](model-study.md) |
| BON | 4.909 | Chữ ký và trường đầu tệp. Hệ xương đã đọc ở [P8](model-study.md) |
| SKI | 2.409 | 2.404 bảng tên ảnh đọc theo số lượng và độ dài, 5 tệp dùng cách dò cũ |
| STCK | 17.389 | Chữ ký và liên kết theo tên. Khóa chuyển động đã đọc ở [P8](model-study.md) |
| DDS | 5.116 | 5.099 ảnh thu nhỏ RGB cục bộ, bỏ qua 17 ảnh ngoài khả năng trình đọc |
| ECM và TGA | 2.355 và 19 | Kích thước và phần đầu tệp |

Trang tra cứu đếm theo **tệp SMD**, gồm cả biến thể và đạo cụ. Có 1.591 mục có ảnh xem được. Bộ lọc “Đủ liên kết STCK” trả 1.091 mục có tên xương, lưới, ảnh và đủ số tham chiếu STCK khớp tệp theo đường dẫn. Điều này chưa chứng minh model hiển thị đúng, trọng số hợp lệ hay chuyển động phát được. Một mục STCK có thể là điểm gắn.

| Nhánh quái | SMD | Đủ liên kết STCK |
|---|---:|---:|
| Boss | 148 | 95 |
| Hình người | 170 | 109 |
| Nguyên tố | 153 | 69 |
| Dã thú | 84 | 59 |
| Thú nhân | 53 | 30 |
| Bò sát và côn trùng | 31 | 12 |
| Vong linh | 20 | 3 |
| Thực vật | 9 | 3 |
| Tổng | 668 | 380 |

## Mẫu đáng dùng để thiết kế

| Mẫu | Bằng chứng | Ứng dụng cho Vân Tiêu Lục |
|---|---|---|
| Rắn cát | 14 mục STCK, 2 đòn thường, 2 kỹ năng, 3 cách chết, 1 ảnh | Mẫu quái chiến đấu để so với Lôi Xà vốn thuộc nhóm thú nuôi. Thử cú mổ và quét đuôi có cách né khác nhau |
| Lôi Xà đặc cấp | 12 mục, 2 ảnh. Đi 0–50, chạy 0–30, đòn thường 0–24 | So nhịp lấy đà qua video của game. Không suy ra thời gian theo giây khi thiếu tốc độ phát |
| Nhện xanh | 12 mục STCK, 2 đòn thường, 2 kỹ năng, 1 ảnh | Ưu tiên N9 vì có đủ đường dẫn, khác với nhện vương trong gfx.pck |
| Rồng băng | 17 mục STCK, 2 ảnh. Có ngục băng, phản đòn và hơi thở | Tách động tác khống chế, phòng thủ và tấn công. Chưa suy ra sát thương hoặc vùng trúng từ tên |
| Xà yêu sáu tay dạng nữ | 16 mục STCK, 2 ảnh | Nghiên cứu tư thế báo đòn bằng tay trước khi làm boss nhiều chi |
| Gấu thú nuôi đặc cấp | 13 mục STCK, 2 ảnh | So với thú bốn chân hiện tại, kiểm tra tỷ lệ vai và độ dài bước trước khi dùng chung động tác |
| Boss Chiến Thần Bất Diệt | 15 mục STCK, 3 ảnh | Đối chứng cho boss hình người có giáp và tư thế thủ |
| Cửu Vĩ Thiên Hồ | Nhánh quái hình người có 13 mục STCK và 2 ảnh. Nhánh NPC cùng tên có 1 ảnh và không khớp STCK rời | Không gộp hai bản chỉ vì trùng tên |

**Sửa kết luận từ khảo sát mẫu.** Có 478 bảng v6 đọc được 4.292 mục có tên và khoảng khung hình, không cần tên STCK rời để biết danh sách động tác. Ví dụ sâu cát chạy ở 51–63, đi 72–88, hai đòn thường 224–236 và 237–249. Rắn chín đuôi có hai kỹ năng và hai đòn thường. Chưa xác định nơi chứa dữ liệu biến đổi xương chỉ bằng bảng này.

## Tốc độ phát và bộ động tác quái

Đọc lại báo cáo sẵn có bằng `python -B tools/reference/clip_times.py`, không mở lại RAR.

**Tốc độ phát đã có trong dữ liệu.** Phần đầu STCK ghi số xương, khung đầu, khung cuối và số khung mỗi giây. 17.092 tệp ghi 15, 297 tệp ghi 30. Cả 2.140 mục của SMD v9 có ghi tốc độ đều khớp với STCK. Khung đầu và cuối khớp SMD ở 12.423 mục, lệch 8, thiếu tệp 78. Số xương khớp BON ở 12.415 trên 12.418 mục. Rắn cát là SMD v8 không ghi tốc độ, nhưng STCK của nó ghi 15.

| Giây, giá trị giữa | Đánh thường | Kỹ năng | Trúng đòn | Chết | Nghỉ | Đứng thủ |
|---|---:|---:|---:|---:|---:|---:|
| Boss | 1,40 | 2,00 | 0,53 | 2,47 | 4,67 | 1,33 |
| Dã thú | 1,20 | 1,53 | 0,53 | 1,67 | 4,33 | 1,33 |
| Bò sát và côn trùng | 1,27 | 1,67 | 0,53 | 1,73 | 3,33 | 1,33 |

Đây là độ dài clip, không phải thời điểm trúng đòn hay nhịp đánh trên server.

**So với 36 quái trong game.** Tỷ lệ của gói tham khảo tính trên 510 quái có bảng động tác và có đòn đánh thường.

| Loại clip | Gói tham khảo, theo nhóm | Vân Tiêu Lục |
|---|---:|---:|
| Trúng đòn riêng | 85 đến 100% | 5/36: Lôi Xà, Xà Vương, Ngân Ti Chu, Nham Lang, Nham Giác Vương |
| Hai kiểu đánh thường | 95 đến 100% | 0/36 |
| Đứng thủ riêng khi giao chiến | 97 đến 100% | 0/36 |

## Dữ liệu ngoài model

- configs.pck có 150 mô tả tiếng Việt theo ID và 1.178 dòng tọa độ trên 29 mã bản đồ. Có 125 mục SMD trùng chính xác tên vị trí, trong đó 94 tên chỉ có một SMD. Đây là gợi ý, chưa nối được ID. Rắn cát nằm tại (66, 288, −251) trên cả 53 và 353. Không chuyển tọa độ trực tiếp sang Vân Tiêu Lục.
- Sau khi bỏ chú thích và dòng trống còn 45 dòng động tác NPC, 155 dòng người chơi và 95 dòng kỹ năng. Bảng khớp mắt của cả hai giới ghi 10, bảng thân ghi 48 dòng. Số 10 là khớp `Bone_eye` của bộ xương mẫu, xem [Q2](model-study.md).
- trees.pck và facedata.pck mỗi gói chỉ có hai mục trong danh mục cuối, dir và version.sw. Nên chuyển hướng nghiên cứu môi trường sang litmodels.pck (41.616 BMD), building.pck (507 MOX và 16.842 DDS), textures.pck (480 mục water và 284 mục sky). Không coi số BMD là số cây.

## Nhân vật và NPC

Đọc thêm 40.654 tệp trong models/players bằng `people.py`: 9.488 SKI, 12.428 DDS, 14.706 STCK, 3.746 BON và 286 SMD.

- Đầu, tóc, trang phục và trang bị là các lưới riêng. Có 246 lưới trong thư mục đầu, 239 lưới có chữ tóc trong tên. 98 lưới đầu gọi riêng ảnh lông mi.
- Trong 1.134 SMD ngoài nhánh quái, 345 bảng có động tác trò chuyện, tách khỏi động tác đứng và nghỉ.

Áp dụng cho Vân Tiêu Lục là cách chia, không phải dữ liệu: phụ kiện đầu là một lưới riêng gắn vào xương đầu, đổi theo môn phái và giới tính, ẩn khi đội mũ, trùm đầu hoặc cắt tóc ngắn. Hình trâm, màu áo, tên, lời thoại của Tố Lam và các đệ tử đều tự làm. Thân và mặt dùng file GLB có sẵn của dự án, đã ghi trong CREDITS.md.

## Dựng lại

Chạy từ gốc dự án với Python, UnRAR và các gói Node hiện có. Giữ báo cáo cùng ảnh trong reference, không đưa vào client/public.

```sh
python -B tools/reference/catalog.py
node tools/reference/creature-thumbs.mjs
python -B tools/reference/creature_index.py
python -B tools/reference/people.py
python -B tools/reference/test_catalog.py
```

Đã kiểm tra ba nhóm test bằng bản ghi tổng hợp, sự tồn tại của 5.099 ảnh và trên Chrome thử tìm không dấu, tải ảnh, mở map từ thẻ rắn cát, lọc v6, xem mô tả và cấu hình.
