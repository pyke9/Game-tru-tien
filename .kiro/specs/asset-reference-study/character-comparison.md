# Đối chiếu trang phục người với TruTienJade15

## Khuôn mặt và biểu cảm

Đã đọc 13.925 byte của `facedata.pck`. Dữ liệu có nhãn gói Angelica, chưa xác định được tham số dựng mặt. GLB người chơi của Vân Tiêu Lục có bốn biến hình hàm, mắt, mày, mũi ngoài ba biểu cảm chung. NPC khảo sát chỉ có chớp mắt, mở miệng và cười.

Đợt này dùng tâm lưới mắt của từng GLB để đặt vùng má và bóng dưới chân tóc. Chỉnh nhẹ bề ngang hàm sáu NPC bằng shader, giữ lựa chọn khuôn mặt của người chơi. Thêm điểm sáng mắt, ánh tóc, gió cho tóc và vạt áo NPC. Thanh Y và Ngọc Thảo cười rõ hơn Lý Tuần Sơn. Vân Hạc và Bà Tô nói chậm hơn.

Chạy `node tools/reference/material-bench.mjs --faces` để xem 16 khuôn mặt ở cùng góc máy trong `reference/reports/faces/sheet.png`. [Sáu cặp trước và sau](../../../docs/guong-mat-truoc-sau.png) đều là mẫu của Vân Tiêu Lục. Kiểm tra hội thoại và gió ở 30 và 60 FPS trong `tests/npcExpression.test.ts`.

## Trang phục

Đã kiểm tra danh mục RAR và xem các ảnh DDS trong mẫu đầu gói `models.pkx` qua gallery cục bộ. Các số dưới đây là ID ảnh trong lần khảo sát này và vị trí byte trong gói. Ảnh dàn phẳng cho thấy màu và hoa văn. Chưa ghép được một nhân vật Tru Tiên hoàn chỉnh để so khuôn mặt, dáng người hoặc chuyển động trực tiếp. Xem thêm [quan sát về bộ xương và các mảnh trang phục](observations.md).

| Mẫu trong kho | Quan sát trên GLB của Vân Tiêu Lục | Thay đổi đã thử |
|---|---|---|
| 1443 ở 485216, nền sáng với viền đậm và đường sáng mảnh | Cổ áo Lăng Tiêu nữ chỉ có một đường viền nổi ở góc chơi | Nẹp hai lớp có đường chỉ sáng, khóa ngọc và hình thoi |
| 1452 ở 1751286, giáp tối có gờ vàng và điểm đỏ | Giáp da Lý Tuần Sơn có đinh tán, thiếu lớp chồng phía trên | Ba phiến vai lồng nhau, viền đồng |
| 1509 ở 9960693 và 1530 ở 10565899, mảng vải lớn có nét cong và viền tương phản | Vân Hạc đã có gấm và khóa ở ngực. Thanh Y và Ngọc Thảo có áo trơn hơn | Vân Hạc dùng họa tiết lông và giữ khóa cũ. Thanh Y và Ngọc Thảo dùng hoa năm cánh |

Chạy `node tools/reference/material-bench.mjs --portrait` từ gốc dự án với Chrome. Mở `reference/reports/portraits/sheet.png`. Mỗi cặp là cùng một GLB của Vân Tiêu Lục ở cùng thời điểm nghỉ, tắt rồi bật phụ kiện. `stats.json` ghi số lệnh vẽ. Đây là ảnh so riêng phụ kiện ở cự ly gần. Chưa kiểm tra mọi góc khi chiến đấu và cưỡi thú.

Các mảnh mới do `client/src/entities/mantle.ts` dựng từ tọa độ và màu đỉnh, không cần ảnh từ RAR khi chạy game. Giữ trang phục có vai riêng và ẩn nẹp khi hạ mức chi tiết. Chưa xác nhận danh tính NPC trong mẫu nên chưa thêm NPC từ kho vào bản đồ.
