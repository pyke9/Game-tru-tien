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
