# P và Q · Đọc được chuyển động mẫu, áp dụng vào game

Dữ liệu trích và ảnh của model mẫu chỉ nằm trong `reference/reports/` trên máy, không đưa vào Git hay bản build. Trang này chỉ ghi số đo và kết luận.

## Dựng lại

```powershell
python -B tools/reference/sample_set.py
python -B tools/reference/study.py
python -B tools/reference/test_catalog.py
node --test tools/reference/dds.test.mjs
```

`mox.py` đọc BON, STCK, SKI. `sample_glb.py` ghép thành GLB cục bộ. `clip-sheet.mjs` vẽ lưới ảnh từng khung, kèm lưới dây, cây xương hoặc bóng đen. `read_all.py 0 4` đến `3 4` quét cả kho theo bốn phần. `pick.py` xem vài tệp trong một gói theo tên.

## P1 · Bộ mẫu rắn cát

Quan hệ: SMD gọi tên một BON, một SKI và 14 động tác. Mỗi động tác ghép tên thành một STCK trong thư mục `tcks_…`. SKI ghi tên ảnh trong thư mục `textures`.

| Tệp | Phiên bản | Offset | Trong gói → khi mở, byte |
|---|---|---:|---:|
| `风沙蛇.smd` | 8 | 1.062.382.540 | 254 → 593 |
| `风沙蛇.bon` | 6 | 1.062.298.977 | 3.226 → 6.131 |
| `风沙蛇.ski` | 8 | 1.062.304.008 | 78.532 → 124.940 |
| 14 tệp STCK | 1 | 1.062.004.666 đến 1.062.099.435 | 13 động tác và một clip điểm gắn, `study.py` in từng dòng |
| Một DDS | DXT | 1.062.111.169 | 187.808 → 344.192 |

Bỏ lần lượt BON, SKI, STCK, DDS: bộ ghép dừng và báo đúng tên tệp thiếu trong cả bốn lần.

## P2, P3 · Xương và lưới

| Phép kiểm | Kết quả |
|---|---|
| Cây xương | 29 khớp, một gốc, sâu 28 tầng, không vòng lặp, mọi biến đổi hữu hạn |
| Trục | Ma trận theo hàng, tọa độ tay trái. Trình xem lật trục X ở gốc |
| Ma trận nghịch đảo nhân tư thế gốc | Lệch đơn vị tối đa 2,4 × 10⁻⁶ |
| Khớp SKI dùng mà BON không có | Không. Hai khớp BON không gắn lưới: `000` và `Bone02` (chót đuôi) |
| Điểm gắn | 5 |
| Lưới | 2.223 đỉnh, 2.956 tam giác, không tam giác suy biến, UV 0,01–0,99, pháp tuyến dài 1 |
| Trọng số | Tổng bằng 1, nhỏ nhất −4,5 × 10⁻⁸, không chỉ số khớp sai |
| Lưới sau khi gắn xương ở tư thế gốc | Lệch lưới tĩnh tối đa 3,4 × 10⁻⁶ |

Ở sâu cát, nhện đen và rồng băng, ma trận cục bộ trong BON không phải tư thế gắn lưới. Phải lấy tư thế gốc từ ma trận nghịch đảo, nếu không lưới sẽ méo.

## P4 · Đi

Khóa STCK ghi mốc mili giây. Khung 0–30 trong SMD ứng với 0–2.000 ms, chạy 10 khung ứng với 666 ms, nên **15 khung/giây** là tốc độ đã xác minh cho mẫu này. Vài khớp dừng khóa ở 1.666 hoặc 1.733 ms rồi giữ nguyên. Nối vòng đi lệch 0,0065, trong khi giữa vòng thân lệch tới 2,82. Nối vòng chạy lệch 0,110, lớn hơn đi nhưng vẫn nhỏ so với thân.

## P5 · Đòn của rắn cát

| Đòn | Rụt sâu nhất | Nhanh nhất | Xa nhất | Về thế | Hướng |
|---|---:|---:|---:|---:|---|
| Đánh thường 1, mổ | 6 | 9 | 10/15 (67%) | 13 | Đầu tới trước 4,8, xuống 2,3 |
| Đánh thường 2, quất đuôi | 0 | 8 | 9/15 (60%) | 14 | Chót đuôi từ sau vòng tới trước 12,8 |
| Kỹ năng 1, mổ mạnh | 11 | 13 | 14/27 (52%) | 26 | Đầu tới trước, đuôi nhấc cao 3,4 rồi đập |
| Kỹ năng 2, quét đuôi | 1 | – | 9/15 (60%) | 15 | Chót đuôi ở phía trước từ khung 5 đến 11 |

Số khung tính ở 15 khung/giây, độ dài theo đơn vị của mẫu. Hai điều rút ra:

- Rụt chậm rồi bung nhanh. Mổ rụt 0,40 giây và bung 0,27 giây; kỹ năng rụt 0,73 giây và bung 0,20 giây. [N4](loi-xa.md) rụt 0,15 giây, bung 0,08 giây: đủ cho đòn thường, còn chiêu báo trước cần rụt lâu hơn hẳn.
- Chiêu mạnh thu đòn dài: 12 khung (0,8 giây), gấp bốn lần đòn thường. Đó là lúc cho người chơi phản công.

**Đề xuất cho N8:** giữ báo đòn 1,0–1,5 giây hiện có, vì dài hơn mẫu để người chơi kịp né. Pha bung giữ dưới 0,2 giây, pha thu sau Vương Mổ từ 0,8 giây. Xà Vương hiện nghỉ 2,4 giây giữa hai chiêu nên đã đạt, không đổi số nào. Các mốc này là của hình ảnh, không cho biết lúc máy chủ của mẫu tính sát thương.

## P6 · Sâu cát v6

SMD v6 đi với BON v5: mọi động tác nằm chung một dải khung 0–249 trong tệp xương. Mỗi khớp có 23 đoạn khóa: 12 động tác xen 11 khoảng trống một khung. Đoạn chạy 51–63 và đi 72–88 trùng ranh giới đoạn khóa. Nối vòng lệch 0,0000 và 0,0001. Lấy mẫu phải kẹp trong một đoạn, vì nội suy qua khoảng trống sẽ trộn hai động tác.

## P7 · Nhện xanh và nhện đen

Nhện xanh: 42 khớp, 1.516 đỉnh, 2.288 tam giác. Báo thiếu tệp đúng như P1. Đi 20 khung (1,33 giây), chạy 10 khung (0,67 giây), nối vòng lệch 0.

| Trạng thái | Tám mũi chân |
|---|---|
| Nghỉ | Tám điểm chạm đất |
| Đi | Mỗi khung có 4–7 chân chạm đất. Chân cạnh nhau nhấc lệch nửa nhịp, chân đối diện cùng nhịp với chân kế bên |
| Chạy | Cùng thứ tự, nhịp ngắn còn một nửa |
| Quay | Không có clip quay trong bộ này, nên không kiểm được |

Nhện đen có 75 khớp, vì cõng thêm ba nhện con trên cùng bộ xương. Nó chứa đủ 42 tên của nhện xanh, nhưng 8 khớp có khớp cha khác và tư thế gốc cũng khác. **Trùng tên không đủ để dùng chung chuyển động.** Cho N9: giữ cách đặt lại chân khi xoay của Ngân Ti Chu, vì mẫu cũng không có dữ liệu thay thế. Mốc để so khi chỉnh dáng đi: luôn có ít nhất bốn chân chạm đất.

## P8 · Ngoại lệ

| Định dạng | Trước | Sau | Nguyên nhân |
|---|---:|---:|---|
| SMD | 1.685/1.802 | 1.802/1.802 | 117 tệp tĩnh hoặc có vật lý: 107 bản v8, 7 bản v6, 3 bản v5. Có tên tệp `.phy`, tên lưới để trống, hoặc không có động tác |
| SKI | 2.404/2.409 | 2.409/2.409 | Hai trong năm tệp là lưới chỉ gắn cứng: đầu tệp đếm khớp nhưng không ghi tên khớp |
| DDS | 5.099/5.116 | 5.116/5.116 | 17 ảnh không nén 512 × 512: 11 ảnh 32 bit, 6 ảnh 24 bit |
| BON | chưa dựng | 4.909/4.909 | – |
| STCK | chưa đọc khóa | 17.389/17.389 | 100 tệp bản 2 bỏ khóa thừa, ghi số khung cho từng khóa, góc quay còn ba số |

Không tệp nào thuộc nhóm thiếu dữ liệu. Mỗi dạng mới có mẫu tổng hợp trong `test_catalog.py` hoặc `dds.test.mjs`, kèm tệp cụt và tệp thừa byte để bảo đảm bộ đọc từ chối. `verified.json` và `previews.json` cũ chưa chạy lại; cột Sau lấy từ `read_all.py` và lượt đọc 17 ảnh.

## Q1 · Vị trí quái

| Map | Điểm khác nhau | NPC, cổng, dịch chuyển | Quái | Chưa rõ loại | Khoảng cách gần nhất giữa hai điểm, trung vị |
|---|---:|---:|---:|---:|---:|
| 53 | 25 | 8 | 6 | 11 | 25 |
| 353 | 7 | 1 | 6 | 0 | 184 |

Cả bảy điểm của map 353 đều trùng tên và tọa độ với map 53, nên đây là bản sao chỉ còn quái, không phải bảy điểm mới. Rắn cát (66, 288, −251) có trên cả hai. Map 53 dày hơn là do 19 điểm người và công trình; riêng quái thì hai map như nhau: sáu loài, mỗi loài một điểm đại diện, cách nhau 184–360. Mười một điểm chưa rõ loại phần lớn có dạng tên người, không trùng tên model nên không gán.

Bảng này là chỗ chỉ đường, không phải số con hay bán kính bãi. Game giữ `khe_loi_xa` ở (−282, 18), chọn bằng cách quét độ dốc, nước và đường đi quanh Nham Ải trong [N5](loi-xa.md). Tọa độ của mẫu không được dùng. Bài học: mỗi loài một vùng riêng, cách nhau đủ xa để có quãng đi giữa hai bãi. Bốn bãi quanh Nham Ải của game chỉ cách nhau 36–67 m, nên bãi mới tiếp theo nên đặt ra ngoài cụm này.

## Q2 · Động tác nhân vật

| Trạng thái trong cấu hình mẫu | Người chơi | Vân Hạc |
|---|---|---|
| Đứng, nghỉ ngẫu nhiên | Có | Có |
| Đi, chạy, nhảy, rơi | Có | Chỉ quay người tại chỗ, không đi lại |
| Thế chiến đấu, rút và cất vũ khí | Có | Không cần |
| Đòn thường, chiêu, gục | Có | Không cần |
| Chào | Có clip, chưa gọi trong game | Có |
| Nói: vào, lặp | Có clip, chưa gọi trong game | Có |
| Nói: khoanh tay, đưa tay mời | Thiếu | Thiếu, đáng thêm nhất vì Vân Hạc giao việc |
| Ngồi thiền | Có | Có |

**Chỉ số mắt 10** là vị trí của khớp `Bone_eye` trong cây xương. Đã thấy ở mọi thân nam và nữ đời mới đã xem, 50 đến 55 khớp. Một bộ xương nam đời cũ 80 khớp thì khớp số 10 là tóc, nên chỉ số chỉ đúng với đúng bộ xương của nó. Mẫu dùng một khớp cho cả hai mắt. Model của game chớp mắt và cười bằng biến dạng khuôn mặt, đầu xoay theo người nói. **Không cần sửa rig.**

Thử nghỉ → chào → hội thoại → nghỉ trên Vân Hạc và nam Lăng Tiêu ở 60 khung/giây: chỉ chào một lần, không khớp chính nào quay quá 9 rad/giây ở chỗ nối (`tests/clipReuse.test.ts`).

## Q3 · Cảnh vật cho cổng tây

| Mẫu | Liên kết ảnh | Điều học được |
|---|---|---|
| `litmodels/login/1/litmodel_1049.bmd`, 21.225 byte | Ba ảnh trong building.pck, đủ cả ba | Cụm phong đỏ. Cả cành và lá nằm trên một tấm, thân dùng ảnh riêng. Hai cụm 1049 và 1050 chung bộ ảnh và chỉ khác lưới |
| `building/models/a/王笑青云山出口门.mox`, 128.429 byte | Sáu ảnh, đủ cả sáu | Cổng núi. Một dải hoa văn đá dùng lại cho bệ, trụ và trán cổng. Hàng ngói diềm là một dải 256 × 64 |
| `textures/water/waternormal`, 58 tệp | Ảnh độc lập, gồm bản DDS và TGA | Sóng là chuỗi ảnh nổi 256 × 256 chạy lần lượt, không nén |

Số tệp BMD không phải số cây: một tệp có thể chứa nhiều lưới, và cùng một cụm xuất hiện lại ở nhiều map. Lưới BMD và MOX chưa được dựng, kết luận dựa trên ảnh và tên.

Áp dụng ở cổng tây (`grandGate`), theo thứ tự lợi ích:

1. Vẽ mới một dải diềm ngói và gắn dọc mép ba mái. Mái hiện là một mặt cong có sọc ngói, mép không có diềm.
2. Vẽ mới một dải hoa văn đá, dùng chung cho bốn bệ cột và hai bệ tượng đang là khối trơn. Dự kiến một ảnh 512 × 128 và thêm một lệnh vẽ, cần đo lại khi làm.
3. Cây phong đỏ của game đã dùng tấm cành lá, giữ nguyên. Nước của game tính sóng bằng shader, không cần chuỗi ảnh.

## Q4 · Bóng dáng khi báo chiêu

Ba động tác của rồng băng khác nhau ngay ở bóng đen. Phản đòn: co cánh bọc kín thân. Hơi thở: rụt cổ rồi vươn thấp tới trước. Ngục băng: xòe rộng cánh. Chọn cặp đối lập **co lại** và **vươn tới** để thử, dáng tự thiết kế.

`tests/bossPoses.test.ts` tô đen boss đang lấy đà, nhìn từ năm hướng ở độ cao camera, rồi đo phần trùng nhau giữa hai đòn. Trước khi sửa, mọi cặp của Xà Vương trùng 28–54%, còn Nham Giác Vương có một cặp trùng 73%, có hướng tới 84%: húc và nứt giáp đều là dáng khom thấp.

| Đòn của Nham Giác Vương | Trước | Sau |
|---|---|---|
| Húc Vách, vệt thẳng | Khom người, cào đất | Ngực ép sát đất, mông nhổm, sừng chĩa tới, chùy đuôi dựng, thân thành một đường |
| Nứt Giáp, vòng quanh thân | Khom người, rùng mình | Cuộn tròn như tảng đá, đầu giấu vào ngực, sừng cụp, đuôi quấn sườn |
| Trùng nhau, trung bình / hướng cao nhất | 73% / 84% | 65% / 70% |

Bàn chân ở hai thế mới không lún hơn lúc đứng. Hai câu nhắc cách né đổi theo dáng mới. Vùng trúng, thời gian báo và sát thương giữ nguyên. [Ba thế trong game](../../../docs/nham-giac-vuong-ba-the.jpg). Phép đo thay cho mắt người ở phần hình; chưa có người chơi khác thử.

## Q5 · Sổ quái

150 mô tả của mẫu chỉ có ba phần: tên kèm số sao, lời kể, đặc tính. Không có nơi ở, cách né hay đồ rơi. Sổ của game thêm đúng ba phần đó, vì người chơi cần chúng nhất.

Mở bản đồ, ở mục Gần đây bấm “Sổ quái: Lôi Xà” dưới Khe Lôi Xà. [Ảnh](../../../docs/so-quai-loi-xa.jpg). Chỉ lời kể và mẹo phản công là viết tay. Tên vùng, số con, cấp, hệ, chiêu, cách né và đồ rơi đọc từ dữ liệu dùng chung với máy chủ. `tests/bestiary.test.ts` thả bầy rắn thật, tung đồ rơi 900 lần và so với trang sổ.

Muốn thêm loài thì viết thêm hai câu trong `LORE` của `client/src/ui/bestiary.ts`.
