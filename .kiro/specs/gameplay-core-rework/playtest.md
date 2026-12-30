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

## Đợt 3–4 · Chiến đấu và Hắc Phong Lang Vương

### Kịch bản nghiệm thu

| Việc | Cách kiểm tra | Kết quả tự động |
|---|---|---|
| 3.1 | Đánh Mộc Linh lúc vận công, đánh tiếp sau phá thế, sau đó kéo ra khỏi bãi | Ngắt đúng đòn, choáng 2 giây, kháng phá thế 7 giây tính từ lúc ngắt, về bãi xóa tiến độ |
| 3.2 | Hai Lăng Tiêu cùng đánh một mục tiêu, chỉ một người dùng đủ combo trong 6 giây | Dấu riêng từng người, kích nổ thêm một đòn hệ số 1,5. Cấp 1 dùng Lưu Vân Trảm độc lập |
| 3.3 | Năm Thanh Lang cùng đuổi một nhân vật cấp 12 | Tách sang hai phía, tối đa hai con vồ cùng lúc, bỏ đuổi khi ra xa |
| 3.4 | Cắt và để hoàn tất lượt hồi của Mộc Linh. So sánh hai hướng đánh Thạch Khôi | Hồi 30% máu tối đa nếu hoàn tất. Giáp trước nhân hệ số đòn trực tiếp với 0,45 |
| 3.5 | Q tới rìa bãi Lang Vương, bật lại sau khi hạ boss. Z cạnh boss và Hắc Lang | Q dừng ngoài tầm phát hiện và tiếp tục trả nhiệm vụ. Z chọn quái thường. Chưa có nhiệm vụ phân nhánh để thử lựa chọn |
| 4.1 | Vào trận từ cách 5 m, hạ máu theo mốc và thử tụt thẳng xuống 14% | Có vồ, Phong Lang Hống, hai sói con ở 70%, cuồng hóa ở 40%, tuyệt kỹ ở 15%. Không gọi trùng khi máu tăng lại |
| 4.2 | Đứng sau đá, rời chỗ núp ngay trước khi chiêu nổ, hoặc phá thế khi tụ lực | Chỉ che khi còn sau đá trên mặt đất. Hai đòn trực tiếp gây sát thương trong lúc vận công đủ phá thế |
| 4.3 | Vào trận qua WebSocket khi đang tụ lực. Kéo boss về, hạ boss, mở trận mới | Nhận đúng pha, mốc tick và trạng thái che. Dọn cảnh báo, sói con và tiến độ |
| 4.4 | Trả nhiệm vụ hai lần, đăng nhập lại, thử bản ghi cũ đã xong nhiệm vụ | Diệt Lang và manh mối hiển thị trong Thành tựu (Y). Không nhân đôi vàng hoặc thành tựu. Mở được nhiệm vụ cấp 13 |

### Điều kiện thử solo

Chạy `npx vitest run tests/wolfTrial.test.ts tests/encounters.test.ts tests/questFlight.test.ts`. Mỗi phái dùng một nhân vật cấp 12 mặc đủ trang bị bậc 2, mang sáu đan HP và sáu đan MP loại 2, gặp riêng boss cùng sói được gọi. Kịch bản dùng đánh thường, kỹ năng đã mở, đan dược và ưu tiên sói con trong 4 m. Dùng cùng hạt giống sát thương 42, tối đa 120 giây mô phỏng mỗi trận.

Bản thử đầu với trang bị bậc 3 có 4/6 phái thua. Đã đổi hệ số máu Lang Vương từ 8 xuống 6, công từ 1,6 xuống 1,15 và cấp sói con từ 9 xuống 5. Cả 6/6 phái thắng kịch bản cuối. Kết quả này xác nhận có đường thắng trong phòng thử. Chưa đo tỷ lệ thắng ở bãi thật với quái xung quanh, nhiều hạt giống hay người điều khiển trực tiếp.

### Săn Mồi · ba lượt chết (30/12/2026)

Nhân vật Lăng Tiêu cấp 12, máu để thấp, cố ý bỏ qua từng cảnh báo. Lượt chạy bằng kịch bản trên máy chủ thật, chưa phải người chơi mới. Dòng nguyên nhân là chữ game hiện cho người chơi.

| Lượt | Lỗi cố ý | Nguyên nhân game báo | Cách sống được gợi ý |
|---|---|---|---|
| 1 | Đứng yên trước vệt đỏ | Săn Mồi | Né ngang, dụ vào đá, đánh dồn |
| 2 | Đứng trong vòng hống | Phong Lang Hống | Chạy ra khỏi vòng, đánh dồn |
| 3 | Không núp khi tụ tuyệt kỹ | Hắc Phong Tuyệt Sát | Núp sau đá, đánh dồn |

Cả ba cách đối phó Săn Mồi đã được thử riêng và đều có tác dụng.

### Kiểm tra hồi quy

Đã chạy typecheck, build và toàn bộ 408 test trong 70 file với VTL_REPLAY=1. Chạy lại riêng 16 test liên quan cũng đạt. Đã chỉnh cấp nhân vật trong test đàn sói và test choáng để nhân vật sống qua đòn đánh trước khi đo di chuyển. Chưa xem trực tiếp HUD trong trình duyệt. Khi chơi thử cần kiểm tra thanh phá thế, chỉ báo núp đá, khả năng đọc đếm ngược và độ rõ của lời nhắc Q.

## Đợt 5–6 · Trống báo nguy và kiếp Trúc Cơ

### Vào chơi

- Khởi động bằng `npm run dev`. Dùng nhân vật mới trên dữ liệu thử để bắt đầu ở **Trống báo nguy**, phía phải màn hình. Với nhân vật cũ, chọn **Tiếp tục ngoại truyện**. Nhật ký L hiển thị chỉ dẫn và tọa độ. Nút bỏ qua tạm dừng câu chuyện tại bước hiện tại.
- Đến gần cột sáng trong 4 m và đứng trên đất để tương tác. Q vẫn chạy nhiệm vụ gốc và tự dừng trong thử thách. Chọn **Chọn đối thủ** hoặc Tab, nhấn 1 để đánh thường và 2 để dùng chiêu đầu.
- Vượt Dã Trư bằng cách rời đường húc. Chọn cứu dân hoặc giữ cổng, gặp Nanh Chúa rồi trở về chỗ Vân Hạc. Hồi đầy máu và linh lực một lần khi hai nhánh hội lại, thêm một lần khi mở cửa động.
- Bấm F tại lượt mượn kiếm, bay theo Vân Hạc trong 45 giây. Hết giờ, hủy, ra xa đường bay hơn 18 m hoặc ngắt kết nối sẽ quay về quảng trường. Đến cửa động khi đang bay thì tự đáp và thu kiếm. Nếu thoát giữa trận pháp, các ấn đúng đã mở được lưu.
- Chiêu số 2 trên quái PvE ngoài boss thế giới có thể nhận hiệu ứng pháp bảo. Xem mô tả trước khi đổi. Hỏa Ấn thêm một đòn 55% công, Ngọc Hộ Thân tạo khiên 10% HP trong 4 giây, Thiên Lôi Quyết đánh lan 80% công lên tối đa 3 quái khác trong 6 m. Có thể tháo mà vẫn giữ điểm kỹ năng và Đạo.
- Gỡ bẫy thì gặp lại yêu hồ. Báo sư môn thì gặp Vân Hạc. Hai nhánh dẫn đến tàn quyển thứ hai ở bia đá. Nhân vật chỉ giữ một kết quả.
- Từ cấp 16 có thể chọn **Tìm lôi đài** dù đang dở truyện. Né ba vùng sét bán kính 3 m, báo trước 1,8 giây, nghỉ 2 giây giữa hai đợt. Đánh bại tâm ma để nhận 1.000 EXP một lần theo giới hạn cấp. Cấp 20 vẫn mở bay thường, cấp 31 vẫn mở chọn Đạo.

### Dữ liệu và phạm vi đo

Bảng `OPENING_QUEST_IDS` trong `shared/data/quests.ts` giữ nguyên chín ID từ nhap_mon đến lang_vuong. Tiến độ, điều kiện và phần thưởng của tuyến gốc độc lập với truyện mới. Dữ liệu cũ không có journey sẽ tạm dừng hướng dẫn khi vào game. Quái thử thách chỉ hiển thị cho chủ phiên, không cấp EXP, đồ hay tiến độ săn quái thông thường. Đăng nhập lại giữa trận giữ bước truyện, bắt đầu lại trận từ đầu.

Các lượt dưới đây bắt đầu tại (8, 0), cấp 1, không có quái ngoài tuyến thử. Kịch bản tự tìm đường, nhập lệnh di chuyển từng tick, dùng kỹ năng, biết trước đáp án và chọn ngay, không dịch chuyển giữa các bước. Thời gian tính từ quảng trường tới ghép đủ hai tàn quyển. Mỗi phái chạy một kịch bản với giá trị ngẫu nhiên chiến đấu cố định.

| Phái | Tại thôn | Yêu hồ | Giây mô phỏng |
|---|---|---|---:|
| Lăng Tiêu | Cứu dân | Gỡ bẫy | 75 |
| Thiên Cơ | Giữ cổng | Báo sư môn | 116 |
| Huyền Nham | Giữ cổng | Gỡ bẫy | 88 |
| Bích Thủy | Cứu dân | Báo sư môn | 111 |
| Huyết Ảnh | Giữ cổng | Báo sư môn | 108 |
| U Minh | Cứu dân | Gỡ bẫy | 74 |

Thiên Cơ từng gục sau khi giữ cổng. Sau khi thêm hai điểm hồi sức cả sáu lượt đều qua. Tuyến mới có thể hoàn thành rất nhanh nếu đã biết đường. Chưa có bằng chứng tuyến này đủ cho 30 phút chơi của người mới. Cần đo thời gian đọc, khám phá, thất bại và thao tác thực tế trước khi quyết định kéo dài đoạn nào.

### Nghiệm thu 5.6 và 5.7

Mời ba người lần đầu chơi trên dữ liệu thử riêng. Không tiết lộ thứ tự các ấn hoặc cách phá thế. Dùng mẫu bên dưới cho từng người. Để trống dữ liệu chưa quan sát. Chỉ đánh dấu 5.6 khi người thử tự mô tả được hiệu ứng pháp bảo và việc tiếp theo. Với 5.7 cần ít nhất hai trong ba người tự vượt mini boss và nói được mục tiêu tiếp theo.

| Mã | Phút muốn bật Q | Phút dừng hoặc bỏ cuộc | Tự qua Nanh Chúa | Tác dụng pháp bảo | Muốn làm gì tiếp | Khoảnh khắc nhớ nhất |
|---|---|---|---|---|---|---|
| A | | | | | | |
| B | | | | | | |
| C | | | | | | |

### Chạy lại kiểm thử

Kết quả đợt 5–6 gồm 431/431 test trong 71 file, có 23 test mới trong `tests/journey.test.ts`. TypeScript và build production đều đạt. Hai kịch bản đợt 1 từ (8, 0) vẫn dùng kỹ năng lần đầu tại tick 774 và 775.

- `npx vitest run tests/journey.test.ts` kiểm tra lưu dữ liệu, kịch bản đi bộ và bay, giới hạn hành động, hai nhánh, pháp bảo và độ kiếp.
- `node tests/journeyBrowser.mjs` khởi chạy Chrome headless với dữ liệu tạm. Đã kiểm tra DOM, thao tác nút và dựng, dọn cảnh Three.js ở 1366×768 và 800×640. Chưa đánh giá trực quan chất lượng khung hình trong game đầy đủ.
- Khi chạy toàn bộ, đặt `$env:VTL_REPLAY='1'` trong PowerShell để bật cả hai lượt chuẩn đợt 1. Test triệu hồi số 17 đã tái hiện và sửa lỗi dữ liệu nhiệm vụ ngày sót từ lượt trước với seed -983886635. Không sửa công thức thưởng.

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
