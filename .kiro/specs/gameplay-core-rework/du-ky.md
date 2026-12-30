# Du ký · thử nhóm 7 và 8

Nhấn **U** khi đứng trên đất. Mũi tên chỉ theo bản đồ, khoảng cách tính theo mét. Phần thưởng 100 vàng chỉ trao lần đầu cho mỗi hoạt động trên một nhân vật.

| Hoạt động | Cách thử |
| --- | --- |
| Hang Hồ An | Trả nhiệm vụ Lang Vương. Từ bờ đông Hồ An theo các vết móng vàng đến sau thác. Mở rương, đăng nhập lại và thử mở lần hai. |
| Giữ thôn | Đến cột phía tây thôn. Tấn công tinh anh tuần tra và giữ phạm vi 10 m. Thử rời trụ 20 giây, bị hạ hoặc giữ đến hết 120 giây. Nếu muốn đánh nhóm, các thành viên khác chọn trước rồi người khởi tạo chọn sau. |
| Ngọc thảo | Khi mưa hoặc sương, hái thảo và theo chỉ dẫn đến trạm của thương nhân. Thương nhân đổi trạm mỗi phút. Bí cảnh cũng mở lúc này. Không có nhiệm vụ chính nào yêu cầu thời tiết. |
| Tam Tài | Tổ đội 3–5 người tập trung tại tháp, cùng chọn trong 60 giây. Chọn ấn cam, lục hoặc tím. Có thể đổi phân công trước khi kích hoạt. Mỗi người kích hoạt tối đa một ấn. Ngắt khi đang niệm. Thử đăng nhập lại trong thời hạn trận. |
| Tháp Vân | Hạ quái tầng 1. Đứng cách tâm 6–15 m khi Địa chấn nổ ở tầng 2. Ngắt niệm ở tầng 3. Kiểm tra hào quang sau khi đăng nhập lại. |
| Bang hội và sư đồ | Hai thành viên cùng bang giữ linh mạch hoặc hai thành viên tổ đội khác cấp cùng vượt thử thách. Một người dùng ấn lục hồi máu, người còn lại đánh quái. Vai sư phụ thuộc về người cấp cao hơn trong lượt đó. |
| Động phủ | Cùng đứng gần cột động phủ, xoay kệ và xem kệ của người bên cạnh. Kiểm tra quyền chỉ xem và đăng nhập lại để đối chiếu bố trí. |
| Hộ tống dược xa | Hai đến năm người cùng bang chọn Hộ tống trong Du ký (U) ở đầu đường làng. Một người chạy trước thắp mốc, một người chặn sói, một người sửa xe khi gãy trục. Thử tắt trình duyệt giữa đường rồi vào lại. |

## Đo hiệu năng

Chạy `npx tsx tests/travelBrowser.ts` trên máy có Chrome. Có thể đặt biến môi trường `CHROME_PATH` để chọn trình duyệt và `VTL_LOW=1` để bắt đầu ở mức Thấp. Bài thử dùng tài khoản tạm trên máy chủ cục bộ có quái, chờ 8 giây, mở Du ký, giữ W khoảng 3,5 giây và lấy mẫu 10 giây. Đối chiếu FPS, p95 và số khung hình trên 50 ms qua nhiều lượt cùng cấu hình. Không dùng số đo này để kết luận về trận đông người.

Hoạt động nhóm dùng quái riêng trên bản đồ chung. Tiến độ trận tạm thời chỉ tồn tại khi máy chủ đang chạy. Phần thưởng, tầng đã vượt và vị trí kệ lưu theo nhân vật. Các mục đánh giá của người chơi thật tiếp tục ghi ở [phiếu chơi thử](playtest.md).
