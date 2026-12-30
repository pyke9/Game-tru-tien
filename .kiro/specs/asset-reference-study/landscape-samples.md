# L1 · Bảng mẫu cảnh quan

Ghi chép từ gói tham khảo trên máy, chỉ gồm chữ và số. Không chép ảnh, dữ liệu giải nén hay file gốc vào dự án. Mọi ảnh cỏ, lá, vỏ cây, đá, sỏi trong game đều được vẽ bằng code của dự án lúc khởi động.

## Ảnh cây cỏ trong `grasses.pck`

Cả bốn ảnh nén DXT3, có sẵn các bậc thu nhỏ. Độ phủ là phần điểm ảnh còn lại sau khi cắt viền.

| ID | Offset | Cỡ | Quan sát | Khi thu nhỏ | Cách tự dựng |
|---|---|---|---|---|---|
| 457 | 12 | 256², 9 bậc | Năm cây trong một ảnh: thân vàng dạng cỏ, hoa loa, tán hoa hồng, cụm lá rộng, bông tím cao. Phần trống tô đúng màu trung bình của từng ô | Độ phủ giữ khoảng 33% xuống tới 16 điểm ảnh. Điểm nửa trong tăng từ 10 lên 52% | Một ảnh 1024² chia 16 ô (`foliageAtlas.ts`), tô màu nền theo từng ô để không lem viền |
| 468 | 323889 | 128² | Thân mảnh, hoa vàng thưa | Độ phủ 8%, còn 3% ở 8 điểm ảnh, mất hẳn ở 4 | Hoa lẻ phải bù độ phủ khi thu nhỏ, nếu không sẽ biến mất ở xa |
| 495 | 1756091 | 256² | Hai hàng: thân trổ bông cao và lá cong thấp | 37% xuống 33% | Hai lớp riêng: cỏ uốn dạng lưới ở dưới, thẻ cỏ bông ở trên |
| 540 | 3273885 | 128² | Bụi phân nhánh, lá mọc theo cụm, ruột tối | 44 đến 48% | Bụi ghép từ thẻ cành, càng vào trong và xuống dưới càng tối |

## Bề mặt trong `textures.pck`

`litmodels.pck` (ảnh 609 đến 970) chỉ chứa bản đồ ánh sáng nướng sẵn theo cặp ngày và đêm, không có bề mặt dùng được. Các bề mặt dưới đây nằm trong `textures.pck`. Tên gọi là nhận dạng bằng mắt.

| Loại | ID (offset) | Đặc điểm | Cách tự dựng |
|---|---|---|---|
| Đá | 1798 (2459363), 1831, 1836, 1862 | Mảng góc cạnh, khe tối | Mảnh Voronoi có độ sáng riêng, khe sẫm |
| Đá xếp lớp | 1832 (8132518) | Lớp ngang không đều | Vách ghép cột cùng đường viền, bậc lệch nhau |
| Đất | 1820 (6005707), 1806 (4008595), 1879 (15317011) | Tông nâu, ít tương phản | Giảm cam, thêm mảng đậm nhạt lớn |
| Rêu | 1818 (5780493) | Đốm mềm | Phủ theo độ dốc và chân đá |
| Sỏi | 1919 (23306359) | Viên nhỏ nhiều cỡ | Rải viên bo tròn, viền mềm |
| Vỏ cây hoặc cột | 1920 (23506852) | Rãnh dọc | Rãnh dọc đứt đoạn (`barkTexture`) |
| Rễ | 1811 (4623067) | Rễ đan nhau | Rễ là khối nổi, không vẽ lên đất |
| Cánh hoa rụng | 1916 (22303116) | Cánh rời, thưa | Lá rụng rải dưới tán |

## Góc chụp cố định

Trời quang, 10 giờ, mức cao. Hướng nhìn là (−sin yaw, −cos yaw), bắc là −z, đông là +x.

| Góc | x, z | Yaw | Pitch | Khoảng cách |
|---|---|---|---|---|
| Cổng tây | −42, 1 | 1,5 | 0,12 | 7 |
| Khúc cua | −84, 3 | 0,72 | 0,12 | 7 |
| Cửa động | −101, −20 | 0,33 | 0,1 | 7 |
| Về cổng | −70, 4 | −1,55 | 0,12 | 7 |
| Về khúc cua | −103, −28 | −2,75 | 0,12 | 7 |
| Tầm chân | −58, 9 | 1,2 | 0,03 | 3,2 |
| Khi bay | −84, −2 | 1,0 | 0,75 | 42 |

Cổng và khúc cua chụp thêm lúc 17 giờ và nửa đêm. Cửa động chụp thêm lúc nửa đêm. Cổng, khúc cua, cửa động và góc bay chụp thêm ở mức thấp.
