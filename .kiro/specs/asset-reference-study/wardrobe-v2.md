# V2 · Ngoại hình, trang bị và ảnh trong TruTienJade15

## Bắt đầu ở đây

Dùng [12 bộ đề xuất](../../../reference/reports/TruTienJade15/wardrobe-v2/outfits.json). V2 cho phép thay riêng đầu, áo, chân và vũ khí trên nhân vật chơi được. V2 đã chạy trong game ở máy chủ dev, xem [Dùng V2 trong game](#dùng-v2-trong-game).

Từ gốc repo, đặt biến môi trường PowerShell `$env:PYTHONIOENCODING='utf8'` khi in tên Trung Quốc. Nếu có sẵn dữ liệu trong `reference/reports/TruTienJade15/wardrobe-v2/`, bỏ qua bước dựng lại. Thư mục này nằm ngoài Git. Máy khác cần RAR và UnRAR để tái tạo.

```powershell
# Chỉ chạy khi thiếu catalog/models.pkx.json
python -B tools/reference/catalog.py models.pkx
# Tạo cache khoảng 4,96 GB. Khi dựng lại cần thêm chỗ trống cho bản tạm.
python -B tools/reference/wardrobe_v2.py
python -B tools/reference/wardrobe_sets.py
# Ví dụ tra cứu và lấy một áo theo đúng đường dẫn
python -B tools/reference/wardrobe_v2.py --find '100级青云门袍男.ski'
python -B tools/reference/wardrobe_v2.py --get 'models\players\装备\青云门男\100级青云门袍男\100级青云门袍男.ski'
```

## Dữ liệu đã trích xuất

| Nhánh | Số mục | Nơi bắt đầu |
|---|---:|---|
| models/players | 43.022 | 600 SKI ngoại hình, 4.244 trang bị, 4.500 thời trang, 143 phụ kiện chung và 1 trang bị động |
| models/weapons | 13.299 | 1.626 SMD, 1.903 SKI, 2.565 DDS. Một vũ khí có thể dùng nhiều file |
| models/npcs/npcs | 8.753 | 554 SMD, 623 SKI, 3.499 STCK, 1.807 DDS |
| models/matters và models/图标界面 | 695 + 55 | Vật thể và mô hình giao diện cần phân loại |
| surfaces | 12.171 | 8.153 TGA, 3.067 DDS, 180 BMP, 86 PNG, 8 JPG và 677 TXT |

Tổng 77.995 mục trong các nhánh trên. Đây là một phần của RAR. Kho giữ dữ liệu gốc sau giải nén trong `source.bin` (4.956.331.672 byte). Tra `index.json` theo đường dẫn Windows để lấy offset và size. Dùng `read(path, index[path])` trong `tools/reference/wardrobe_v2.py`. Offset có thể vượt 32 bit, không ép bằng toán tử bit trong JS. Lệnh --get đặt tên theo offset và phần mở rộng, không dùng trực tiếp đường dẫn trong RAR để ghi ra đĩa.

- `matches.json` có 12.136 SKI. 12.008 có danh sách texture không rỗng khớp đủ đường dẫn trong thư mục textures cạnh SKI. 128 mục khác đã phân loại ở W23: 18 nối được bằng đúng đường dẫn trong file, 110 còn thiếu, ghi trong `texture-gaps.json`. 1.284 SKI trùng tên gốc với nhãn ảnh vật phẩm. Đây là gợi ý liên kết.
- `outfits.json` có khóa dạng `lang_tieu-male`, `lang_tieu-female` cho sáu phái. Mỗi bản ghi có `parts.head/body/feet`, đường dẫn, texture và danh sách BON trong `rigs`. Đã đọc 36 SKI bằng mox.ski và kiểm tra chữ ký DDS. Lọc BON theo tập tên xương của cả ba món cùng giới. Vẫn phải thử tư thế gốc, trọng số, tỷ lệ, chuyển động và va chạm. Không chọn bừa BON đầu tiên.
- `atlases.json` có 392 bảng tên kèm kích thước DDS. Mục icon trong matches dùng [số thứ tự từ 0, x, y] tính theo hàng từ trên xuống. Với candidate có thêm tên đề xuất ở đầu. Phải đối chiếu ảnh trước khi chốt.

## Mười hai bộ mẫu cấp 100

Đây là cách ghép theo vai trò của game. Tên cấp 100 chỉ để chọn ngoại hình, không đổi cấp hay chỉ số. Tìm vũ khí bằng --find dưới models/weapons, đối chiếu `shared/data/visuals.ts`.

| Phái | Mẫu áo, mũ, giày cho hai giới | Từ khóa SMD vũ khí | Kiểm tra |
|---|---|---|---|
| lang_tieu | 青云门 | 100级青云门剑 | Kiểm tra kiếm cầm và đeo |
| huyen_nham | 天音寺 | 100级天音寺法杖 | Trượng chạm đất, khoảng hở tay áo |
| thien_co | 画影 | 七星印 hoặc 天书 | Thử làm pháp ấn, giữ cơ chế talisman |
| bich_thuy | 元素大师 | 100级元素大师男扇01 và 女扇01, đối chiếu 02 | Chỉ 大师体型男 và 大师体型女 khớp tên xương trong tập đã thử |
| u_minh | 鬼道 | 万骨招魂幡 hoặc 四灵幡 | Kiểm tra cán và phần vải khi quay |
| huyet_anh | 怀光 | 100级焚香男刃 và 100级焚香女刃 | Cần thử kích thước, tay trái/phải. Không giả định là dao đôi |

## Ảnh và biểu tượng

Tra `surfaces/iconset/iconlist_ivtr.dds` và .txt cùng tên. Bảng 8192 × 4096 có 18.566 nhãn, ô 36 × 36, 82 hàng và 227 cột theo giả thuyết hiện tại. Sáu ô từ 444 đến 449 có tên mũ, áo, giày Thanh Vân nữ/nam. Dùng làm nhóm kiểm chứng đầu tiên. 28/36 món trùng tên. Tám mục candidate dùng 画影帽 → 画影盔 và 元素大师 → 青罗, cần xác nhận trực quan. Không thay tên hàng loạt.

Bảng `iconlist_skill` có 2.968 nhãn, `iconlist_pet` có 381. Xem thêm `iconlist_action`, `iconlist_gem16`. Trình đọc `tools/reference/dds.mjs` hiện giới hạn 2048. Cần trình đọc ngoại tuyến cho bảng lớn, giữ giới hạn runtime, kiểm tra kích thước và định dạng trước khi cấp phát. Không gửi cả bảng 8192 vào game.

## Dùng V2 trong game

Bộ file dựng ra nằm ở `reference/reports/TruTienJade15/pair-v2/`, chỉ máy chủ dev đọc. Bản build không khai báo danh sách này và dùng hình của game.

```powershell
$env:PYTHONPATH='tools/reference'
python -B tools/reference/wardrobe_pair.py        # bộ xương, clip, đầu, áo, giày, vũ khí của sáu phái
python -B tools/reference/wardrobe_extra.py       # thời trang, mặt nạ, cánh, phi kiếm
npx tsx tools/reference/look_table.mts            # bảng ID trang bị sang mảnh, bang-id.md
node tools/reference/item_icons.mjs               # ảnh vật phẩm và chiêu, icon.json
python -B tools/reference/npc_pair.py             # mười dân làng
python -B tools/reference/texture_gaps.py         # danh sách SKI thiếu ảnh
```

| Tham số trên địa chỉ | Tác dụng |
|---|---|
| `?jade=0` | Dùng hình gốc để đối chiếu. Mọi giá trị khác và trang không có tham số dùng V2 khi có dữ liệu. |
| `?mac=dao`, `han`, `to` | Ngắm thử thời trang |
| `?matna=1`, `?canh=1` hoặc `2`, `?kiem=1` hoặc `2` | Ngắm thử mặt nạ, cánh, phi kiếm |

- Tên mảnh: `<male|female>-<phái>-<head|body|feet|weapon>-t<bậc>`, bộ xương và clip ở `-base`, mặt và tóc ở `nam-face-1`, `nu-hair-3`, dân làng ở `npc-<id>`.
- Mã đọc: `wardrobeLocal.ts` (người chơi), `npcSkin.ts` (dân làng), `jadeIcons.ts` (ảnh), `jadeMode.ts` (chọn bản).
- Dân làng V2 chép tư thế từ bộ xương của game mỗi khung, nên đạo cụ, lịch đi lại và thoại không đổi. Mẫu không có hình khối môi và mí mắt nên không nhép miệng, không chớp mắt.
- Thiếu một mảnh thì giữ nguyên hình của game cho người ấy. Thiếu ảnh thì hiện biểu tượng cũ.
- Còn thiếu trong kho: ảnh `10级元素大师靴男`, `160级画影靴男`; không có mẫu vỏ kiếm. 117 vật phẩm chưa có ảnh trùng tên.

## Tài liệu và giới hạn

Đọc [bộ xương và chuyển động](model-study.md), [người](people-motion.md), [chi phí model](model-cost.md) và [cách đo cảnh](scene-bench.md). Các tệp này dùng cho nghiên cứu cục bộ. Chỉ đưa tài nguyên có quyền phân phối đã xác nhận vào bản phát hành. Không đặt source.bin, chỉ mục hay toàn bộ thư mục reference vào client/public.
