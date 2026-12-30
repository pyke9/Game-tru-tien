# N9 · Ngân Ti Chu và N10 · Vũng Cá

## N9 · Ngân Ti Chu

Nhện thường cấp 8–10 ở `doc_ngan_ti` (-208, -8), bán kính 10 m, bốn con. Bãi nằm trên dốc, cách đường mòn hơn 30 m nên quái hung hăng không chặn người chơi mới. [Ảnh trong game](../../../docs/ngan-ti-chu.jpg).

Áp dụng từ N11: [danh mục](deep-catalog.md) cho thấy nhện xanh có bảng động tác riêng cho đòn thường và kỹ năng. Ngân Ti Chu cũng tách clip cắn và clip nhả tơ. Không lấy lưới, ảnh hay clip từ gói tham khảo.

| Kiểm tra | Kết quả |
|---|---|
| Chân bám dốc | Đứng nghỉ ở bốn hướng: bảy mũi chân cách đất dưới 2 cm và không trượt. Chân trái trước nhấc cao tới 12 cm trong 6% thời gian; đo clip gốc khi tắt phần bám đất cũng ra đúng như vậy |
| Bước so le | Đi 1,1 m/s và chạy 5,2 m/s lên dốc ở 30 và 60 FPS: không trượt, không lún, luôn còn ít nhất bốn chân chống |
| Xoay tại chỗ | Nhấc chân đặt lại theo hai nhóm bốn chân, không khi nào hai nhóm cùng nhấc |
| Đường né tơ | Vệt thẳng 7,5 × 1,8 m, báo trước 1,1 giây. Vùng vẽ khớp vùng trúng ở 24 hướng, bước ngang là thoát. Tơ vẽ đúng cỡ vùng trúng, không làm chậm hay chặn ai |

Chưa làm nhện vương và bọ cạp. Bọ cạp cần xương càng và đuôi riêng, không dùng lại được bộ xương này.

## N10 · Vũng Cá

Chín con cá chép giữa hoa súng ở góc hồ nông (-144, 102). [Ảnh trong game](../../../docs/vung-ca.jpg). Cá không phải đơn vị trong trận: server không biết tới, không chọn làm mục tiêu được.

- Chạy 150 giây, trong đó 90 giây có người lội giữa vũng: vây lưng luôn dưới mặt nước, bụng luôn cách đáy trên 10 cm, không con nào ra khỏi bán kính 3,7 m.
- Người tới gần thì cá dạt ra. Bay phía trên thì cá không sợ.
- Ẩn khi cách trên 80 m, chỉ tải file khi cách dưới 130 m, lỗi mạng thì thử lại sau 20 giây.

## Đo hiệu năng

Iris Xe, 938 × 522, mức low, so lúc ẩn với lúc hiện:

| Cảnh | p95 nhện (ms) | Lệnh vẽ nhện | p95 cá (ms) | Lệnh vẽ cá |
|---|---:|---:|---:|---:|
| Ngày, góc chơi | 24,1 → 24,2 | 192 → 205 | 24,3 → 24,3 | 252 → 256 |
| Ngày, bay | 24,2 → 24,3 | 184 → 196 | 24,3 → 24,3 | 177 → 181 |
| Đêm, góc chơi | 24,1 → 24,2 | 193 → 205 | 24,4 → 24,3 | 262 → 260 |
| Đêm, bay | 24,1 → 24,2 | 176 → 196 | 24,3 → 24,3 | 177 → 180 |

## Dựng lại file

Cần file gốc đã tải, xem `CREDITS.md`.

```sh
node tools/models/nhen.mjs <giant-spider.glb> <thư mục có black-wolf.glb>
node tools/models/ca-canh.mjs <round-goldfish-bowl.glb>
node tools/models/pack.mjs ngan_ti_chu,ca_canh
```
