# Khảo sát quái và boss sau 24 MB đầu

Chạy từ gốc dự án bằng Python và UnRAR. Mỗi lệnh chỉ ghi một báo cáo JSON trong `reference/reports/TruTienJade15/`. Không chạy tệp trong kho. Các khoảng tính theo byte thập phân, gồm điểm đầu và loại điểm cuối.

| Lệnh | Khoảng mỗi gói | gfx.pck | models.pck | models.pkx |
|---|---|---:|---:|---:|
| `python -B tools/reference/creatures.py --batch 1` | 24–96 MB | 307 / 140 | 119 / 83 | 633 / 217 |
| `python -B tools/reference/creatures.py --batch 2` | 96–168 MB | 183 / 65 | 195 / 96 | 616 / 80 |

Mỗi ô ghi số khối MOXBDMSA đọc được / số khối có đủ tham chiếu BON, SKI và STCK. Có cả NPC, trang bị, hiệu ứng và tên lặp. Tổng 2.053 khối, trong đó 681 có cả ba loại tham chiếu. Không dùng số này làm số loài. Công cụ đọc từ đầu từng gói và đọc dư tối đa 262.144 byte để kiểm tra khối cuối. Đợt 3 bắt đầu tại 168 MB. Mẫu đầu xem [links.md](links.md).

| Mẫu dịch nghĩa | Gói và byte bắt đầu | Tham chiếu STCK trong khối |
|---|---|---|
| Bọ cạp độc dạng rối | gfx.pck 41309008 và 41520324 | Mỗi khối một mục xuất hiện |
| Hồ ly chín đuôi | models.pck 65094235 | Chưa thấy |
| Thú thần | models.pck 87110130 | Chưa thấy |
| Người rắn | gfx.pck 102897508 | Một mục cùng tên |
| Rồng lửa | gfx.pck 107926727 | Chưa thấy |
| Boss quyền sư | gfx.pck 111333531 | 14 mục, gồm ba đòn thường và ba kỹ năng |
| Gấu thú nuôi | gfx.pck 125342618 | 13 mục, gồm hai đòn thường và ba kỹ năng |
| Bọ cạp thú nuôi | gfx.pck 132096255 và 132611474 | Chưa thấy |
| Lôi Xà thú nuôi | gfx.pck 135134308 | 12 mục gồm điểm gắn, nghỉ, trúng đòn, chạy, đứng thủ, ba kỹ năng, một đòn thường, chết, đứng và đi |
| Sâu cát khổng lồ | gfx.pck 154272167 | Chưa thấy |

Lôi Xà được ghi là thú nuôi trong mẫu. Dùng làm quái chiến đấu là đề xuất cho Vân Tiêu Lục. Tên tệp chưa chứng minh hình dạng, chất lượng, clip phát được hoặc khả năng ghép texture. Chưa đưa dữ liệu trong kho vào bản phát hành.
