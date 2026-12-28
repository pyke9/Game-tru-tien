# Vân Tiêu Lục · Kế hoạch cải thiện gameplay

Mục tiêu đầu tiên là một trận Dã Trư mà người chơi muốn tự điều khiển. Sau đó mở rộng thành hành trình cấp 1–12. Mỗi dòng là một việc có thể giao riêng. Các mốc thời gian và ngưỡng chơi thử là đề xuất ban đầu.

- **P0** dành cho bản chơi thử tiếp theo. **P1** mở rộng bản sắc tu tiên và khám phá. **P2** dành cho nội dung dài hạn.
- Giữ nguyên checklist `gameplay-polish-pre-deploy`. Khi gặp việc trùng, dẫn tới phần đã có và chỉ làm phần còn thiếu.
- Chỉ đánh dấu hoàn thành khi đạt tiêu chí trong dòng tương ứng. Với thay đổi gameplay, thêm test hồi quy, chạy `npm run typecheck` và `npm test` cuối mỗi đợt. Chạy thêm `npm run build` nếu đổi client.
- Dùng môi trường dev riêng. Kiểm tra tương thích giao thức, dữ liệu cũ và kết nối lại khi thay đổi trạng thái lưu. Ghi kết quả chơi thử vào [nhật ký](./playtest.md).

## 1. P0 · Chơi thử bản hiện tại

Đã đo hai lượt bằng mô phỏng. Còn thiếu lượt điều khiển tay của người chơi thật ở 1.1. Xem [số liệu và đối chiếu](./playtest.md).

- [ ] 1.1 Ghi lại một lượt chơi tay và một lượt bật Q từ nhân vật mới cùng phái. Đo phút đến trận đầu, kỹ năng đầu, thời gian di chuyển và số lần phải chủ động xử lý.
  - *Nghiệm thu* — Có bảng so sánh cùng mốc nhiệm vụ và ba đoạn dễ chán nhất.
- [x] 1.2 Đối chiếu spec cũ với `shared/protocol.ts`, `server/world.ts` và test. Liệt kê phần đã nối vào game, phần thiếu và lỗi kiểm thử ban đầu.
  - *Nghiệm thu* — Có danh sách việc cần kế thừa, không tạo lại hệ thống Đạo, boss thế giới hay thú cưỡi.
- [x] 1.3 Chuẩn bị nhân vật thử cấp 1, 5, 12 trên dữ liệu dev riêng và cách đặt lại trận.
  - *Nghiệm thu* — Chạy lại được cùng trận mà không sửa dữ liệu người chơi thật.

## 2. P0 · Né cú húc đầu tiên

Đã kiểm tra tự động cả hai phái. Mục 2.5 chờ người chơi thử không được hướng dẫn trước. Mở phòng thử theo [nhật ký](./playtest.md).

- [x] 2.1 Cho Dã Trư khóa hướng, lấy đà, húc thẳng rồi khựng khi đâm vào đá. Tái sử dụng cảnh báo trong `server/combat.ts` và xử lý AI tại `server/monsters.ts`.
  - *Nghiệm thu* — Đi ngang tránh được, đứng trong đường húc chỉ trúng một lần, quái không xuyên vật cản.
- [x] 2.2 Thêm né mặt đất và thể lực qua `shared/movement.ts`, giao thức và server. Dùng Shift khi đi bộ, giữ Shift hạ độ cao khi bay.
  - *Nghiệm thu* — Máy chủ xác nhận chi phí và hồi thể lực. Giữ phím không né liên tục, bị trói hoặc hết sức không né được.
- [x] 2.3 Hiện đường húc, thanh thể lực và tín hiệu trúng, hụt, choáng trong `client/src/game.ts`, `fx` và HUD.
  - *Nghiệm thu* — Người chơi phân biệt các trạng thái ngay cả khi tắt rung và không dựa riêng vào màu.
- [x] 2.4 Cho né sát thời điểm va chạm hồi một phần thể lực. Máy chủ xét theo tick và vùng đòn thực tế.
  - *Nghiệm thu* — Test biên sớm, đúng, muộn, ngoài tầm và gói lặp. Một đòn chỉ thưởng một lần.
- [ ] 2.5 Chơi thử Dã Trư bằng phái cận chiến và đánh xa, so với đợt 1.
  - *Nghiệm thu* — Người thử tự giải thích được cách dụ húc vào đá và làm lại thành công. Nếu chưa đạt, chỉnh tín hiệu trước khi thêm quái.

## 3. P0 · Chiến đấu có lựa chọn

Sau đợt 2.

- [x] 3.1 Thêm thanh phá thế cho tinh anh. Cho phép ngắt một số chiêu đang vận công và tạo khoảng phản công ngắn.
  - *Nghiệm thu* — Phá thế hủy đúng đòn đang chờ, không khóa quái liên tục, reset khi về bãi.
- [x] 3.2 Thử combo Lăng Tiêu bằng Phi Kiếm Thuật, Lưu Vân Trảm và Kiếm Khí Hoàn. Dùng tài nguyên phái hiện có nếu phù hợp.
  - *Nghiệm thu* — Cấp 10 thử được combo, cấp 1 vẫn đánh độc lập. Hai người không tiêu nhầm dấu của nhau.
- [x] 3.3 Cho Thanh Lang tản ra áp sát hai bên, giới hạn số con cùng vồ.
  - *Nghiệm thu* — Có lối thoát cho người chơi đơn, đàn sói bỏ đuổi đúng phạm vi.
- [x] 3.4 Cho Mộc Linh vận công hồi máu và Thạch Khôi giảm sát thương phía trước.
  - *Nghiệm thu* — Có thể ngắt hồi máu hoặc vòng ra sau. Mọi phái đều có cách xử lý.
- [x] 3.5 Tách Auto đi đường, luyện quái và thử thách trong `client/src/autoPilot.ts`. Dừng trước cửa thử thách, hiện lý do và cách tiếp tục.
  - *Nghiệm thu* — Q vẫn làm nhiệm vụ thường, không tự chọn nhánh hay tự né. Test lại `tests/questFlight.test.ts`.

## 4. P0 · Hắc Phong Lang Vương cấp 12

Sau đợt 3.

- [x] 4.1 Thêm các pha theo máu cho `hac_phong_vuong`. Giữ Phong Lang Hống, thêm vồ ở đầu trận, gọi sói ở 70%, cuồng hóa ở 40% và tụ lực ở 15%.
  - *Nghiệm thu* — Mỗi mốc kích hoạt tối đa một lần, xử lý được sát thương vượt nhiều mốc. Không đổi boss thế giới.
- [x] 4.2 Tạo hai cách sống sót qua tuyệt kỹ cuối bằng phá thế hoặc núp sau đá có dấu hiệu rõ ràng.
  - *Nghiệm thu* — Server kiểm tra che chắn tại lúc đánh. Một nhân vật cấp 12 mỗi phái đều có đường thắng.
- [x] 4.3 Dọn sói con, cảnh báo và trạng thái khi boss chết hoặc về bãi. Kiểm tra người vào muộn.
  - *Nghiệm thu* — Trận kế tiếp sạch trạng thái, người vào giữa trận thấy đúng pha.
- [x] 4.4 Gắn danh hiệu Diệt Lang và manh mối bí cảnh vào lần hoàn thành đầu. Giữ chuỗi `lang_vuong` sang cấp 13.
  - *Nghiệm thu* — Thử nhận lại sau đăng nhập không nhân đôi thưởng. Nhân vật cũ vẫn đi tiếp được.

## 5. P0 · Làm lại 30 phút đầu

Đã triển khai tuyến mới song song với chín nhiệm vụ gốc. Sáu kịch bản tự động đi hết tuyến trong 74–116 giây. Các mốc phút dưới đây là mục tiêu thiết kế, chưa được xác nhận. Mục 5.6 đã có tính năng và còn chờ nghiệm thu cùng 5.7. Xem [nhật ký và phiếu thử](./playtest.md).

- [x] 5.1 Lập bảng chuyển đổi từng nhiệm vụ cấp 1–12 trong `shared/data/quests.ts`. Giữ ID cũ khi mục tiêu tương thích và xử lý log đang làm dở.
  - *Nghiệm thu* — Test nhân vật mới, đang làm, đã xong và đã sang cấp 13. Không mất thưởng hoặc kẹt chuỗi.
- [x] 5.2 Thêm mục tiêu tương tác, bảo vệ và lựa chọn vào `server/quests.ts`, nhật ký và chỉ đường. Hỗ trợ bỏ qua hướng dẫn.
  - *Nghiệm thu* — Server kiểm tra phạm vi và thứ tự. Rời mạng giữa bước có thể tiếp tục.
- [x] 5.3 Phút 0–8, mở bằng thôn bị tấn công. Dạy né qua Dã Trư, sau đó chọn cứu người hoặc giữ cổng.
  - *Nghiệm thu* — Hai đường có phản hồi NPC khác nhau và cùng trở về tuyến chính.
- [x] 5.4 Phút 8–15, giới thiệu kỹ năng riêng từng phái và mini boss dùng lại cơ chế húc, phá thế.
  - *Nghiệm thu* — Không yêu cầu kỹ năng chưa mở. Thất bại thử lại ngay tại khu vực.
- [x] 5.5 Phút 15–22, cho bay thử cùng sư phụ đến động phủ, giải một trận pháp ngắn.
  - *Nghiệm thu* — Hết lượt hoặc mất kết nối đưa về điểm an toàn, không mở vĩnh viễn quyền bay sớm.
- [ ] 5.6 Phút 22–30, trao pháp bảo có hiệu ứng nhìn thấy được và hé lộ Lang Vương qua trận giữ cửa động.
  - *Nghiệm thu* — Người thử mô tả được tác dụng pháp bảo và mục tiêu tiếp theo. Không ép đạt cấp 12 trong 30 phút.
- [ ] 5.7 Chạy lại kịch bản đợt 1 với ít nhất ba người mới. Ghi thời điểm muốn bật Q, bỏ cuộc và khoảnh khắc đáng nhớ.
  - *Nghiệm thu* — Ít nhất hai người tự vượt mini boss và nói được điều muốn làm tiếp. Nếu hụt, sửa đoạn vướng rồi thử lại.

## 6. P1 · Tu tiên và xây dựng nhân vật

Sau khi đợt 5 đạt tiêu chí.

- [x] 6.1 Làm một lần độ kiếp Trúc Cơ với thiên lôi báo trước, khoảng nghỉ và tâm ma. Đối chiếu `shared/progression.ts` trước khi gắn quyền bay.
  - *Nghiệm thu* — Có thử lại, giữ tiến độ cũ và không cấp thưởng hai lần khi kết nối lại.
- [x] 6.2 Cho thử hai biến thể kỹ năng sớm qua pháp bảo mượn. Giữ chọn Đạo chính thức ở cấp 31.
  - *Nghiệm thu* — Đổi được cách chơi, tháo pháp bảo hoàn nguyên, không tiêu điểm Đạo.
- [x] 6.3 Tạo một cơ duyên yêu hồ với hai lựa chọn, ghi hệ quả vào nhân vật và mở cuộc gặp tiếp theo.
  - *Nghiệm thu* — NPC nhớ lựa chọn sau đăng nhập, không nhận đồng thời hai kết quả.
- [x] 6.4 Thử một truyền thừa gồm hai tàn quyển mở biến thể công pháp.
  - *Nghiệm thu* — Có gợi ý tìm mảnh còn thiếu và cách kiểm tra hiệu ứng trước khi trang bị.

## 7. P1 · Khám phá thế giới

Sau đợt 5, dùng chung phần thưởng đợt 6.

- [x] 7.1 Đặt một hang sau thác, rương ẩn và dấu vết dẫn đường từ manh mối Lang Vương.
  - *Nghiệm thu* — Tìm được bằng quan sát, không cần tọa độ. Mỗi nhân vật nhận thưởng một lần.
- [x] 7.2 Thêm một tinh anh tuần tra và sự kiện bảo vệ thôn có kết quả thắng, thua, hết giờ.
  - *Nghiệm thu* — Chơi đơn được, có đóng góp nhóm, không để lại quái hoặc NPC sau sự kiện.
- [x] 7.3 Thử linh thảo theo khí hậu, thương nhân di chuyển và lối vào bí cảnh theo thời tiết.
  - *Nghiệm thu* — Có gợi ý chu kỳ và đường thay thế cho nhiệm vụ chính khi thời tiết chưa phù hợp.

## 8. P2 · Nội dung chơi lâu dài

Sau khi vòng chơi đơn được kiểm chứng.

- [x] 8.1 Làm phó bản 3–5 người có chia nhiệm vụ phá trận, bảo vệ và ngắt chiêu.
  - *Nghiệm thu* — Đổi vai được, mất kết nối có thể vào lại, thưởng tính một lần.
- [x] 8.2 Thử tháp ba tầng với luật chiến đấu khác nhau và phần thưởng ngoại hình.
  - *Nghiệm thu* — Mỗi tầng yêu cầu một cách xử lý khác, lưu đúng tầng đã vượt.
- [x] 8.3 Thử hoạt động bang hội bảo vệ linh mạch và nhiệm vụ sư đồ cùng vượt thử thách.
  - *Nghiệm thu* — Ghi nhận đóng góp hỗ trợ, không chỉ tính sát thương.
- [x] 8.4 Làm động phủ nhỏ để trưng bày chiến lợi phẩm, danh hiệu và thành tựu khám phá.
  - *Nghiệm thu* — Bố trí được lưu qua đăng nhập, khách chỉ được xem.
