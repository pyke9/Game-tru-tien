# Cảnh V2, bí cảnh và phụ bản · nguồn cho Y và Z

## Tra mẫu cục bộ

Từ gốc repo chạy `python -B tools/reference/scenery_v2.py` nếu chưa có cache. Cần UnRAR và `reference/TruTienJade15.rar`. Công cụ dùng luồng giải nén của `catalog.py` và trình đọc PCK trong `systems.py`. Không chạy chương trình trong kho. Đọc ba báo cáo trong `reference/reports/TruTienJade15/scenery-v2/`.

- [files.json](../../../reference/reports/TruTienJade15/scenery-v2/files.json) ánh xạ đường dẫn gốc sang tên số và kích thước. Luôn dùng đường dẫn gốc để tra, số có thể thay đổi khi dựng lại.
- [textures.json](../../../reference/reports/TruTienJade15/scenery-v2/textures.json) ghi các tên ảnh dò được trong MOX và đường dẫn ứng viên. Danh sách trống hoặc nhiều mục cần kiểm tra thêm.
- [maps.json](../../../reference/reports/TruTienJade15/scenery-v2/maps.json) ghi nhãn đầu precinct.clt, số khối region.clt, đầu tệp địa hình và tên ảnh dò được trong TRN2. Xem thêm [khảo sát V](systems.md).

Đã đối chiếu kích thước 4.009 mục, tổng 877.988.328 byte. Tệp sinh trong reference nằm ngoài Git. Không chép cả cache vào client/public. Dựng thử cục bộ, ghi nguồn và xác nhận quyền sử dụng trước khi phát hành. Chưa dựng mesh MOX, chưa đọc toàn bộ cấu trúc bản đồ, chưa suy ra luật phụ bản từ client.

| Nguồn | Đã lấy | Điều cần kiểm chứng |
|---|---|---|
| grasses.pck | 151 MOX và 152 DDS | 116 mẫu có tên ảnh khớp duy nhất, 33 mẫu trùng tên, 2 chưa đủ. Ưu tiên thư mục textures cùng nhánh rồi xem UV và alpha. |
| building.pck | 507 MOX và 1.957 ảnh tham chiếu | 506 mẫu có đường dẫn ảnh dò được và khớp duy nhất từng đường dẫn. 4e.mox chưa dò được. Đây là liên kết theo chuỗi, chưa chứng minh đã lấy đủ vật liệu. |
| textures.pck | 1.211 ảnh DDS, TGA, BMP | Có nhóm maps, sky, water. Tách nền cận cảnh khỏi nền nhìn từ xa. |
| interfaces.pck | 9 XML trong nhóm character_dungeon và dungeon_ling | Tham khảo bảng thông tin, phần thưởng và cửa sổ thu gọn. Kiểm tra lỗi XML đã ghi ở V. |
| element/maps | 22 tệp từ 5 thư mục | Bao gồm CLT, ECWLD, TRN2, hai CBEZIER. Chưa xác nhận ý nghĩa các trường dịch chuyển hoặc đường camera. |

## Mẫu đầu tiên nên mở

| Vị trí | Đường dẫn gốc | Gợi ý |
|---|---|---|
| Lề đường | `grasses/做好的草/黄绿草01.mox` | 1 ảnh khớp. So 02 và 03 cùng nhánh. |
| Cây lớn | `building/models/13/双仙3整理松树4.mox` | 3 đường dẫn ảnh. Thử tán và thân riêng. |
| Hồ An | `building/models/14/双仙3整理荷花2.mox` | 3 đường dẫn ảnh. Kiểm tra cánh hoa và mặt nước. |
| Cổng | `building/models/19/博改辉诛仙仙界大门.mox` | 59 đường dẫn ảnh. Chọn chi tiết phù hợp rồi đo, không xem số ảnh là số lệnh vẽ. |
| Hang đá | `textures/maps/万蝠洞/万蝠洞石壁01.dds` | Thử cạnh vách 02. F09 còn tham chiếu `黑石火龙洞/黑石洞地面02.dds` cho nền. |

MOX cỏ có thể chứa chuỗi TEXTURE và tên ngắn. MOX công trình thường có đường dẫn Building/textures đầy đủ. Trong 658 MOX có 657 đầu MOXB. Mẫu hoa `博新新河阳城鹿子百合.mox` là ngoại lệ. Tham khảo thêm `litmodels.pck.json` (41.616 BMD), `loddata.pck.json` (67 OLM). Hai nhóm sau chỉ kiểm kê danh mục trong lượt này.

## Địa hình để tham khảo

| Thư mục | Nhãn đầu | TRN2 | Ảnh nền khớp theo đường dẫn | Khối [trans] | Ứng dụng đề xuất |
|---|---|---|---:|---:|---|
| z1 | Hà Dương | z1.trn2 | 17 | 4 | Phân biệt sân làng, đường đất, bờ ruộng |
| f09 | Vạn Bức Động Tử Linh Uyên | z9.trn2 | 8 | 2 | Hang ẩm, đường đá và rêu |
| d15 | Côn Lôn Tiên Cảnh | z15.trn2 | 6 | 38 | Núi tuyết, biển mây |
| d21 | Tòa Thành Trên Không | z21.trn2 | 16 | 6 | Sân nối bằng cầu mây |
| x1 | Oa Hoàng Điện | x1.trn2 | 22 | 11 | Đường vào điện và đấu trường |

Số khối [trans] không đồng nghĩa số phòng hay số cổng hoạt động. Không sao chép tọa độ gốc vào thế giới hiện tại. Các tên, số người và cơ chế trong phần Z là đề xuất thiết kế cho Vân Tiêu Lục.

## Điểm nối trong game

- [Số đo J2](scene-bench.md) ghi một lượt ở cảnh boss với GPU 9,1 ms, giảm còn 2,7 ms khi ẩn chung cỏ cây và nhà. Đo tách từng nhóm trước khi giảm chi tiết. Không suy rộng kết quả đó cho quảng trường.
- `shared/expeditions.ts`, `server/expeditions.ts`, `client/src/ui/travel.ts` đã có Bí cảnh sương, Trận Tam Tài, Tháp Vân và các hoạt động khác. Hiện Run giữ một mob, danh sách người và điểm. Cần bổ sung phòng, trạng thái chuyển cảnh và cách ly dữ liệu giữa các tổ đội.
- Giữ manh mối `WOLF_CLUE` ở `shared/data/achievements.ts`, ba vết móng, rương và thảo sau thác. Đừng đặt cổng mới đè lên gate, chest, herb, tower hoặc CAVE_ARCH.
