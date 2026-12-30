# C4–C6 · Trang bị, thế thủ và chuyển động phụ

Chạy `node tools/reference/material-bench.mjs --stance` từ gốc dự án với Chrome. Kết quả trong `reference/reports/stances/` gồm `sheet.png`, `index.html`, ảnh từng phái và `stats.json`. Mở index.html để xem chú giải và thử nhận diện. Công cụ chỉ chạy trên máy phát triển.

## C4 · Điểm gắn trang bị

Vũ khí gắn theo hướng và tỉ lệ xương ở tư thế gốc. Khi đổi món giữ trạng thái đang cầm, đeo hoặc bay ngay khi thay. Không dùng góc tay giữa animation để tính lại điểm gắn. Bản thử chạy 6 phái × 2 dáng (nam cao 108%, vóc 115%, nữ cao 92%, vóc 85%) × 4 trạng thái (đứng, chạy, bay, thủ) × 3 bậc (1, 3, 2). Đạt 144/144 lần đổi ngoại hình phía client. Kiểm tra tay phải, tay trái của song đao, băng trán, giáp, quần áo và trạng thái vũ khí. Không đổi kho đồ trên server.

## C5 · Nhận diện

Dùng cùng góc máy, cùng dáng nam, không màu, không nhãn khi làm bài. Mỗi phái giữ tư thế riêng khi đứng thủ. Trả góc tay về clip gốc trước khi trộn khung tiếp theo. Ngắt lớp thủ khi tung chiêu, bị đánh hoặc bay. Người chơi xác nhận đúng 6/6 trong một lần thử, vượt ngưỡng 5/6. Đây là kết quả của một người.

## C6 · Gió và quán tính

Tóc dài, ruy băng và tà áo trên GLB người chơi dùng độ lệch theo chiều cao sau khi áp xương. Gió riêng hoặc gió cảnh, có giảm dưới mái che. Khi quay, hạ cánh hoặc chạy, độ lệch bổ sung giới hạn 10,5 cm. Cảnh thử đạt đỉnh 9,71 cm. Xóa quán tính khi dịch chuyển hơn 4 m trong một bước, đặt lại tư thế, ngắt khung trên 0,2 giây hoặc hạ mức chi tiết. Không cập nhật quán tính ở LOD reduced và proxy.

Bài thử ở 15, 30, 60 và 120 FPS kiểm tra giới hạn, tiếp đất và dịch chuyển. Đã chạy kiểm thử va chạm của model dựng bằng code. Phần GLB dùng biến dạng nhẹ trên shader, chưa mô phỏng va chạm từng sợi hay vải với mọi bộ giáp. Bóng đổ dùng lưới nhẹ như trước.

Kiểm tra TypeScript và build đạt. Toàn bộ suite có 584 test đạt, 1 bỏ qua.
