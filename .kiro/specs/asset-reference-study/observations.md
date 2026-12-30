# K1 · Bảng quan sát từ gói mẫu

**Cập nhật sau khảo sát mẫu.** [Báo cáo mới](deep-catalog.md) đã xác minh thêm đường dẫn tệp đích, bảng tên ảnh và khoảng khung hình. Các giới hạn bên dưới mô tả lần đọc 24 MB đầu. Xem O–Q trong [checklist](tasks.md) để theo dõi phần còn lại.

Nguồn: `reference/reports/TruTienJade15/` (`inventory.json`, `links.json`, thư viện texture), chỉ xem trên máy. Tài liệu này chỉ có chữ và số, không kèm ảnh, tệp hay đường dẫn cá nhân. Không mẫu nào trong gói được đưa vào game.

## Giới hạn của dữ liệu

- Mỗi gói `.pck` chỉ được đọc tối đa 24 MB đầu. Gói model lớn nhất nặng 2.147 MB, nên bảng này là phần đầu kho, không phải thống kê cả game.
- Tên xương (`bon`), lưới (`ski`) và clip (`stck`) xuất hiện trong cùng một khối dữ liệu. Điều đó cho biết tệp nào đi với nhau, chưa chứng minh clip phát được, dài bao lâu hay trúng ở khung nào.
- Chưa giải mã lưới và chuyển động. Số tam giác, trọng số xương, nhịp đòn: chưa xác định.
- 1.923 mẫu DDS, 31 mẫu lỗi. Texture được ghép với model bằng vị trí gần nhau trong gói, nên chỉ là khả năng cao.

## Bảng theo nhóm

| Nhóm | Bằng chứng | Chưa biết | Kỹ thuật muốn thử | Mẫu đối chứng của Vân Tiêu Lục |
|---|---|---|---|---|
| Quái | Một nhện vương dùng bộ xương mang tên con nhện khác (`gfx.pck` 22,06 MB): lưới mới trên xương cũ. Thú rừng, cá, chim ở đầu `models.pck` có xương và lưới, không thấy clip ghi cùng khối. | Quái đồng cỏ thường có bao nhiêu clip: chưa xác định, phần đọc được không chứa nhóm này. | Loài mới = lưới, lông và tỷ lệ mới trên bộ xương đã có; chỉ làm riêng tư thế lấy đà. → K3 | Thanh Lang và cả họ sói 31 xương |
| Boss | Hai boss có đủ 14–15 clip: đứng, nghỉ, đi, chạy, **đứng thủ**, trúng đòn, hai đòn thường, **bốn chiêu**, chết (một boss có hai kiểu chết). Một boss có tệp chạy riêng ở dạng khác. | Có chuyển pha hay không, thứ tự chiêu, tín hiệu báo đòn: chưa xác định. | Cho boss thế đứng riêng khi vào trận, mỗi chiêu một động tác thay vì dùng chung một cú đánh; dáng pha hai khác hẳn pha một. → K4 | Hắc Phong Vương (hiện có 6 clip) |
| NPC | Một NPC nữ chỉ có 5 clip: điểm gắn, **trò chuyện**, nghỉ, đứng, đi. Bản nằm gục của nhân vật chỉ có 3 clip. | NPC có động tác nghề (rèn, quét) hay không: chưa xác định. | NPC cần ít clip nhưng phải có clip trò chuyện riêng; thêm một nhịp làm việc theo nghề. → K6 | Vân Hạc, Hàn Thiết |
| Nhân vật | 8 bộ nam nữ của bốn phái đều có cùng 13–15 tên clip: đứng, nghỉ, đi, chạy, đứng thủ, trúng đòn, hai đòn, hai chiêu, trò chuyện, chết. Nam nữ là hai tệp xương riêng. | Bộ xương nam và nữ khác tỷ lệ bao nhiêu: chưa xác định. | Giữ một danh sách trạng thái chung cho mọi phái, chỉnh phần tay và dáng theo vóc người. → K5 | Lăng Tiêu nam, nữ đệ tử Bích Thủy |
| Trang phục | Áo, mũ, giày là ba lưới riêng ở mỗi phái. Phụ kiện vai trái, vai phải và ngực của trang phục hiếm là lưới rời, có bản riêng cho từng vóc người. Đồ sau lưng có xương riêng. Texture 256–512 px chia mảnh: nền vải lớn ít họa tiết, viền sáng 5–8% bề rộng ở cổ, nẹp, gấu; hoa văn dày dồn vào vai, đai và mép tà. | Trọng số xương của tà áo, cách chống xuyên vải: chưa xác định. | Chia áo, vai, đai, tà, vũ khí thành mảnh thay được; nền vải yên, hoa văn chỉ ở vai, đai, mép tà. → K7 | Áo đệ tử hiện tại (nhuộm một ảnh vải chung) |
| Vũ khí | Kiếm, giáo, cung, quạt, ô, bút của nam và nữ là tệp riêng theo bậc cấp. Vũ khí bậc cao có xương và một clip riêng cho phần chuyển động (dải, lông, lửa). Ảnh vũ khí 512 px, có ảnh sáng riêng nền đen chỉ sáng ở hoa văn. | Vị trí tay cầm và điểm gắn: chỉ thấy tên clip điểm gắn, chưa đọc được tọa độ. | Tách phần phát sáng khỏi thân kim loại, để ánh sáng chỉ nằm ở hoa văn. → K7, K8 | Kiếm Lăng Tiêu, vũ khí sáu phái |
| Thú cưỡi và phi kiếm | Thú cưng khỉ cấp ba dùng xương của cấp một, có 11 clip; ba màu lông là ba ảnh trên cùng cách trải. Cánh có hai bản, người và bốn chân, cùng danh sách 9–10 clip bay: cất cánh, lên, lượn, đứng yên, đứng yên khi đánh, hạ thấp, hạ nhanh. Phi kiếm đơn giản chỉ có 1–2 clip. | Thú cưỡi mặt đất: chưa xác định, không nằm trong phần đọc được. | Đổi màu bằng ảnh, giữ lưới; phi kiếm không cần nhiều clip nếu người cưỡi có thế đứng tốt (đã làm ở D4). | Vân Mã, Ngọc Lộc, Tử Lân |

## Ba điều dùng ngay ở K

1. **Tái dùng xương, thay dáng.** Gói mẫu làm vậy với nhện và thú cưng. K3 thử trên họ sói, vì [đo thực tế](motion-families.md) cho thấy bước chân mượn trong họ này gần như không trượt thêm.
2. **Boss khác quái ở số động tác.** Hai boss mẫu có bốn chiêu riêng và một thế đứng thủ. K4 thêm động tác chuyển pha, thế đứng pha hai và động tác riêng cho đòn đổi hướng.
3. **Hoa văn dồn vào mép.** Trong các ảnh áo xem được, phần lớn diện tích là vải trơn đổ bóng nhẹ. K7 đặt hoa văn vào vai, đai và mép tà, giữ thân áo yên để đọc được dáng.

Họa tiết, tên, màu phối và kiểu áo của mẫu không được chép lại. Thiết kế ở K3–K7 dùng nguồn có giấy phép ghi trong `CREDITS.md`.
