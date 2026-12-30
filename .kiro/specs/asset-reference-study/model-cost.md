# Chi phí bốn GLB của bản thử

Đo ngày 30/12/2026 bằng NodeIO và MeshoptDecoder. Chạy từ gốc bằng `node tools/reference/model-cost.mjs` rồi `node tools/reference/compare.mjs`. Cần lịch sử Git có 17bddf1. Mỗi lượt tạo thư mục tạm mới dưới reference/reports. Kết quả gồm model-cost.json và compare.html.

| Model | Gốc 17bddf1 (byte) | Nén thử (byte) | Hiện tại gồm ảnh phụ (byte) | Đọc gốc / nén thử / hiện tại (ms) |
|---|---:|---:|---:|---|
| Nam Lăng Tiêu | 3.520.852 | 1.195.800 | 1.195.327 | 38,97 / 13,02 / 13,31 |
| Kiếm | 223.120 | 103.584 | 103.316 | 3,57 / 2,52 / 2,57 |
| Dã Trư | 1.280.416 | 502.304 | 501.590 | 28,29 / 15,19 / 13,77 |
| Động tác người | 594.616 | 252.092 | 252.092 | 61,27 / 56,63 / 45,61 |
| Tổng tính mỗi đường dẫn một lần | 5.619.004 | 2.053.780 | 2.052.325 | |

Thời gian là trung vị 5 lần đọc sau một lần làm nóng, gồm đọc đĩa và phân tích GLB, chưa đo giải mã ảnh trên GPU, mạng hay FPS. Bản hiện tại đã nén từ dd54a68, nhỏ hơn 63,5% so với gốc. Không cần nén lại. Bốn GLB và 19 ảnh phụ có đủ dữ liệu. Kiểm tra 22 clip người và 6 clip Dã Trư theo số lượng.

Chrome dựng đủ 9 hình ở ba hàng theo thứ tự gốc, nén thử, hiện tại. Cùng camera cho từng cột. Không thấy mất mảng hình hoặc vật liệu ở kích thước 280 × 220. Kiếm nhìn nghiêng khá mảnh và tối ở cả ba hàng. Cần xem thêm khi cầm kiếm trong cảnh thực. Chưa kết luận về chuyển động hay tốc độ khung hình.

Bản thử dùng đúng bốn model trong ASSETS.md. Chỉ số kích thước cải thiện không chứng minh thời gian vào game đã giảm. Ưu tiên đo tải nguội và thời gian khung hình ở B1 trước khi đổi cấu hình nén.
