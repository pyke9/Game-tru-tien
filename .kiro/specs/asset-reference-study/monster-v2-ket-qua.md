# Quái V2: kết quả so mẫu (X2–X13, X21, X23)

Ảnh, GLB và số đo gốc nằm trong `reference/reports/TruTienJade15/monster-v2/`, không vào Git và không vào bản phát hành. Tài liệu này chỉ ghi kết luận.

## Lệnh

| Việc | Lệnh |
|---|---|
| Dựng lại kho 35 mẫu | `python -B tools/reference/monster_v2.py` (thêm `--check` để chỉ kiểm tra) |
| Bảng clip của mọi mẫu | `python -B tools/reference/monster_glb.py --table` |
| Đổi sang GLB | `python -B tools/reference/monster_glb.py [tên]` |
| Chụp bảng so | `node --no-warnings tools/reference/monster-view.mjs <tên ảnh> '<json>'` |

Trong game (chỉ `npm run dev` và `npm run lan`): mặc định dùng mẫu mới. `?quai=0` về hết mẫu cũ, `?quai=hac_lang,moc_linh` chỉ bật những con ấy. Công tắc này không dính tới `?jade=0` của nhân vật.

Muốn gỡ một con: bỏ id khỏi `CHOSEN` trong `monster_glb.py` rồi chạy lại lệnh đổi GLB.

## Con được thay

| ID | Mẫu nguồn (dưới `models\npcs\怪物`) | Tam giác cũ → mới | Lý do |
|---|---|---|---|
| hac_lang | `野兽\野狼\野狼.smd` | 25.243 → 1.778 | Mặt, nanh, bờm rõ; đòn 普通攻击2 là cú cắn. Nhuộm đen xanh vì ảnh gốc nâu, bờm trắng |
| thanh_lang | `野兽\藤蔓狼\藤蔓狼.smd` | 17.504 → 2.780 | Dây leo và lá thành dáng riêng, không còn là Hắc Lang đổi màu |
| viem_lang | `野兽\狼\狼.smd`, áo `炽焰凶狼.ski` | 25.707 → 1.020 | Vằn dung nham, vồ cao; bộ 44 xương khác hai con trên |
| hong_tru | `野兽\山猪2\山猪2.smd` | 22.249 → 2.259 | Ngà nhánh đọc được từ 15 m; bản cũ trùng dáng Dã Trư |
| moc_linh | `元素\树妖\树妖.smd` | 24.181 → 2.353 | Có mặt, tay vuốt; bản cũ là người phủ vỏ cây |
| thach_khoi | `元素\巨石怪\巨石怪.smd` | 28.690 → 2.014 | Dáng gù chống tay, khác hẳn bốn khôi lỗi còn lại |
| hac_phong_vuong | `boss\嗜血狼妖\嗜血狼妖.smd`, áo `嗜血狼妖01.ski` | 18.856 → 2.358 | Đứng hai chân nên nổi khỏi bầy; clip 技能攻击3 là dáng ngửa cổ tru cho lúc báo đòn |

## Bảng 36 con đang có

Trượt chân đo bằng `walkInGame` ở tốc độ đuổi. "Trùng" là trùng bóng đen.

| ID | Trượt | Nhận xét từ ảnh | Quyết định |
|---|---|---|---|
| thanh_lang | 4% | Trùng dáng cả họ sói, màu xám khó tách khỏi cỏ | Thay |
| hac_lang | 5% | Trùng thanh_lang, mặt chìm trong lông tối | Thay |
| suong_lang | 4% | Sừng băng tách được | Giữ |
| viem_lang | 4% | Mặt hiền như cáo, trùng dáng | Thay |
| tich_lang | 5% | Giáp đá trắng tách được; áo 狂暴野狼 trắng tím không hợp mô tả | Giữ |
| nguyet_lang | 4% | Sừng trăng tách được; áo 野狼 đen trắng lại giống Hắc Lang | Giữ |
| van_lang | 4% | Cánh tách được | Giữ |
| nham_lang | 4% | Giáp đá, dấu đầu đàn gắn theo khớp của file này | Giữ |
| nham_giac_vuong | 5% | Giáp, lõi, màn thức dậy đã đạt Q4 | Giữ |
| hac_phong_vuong | 5% | Ba đầu nhưng cùng dáng với bầy, mảnh lông cứng | Thay |
| huyet_vuong | 34% | Lông thành mảnh cứng, chân trượt nhiều | Giữ tạm, xem dưới |
| bach_nha | 14% | Dáng và mặt rõ | Giữ |
| da_tru | 8% | Cần Forage, Rest và cú húc; 山猪 không có clip ủi đất, đầu quá to | Giữ |
| hong_tru | 10% | Trùng da_tru | Thay |
| kim_tru, co_tru | 8% | Bờm vàng, lá cây tách được | Giữ |
| xich_vuong | 8% | Giáp đỏ đọc rõ | Giữ, xem dưới |
| liet_diem | 20% | Lửa và rìu rõ; 赤眼猪妖 da xanh, mất chất lửa | Giữ |
| moc_linh | 11% | Mặt khó đọc | Thay |
| diep_linh, am_linh, tan_linh | 13–17% | Ba dáng khác nhau, mặt rõ | Giữ |
| ngan_linh | lơ lửng | Không có chân chạm đất | Giữ |
| thach_khoi | 12% | Trùng dáng loi_khoi, ngoc_khoi | Thay |
| loi_khoi, ngoc_khoi, bang_khoi, thuc_khoi | 12–14% | Tinh thể, ngọc, băng, dung nham tách được | Giữ |
| tinh_quan | 15% | Chòm sao trên cánh đúng tên; để 镜妖 cho X20 | Giữ |
| quy_khu_chu, ngan_ha | — | Dáng riêng | Giữ |
| vo_cuc_vuong | 21% | 投石巨人 là người da thịt, không hợp vua đá | Giữ |
| tran_thien | 17% | 巨石怪 đã dùng cho thach_khoi | Giữ |
| loi_xa, xa_vuong | bám đất | Thân bám địa hình bằng `serpentTail.ts`; 风沙蛇, 九尾蛇, 黑水玄蛇 có thân cứng theo clip | Giữ |
| ngan_ti_chu | bám đất | Chân bám dốc bằng `spiderLegs.ts`; hai mẫu nhện trượt 39–85% | Giữ |

Ba con chọn thay trước theo ảnh: `hac_lang`, `thanh_lang`, `moc_linh`.

## Mẫu đã thử rồi bỏ

- `xich_vuong` với boss猪妖头目: thử cả trong game. Tối, mất màu giáp đỏ, chân trượt khoảng 35% so với 8%.
- `huyet_vuong` với boss四臂狼: là chiến binh có sừng cầm rìu, không ra sói. 嗜血狼妖 nhuộm đỏ thì đẹp nhưng trùng dáng Hắc Phong Lang Vương.

## Lưu ý khi thêm mẫu

- Khung trúng của `Attack` phải ở giữa clip. Bộ chuyển đổi tự tìm, `hit` và `back` để đặt tay khi tìm sai.
- Clip chết dài quá 1,8 giây được phát nhanh lại; `skip` bỏ đoạn loạng choạng ở đầu.
- `石像怪将` và `桃花树妖` thiếu clip đi, chạy. `植物\树妖` thiếu SKI, `六尾狐` thiếu 挂点.stck.
- Tốc độ đất của các mẫu này là ước lượng ở 15 khung/giây.

## Đề xuất loài mới (X14–X20)

Chỗ đặt chọn bằng cách quét địa hình: khô, chênh cao dưới 3,5 m, ngoài đường mòn, cách mọi bãi đang có và bãi boss thế giới từ 9 m trở lên, tâm bãi không vướng vật cản. Bãi nằm trong `NEW_ZONES`, tách khỏi `SPAWN_ZONES`, và chỉ mở khi máy chủ có file hình của loài đó. Bản phát hành không thả con nào.

| ID | Tên | Cấp, hệ | Số con, chỗ | Đòn báo trước | Cách né |
|---|---|---|---|---|---|
| cu_chuong_hung | Cự Chưởng Hùng | 66, Thổ | 1, (−347, 367) | Cự Chưởng: vung vuốt theo cung, 1,3 s | Vòng sang bên hoặc nấp sau đá |
| long_nhan_ngac | Long Nhãn Ngạc | 19–21, Thủy | 3, (−33, −292) | Ngạc Lao: lao thẳng, 1,2 s, dừng ở mép nước | Né ngang |
| tuyet_ung | Tuyết Ưng | 55–57, Kim | 3, (−366, 100) | Ưng Kích: vòng đáp dưới chân mục tiêu, 1,3 s | Chạy ra khỏi vòng, đánh lúc nó vừa đáp |
| tuyet_ho | Tuyết Hồ | 46–48, Thủy | 4, (−27, 371) | Hàn Vĩ: quạt băng, 1,1 s. Bị áp sát thì nhảy sang bên | Vòng sang bên hoặc lùi xa |
| bang_long | Băng Long (boss) | 50, Thủy | 1, (48, 296) | Băng Tức hình quạt; Băng Lao hở một phía; Hàn Dực lúc đổi pha | Vòng sang sườn; chạy ra lối hở |
| bach_ho | Bạch Hổ (boss) | 57, Kim | 1, (−309, 196) | Hổ Vồ khóa hướng; Song Chưởng; Hổ Khiếu lúc đổi pha | Né ngang; vòng ra sau |
| kinh_yeu | Kính Yêu (boss) | 45, Kim | 1, (41, 364) | Kính Quang; Toái Kính; Phân Ảnh tách một bóng giả | Né ngang; tìm con có vầng gương dưới chân |

Không làm: phản đòn của Băng Long, vì đòn tự bật lại dễ khiến người chơi đang giữ chuỗi chiêu bị oan. Quét đuôi của Bạch Hổ, vì bộ động tác không có clip đuôi. Clip của 六尾狐妖 không gán cho 六尾狐: con 六尾狐 thiếu file 挂点.stck.

## Kết quả loài mới (dev và LAN)

| ID | Động tác dùng | Điều chỉnh sau khi xem trong game |
|---|---|---|
| cu_chuong_hung | Đánh thường 普通攻击2, Cự Chưởng 普通攻击1 | Đứng bằng hai chân, đi nặng. Đá bản đồ rộng từ 0,6 m che được đòn. Cây trang trí không có va chạm nên không che |
| long_nhan_ngac | Đánh thường 普通攻击2, thế lao 技能攻击1 | Không lội quá 0,35 m, vẫn cắn được người đứng sát mép. Người ở ngoài xa thì bỏ cuộc sau 6 giây |
| tuyet_ung | Đánh thường 普通攻击1, bổ nhào 普通攻击2 | Bộ nhãn đầu trỏ sai khung nên chỉ dùng bộ nhãn sau. Tăng cao từ 1,35 lên 1,95 m vì lẫn vào cỏ |
| tuyet_ho | Đánh thường 普通攻击2, Hàn Vĩ 技能攻击2, nghỉ và ngửi đất 休闲 | Nhảy né 3,4 m, hồi 7 giây, chỉ khi đã bị thương và bị áp sát |
| bang_long | Băng Tức 吐息, Băng Lao 冰牢, Hàn Dực 技能攻击4 | Thân nằm sát đất, không có bước chân để đo trượt |
| bach_ho | Song Chưởng 技能攻击1, Hổ Khiếu và thế vồ 技能攻击2 | Khác Bạch Nha Lang Hoàng ở dáng hổ sọc, sừng ngọc và cú vồ dài 12 m; không có trong lịch boss thế giới |
| kinh_yeu | Kính Quang 技能4, Toái Kính 技能1, Phân Ảnh 技能3 | Hạ độ bay còn 45% để không ra khỏi khung hình. Vầng gương đổi sang tím đậm viền sáng để không lẫn vòng báo đòn |
