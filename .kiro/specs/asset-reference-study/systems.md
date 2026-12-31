# Khảo sát bổ sung TruTienJade15 · hệ thống ngoài model

Chạy `python -B tools/reference/systems.py` từ gốc repo với UnRAR, cùng môi trường như [danh mục sâu](deep-catalog.md). Công cụ đọc trực tiếp RAR bằng luồng stdout, kiểm tra danh mục và kích thước sau giải nén. Không chạy script trong kho. Kết quả [systems.json](../../../reference/reports/TruTienJade15/catalog/systems.json) chỉ lưu cục bộ. Nếu AI khác không thấy file, chạy lại lệnh trên máy có kho. File JSON dùng khóa đường dẫn gốc nên tìm theo phần cuối tên file. Đừng đưa kho hay báo cáo cục bộ vào client/public.

## Hiệu ứng · ưu tiên thử trên Lôi Xà

Trong `gfx.pck`, đọc 2.008 file ATT có 7 phiên bản MOXT. Trường lặp được lưu theo thứ tự thành mảng. Tra `attacks` theo tên file. Đối chiếu mỗi Path kết thúc bằng .gfx với đường dẫn trong cùng gói sau khi thêm tiền tố gfx và bỏ phân biệt hoa thường.

| Số Path khớp và không có Path GFX bị thiếu | Số cấu hình |
|---|---:|
| 1 | 1.333 |
| 2 | 627 |
| 3 | 6 |

Có 40 cấu hình chứa ít nhất một đường dẫn GFX chưa khớp và 2 cấu hình không có Path đuôi .gfx. Tổng cộng 2.617 lượt khớp tới 2.058 đường dẫn khác nhau, kể cả các cấu hình chỉ khớp một phần. Có 159 cấu hình có ít nhất một Count lớn hơn 1. Chưa thể suy ra số lần gây sát thương từ số lần phát hình.

- Tìm `npc青萝技能2攻击.att` để xem cặp bay và trúng đòn. FlyTime ghi 2000 và FlySpeed ghi 30. Chưa xác minh đơn vị hay cách engine chọn giữa hai trường.
- Tìm `画影_挥拂阴阳_击中02.att` để xem ba lớp theo tên file gồm đường bay, hiệu ứng mặt đất và hiệu ứng tấn công. Tìm `封神黑暗术.att` để xem hai Count 3 và 1 đi cùng Interv 50 và 0.
- Game đã có năm pha trong `client/src/fx/skillFx/types.ts`. Áp dụng cách tách lớp cho travel và impact, lấy thời điểm trúng từ game hiện tại. So `client/src/fx/skillFx/timeline.ts` và `client/src/fx/skillFx/defs/monsters.ts`. Đã giải nén 28.110 GFX, 28.108 bắt đầu bằng MOXT (hex 4d4f5854 trong `gfx_headers`), hai tệp rỗng. Cả 2.617 lượt khớp đều có chữ ký MOXT. Chưa dựng hoặc phát được GFX gốc.

## Địa lý · gợi ý cho bản đồ của Tố Lam

Tra `maps` theo thư mục dưới `element/maps`. Đọc 166 cặp precinct.clt và region.clt, phiên bản 5–8. Bỏ qua precinct_old.clt. Có 3.110 dòng khớp mẫu tên trong ngoặc kép và ba tọa độ ở 22 tệp. Đây là số dòng, có thể trùng tên. Không kết luận các tệp khác trống. Riêng z1 có 471 dòng, ví dụ Thảo Miếu Thôn và Ngũ Long Đình. Chưa phân loại đâu là NPC, vật thể hay địa danh.

Cả 204 khối [region] có số dòng tọa độ khớp số điểm khai báo, trong đó 108 mang tên Khu An Toàn và 85 mang tên Unknown region. Chưa kiểm chứng hình học hoặc luật PK. Xem z24/region.clt để thử đọc nhiều vùng. Trong game, `client/src/ui/places.ts` dùng điểm và bán kính. Có thể bổ sung đường bao riêng cho địa điểm dài hoặc uốn khúc và vẫn giữ điểm để dẫn đường. Không đưa tọa độ gốc sang map game vì hệ tọa độ khác.

Đọc đủ 1.470 khối [trans] theo mẫu một dòng số nguyên và ba bộ ba số thực. Dòng đầu có 5 trường ở 1.353 khối, 4 trường ở 116 khối và 3 trường ở một khối. Xem `maps → …z1/region.clt → transfers` có bốn ví dụ. Giả thuyết ba bộ số là tâm vùng, kích thước và đích dịch chuyển. Cần đối chiếu với mốc bản đồ trước khi gán nghĩa. Không suy ra ID đích chỉ bằng thứ tự trường.

## Giao diện và hướng dẫn

- `interfaces.pck` có 1.577 XML, đọc được 1.569 gốc DIALOG. Tám mục lỗi được ghi null trong `dialogs`. Mỗi kết quả gồm loại, rộng, cao, số thành phần con trực tiếp theo loại. Ví dụ `help_gameguide.xml` 276 × 330 có 7 nút, `minimap_quest.xml` 36 × 36 có một nút và một ảnh. Thử để một nút nhỏ trên bản đồ mở bảng hướng dẫn tùy ngữ cảnh. Đo lại ở độ phân giải của game.
- `script.pck` có 38 tệp .script hướng dẫn. Trong `guides`, chỉ bốn tệp 1011, 4011, 7011, 7012 có nhãn bước đọc được theo mẫu #steps trong ngoặc kép, phân cách bằng chuỗi `\r`. Số 0 nghĩa là chưa lấy được nhãn theo mẫu. Xem 1011 cho cách chia thao tác di chuyển, nhảy, quay và chỉnh tầm nhìn. Viết lời mới cho `client/src/ui/journeyUi.ts`, dùng tiến độ trong `shared/journey.ts`.

## Âm thanh và phần còn mở

`sfx.pck` có 2.608 WAV mang dấu RIFF/WAVE, gồm 1.658 trong monster, 596 effect, 245 player, 81 ambience và 28 mục khác. Tra `audio` theo thư mục. Ví dụ ambience có chicken.wav và crow.wav. Mới kiểm tra phần đầu tệp, chưa nghe, chưa xác nhận vòng lặp hoặc quan hệ với quái. Dùng cách chia nhóm để thiết kế tiếng động riêng trong `client/src/audio/audio.ts` và `client/src/audio/spatial.ts`.

Chạy riêng `python -B tools/reference/catalog.py script.pck sfx.pck` để xem danh mục chi tiết hai gói. Bug.pck báo 0/11 bản ghi khớp trình đọc hiện tại. Trong 94 tệp cbezier chỉ 7 tệp dài hơn 4 byte, lớn nhất là x1/x1.cbezier (14.188 byte). Chưa xác nhận đây là đường camera hay đường di chuyển. Chưa kiểm tra quyền phân phối tài nguyên gốc.
