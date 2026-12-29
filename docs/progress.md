# Tiến độ

## Công nghệ đã chốt (10/12/2026)

- **Client**: TypeScript + Three.js, chạy bằng Vite. Sau này đóng gói thành app PC bằng Electron.
- **Server**: Node.js + WebSocket (`ws`), mô phỏng 30 tick/giây, server nắm quyền quyết định.
- **Code dùng chung** (`shared/`): địa hình, di chuyển, chỉ số, giao thức. Client và server cùng chạy một code nên kết quả khớp nhau.
- Lý do: trên máy chưa có Unity, Godot hay .NET, chỉ có Node 20. Stack này build, chạy và kiểm thử tự động được ngay, kể cả multiplayer.

## Milestone 1: Lõi engine + mạng — XONG

Đã kiểm thử: `npm test` (23 bài, gồm kiểm thử server qua WebSocket thật), `npm run typecheck`, `npm run build`,
và chạy thử trên trình duyệt với 2 người chơi cùng lúc.

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Đăng nhập / tạo nhân vật, chọn 6 môn phái | ✅ | Tên nhân vật là định danh, chưa có mật khẩu (xem bên dưới) |
| Lưu nhân vật (cấp, vị trí) | ✅ | File JSON `server-data/characters.json`, lưu tự động 30 giây/lần và khi thoát |
| Địa hình 1 km², núi, hồ, biển, rừng thông | ✅ | Sinh từ seed, giống nhau trên mọi máy |
| Camera góc nhìn thứ ba | ✅ | Xoay, zoom, không chui xuống đất/nước |
| Di chuyển: chạy, nhảy, lội nước, chặn vách dốc | ✅ | Vách dốc hơn ~50° không đi bộ lên được |
| Ngự kiếm (cấp 20+) | ✅ | Bay lên/xuống, nhanh gấp ~2.7 lần chạy, chạm đất tự thu kiếm |
| Multiplayer server nắm quyền | ✅ | Dự đoán + đối chiếu, nội suy người khác, giới hạn tốc độ input |
| Người chơi vào/ra, danh sách online | ✅ | |
| Chỉ số theo môn phái và cấp | ✅ | |
| HUD kiểu MMORPG PC, bảng debug F3, lệnh dev | ✅ | |
| Log server (console + file), log client | ✅ | |

### Placeholder và giới hạn hiện tại (ghi rõ để không nhầm là đã xong)

- **Hình ảnh**: nhân vật, cây, quảng trường, cổng sơn môn đều là hình khối tạo bằng code, chưa có model/texture thật.
  Animation là xoay khớp bằng code, chưa phải skeleton rig. Vũ khí sau lưng giống nhau cho mọi phái.
- **Va chạm vật thể**: chỉ va chạm với mặt đất. Đi xuyên qua cây, cột, cổng. Camera cũng xuyên qua cây.
- **Tài khoản**: chưa có mật khẩu; ai biết tên nhân vật là đăng nhập được. Chỉ dùng cho phát triển.
- **Lưu trữ**: file JSON, chưa phải cơ sở dữ liệu.
- **Ngự kiếm**: chưa tiêu hao linh lực.
- **Âm thanh**: chưa có.

## Milestone 2: Chiến đấu & quái — XONG (11/12/2026)

Đã kiểm thử: `npm test` (43 bài: công thức, toàn vẹn dữ liệu kỹ năng/quái, và chiến đấu qua WebSocket thật:
giết quái, lên cấp, quái chủ động đánh, chết/hồi sinh, PvP và vùng an toàn, vận công bị ngắt, choáng, khiên, tàng hình),
`npm run typecheck`, `npm run build`, và chơi thử trên trình duyệt (cấp 1 đánh Dã Trư; cấp 20 đánh Hắc Lang và Lang Vương).

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Chọn mục tiêu: click, Tab, F1, Esc | ✅ | Vòng chọn dưới chân, khung mục tiêu |
| Đánh thường tự động, tầm theo phái | ✅ | Dùng kỹ năng lên kẻ địch tự bật đánh thường |
| 36 kỹ năng (1 đánh thường + 5 kỹ năng mỗi phái) | ✅ | Ghép từ khối hiệu ứng trong `shared/data/skills.ts` |
| Hồi chiêu, hồi chiêu chung 0.8 s, tiêu linh lực, vận công | ✅ | Vận công bị ngắt khi di chuyển hoặc bị choáng |
| Sát thương, trúng/né, bạo kích, giảm sát thương theo phòng thủ | ✅ | Toàn bộ tính trên server |
| Buff/debuff: DoT, HoT, khiên, choáng, trói, chậm, tăng/giảm chỉ số, tàng hình | ✅ | Biểu tượng trạng thái kèm thời gian còn lại |
| Kỹ năng diện rộng | ✅ | Tối đa 10 mục tiêu |
| Quái: 6 loại, 7 vùng, AI đứng/lang thang → đuổi → quay về | ✅ | Bảng thù hận, giới hạn đuổi, thủ lĩnh có chiêu diện rộng |
| Kinh nghiệm → lên cấp thật, mở kỹ năng theo cấp | ✅ | Chênh cấp lớn thì giảm kinh nghiệm |
| HP/MP thật, hồi theo thời gian, chết và hồi sinh | ✅ | Hồi sinh ở quảng trường sau 5 giây |
| PvP Chính ↔ Tà ngoài vùng an toàn | ✅ | Sát thương PvP ×0.6 |
| Hiệu ứng kỹ năng, số sát thương bay, thanh máu trên đầu | ✅ | |

### Placeholder và giới hạn của Milestone 2

- **Cơ chế riêng của phái** (Kiếm Ý, Phật lực, trận pháp đặt xuống đất...) chưa làm; kỹ năng chỉ dùng linh lực + hồi chiêu.
  Chưa có Đạo/nhánh kỹ năng.
- **Triệu hồi**: Chiêu Hồn (U Minh) tạm thay bằng U Minh Hỏa, Phân Thân (Huyết Ảnh) tạm thay bằng Đoạn Hầu.
- **Trung lập** (Bích Thủy) chưa có chế độ bật PK; hiện không PK và không bị PK.
- **Quái** đi đường thẳng, không né vật cản; model quái là hình khối tạo bằng code.
- **Click vào quái** chỉ chọn mục tiêu, nhân vật không tự chạy tới; phải tự đi vào tầm.
- **HP/MP** không lưu khi thoát game; vào lại sẽ đầy.
- **Thăng bằng chỉ số** mới chỉnh sơ bộ; chưa có trang bị nên số liệu sẽ phải cân lại.
- Hiệu ứng kỹ năng là hình khối phát sáng, chưa có hạt (particle) hay âm thanh.

## Milestone 3: NPC, nhiệm vụ, túi đồ, trang bị — XONG (11/12/2026)

Đã kiểm thử: `npm test` (60 bài; thêm 17 bài: túi đồ, chỉ số trang bị, nạp nhân vật cũ, toàn vẹn dữ liệu vật phẩm/NPC/nhiệm vụ/rơi đồ,
và qua WebSocket thật: chuỗi nhập môn, giết quái tính tiến độ + rơi vàng, thu thập, túi đầy, mua/bán, mặc đồ, uống thuốc, sắp xếp túi, lưu/nạp),
`npm run typecheck`, `npm run build`, và chơi thử trên trình duyệt: nhân vật mới làm liền 3 nhiệm vụ đầu bằng bàn phím/chuột thật
(đi bộ tới NPC, E, nhận, đánh 6 Dã Trư bằng kỹ năng, nhặt đồ, về trả), mua thuốc, bán đồ, mặc trang bị, tải lại trang vẫn giữ nguyên dữ liệu.

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| 5 NPC ở quảng trường, dấu ! / ? trên đầu | ✅ | E hoặc click để nói chuyện, phải đứng trong 6 m |
| Hội thoại: lời chào, nhận / trả nhiệm vụ, mở cửa hàng | ✅ | |
| Chuỗi 9 nhiệm vụ dẫn qua cả 6 vùng quái tới thủ lĩnh | ✅ | Giết quái, thu thập, gặp NPC; điều kiện nhiệm vụ trước + cấp |
| Theo dõi nhiệm vụ trên màn hình, mũi tên + khoảng cách | ✅ | Nhật ký nhiệm vụ (L), hủy nhiệm vụ |
| Túi 30 ô, gộp chồng, kéo đổi chỗ, hủy | ✅ | |
| 5 ô trang bị, cộng chỉ số, so sánh trong tooltip | ✅ | Vũ khí theo phái; 3 bậc (cấp 1, 6, 12) + đồ hiếm từ quái |
| Vàng, cửa hàng thợ rèn và dược điếm, bán đồ | ✅ | Bán trang bị luôn hỏi lại |
| Đan dược phím 7/8, hồi chiêu 10 s | ✅ | |
| Rơi đồ: vàng, nguyên liệu, thuốc, trang bị, vật phẩm nhiệm vụ | ✅ | Vật phẩm nhiệm vụ chỉ rơi khi đang làm và chưa đủ |
| Lưu HP/MP, vàng, túi, trang bị, nhiệm vụ | ✅ | Nhân vật tạo trước M3 tự được bổ sung khi nạp |

### Placeholder và giới hạn của Milestone 3

- **Rơi đồ** vào thẳng túi người hạ quái (hoặc người gây thù nhiều nhất); chưa có túi đồ rơi dưới đất, chưa chia theo tổ đội.
  Túi đầy thì mất vật phẩm rơi (có thông báo).
- **Biểu tượng vật phẩm** là ô màu kèm tên chữ, chưa có hình vẽ. NPC dùng chung model hình khối với người chơi, chỉ khác màu áo.
- **Vũ khí** mặc vào chưa đổi hình dáng nhân vật.
- **NPC** không có giọng nói, không đi lại; hội thoại một trang, không có nhánh lựa chọn.
- **Không có mua lại** đồ đã bán nhầm (đã thêm hộp hỏi lại khi bán trang bị).
- **Nguyên liệu** chỉ để bán; chế tạo / cường hóa chưa làm.
- **Chết rồi thoát game** thì vào lại đầy HP (HP chỉ lưu khi còn sống).

## Milestone 4: Xã hội — XONG (11/12/2026)

- Giao thức v3. Code mới: `shared/social.ts`, `server/social.ts` (ChatSystem, PartySystem, TradeSystem), `client/src/ui/socialUi.ts`.
- **Chat**: kênh khu vực (60 m), thế giới (5 giây/tin), tổ đội, mật theo tên. Lọc ký tự điều khiển, cắt 200 ký tự,
  chặn quá 5 tin/5 giây. Ô chat trong khung nhật ký (Enter), lệnh `/s /tg /d /m /r /moi /roi /gd /pk /?`, màu theo kênh, bấm tên để nói mật.
- **Tổ đội** tối đa 5: mời (hết hạn 60 s), đồng ý/từ chối, rời, mời ra, chuyển đội trưởng, tự rời khi thoát game, giải tán khi còn 1 người.
  Chia kinh nghiệm `partyExpShare` (tổng +20%/người, chia đều) cho đồng đội trong 100 m, cùng nhận tiến độ nhiệm vụ giết quái.
  Khung thành viên (HP/MP/cấp từ snapshot `pt`), bấm để chọn mục tiêu.
- **Giao dịch**: yêu cầu trong 10 m → đặt đồ + vàng → hai bên khóa → hai bên xác nhận. Đổi đề nghị thì mất khóa.
  Thực hiện nguyên tử, kiểm tra lại mọi thứ, túi bị khóa trong lúc giao dịch, hủy khi xa/trọng thương/thoát.
- **PK**: `playersHostile` mới tính cả tổ đội và PK. Trung lập bật/tắt PK (tắt phải đợi 10 s sau giao tranh), cờ `FLAG_PK`
  trong snapshot, tên đỏ "⚔ PK". Khung mục tiêu người chơi có nút Mời tổ đội / Giao dịch / Nói mật.

**Đã kiểm tra**: tsc sạch; vitest 70/70 (thêm `tests/social.test.ts` 10 bài: lọc chat, luật PvP, chia kinh nghiệm, kênh chat + chống spam,
tổ đội đầy đủ, chia kinh nghiệm + nhiệm vụ qua mạng, PK, cùng đội không đánh nhau, giao dịch thành công, túi đầy / đi xa thì hủy); build OK.
Trình duyệt, hai tab (Bích Thủy "Cầm Khách" và Lăng Tiêu "Kiếm Lữ"): chat khu vực + `/m cầm khách ...` đúng người nhận;
`/moi` → hộp mời → vào đội, khung tổ đội hiện; nút Giao dịch trên khung mục tiêu → chấp nhận → chuột phải đặt 5 Hồi Xuân Đan,
bên kia đặt 80 vàng → khóa, xác nhận → hai túi đúng; `/roi` giải tán đội; bật PK → bên kia thấy cờ PK, thành kẻ địch, đánh trúng;
tắt PK ngay bị từ chối. Không lỗi console, không lỗi server mới.

### Placeholder và giới hạn của Milestone 4
- **Chat chưa lọc từ ngữ xấu**, chưa có chặn người (block list), chưa lưu lịch sử chat.
- **Tổ đội không lưu**: khởi động lại server hoặc thoát game là mất đội. Chưa có chia đồ theo lượt, chưa có tìm đội.
- **Chia kinh nghiệm** chỉ theo số người có mặt, chưa giảm theo chênh lệch cấp trong đội.
- **PK chưa có hình phạt** (điểm sát khí, rơi đồ khi chết). PK không lưu khi thoát game.
- **Giao dịch chưa có lịch sử/nhật ký cho người chơi** (chỉ có log server). Trang bị đang mặc phải tháo ra túi mới đặt được.
- Khi cửa sổ không hiển thị, trình duyệt dừng vòng vẽ, nên khung mục tiêu/cờ PK chỉ cập nhật khi tab đang mở (không ảnh hưởng server).

## Milestone 5: Cường hóa và chế tạo — XONG (11/12/2026)

- Code mới: `shared/forge.ts` (chỉ số theo cấp, tỉ lệ, chi phí), `shared/data/recipes.ts` (24 công thức), `server/forge.ts`, `client/src/ui/forgeUi.ts`.
  Vật phẩm mới: Luyện Khí Thạch, Hộ Mạch Phù. NPC có cờ `forge` (Hàn Thiết). Thanh Y có lò chế đan.
- **Cấp cường hóa theo từng món**: `ItemStack.e` trong túi, `record.enh` cho đồ đang mặc. Món đã cường hóa không gộp ô,
  không bị lấy làm nguyên liệu (`removeItem` chỉ lấy món +0). Mặc/tháo, đổi chỗ, giao dịch giữ cấp. File nhân vật cũ tự thêm `enh: {}`.
- **Cường hóa**: trả đá + vàng trước rồi tung xúc xắc ở server. 100% tới +3, giảm dần còn 18%. Từ +5 thất bại tụt cấp, Hộ Mạch Phù giữ cấp (mất bùa).
  Chỉ số nhân vật (`characterStats`) tính cả cường hóa. Lệnh dev `luck`, `enh`.
- **Chế tạo**: kiểm tra cấp, nguyên liệu, vàng, thử trên bản sao túi để chắc đủ chỗ rồi mới đổi. Nút "Tất cả".
- **Giao diện**: lò rèn hai thẻ, danh sách đồ đang mặc + trong túi, chỉ số hiện tại → sau khi lên cấp, tỉ lệ, chi phí (đỏ khi thiếu),
  ô tích Hộ Mạch Phù khi có rủi ro, dòng kết quả. Huy hiệu `+N` trên ô vật phẩm, tên `+N` trong tooltip, khung nhân vật, giao dịch.
  So sánh tooltip tính cả cấp cường hóa của món đang mặc. Bán đồ đã cường hóa có cảnh báo.
- **Sửa an toàn dữ liệu**: khi server khởi động lại giữa lúc sửa code, file nhân vật đọc lỗi từng khiến server chạy với danh sách trống
  (lần lưu kế tiếp có thể ghi đè mất mọi nhân vật — lần này không mất gì). Nay file lỗi được sao lưu trước. Có kiểm thử.
- Sửa bài kiểm thử choáng (`combat.test.ts`) hay hỏng khi máy bận: chỉ cần server xử lý một input trong lúc còn choáng.

**Đã kiểm tra**: tsc sạch; vitest 79/79, chạy nhiều lần (thêm `tests/forge.test.ts` 9 bài: luật chỉ số/tỉ lệ/chi phí, chỉ số nhân vật,
túi + làm sạch dữ liệu, dữ liệu công thức, file hỏng được sao lưu, cường hóa trong túi + bùa + tụt cấp, đồ đang mặc + tháo/mặc giữ cấp + xa NPC + rác,
chế tạo + không dùng món đã cường hóa + túi đầy, giao dịch giữ cấp); build OK.
Trình duyệt (Huyền Nham "Thiết Thủ"): Hàn Thiết hiện nút Cường hóa / Chế tạo; chuột phải áo trong túi để chọn → +1 → +2 (đá, vàng, chỉ số đúng; hết đá thì nút mờ);
chế "Tất cả (2)" Luyện Khí Thạch đúng nguyên liệu; chỉ hiện công thức vũ khí của phái mình; mặc áo, khung nhân vật hiện "+N";
ở +5 với `luck 1`: có bùa → giữ +5, không bùa → tụt +4; Thanh Y chỉ có Chế tạo; tải lại trang vẫn giữ +4. Không có lỗi server mới.

### Placeholder và giới hạn của Milestone 5
- **Chưa có hiệu ứng hình ảnh/âm thanh** khi cường hóa (chỉ dòng kết quả có hoạt ảnh). Vũ khí +cao chưa phát sáng trên model.
- **Cân bằng số liệu là tạm**: tỉ lệ, chi phí, công thức chưa thử với người chơi thật.
- Chưa có tách nguyên liệu từ trang bị, khảm ngọc, thuộc tính ngẫu nhiên.
- Xúc xắc dùng `Math.random` của server (đủ cho bản phát triển; bản chính thức nên dùng nguồn ngẫu nhiên mạnh hơn và có nhật ký tra cứu).

## Milestone 6: Bang hội — XONG (11/12/2026)

- Code mới: `shared/guild.ts` (tên, chức vụ, quyền), `server/guildStore.ts` (lưu `guilds.json`, sửa dữ liệu bẩn, sao lưu file hỏng),
  `server/guild.ts` (GuildSystem), `client/src/ui/guildUi.ts`. Giao thức thêm `guild_*`, kênh chat `guild`, `CharacterInfo.guild/guildId`.
- **Lập bang** ở Vân Hạc: cấp 10, 1.000 vàng, tên 2–12 ký tự không trùng (không phân biệt hoa thường, gộp khoảng trắng).
- **Chức vụ**: bang chủ / phó bang (tối đa 4) / thành viên, tối đa 30 người. Mời (hết hạn 60 s), nhận/từ chối, rời, mời ra (kể cả người ngoại tuyến),
  phong/hạ, chuyển bang chủ, giải tán, thông báo bang (hiện khi đăng nhập). Bang chủ không rời được khi còn người.
- **PvP**: `playersHostile` thêm điều kiện cùng bang → không đánh nhau. Client dùng `guildId` trong thông tin nhân vật.
- **Giao diện**: cửa sổ bang hội (G) với danh sách thành viên (trực tuyến/ngoại tuyến, chức vụ màu, cấp, môn phái, nút quản lý theo quyền),
  sửa thông báo, ô mời; form lập bang kiểm tra tên ngay khi gõ. Bảng tên có dòng `«Tên bang»` (giữ mép dưới cố định). Khung mục tiêu hiện bang và nút **Mời vào bang**.
  Kênh "Bang hội" trong ô chat, lệnh `/b`, `/bang`.

**Đã kiểm tra**: tsc sạch; vitest 86/86 (thêm `tests/guild.test.ts` 7 bài: tên bang, quyền + sắp xếp, PvP cùng bang, lưu/nạp/sửa dữ liệu bẩn/file hỏng,
điều kiện lập bang, mời + chat bang + cùng bang không đánh + đăng nhập lại còn bang, chức vụ + phó bang mời/mời ra + chuyển chức + giải tán + dùng lại tên); build OK.
Trình duyệt, hai tab ("Thiết Thủ" Huyền Nham – Chính, "Minh Hồn" U Minh – Tà): Vân Hạc có nút Lập bang hội → form báo lỗi tên sai / quá dài →
lập "Thanh Phong" (−1.000 vàng, thông báo toàn server) → nút Mời vào bang trên khung mục tiêu → hộp mời → vào bang; `/b` chat bang;
phong phó bang (▲), sửa thông báo; ngoài vùng an toàn hai người khác phe không đánh được nhau; bảng tên hiện «Thanh Phong»;
tải lại trang vẫn giữ bang, chức vụ và hiện thông báo; `guilds.json` lưu đúng. Không lỗi server mới.

### Placeholder và giới hạn của Milestone 6
- **Chưa có cấp bang, quỹ bang, kho bang, kỹ năng bang**, chưa có bang chiến / chiếm lãnh địa.
- **Chưa có danh sách bang để xin vào** — chỉ vào được khi được mời.
- Không đổi được tên bang; người bị đuổi khi ngoại tuyến chỉ biết khi đăng nhập lại (không có thư).
- Tên nhân vật dùng làm khóa thành viên (chưa có tài khoản / id nhân vật bền vững).

## Milestone 7: Tài khoản và lưu trữ SQLite — XONG (11/12/2026)

- **Lưu trữ**: chuyển từ file JSON sang SQLite (`better-sqlite3` 11, SQLite 3.49, chế độ WAL) — `server/db.ts`.
  Lược đồ nâng cấp theo bước đánh số (`PRAGMA user_version`): bước 1 tạo bảng `accounts`, `tokens`, `characters`, `guilds`, `guild_members`, `meta`;
  bước 2 dựng lại bảng với `AUTOINCREMENT` (phát hiện khi chạy thử: SQLite cấp lại id vừa xóa). Mỗi bước chạy trong giao dịch, kiểm tra khóa ngoại,
  sao lưu `game.db.before-v<N>-*` trước khi nâng cấp DB đã có dữ liệu.
- **Id nhân vật bền vững**: `CharacterRecord.id` / `accountId`; bang hội lưu thành viên theo `char_id` (khóa ngoại, xóa nhân vật thì rời bang theo).
  Ghi nhân vật trễ theo lô (`put` → `flush` trong một giao dịch), bỏ khỏi bộ nhớ khi thoát game.
- **Tài khoản** (`server/accounts.ts`): mật khẩu băm scrypt có muối, so sánh thời gian hằng; token "ghi nhớ đăng nhập" 30 ngày, DB chỉ giữ SHA-256;
  giới hạn đăng nhập sai (5 lần/phút theo tài khoản và IP), giới hạn đăng ký (5 tài khoản/IP/10 phút); đăng nhập sai vẫn băm để không lộ tên nào tồn tại.
- **Sảnh** (`server/lobby.ts`): thay tin `hello` bằng `auth` → `auth_ok` → `char_create` / `char_delete` / `char_claim` / `play` → `welcome`.
  Tối đa 4 nhân vật mỗi tài khoản, tên nhân vật duy nhất toàn server, xóa phải gõ lại tên, bang chủ còn thành viên không xóa được,
  mỗi tài khoản một nhân vật trong game cùng lúc, không chơi / xóa được nhân vật của tài khoản khác. `PROTOCOL_VERSION` = 4.
- **Quyền quản trị**: lệnh dev cần server `--dev` **và** tài khoản quản trị. Trên server dev, tài khoản đầu tiên là quản trị;
  `npm run admin -- list | grant | revoke` (`server/adminCli.ts`) chạy được khi server đang bật.
- **Chuyển dữ liệu cũ** (`server/importJson.ts`): lần đầu chạy, `characters.json` / `guilds.json` được nhập vào DB (nhân vật chưa có chủ, bang giữ chức vụ
  và thông báo, thành viên trỏ tới nhân vật không tồn tại thì bỏ), rồi đổi tên thành `*.imported-<thời gian>`. File JSON hỏng → server dừng, không đổi gì trên đĩa.
  Người chơi gõ tên nhân vật cũ ở màn hình chọn nhân vật để nhận về tài khoản.
- **Client** (`client/src/ui/login.ts`): màn hình đăng nhập / tạo tài khoản, chọn nhân vật (môn phái, cấp, cảnh giới, bang, lần vào gần nhất),
  tạo nhân vật, xóa có xác nhận, nhận nhân vật cũ, đăng xuất (hủy token trên server). Kết nối sảnh được trao thẳng cho game.

**Dữ liệu thật đã chuyển**: 9 nhân vật (so từng trường cấp, kinh nghiệm, vàng, vị trí, túi, trang bị, cường hóa — 0 khác biệt) và bang "Thanh Phong"
(Thiết Thủ bang chủ, Minh Hồn phó bang, thông báo). File gốc giữ ở `server-data/*.imported-*` và bản sao ở `server-data/backup-m7/`.

**Đã kiểm tra**: tsc sạch; vitest 93/93 (thêm `tests/accounts.test.ts` 8 bài: băm mật khẩu; đăng ký / đăng nhập / sai / khóa tạm / token / đăng xuất;
nhiều nhân vật + giới hạn + tên trùng + xóa có xác nhận + không chơi nhân vật người khác + một nhân vật trong game mỗi tài khoản; lệnh dev chỉ cho quản trị;
dữ liệu còn sau khi khởi động lại server; nhập JSON cũ + nhận nhân vật + không nhập lại; JSON hỏng không đổi gì; id không bị cấp lại + nâng cấp v1→v2.
Các bài cũ chuyển sang đăng nhập qua tài khoản và bài bang hội lưu SQLite); build OK.
Trình duyệt: tạo tài khoản (báo lỗi nhập lại sai mật khẩu, tài khoản đầu là quản trị) → tạo "Thử Nghiệm" (Thiên Cơ Các) → nhận "Thiết Thủ"
(sai tên báo lỗi, đúng tên hiện cấp 10 + «Thanh Phong») → vào game (500 vàng, còn bang) → tải lại tự đăng nhập bằng token, chọn sẵn nhân vật lần trước →
xóa cần gõ đúng tên → đăng xuất xóa token. Tài khoản thứ hai: sai mật khẩu báo lỗi, không phải quản trị, tên "Thiết Thủ" bị chặn, lệnh dev bị từ chối.
Sửa trong lúc thử: ô "Nhập lại" hiện cả khi đăng nhập (CSS), id nhân vật bị cấp lại (thêm bước nâng cấp 2). Sau khi thử đã xóa tài khoản / nhân vật thử
và trả Thiết Thủ về trạng thái chưa có chủ. Không lỗi server mới.

### Placeholder và giới hạn của Milestone 7
- **Chưa có đổi mật khẩu / quên mật khẩu / email** — quản trị chỉ có công cụ dòng lệnh, chưa có trang quản trị.
- **Nhận nhân vật cũ theo tên, ai nhận trước được** — chỉ hợp cho bản dev trên máy; server công khai cần cách xác minh khác (hoặc bỏ bước nhập).
- Kết nối chưa mã hóa (`ws://`): mật khẩu đi qua mạng dạng rõ. Chạy ngoài LAN phải đặt sau TLS (`wss://`, reverse proxy).
- Giới hạn đăng nhập sai giữ trong bộ nhớ (mất khi khởi động lại server). (Về chọn nhân vật và đổi mật khẩu: đã làm ở Milestone 8.)
- SQLite một tiến trình: đủ cho một server thế giới; nhiều server / kênh cần PostgreSQL (lớp store đã tách riêng để thay).

## Milestone 8: Model, hiệu ứng, âm thanh, về chọn nhân vật, đổi mật khẩu — XONG (11/12/2026)

- **Sửa lỗi không tương tác được NPC bằng chuột**: luật CSS `#ui * { pointer-events: auto }` làm các lớp phủ toàn màn hình
  (`.hud`, `.combat-ui`, `.float-layer`) chặn click vào canvas. Trả các lớp này về `pointer-events: none`; raycast ưu tiên NPC / đơn vị khác hơn chính mình.
- **Model nhân vật mới** (`client/src/entities/character*.ts`), vẫn dựng bằng code: khung xương hông → chân (đùi / cẳng / bàn chân), ngực → tay, đầu.
  Vải biến dạng trên CPU (vạt áo hai lớp xoè theo góc chân, tay áo rộng rủ xuống, dải lụa / áo choàng / khăn / bùa bay theo chuyển động);
  texture vẽ canvas (vải thêu viền theo môn phái: mây, sóng, lửa, song cửa, dây leo; mặt có mắt, mày, mi, môi, má, nếp nhăn, râu, ấn trán);
  viền sáng Fresnel. Mỗi môn phái một kiểu tóc / mũ, vũ khí (kiếm, thiền trượng, bùa, quạt, cờ hồn, song đao), phụ kiện.
  5 kiểu NPC (trưởng lão, thợ rèn, bà cụ, hộ vệ, y sư). Animation: thở, chạy, nhảy, ngự kiếm, vận công (tay phát sáng), đòn đánh theo từng loại vũ khí,
  trọng thương, ẩn thân, chớp đỏ khi trúng đòn; NPC có tư thế riêng (thợ rèn gõ búa).
- **Model quái mới** (`monsterModel.ts`): sói (thân thon, bờm, hàm mở, đuôi đốt), sói vương (gai xương, sừng, hào quang), lợn rừng (lông gáy, nanh),
  mộc linh (thân gỗ xoắn, mặt nạ gỗ, lá bay, đom đóm), thạch khôi (đá có khe rune phát sáng, rêu, tinh thể, đập hai tay). Chân bốn chân hai khớp, dáng chạy nước kiệu; chết ngã nghiêng / đổ sấp.
- **Hiệu ứng kỹ năng theo môn phái** (`client/src/fx/effects.ts`): hệ hạt dùng chung (Points + shader, cộng sáng và khói), pháp trận khi vận công.
  Lăng Tiêu: kiếm khí, phi kiếm, vòng kiếm, mưa kiếm. Huyền Nham: trượng, chuông vàng, sóng chấn, cột sáng, chưởng ấn.
  Thiên Cơ: bùa bay, trận bùa, sét. Bích Thủy: sóng âm, sen hồi máu, thủy kính. U Minh: hồn ma, nguyền, trận hồn. Huyết Ảnh: chém chữ thập, khói, lướt.
  Đồ họa Thấp giảm hạt còn 45%.
- **Âm thanh** (`client/src/audio/audio.ts`), tổng hợp bằng Web Audio, không có file: vung, trúng, bạo kích, phép, hồi máu, lên cấp, nhặt đồ, nhiệm vụ, chết, giao diện;
  âm sắc kỹ năng theo phái (kiếm rít, chiêng, bùa, đàn gảy Karplus–Strong, tiếng ma, lưỡi dao); nhỏ dần theo khoảng cách (tắt ngoài 40 m).
  Nhạc nền sinh ngẫu nhiên theo âm giai ngũ cung (pad, đàn gảy, sáo) và lớp trống khi giao chiến; vang tạo từ nhiễu. Âm lượng lưu ở `localStorage` `vtl.audio`.
- **Về chọn nhân vật**: tin `leave` → server lưu, rút nhân vật khỏi thế giới (`pleave`), trả kết nối về sảnh (`chars`); từ chối (`leave_denied`) trong 6 giây sau lần giao chiến cuối.
  Client gỡ hết vòng lặp, listener, handler mạng, WebGL và DOM của game rồi hiện lại màn hình chọn nhân vật trên cùng kết nối.
- **Đổi mật khẩu**: tin `change_pass` (ở sảnh hoặc trong game) → `pass_result`. Phải đúng mật khẩu cũ (tính vào giới hạn sai 5 lần/phút),
  mật khẩu mới theo luật cũ và phải khác; thành công thì xóa mọi token "ghi nhớ" của tài khoản và cấp token mới cho máy đang dùng. `PROTOCOL_VERSION` = 5.
- **Cửa sổ Hệ thống** (phím O, nút ⚙): âm lượng, tắt tiếng, chất lượng đồ họa, đổi mật khẩu, về chọn nhân vật. Màn hình chọn nhân vật có nút Đổi mật khẩu.
- **Công cụ debug**: `client/showroom.html` (xem mọi model, animation, hiệu ứng không cần server), `__audio` trên console, F3 hiện số hạt hiệu ứng.
  `npm run admin` đọc `GAME_DATA_DIR` để làm việc với server thử.

**Đã kiểm tra**: tsc sạch; vitest 96/96 (thêm 3 bài trong `tests/accounts.test.ts`: rời game về sảnh — bị từ chối khi đang giao chiến, người khác nhận `pleave`,
vào lại cùng kết nối giữ vị trí; đổi mật khẩu — sai mật khẩu cũ, mật khẩu quá ngắn, token cũ bị thu hồi, token mới và mật khẩu mới dùng được, mật khẩu cũ hết dùng;
đổi mật khẩu khi đang trong game); build OK.
Trình duyệt (server thử cổng 7778, dữ liệu tạm): click chuột vào NPC Vân Hạc mở hội thoại; showroom xem 6 phái + NPC + quái ở mọi trạng thái và hiệu ứng cả 6 phái;
trong game đánh Dã Trư có hiệu ứng, có tiếng (đo bằng AnalyserNode: hiệu ứng đỉnh ≈ 0,5, nhạc ≈ 0,09), lớp trống bật khi giao chiến;
về chọn nhân vật lúc đang đánh bị từ chối, hết giao chiến thì về được (canvas, giao diện, nhạc được dọn) và vào lại không bị trùng handler;
đổi mật khẩu với mật khẩu cũ sai báo lỗi.
Lỗi phát hiện khi thử và đã sửa: vòng phản hồi đàn gảy có độ lợi > 1 làm cả bus nhạc thành NaN (im lặng) — chuyển sang tính sóng sẵn bằng JS
(cũng tránh việc Chrome ép độ trễ vòng ≥ 128 mẫu làm lệch cao độ); tóc che mặt, tay áo quá to, vạt trong xuyên ra khi chạy, texture quá tối
(ghi màu tuyến tính vào canvas sRGB), dáng sói, trận bùa phóng to cả giấy.

### Placeholder và giới hạn của Milestone 8
- **Model vẫn dựng bằng code** (hình khối + biến dạng CPU + texture canvas), chưa phải glTF có skinning. Lớp `CharacterModel` / `MonsterModel` giữ API
  (`root`, `update`, `playAttack`, `flashHit`) để sau này thay bằng model glTF tự làm mà không đổi game.
- Âm thanh là tổng hợp đơn giản, chưa có nhạc riêng theo vùng; chưa có tiếng bước chân / môi trường (gió, nước).
- Nhà cửa trên quảng trường chưa có va chạm.
- Chưa có quên mật khẩu (cần email); đổi mật khẩu chưa có trang quản trị để đặt lại cho người khác.

## Giai đoạn 1 của bản nâng cấp gameplay: Đột phá và thiên kiếp (29/12/2026)

- **Luật và số cân bằng** ở `shared/breakthrough.ts`: chặn cấp 15/30/45, tỉ lệ dẫn kiếp (căn cơ, tâm cảnh, đan, tu vi dư, cảm ngộ thất bại), kịch bản từng trận kiếp.
- **Máy chủ** `server/cultivation.ts`: thiền, tâm cảnh, thương thế, dẫn khí → thiên lôi → tâm ma. Thất bại mất đan, 15 tâm cảnh, tổn thương 5 phút; không mất cấp và tu vi.
- **Lưu trữ**: thêm trường `cult` (thiếu thì lấy mức khởi đầu). Cảnh giới suy từ cấp nên nhân vật cũ đã qua mốc giữ nguyên. `PROTOCOL_VERSION` = 8.
- **Lôi đài** dời từ (-90, -32) sang (-132, -48) vì chỗ cũ là sườn dốc; bố cục ở `shared/world/altar.ts`, hình ở `client/src/world/altar.ts`.
- **Cảnh và giao diện**: `client/src/entities/tribulationScene.ts`, `demonView.ts`, `client/src/ui/cultivationUi.ts` (phím P).
- **Mô phỏng**: `npm run balance` in thêm tỉ lệ thắng trận kiếp theo phái và thời gian mỗi cảnh giới (`server/balanceTribulation.ts`).
- **Lệnh dev**: `cult ready`, `cult mind <0..100>`, `cult heal`; nút tương ứng trong bảng F3.

## Giai đoạn 2: Linh căn và ngũ hành

- Luật và mọi con số: `shared/elements.ts` (tương sinh, tương khắc, năm linh căn, hệ của phái, kỹ năng, quái). Hệ số PvP theo phái: `shared/pvp.ts`.
- Linh căn thức tỉnh ở cấp 5, chọn trong bảng P. Lần đầu miễn phí kể cả nhân vật cũ, đổi lại tốn 200 vàng × cấp, phải rời giao tranh 6 giây.
- Đánh thường mang hệ linh căn, kỹ năng mang hệ riêng. Khắc +20%, bị khắc −15%; người với người chỉ tính một nửa. Tâm ma và vật triệu hồi không có hệ khi bị đánh.
- Quan hệ linh căn với công pháp: Đồng hành, Tương sinh, Dưỡng thân, Chế ngự, Nghịch mạch. Chỉ áp cho chiêu mà nó có tác dụng.
- Save: thêm trường `root` không bắt buộc; thiếu hoặc lạ thì coi là chưa thức tỉnh. Giao thức lên phiên bản 9.
- Mô phỏng: `server/balanceElements.ts` cho bot đấu tay đôi và săn quái trên máy chủ thật, đủ kỹ năng; chạy cùng `npm run balance`. Kiểm thử: `tests/elements.test.ts`.
- Tâm ma theo vai trò: hồi máu ×1,3, sát thủ ×0,8, đỡ đòn ×0,72.

## Giai đoạn 3: Giao diện, màu sắc và hiệu năng

- **Bảng màu** thủy mặc ở `:root` trong `client/src/style.css`; mọi khung, nút, cửa sổ dùng chung biến màu. Font lấy sẵn trên máy, đủ dấu tiếng Việt.
- **Biểu tượng**: `client/src/ui/icons.ts` cho kỹ năng, vật phẩm, menu. Thêm kỹ năng hoặc vật phẩm mà quên hình thì `tests/icons.test.ts` báo.
- **HUD**: thanh menu biểu tượng góc dưới phải, trợ giúp phím ở F2, cột nhiệm vụ tự xếp và cuộn. Đã thử từ 860 × 560 tới 1600 × 900.
- **Đồ họa ba mức** ở `client/src/world/gfx.ts` (F4 hoặc phím O). Người chơi mới mặc định mức Vừa. Khi dưới 40 FPS, game tự giảm độ nét cảnh 3D, chữ giữ nguyên.
- **Giảm tải**: chỉ lượt vẽ cảnh mới khử răng cưa, cây xa không đổ bóng, đất chia 64 mảnh, gộp mesh của công trình và từng khớp quái (`mergeStatic.ts`), bỏ ảnh phản chiếu khi trước mặt không có nước, quái ngoài tầm cây không vẽ.
- **Mất đồ họa 3D** (máy ngủ, driver treo): game báo, giữ kết nối và tự vẽ lại khi trình duyệt khôi phục.
- **File hình và model**: khai báo ở `client/src/assets.ts`, quy cách ở `ASSETS.md`. GLB quái nạp được ngay (`gltfMonster.ts`, `modelLibrary.ts`); GLB nhân vật chưa.
- Không đổi save và giao thức.

## Giai đoạn 4: Nhân duyên và kỳ ngộ

- **Hảo cảm** (0–100) với năm NPC cũ: Người lạ, Quen mặt (20), Thân thiết (45), Tri kỷ (75). Điểm đến từ nhiệm vụ đã trả (trần 30), trò chuyện, một món quà mỗi người mỗi ngày, kỳ ngộ. Lời chào đổi theo bậc.
- **Hội thoại nhánh**: mỗi người ba chuyện, thêm bốn chuyện nhắc lại kỳ ngộ. Mỗi chuyện chọn một lần; vài lựa chọn làm người này vui, người kia buồn.
- **Nhiệm vụ riêng** mở ở bậc Thân thiết (`bond` trong `quests.ts`). **Ơn tri kỷ**: mỗi lúc mang ơn một người, mỗi ngày đổi một lần.
- **Kỳ ngộ**: gặp khi đi ngoài vùng an toàn, tối đa 6 lần mỗi ngày. Bốn chuyện chính có đoạn sau theo lựa chọn cũ (ít nhất 15 phút), ba chuyện nhỏ lặp lại. Giá, tỉ lệ thành công, đối thủ ghi sẵn trên nút.
- Luật và mọi con số ở `shared/kin.ts`; lời thoại ở `shared/data/npcStory.ts` và `shared/data/fates.ts`; máy chủ ở `server/kin.ts`; giao diện ở `client/src/ui/kinUi.ts`, cảnh ở `client/src/entities/fateScene.ts`.
- Save: thêm trường `kin` không bắt buộc, dữ liệu lạ được dọn khi nạp. Nhân vật cũ có sẵn điểm từ nhiệm vụ đã trả. Giao thức lên phiên bản 10.
- Mô phỏng: `server/balanceFate.ts` cho sáu phái đánh các trận kỳ ngộ, chạy cùng `npm run balance`. Kiểm thử: `tests/kin.test.ts`, `tests/fateBalance.test.ts`.
- Lệnh dev: `kin fate [mã]`, `kin later`, `kin bond <npc> <điểm>`, `kin gift`, `kin reset`.

## Giai đoạn 5: Hóa Thần và mục tiêu nhiều ngày

- **Hóa Thần (61–75)**: `MAX_LEVEL` là 75. Năm vùng săn mới (Bãi Tịch Vân, Gò Tàn Tinh, Rừng Cổ Mộc, Đồng Nhật Thực, Vực Quy Khư có thủ lĩnh), trang bị bậc 7 từ cấp 65, Hóa Thần Đan luyện ở Thanh Y từ cấp 58. Đột phá ở cấp 60 qua Vấn Tâm Thiên Kiếp, có thế sét mới `cage`: vòng sét khép quanh người, đứng yên mới an toàn.
- **Pháp tướng** (cơ chế mới của Hóa Thần): đánh và chịu đòn tụ khí thế, đầy thì nhấn T. Ba pháp tướng, mỗi cái một mặt mạnh và một mặt yếu. Chín tầng, thần niệm có trần mỗi ngày nên viên mãn mất khoảng 20–24 ngày; tầng cao chỉ kéo dài thời gian và tụ khí nhanh hơn.
- **Chí nguyện** (từ cấp 10): chọn một trong ba chí, giữ đủ 5 ngày. Ngày bỏ không làm mất ngày đã giữ. Trong lúc giữ có một lợi và một thiệt.
- **Đạo đồ (R)**: bảng mục tiêu gần, vừa, xa cho mọi cấp, kèm chí nguyện và pháp tướng.
- Luật và mọi con số ở `shared/path.ts`; máy chủ ở `server/path.ts`; giao diện ở `client/src/ui/pathUi.ts`; bóng pháp tướng ở `client/src/entities/dharmaView.ts` (dùng lại model nhân vật, không có ảnh mới).
- Save: thêm trường `path` không bắt buộc. Nhân vật cấp 60 cũ giữ nguyên cấp, giờ tích được tu vi để đột phá. Giao thức lên phiên bản 11.
- Mô phỏng: `server/balancePath.ts` đấu ba pháp tướng với nhau, đo thời gian tụ khí và số ngày viên mãn, chạy cùng `npm run balance`. Kiểm thử: `tests/path.test.ts`, `tests/pathBalance.test.ts`.
- Lệnh dev: `path gauge`, `path spirit <n>`, `path vow` (giữ trọn một ngày), `path day` (cho lập chí lại), `path reset`.

## Milestone tiếp theo

**Milestone 9** (đề xuất): bang chiến; nhạc theo vùng và âm thanh môi trường; va chạm nhà cửa; model glTF tự làm thay model dựng bằng code nếu có nguồn lực làm asset.

**Sau đó**: đóng gói Electron.
