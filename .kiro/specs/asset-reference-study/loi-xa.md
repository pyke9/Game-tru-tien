# Lôi Xà · thử ngoài bản đồ chính

[Ảnh sáu góc và tư thế](../../../docs/loi-xa-thu.png) · [Video thao tác](../../../docs/loi-xa-thu.webm) · [So hai bước mô phỏng](../../../docs/loi-xa-30-60.webm)

Chạy từ gốc dự án để tạo lại GLB và trang xem ngoại tuyến, kiểm tra clip đã xuất và đo đường đi.

```sh
node --import tsx tools/reference/snake.mjs
node --import tsx tools/reference/check-snake.mjs
npm test -- tests/snakeMotion.test.ts
```

Mở `reference/reports/loi-xa/index.html`. Chọn Nghỉ rồi So Thanh Lang. Kéo chuột xoay, cuộn để đổi cự ly. Chọn Dốc & cua để xem rắn di chuyển riêng. Chọn Mổ trúng hoặc Né được để so hai vị trí mục tiêu. Trang này nhúng Thanh Lang của dự án và Lôi Xà mới, không cần RAR hay server.

## N2 · Hình dáng

Mẫu rắn mới dựng bằng mã với cổ bạnh, hai vân mắt ngọc, nanh, bụng vàng, vảy xanh, đuôi cuộn. Tham khảo danh sách trạng thái trong [khảo sát](creature-survey.md). Không trích lưới hay clip từ kho. GLB 1.438.492 byte, 23.614 tam giác, 45 khớp dọc thân, +Y lên, +Z trước. Đã kiểm tra khung hình trước, bên, góc chơi và cạnh Thanh Lang. Chưa có LOD xa.

## N3 · Bám đường

Trình xem dùng cùng công thức tạo tư thế với trình xuất GLB. Sáu clip Idle, Walk, Run, Attack, Hit và Death được lưu trong GLB. Khi đổi tốc độ và theo địa hình, trình xem điều khiển xương trực tiếp. Chỉ phát clip GLB trên mặt phẳng sẽ không tự bám dốc. Khi làm N6 cần nối quãng đường và hướng di chuyển thực của quái với bộ điều khiển này.

Đo ở 30 và 60 FPS, 9 giây mỗi tuyến, tốc độ 1,08 m/s. Lấy 16 điểm trên tiết diện mỗi đốt từ gốc cổ tới đuôi. Tuyến dốc dùng heightfield của game quanh (-278, 67), tuyến cua có bán kính 2,6 m. Video so sánh ghi theo thời gian thực, số khung video phụ thuộc máy.

| Tuyến | Lún tối đa ở 30 FPS | Lún tối đa ở 60 FPS | Lần phát hiện chồng đốt |
|---|---:|---:|---:|
| Phẳng | 0 | 0 | 0 |
| Dốc | 1,22 cm | 1,22 cm | 0 |
| Cua trên dốc | 1,42 cm | 1,42 cm | 0 |

Sai lệch ngang dưới 1 mm khi so tâm đốt với tâm đốt trước đó 0,1 giây trên phần thân sau vùng chuyển tiếp. Kiểm tra chồng bằng khoảng cách tâm và tổng bán kính của hai đốt cách nhau ít nhất bốn khớp. Phép đo không kiểm mọi tam giác, cổ và phụ kiện.

## N4 · Đòn mổ

Thời gian tính từ lúc bắt đầu Attack. Rụt cổ 0,15 giây, vươn 0,08 giây, thu 0,32 giây. Đọc lại bằng GLTFLoader và AnimationMixer, đầu mõm ở Z = 1,55 m tại khung 7/30 và 14/60 tính từ khung 0. Trình xem có thêm 0,72 giây báo trước để quan sát. Vệt dùng chiều dài 1,55 m, rộng 0,48 m, nới mỗi mép theo PLAYER_BODY. Kiểm tra biên với inTelegraph, kết quả trúng/trượt với planHitFeedback. Mục tiêu và sự kiện là giả lập cục bộ. Không đổi thời gian sát thương server.
