# Nhật ký chơi thử Vân Tiêu Lục

Sao chép mẫu cho mỗi vòng thử trong [kế hoạch](./tasks.md). Dùng mã người thử, ghi thời gian tính từ lúc điều khiển được nhân vật. Ghi “chưa đạt” nếu hết phiên trước một mốc.

## Kết quả đợt 1 và 2

### 1.1 · Đến trận Dã Trư đầu tiên

Dùng `tests/opening.test.ts` trên server tạm, 30 tick/giây. Nhân vật Lăng Tiêu mới, hoàn thành Bái kiến sơn môn và Ghé dược điếm, nhận Nạn lợn rừng. Một con Dã Trư đứng tại (-64, 64). Dừng khi Lưu Vân Trảm bắt đầu hồi chiêu. Kịch bản trực tiếp chọn từng NPC và chiêu, Q dùng AutoPilot thật. Cả hai đi qua logic World, không có thời gian đọc thoại, độ trễ mạng hay người cầm phím.

| Lượt | Bắt đầu di chuyển đến đòn gây sát thương đầu | Kỹ năng đầu | Thời gian di chuyển | Xử lý cơ chế bắt buộc trước chiêu đầu |
|---|---:|---:|---:|---:|
| Trước sửa, trực tiếp theo kịch bản | 25,00 s | 25,00 s | 24,67 s | 0 |
| Trước sửa, Q | 26,60 s | 27,10 s | 24,60 s | 0 |
| Đo lại từ (8, 0), trực tiếp theo kịch bản | 25,80 s | 25,80 s | 25,53 s | 0 |
| Đo lại từ (8, 0), Q | 25,30 s | 25,83 s | 23,30 s | 0 |

Hai lượt đầu dùng điểm sinh ngẫu nhiên ở quảng trường. Hai lượt sau dùng cùng tọa độ để tái lập. Không suy ra tốc độ cải thiện từ hai cặp số này. Kịch bản trực tiếp xử lý bốn điểm gặp NPC và ra chiêu, Q tự xử lý sau khi bật. Đoạn này kết thúc trước khi Dã Trư húc.

Ba điểm có nguy cơ gây chán cần kiểm chứng khi chơi thật

1. Đi từ Vân Hạc đến Hàn Thiết chỉ để trao đổi và nhận vũ khí.
2. Ghé Bà Tô lại lặp thao tác gặp và trả nhiệm vụ trước khi có nhu cầu dùng thuốc.
3. Từ Lý Tuần Sơn ra rừng chủ yếu di chuyển. Q tự đi và chọn mục tiêu, chưa cần phản ứng trước đòn đầu.

### 1.2 · Đối chiếu gameplay-polish-pre-deploy

Bản gốc qua typecheck và 377 test trong 66 file. Không phát hiện test đỏ ban đầu.

| Nhóm cũ | Đã có và cần giữ | Phần còn thiếu hoặc chưa kiểm chứng |
|---|---|---|
| 1, 2 | Giao thức v7, snapshot gd, dp, boss, companions, dữ liệu kỹ năng và nhân vật | Chưa có approaching và karma trong SelfCombat. Không hạ về v6 |
| 3 | shared/structures.ts có lưới va chạm công trình và đá, tests/colliders.test.ts | Chưa đủ bằng chứng cho cây, làm mờ camera, chống kẹt và sinh quái an toàn toàn bản đồ |
| 4, 5 | AutoPilot và tests/questFlight.test.ts xử lý Q và ngự kiếm | Thiếu server/autoApproach.ts và trạng thái tự tiếp cận mục tiêu thủ công |
| 6 | World xử lý pickup, gd và hạn đồ. Client gửi pickup. Boss dùng LootSystem.reward | Không mặc định mọi quái thường đều rơi đồ dưới đất. Cần rà quyền tổ đội và kiểm thử nhặt đồng thời |
| 7 | KarmaSystem.record chống lặp khi tính PvP ngày, tests/karmaRules.test.ts | Thiếu chuỗi lưu điểm, hình phạt và hiển thị màu tên đầy đủ |
| 8–22 | Tái dùng server/skillSystem.ts, boss.ts, mount.ts, spiritPet.ts, daily.ts, summons.ts và các test tương ứng | Giữ các hệ thống hiện có. Test qua chưa xác nhận cân bằng hay cảm giác chơi |

### 1.3 · Phòng thử riêng

1. Chạy `npm run dev:client -- --host 127.0.0.1` và `npm run playtest:boar` trong hai terminal.
2. Mở `http://127.0.0.1:5173/` kèm chuỗi `?server=ws://127.0.0.1:...` mà lệnh thứ hai in ra. Chọn đăng nhập bằng `lab_lang_tieu` hoặc `lab_thien_co`. Mật khẩu thử in trong terminal. Mỗi tài khoản có ba nhân vật cấp 1, 5, 12.
3. Dùng cấp 1 để thử trước. Nhân vật đứng ở (-74, 60.51), Dã Trư cấp 3 ở (-69, 60.51), đá ở phía sau nhân vật. Đánh để thu hút quái. Không hướng dẫn người thử cách né trước lượt đầu.
4. Để đặt lại, đóng phòng bằng Ctrl+C rồi chạy lại lệnh thứ hai và dùng cổng mới. Phòng chỉ nghe trên loopback và dùng thư mục tạm. Đã kiểm tra tạo và đăng nhập lại sáu nhân vật bằng `npm run playtest:boar -- --check`.

### 2.1–2.5 · Kết quả chiến đấu

- Dã Trư khóa hướng 1,2 giây, húc 9 m theo vệt rộng 2 m. Đụng đá choáng 2 giây. Trước sửa Dã Trư chỉ đánh thường, chưa có tình huống này.
- Shift cùng hướng di chuyển né 3,6 m trong 6 tick trên nền phẳng. Nếu đứng yên sẽ né theo hướng mặt. Tốn 35/100 thể lực, chờ 24 tick trước lần kế, hồi 13,5 điểm/giây sau 1 giây. Khi bay, Shift vẫn hạ độ cao.
- Nếu vệt húc thực sự quét qua điểm xuất phát của cú né ở tick 0–3, hoàn 15 thể lực một lần cho đòn đó. Ngoài cửa sổ này cần thực sự rời vệt. Không có miễn sát thương chung.
- tests/boar.test.ts chạy trên bản đồ thật. Lăng Tiêu và Thiên Cơ đều né và dụ húc đá 2/2 lượt bằng input lập trình. Kiểm tra riêng đứng yên trúng một lần, đi ngang tránh được, ngắt khi bị trói, biên thời gian, giữ Shift, thiếu sức, hạ kiếm và gói lặp qua WebSocket.
- Sau sửa đã qua typecheck, build và 388 test trong 68 file khi bật lượt mô phỏng. Để chạy lại trong PowerShell, đặt `$env:VTL_REPLAY='1'` rồi chạy `npm test`.
- Chưa có người chơi thử độc lập hoặc xác minh HUD trực tiếp trong trình duyệt. Giữ 1.1 và 2.5 mở đến khi ghi được lượt chơi tay, mức dễ đọc của cảnh báo khi tắt rung và khả năng tự giải thích, lặp lại cách dụ húc vào đá.

## Mẫu phiên 30 phút

Ngày, bản build, mã người thử, phái, cấp ban đầu, thiết bị và độ trễ nếu biết

| Chỉ số | Bản cũ chơi tay | Bản cũ bật Q | Bản mới chơi tay | Bản mới bật Q |
|---|---|---|---|---|
| Phút vào trận đầu | | | | |
| Phút dùng kỹ năng chủ động đầu tiên | | | | |
| Phút thắng mini boss | | | | |
| Tổng phút chỉ di chuyển | | | | |
| Số lần phải tự xử lý cơ chế | | | | |
| Phút muốn bật Q hoặc dừng chơi và lý do | | | | |
| Nhiệm vụ và cấp khi kết thúc | | | | |

So sánh cùng phái và cùng điểm xuất phát. Ghi rõ nếu người thử đã biết trước cơ chế. Khi kiểm tra lần đầu, để người chơi tự tìm cách xử lý trước khi gợi ý.

### Kiểm tra trận Dã Trư

| Phái | Nhận ra dấu hiệu húc | Né được | Dụ húc vào đá lần hai | Vấn đề gặp phải |
|---|---|---|---|---|
| Cận chiến | | | | |
| Đánh xa | | | | |

### Phỏng vấn sau phiên

- Bạn nhớ nhất khoảnh khắc nào?
- Ba đoạn nào khiến bạn muốn bỏ qua? Vì sao?
- Pháp bảo vừa nhận thay đổi cách đánh ra sao?
- Nếu chơi thêm 10 phút, bạn muốn làm gì?

### Quyết định sau vòng thử

| Mã việc | Bằng chứng quan sát | Đạt hoặc cần sửa | Thay đổi tiếp theo | Kết quả thử lại |
|---|---|---|---|---|
| | | | | |
