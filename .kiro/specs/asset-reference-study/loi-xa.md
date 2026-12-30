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

Mẫu rắn mới dựng bằng mã với cổ bạnh, hai vân mắt ngọc, nanh, bụng vàng, vảy xanh, đuôi cuộn. Tham khảo danh sách trạng thái trong [khảo sát](creature-survey.md). Không trích lưới hay clip từ kho. Bản thử đầu: GLB 1.438.492 byte, 23.614 tam giác, 45 khớp dọc thân, +Y lên, +Z trước. Đã kiểm tra khung hình trước, bên, góc chơi và cạnh Thanh Lang. Chưa có LOD xa. N6 đã thay lưới và da của bản này, xem bên dưới; ảnh và video ở đầu trang là bản thử đầu.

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

## N5 · Vị trí bãi thử

Quét ô 4 m quanh Nham Ải bằng địa hình của game: độ dốc, nước, va chạm, khoảng cách tới bãi khác. Chọn `khe_loi_xa` tại (-282, 18), bán kính 12 m, bốn con cấp 11 đến 13, hồi sinh 25 giây.

| Kiểm tra | Kết quả |
|---|---|
| Độ dốc trong bãi | Trung bình 0,18, lớn nhất 0,26, chênh cao 3,5 m |
| Va chạm, nước | Không có vật cản trong 20 m, mép nước gần nhất cách 93 m |
| Bãi khác | Tâm cách Nham Ải 50 m (mép cách mép 22 m), Bãi Nham Giác 67 m, Thạch Cốc 73 m |
| Đường nhiệm vụ | Đường đi cũ tới Nham Ải và Bãi Nham Giác qua cách tâm 44 m trở lên. Đường tới Ải Vân Phong gần nhất, 28 m, ngoài tầm phát hiện 10 m tính từ mép bãi |
| Đi tới bãi | Từ quảng trường 283 m, từ Nham Ải 50 m, đường thông |

Hai điểm (-350, 102) và (-346, 106) phẳng hơn nhưng cách Nham Ải khoảng 80 m nên bỏ. Hai bãi `nham_ai`, `dai_nham_giac` giữ nguyên. [Ảnh vị trí và trong game](../../../docs/loi-xa-bai-thu.jpg).

## N6 · Trong game

Lưới, ảnh vảy và đầu dựng lại, có ảnh nổi, bản xa và clip `Slam`, `Charge`. File trong game chỉ giữ động tác của đầu và cổ: 267.284 byte, 12.471 tam giác, bản xa 2.738. Thân từ đốt 13 đặt lại mỗi khung theo vết đầu đã đi và độ cao đất (`serpentTail.ts`), máy chủ không đổi cách tính vị trí hay thời điểm sát thương.

Đo ở tốc độ 5,4 m/s trên đất thật của bãi, gồm đi thẳng, hai cua gấp và quay đầu: lún tối đa 0,2 cm, lệch khỏi vết 0,6 cm, khoảng cách đốt lệch 0,1%, không xuyên thân, 30 và 60 FPS như nhau.

Chiêu Lôi Mổ: vệt thẳng 3,2 × 1,2 m, báo trước 0,95 giây. Mõm vươn tới mép vệt đúng lúc nổ. Lúc thử chặn file thì hình tạm không hiện, chỉ còn bảng tên; đã sửa và thêm test cho mọi loài.

## N7 · Đo bãi thử

Iris Xe, 938 × 522, preset low, bốn con trong khung hình, 200 khung mỗi bên, xen kẽ ẩn và hiện. Đo bằng khoảng cách khung hình của trình duyệt nên số nhảy theo bậc khoảng 6 ms.

| Cảnh | p95 ẩn rắn | p95 hiện rắn | Lệnh vẽ ẩn → hiện |
|---|---:|---:|---:|
| Ngày, góc chơi | 12,2 ms | 12,3 ms | 171 → 189 |
| Ngày, bay | 18,0 ms | 18,2 ms | 155 → 171 |
| Đêm, góc chơi | 18,2 ms | 18,2 ms | 171 → 187 |
| Đêm, bay | 18,2 ms | 18,3 ms | 155 → 171 |

Phần bám đất tốn 0,027 ms CPU mỗi con. Trung vị ngày ở góc chơi tăng từ 6,2 lên 12 ms, tức rơi sang bậc kế; ba cảnh kia không đổi. Quyết định: giữ bãi thử. Chưa có nhiệm vụ dẫn tới bãi.

## Chỉnh lại sau N7

- Đầu: mõm tròn, ảnh vảy không còn dồn thành tia ở mũi, gáy khép kín. Thêm khớp `Jaw` và `Tongue`: miệng có vòm, răng và lưỡi, há khi mổ rồi khép lại, lúc nghỉ thỉnh thoảng thè lưỡi.
- Cổ bạnh tròn vai, có gai viền. Nghỉ kéo dài 4 giây, đầu lắc chậm. Tám đốt chót của đuôi nhấc lên ve vẩy khi đứng yên.
- Khe Lôi Xà và ổ Xà Vương có nền đất cháy, cây bị sét đánh, phiến đá thấp, tinh thạch và tia điện (`shared/world/serpentDen.ts`, `client/src/world/serpentDen.ts`). Không thêm khối va chạm, không dời điểm sinh quái.

## N8 · Xà Vương

Boss cấp 13 ở `o_xa_vuong` (-318, 20), cùng bộ xương với Lôi Xà. Ảnh: [xa-vuong-bai-thu.jpg](../../../docs/xa-vuong-bai-thu.jpg). Số cân bằng ở `shared/data/serpentKing.ts`. Áp dụng từ N11: rắn cát có hai đòn thường và hai kỹ năng tách riêng, nên mỗi đòn có một tư thế báo trước riêng. Không lấy nhịp hay thời gian từ gói, vì P5 chưa xác minh tốc độ phát.

| Đòn | Vùng | Báo trước | Cách né |
|---|---|---|---|
| Vương Mổ | Vệt thẳng 6,1 × 2,2 m | Ngửa cổ, há miệng | Bước ngang |
| Quét Đuôi (pha 1) | Hình quạt 3,7 rad, 7,4 m, phủ một sườn và phía trước | Đuôi rụt về bên an toàn | Sang bên đuôi vừa rụt về, hoặc lùi xa |
| Quét Nghịch (pha 2) | Như trên, sườn kia | Như trên, ngược bên | Như trên |
| Thoát Xác (còn 50% máu) | Vòng tròn 6 m | Gục đầu rùng mình 2,2 giây | Chạy ra ngoài |

`tests/xaVuong.test.ts` kiểm tra vùng vẽ khớp vùng trúng ở 16 hướng, đuôi tới trước mặt lúc trúng ở 30 và 60 FPS, đổi pha một lần, không ngắt được lúc thoát xác, bỏ chạy thì trận làm lại, và người vào lại thấy đúng pha hai. Đợt này kiểm thử bắt được lỗi vây sáng chọc xuống đất làm cả con bị nâng khoảng 25 cm, đã sửa.

Đo trên Iris Xe, 938 × 522, mức low, đứng tại (-301, 33). So ẩn với hiện cả năm con rắn và cảnh ổ:

| Cảnh | p95 ẩn → hiện (ms) | Lệnh vẽ ẩn → hiện |
|---|---:|---:|
| Ngày, góc chơi | 24,2 → 24,4 | 164 → 194 |
| Ngày, bay | 18,5 → 18,7 | 141 → 166 |
| Đêm, góc chơi | 24,2 → 24,2 | 156 → 182 |
| Đêm, bay | 18,4 → 23,7 | 142 → 172 |

Trung vị ở cả bốn cảnh là 18,1 đến 18,2 ms. Riêng đêm khi bay p95 tăng thêm khoảng một nhịp màn hình.
