# Kiểm chứng liên kết model và chuyển động

**Cập nhật sau khảo sát mẫu.** [Báo cáo mới](deep-catalog.md) đã xác minh thêm đường dẫn tệp đích, bảng tên ảnh và khoảng khung hình. Các giới hạn bên dưới mô tả lần đọc 24 MB đầu. Xem O–Q trong [checklist](tasks.md) để theo dõi phần còn lại.

Chạy `python -B tools/reference/links.py` từ gốc dự án. Báo cáo riêng tại `reference/reports/TruTienJade15/links.json`. Tên trong báo cáo được đọc thử bằng GB18030. Bộ đọc chỉ xét luồng zlib hoàn chỉnh trong mẫu, đầu MOXBDMSA và chuỗi có trường độ dài khớp. Mỗi hàng đếm khối, kể cả khi tên lặp lại.

| Mẫu 24 MB đầu | Khối đã đọc | Có cả BON, SKI, STCK |
|---|---:|---:|
| models.pck | 162 | 17 |
| models.pkx | 65 | 63 |
| gfx.pck | 120 | 44 |

| Mối liên kết tại byte 8.401.195 của models.pck | Bằng chứng | Kết luận |
|---|---|---|
| Xương và mesh | Một tên BON và một tên SKI có cùng phần tên gốc | Xác minh khai báo chung. Chưa đối chiếu trọng số xương |
| Chuyển động | Hai tên STCK trong cùng khối | Chưa có bằng chứng clip phát được |
| Vật liệu | Không nhận diện chuỗi DDS/TGA theo quy tắc trên | Chưa rõ, không gán ảnh dựa vào vị trí gần nhau |
| Tệp đích | Chưa xác minh mục lục gói | Chưa thể kết luận các tệp tồn tại hay đã ghép được |

## Đối chứng bằng Dã Trư

Chạy `node tools/reference/rig.mjs`, mở `reference/reports/rig/index.html` trong trình duyệt hỗ trợ WebGL 2. Dữ liệu trang lấy từ GLB của dự án cùng ảnh phụ trong thư mục anh. Không cần RAR hay máy chủ. Trang được tạo riêng ngoài client/public.

- Hai mức chi tiết dùng chung bộ 30 xương. Có 9 vật liệu, 9 ảnh và 6 clip Idle, Walk, Run, Attack, Death, Charge.
- Chọn Attack, bấm tiến một khung khi ở đầu clip, kiểm tra 0,033 / 1,600 giây. Bật LOD 1, xương, nền sáng và ô UV. Chrome thử nghiệm báo 5.642 tam giác. Bước 1/30 giây là khoảng lấy mẫu do trình xem đặt.
- Bật ô UV để phát hiện vùng kéo giãn. Trở về vật liệu gốc để xem màu thực. Dùng chuột kéo xoay và cuộn để kiểm tra tiếp xúc chân ở góc nghiêng.
