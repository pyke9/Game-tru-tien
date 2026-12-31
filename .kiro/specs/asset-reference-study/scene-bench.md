# B1 và B3 · Đo client ngày 30/12/2026

Mốc dd54a68, Chrome 159 headless, Intel Iris Xe D3D11, 20 luồng logic trình duyệt báo, vùng vẽ 938 × 522, preset low, DPR 1. Máy chủ localhost và dữ liệu thử riêng. Ba lần khởi động hồ sơ mới. Game tạo đầu vào đầu tiên sau 4.936, 6.706 và 4.717 ms tính từ điều hướng, gồm đăng ký và tạo nhân vật tự động. Chỉ số này chưa đo phản hồi nút bấm của người thật.

## Cách chạy

1. Từ gốc repo chạy `node --import tsx tools/reference/scene-bench.mjs`. Có thể thiết lập CHROME_PATH. Giữ máy nhàn. Thư mục perf in ở đầu chứa hồ sơ Chrome tạm và JSON, chỉ dùng cục bộ.
2. Chạy `node tools/reference/scene-summary.mjs reference/reports/perf-1798603042534`, thay tên thư mục theo lần chạy. Công cụ kiểm tra số mẫu, trạng thái bay, số người và biến động tài nguyên.
3. Lấy 72 khoảng requestAnimationFrame sau 18 khung làm nóng mỗi cảnh. FPS tính từ tổng thời gian, p95 là khoảng ở thứ hạng 69 khi xếp tăng dần. Draw call và tam giác lấy trung vị. Texture và số thực thể lấy cuối cảnh, gồm cả thực thể ngoài tầm nhìn. Byte chỉ tính nội dung tải dưới /models/ cộng dồn từ đầu lượt, không cộng ba dòng lại.

Camera theo nhân vật với cùng độ lệch cho từng cảnh giữa các lượt. Gate tại cổng tây, flight cất cánh từ giữa thôn và tiến về trước. Boss ở Hắc Phong Cốc, kiểm tra có Lang Vương trước khi chọn mục tiêu và đánh. Bốn khách thử đứng gần, động tác tấn công đồng đội được kích hoạt phía hiển thị. Chưa mô phỏng năm người cùng thi triển kỹ năng phía server.

| Lượt | Cảnh | Người | Quái | FPS | p95 ms | Draw call | Tam giác | Texture | Byte model |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | gate | 1 | 36 | 138.2 | 12.2 | 176 | 801685 | 125 | 46231499 |
| 1 | flight | 1 | 28 | 118.8 | 12.3 | 217 | 724202 | 126 | 46231499 |
| 1 | boss | 5 | 45 | 70.7 | 30.2 | 332 | 841873 | 196 | 46231499 |
| 2 | gate | 1 | 36 | 125.0 | 12.2 | 186 | 811787 | 102 | 46231499 |
| 2 | flight | 1 | 27 | 127.8 | 12.2 | 217 | 722486 | 103 | 46231499 |
| 2 | boss | 5 | 46 | 80.3 | 24.1 | 336 | 824874 | 173 | 46231499 |
| 3 | gate | 1 | 35 | 65.6 | 42.4 | 181 | 814474 | 113 | 46231499 |
| 3 | flight | 1 | 28 | 120.0 | 12.2 | 213 | 699234 | 113 | 46231499 |
| 3 | boss | 5 | 47 | 66.4 | 30.3 | 340 | 847081 | 183 | 46231499 |

Boss có 332–340 draw call, cao hơn cổng tây ở cả ba lượt. Cổng tây lượt 3 có p95 42,4 ms vượt mục tiêu 33,3 ms. Mẫu ngắn, quái và thời tiết không khóa hạt giống. Nên đo dài hơn trước khi quy nguyên nhân cho GPU hoặc tải model. Không dùng kết quả này để dự báo FPS 1080p.

## B3 · Vòng đời tài nguyên

Lượt 1 sau cảnh boss, chạy 2 vòng làm nóng rồi 10 vòng đo. Mỗi vòng dịch chuyển tới cửa động (-106, -33), thay ngoại hình vũ khí, áo, mũ và giày bậc 2, trở về cổng (-46, 8), đổi lại bậc 1. Chờ 6 khung mỗi chặng. Thay trang bị qua Avatar.setGear ở client, không thay kho đồ trong cơ sở dữ liệu.

| Chỉ số | Nhỏ nhất | Lớn nhất | Cuối trừ đầu |
|---|---:|---:|---:|
| Geometry | 336 | 336 | 0 |
| Texture | 168 | 168 | 0 |
| Chương trình shader | 70 | 70 | 0 |
| Khóa geometryCache | 0 | 0 | 0 |
| Khóa textureCache | 0 | 0 | 0 |

Không thấy số tài nguyên tăng theo vòng ở các điểm đo. Hai cache của phần dựng hình bằng code không có khóa đang giữ ở thời điểm lấy mẫu GLB. Chưa đo đỉnh bộ nhớ giữa vòng, byte VRAM, heap JavaScript hoặc phiên dài.

## J2 · Đo lại ngày 31/12/2026

Mốc `f0c26f1` cộng thay đổi chưa commit, cùng máy Iris Xe, cùng vùng vẽ 938 × 522. Đây là máy yếu duy nhất đã đo.

Công cụ có thêm lựa chọn:

- `QUALITY=low|high` chọn mức đồ họa, `RUNS` chọn số lượt, mặc định 3.
- Trước và sau mỗi đoạn 9 khung, công cụ vẽ một hình cố định để xem card đồ họa có rảnh không. Quá `GPU_LIMIT` mili giây, mặc định 4, thì bỏ đoạn đó. Bận suốt 40 giây thì dừng và báo lỗi.
- `--split` đo riêng từng phần của cảnh boss và thử ẩn quái, người, cỏ cây.
- Không chạy test hay build cùng lúc. Một lượt mức chuẩn đã lên 121 ms vì chạy kèm test.

p95 theo mili giây, mỗi ô là các lượt theo thứ tự:

| Mức | Điều kiện | Cổng tây | Bay | Boss |
|---|---|---|---|---|
| Thấp | Card rảnh, 6 lượt | 12,2 · 12,3 · 12,2 · 12,2 · 12,2 · 12,4 | 12,2 cả sáu lượt | 18,3 · 12,3 · 18,3 · 18,3 · 24,1 · 18,3 |
| Thấp | Máy đang bận, 4 lượt. Trước lượt đầu, trình duyệt khác dùng 33% card | 12,3 · 18,0 · 12,2 · 18,1 | 12,3 · 12,1 · 12,0 · 18,2 | 48,4 · 18,2 · 42,5 · 30,2 |
| Chuẩn | Ba lượt ít nhiễu nhất | 30,2 · 24,4 · 30,2 | 24,3 · 24,2 · 24,2 | 24,4 · 24,4 · 30,4 |
| Chuẩn | Ba lượt có nhiễu rõ | 36,4 · 72,7 · 72,9 | 24,2 · 66,8 · 24,2 | 121,1 · 48,4 · 30,3 |

Một loạt mức thấp khác dừng giữa chừng vì card bận suốt cảnh bay, không có số.

Cảnh boss ở mức thấp khi card rảnh: CPU trung vị 5,3–5,9 ms, GPU 5,1–9,2 ms. Trong lượt `--split`, phần nặng nhất của CPU là vẽ, 5,2 ms, còn quái 0,5 ms. Phần nặng nhất của GPU là cỏ cây và nhà: ẩn đi thì GPU từ 9,1 xuống 2,7 ms. Ẩn quái hoặc người gần như không đổi. Vì đã đạt mục tiêu nên không cắt chi tiết.
