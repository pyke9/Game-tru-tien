# C1–C3 · Lăng Tiêu và Dã Trư

## C1 · Đọc tư thế

Cảnh kiểm thử dùng cùng factory, mô hình GLB và đầu vào chuyển động như showroom. Góc nhìn 60°, góc nâng 0,32 rad, 960 × 540, nền phẳng, không tên, không bloom, không bóng đổ, cường hóa 0. Dã Trư đang lấy đà. Đây là cảnh thử cô lập, chưa có cây cỏ và người khác che khuất.

Ở 5 và 10 m thấy rõ tay cầm kiếm và đầu Dã Trư hạ về phía nhân vật. Ở 16 m vẫn đọc được hướng húc và tư thế tay, nhưng lưỡi mảnh dễ đứt nét. Tăng 22% hai trục ngang của riêng bản kiếm trên tay, giữ nguyên trục dọc, bản đeo hông, phi kiếm và phạm vi đánh. Ảnh range5.png, range10.png, range16.png.

## C2 · Vật liệu

Ảnh light12.png, light18.png và light23.png dùng skyState trời quang với cường độ đèn như Environment. Bốn mẫu từ trái sang phải là áo, da, lưỡi kiếm và ngọc. Ngọc lấy từ vật liệu của nhân vật dựng bằng code. Bề mặt ngọc không tự sáng, vẫn có lớp phủ phản chiếu. Gỗ mất ánh kim khi đổi vũ khí, cạnh thép giảm chói, chuôi giữ độ nhám gốc. Không phát hiện sai không gian màu ở những map đang dùng của nhân vật thử. Màu nền sRGB, normal và metallic/roughness là dữ liệu không chuyển gamma. Áo tối khó thấy hoa văn hơn ban đêm.

## C3 · 16 ảnh của nam Lăng Tiêu

| Chỉ số | AVIF/WebP hiện tại | KTX2 UASTC mức 1 |
|---|---:|---:|
| Tổng byte ảnh | 708.939 | 6.666.679 |
| Byte texture gồm mip | 52.625.460 | 13.157.120 |
| Mở lần 1 | 30 ms | 356 ms |
| Mở lần 2 | 31 ms | 319 ms |

Mốc bộ nhớ hiện tại tính RGBA8 cộng mip đến 1 × 1. KTX2 cộng byte các mức mip sau khi chuyển sang định dạng GPU trên máy thử. Không tính container GLB, mô hình, phí HTTP hay dung lượng trình chuyển mã. Thời gian tính từ khi gọi loader đến khi tất cả ảnh sẵn sàng trên localhost, gồm khởi tạo bộ chuyển mã KTX2, chưa đo GPU upload. Mỗi lượt mở ảnh thường trước. Không dùng số này để suy ra thời gian đăng nhập.

Cùng camera 2 m, so original.png và ktx.png. Vùng đầu và tóc 110 × 120 tại (420,45) chênh trung bình 0,41 trên 255 mỗi kênh RGB, 24/39.600 giá trị kênh lệch trên 30. Không thấy viền tóc lớn bất thường ở tư thế tĩnh. Chưa kiểm tra chuyển động. Giữ bộ ảnh hiện tại vì KTX2 thử nghiệm chiếm 9,4 lần số byte tải, dù giảm khoảng 75% dung lượng texture GPU ước tính. Kết quả chỉ áp dụng cấu hình này.

## Tái hiện trên Windows

Từ thư mục gốc dùng Node, Chrome và dependencies của dự án. Các đầu ra chỉ đặt trong reference/reports/materials/. Tệp sheet.png xếp theo hàng từ trái sang phải, lần lượt là 5 m, 10 m, 16 m, trưa, hoàng hôn, đêm, ảnh gốc và KTX2.

~~~powershell
npm.cmd install --prefix reference/ktx-tools --ignore-scripts --no-audit --no-fund basisu@1.16.3
node tools/reference/texture-trial.mjs
node tools/reference/material-bench.mjs
~~~

Dùng CHROME_PATH nếu Chrome nằm ngoài vị trí mặc định. Công cụ thử không thay GLB hoặc cấu hình tải của game.
