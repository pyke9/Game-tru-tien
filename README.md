# Vân Tiêu Lục (tên tạm)

MMORPG 3D tu tiên độc lập: camera góc nhìn thứ ba, môn phái, ngự kiếm, server nắm quyền quyết định.
Toàn bộ code, dữ liệu và hình ảnh là tự viết; không dùng mã nguồn hay tài nguyên của game khác.

## Chạy game

Yêu cầu: Node.js 20 trở lên.

```powershell
npm install
npm run dev
```

Lệnh này chạy cùng lúc:
- **Server game** (WebSocket) tại `ws://localhost:7777`, bật chế độ phát triển (`--dev`).
- **Client** (Vite) tại http://localhost:5173. Mở bằng trình duyệt.

Mở trang → **tạo tài khoản** (tên 3–20 ký tự a-z/0-9/_, mật khẩu ≥ 6 ký tự) → tạo nhân vật (tối đa 4 mỗi tài khoản) → **Vào game**.
"Ghi nhớ đăng nhập" lưu mã phiên 30 ngày (không lưu mật khẩu); tải lại trang sẽ vào thẳng màn hình chọn nhân vật.

Muốn thử nhiều người chơi: mở thêm tab hoặc máy khác trong mạng LAN, mỗi tab một tài khoản (mỗi tài khoản chỉ có một nhân vật trong game cùng lúc).

**Nhân vật từ bản trước Milestone 7** (lưu trong file JSON cũ) được chuyển vào cơ sở dữ liệu ở trạng thái "chưa có chủ".
Ở màn hình chọn nhân vật, gõ tên nhân vật cũ vào ô **Nhận về tài khoản** để gắn vào tài khoản của bạn (ai nhận trước thì được — đây là bản dev chạy trên máy).
Client tự kết nối tới server cùng hostname; muốn chỉ định server khác thì thêm `?server=ws://ip:7777` vào URL.

### Lệnh khác

| Lệnh | Việc |
|---|---|
| `npm test` | Chạy kiểm thử (logic dùng chung + server qua WebSocket thật) |
| `npm run typecheck` | Kiểm tra kiểu TypeScript toàn bộ project |
| `npm run build` | Build client ra `dist/client` |
| `npm run release` | Build rồi cập nhật thư mục phục vụ `dist/live`, giữ 3 bản gần nhất |
| `npm run start:server` | Chạy server không bật chế độ phát triển |
| `npm run admin -- list` | Liệt kê tài khoản, quyền, số nhân vật, nhân vật cũ chưa ai nhận |
| `npm run admin -- grant <tài khoản>` / `revoke <tài khoản>` | Cấp / bỏ quyền quản trị (dùng lệnh dev). Có hiệu lực từ lần vào game sau |

Biến môi trường của server: `GAME_PORT` (mặc định 7777), `LOG_LEVEL` (`debug` / `info` / `warn` / `error`),
`GAME_DATA_DIR` (thư mục dữ liệu, mặc định `server-data`; `npm run admin` cũng dùng biến này — tiện chạy một server thử với dữ liệu tạm,
ví dụ `GAME_PORT=7778 GAME_DATA_DIR=<thư mục tạm>`, rồi mở client với `?server=ws://localhost:7778`).

## Điều khiển

| Phím | Việc |
|---|---|
| W A S D / mũi tên | Di chuyển theo hướng camera |
| Giữ chuột trái hoặc phải + kéo | Xoay camera |
| Giữ cả hai nút chuột | Chạy tới |
| Cuộn chuột | Zoom |
| Space | Nhảy; khi ngự kiếm thì bay lên |
| F | Ngự kiếm / thu kiếm (cần cấp 20) |
| Shift | Hạ độ cao khi ngự kiếm; chạm đất thì tự thu kiếm |
| Click trái | Chọn mục tiêu (click chỗ trống để bỏ chọn) |
| Click phải vào quái | Chọn và đánh thường luôn |
| Tab | Chọn kẻ địch gần nhất phía trước; nhấn tiếp để đổi con |
| F1 | Chọn bản thân |
| 1 | Bật/tắt đánh thường |
| 2–6 | Kỹ năng môn phái (mở ở cấp 5, 10, 16, 20); di chuột lên ô để xem mô tả |
| 7 / 8 | Uống đan hồi sinh lực / linh lực (viên mạnh nhất trong túi) |
| E hoặc click NPC | Nói chuyện với NPC ở gần (nhận/trả nhiệm vụ, mở cửa hàng) |
| B / C / L | Túi đồ / Nhân vật (trang bị, chỉ số) / Nhật ký nhiệm vụ |
| G | Bang hội |
| Chuột phải vật phẩm | Dùng thuốc, mặc trang bị; khi đang mở cửa hàng thì bán |
| Kéo vật phẩm | Đổi chỗ trong túi, kéo vào ô trang bị để mặc, kéo ra ngoài cửa sổ để hủy |
| Enter | Mở ô chat (Enter lần nữa để gửi, Esc để thôi); Tab trong ô chat đổi kênh |
| / | Mở ô chat để gõ lệnh (`/?` xem danh sách) |
| Chọn người chơi khác | Khung mục tiêu có nút Mời tổ đội, Giao dịch, Nói mật |
| Esc | Đóng cửa sổ trên cùng; không còn cửa sổ thì bỏ mục tiêu, dừng đánh thường |
| O hoặc nút ⚙ (góc phải trên) | Cửa sổ Hệ thống: âm lượng tổng / nhạc / hiệu ứng, tắt tiếng, chất lượng đồ họa, **đổi mật khẩu**, **về chọn nhân vật** |
| F3 | Bảng debug |
| X | Nhân duyên: hảo cảm sáu NPC, ơn tri kỷ, kỳ ngộ đã gặp |
| R | Đạo đồ: mục tiêu gần, vừa, xa; chí nguyện; pháp tướng |
| T | Hiện pháp tướng khi khí thế đầy (từ Hóa Thần, cấp 61) |
| F2 | Bảng trợ giúp phím |
| F4 | Đổi nhanh đồ họa Cao / Vừa / Thấp (Thấp: tắt bóng và hậu kỳ) |
| Q | Tự động làm nhiệm vụ: tự nhận, tự tìm đường tới NPC / vùng quái, tự đánh, tự trả (vạch vàng chỉ đường) |
| Z | Treo máy tại chỗ: tự đánh quái trong 25 m quanh chỗ đang đứng (vòng xanh), hết quái thì về chỗ cũ chờ |

**Về chọn nhân vật** (cửa sổ Hệ thống → Tài khoản): nhân vật được lưu và rời thế giới, vẫn giữ đăng nhập; không dùng được trong 6 giây sau lần giao chiến cuối.
**Đổi mật khẩu**: ở màn hình chọn nhân vật hoặc trong cửa sổ Hệ thống. Đổi xong, mọi máy đã "ghi nhớ đăng nhập" phải đăng nhập lại (máy đang dùng tự nhận mã phiên mới).
**Âm thanh** bật sau lần click / bấm phím đầu tiên (luật của trình duyệt). Cài đặt âm lượng lưu trong trình duyệt.

Mới vào game: gặp trưởng lão Vân Hạc (dấu **!** vàng trên đầu) ở quảng trường để bắt đầu chuỗi nhiệm vụ.
Khung bên phải màn hình theo dõi nhiệm vụ, có mũi tên và khoảng cách tới nơi cần đến.
Quái gần nhất ở phía tây quảng trường. Tên quái vàng là quái bị động, đỏ là quái chủ động tấn công.
Quảng trường (bán kính 40 m) là vùng an toàn: quái không vào đánh, người chơi không PK được.

### Chat, tổ đội, giao dịch, PK

| Lệnh | Việc |
|---|---|
| `/s nội dung` | Kênh khu vực (người trong 60 m) |
| `/tg nội dung` | Kênh thế giới (mỗi người 5 giây một tin) |
| `/d nội dung` | Kênh tổ đội |
| `/b nội dung` | Kênh bang hội; `/bang Tên` mời vào bang |
| `/m Tên nội dung` | Nói mật (tên không phân biệt hoa thường, có thể có dấu cách); `/r nội dung` trả lời người vừa nói mật |
| `/moi Tên`, `/roi` | Mời vào tổ đội, rời tổ đội |
| `/gd Tên` | Mời giao dịch (đứng trong 10 m) |
| `/pk` | Bật/tắt PK (chỉ Trung lập; có thêm nút PK dưới khung nhân vật) |

- Chat chặn spam: quá 5 tin trong 5 giây thì bị từ chối. Bấm vào tên trong khung chat để nói mật.
- **Tổ đội** tối đa 5 người. Đội trưởng mời, mời ra (✕), chuyển đội trưởng (♛), di chuột lên khung thành viên để thấy nút.
  Đồng đội trong 100 m quanh con quái bị giết cùng nhận kinh nghiệm (chia đều, mỗi người thêm vào đội tổng tăng 20%)
  và tiến độ nhiệm vụ giết quái. Cùng tổ đội thì không đánh nhau được, kể cả Chính và Tà.
- **Giao dịch**: chuột phải vật phẩm trong túi để đặt lên (tối đa 6 món, vật phẩm nhiệm vụ không giao dịch được), nhập vàng.
  Hai bên cùng **Khóa** rồi cùng **Xác nhận**; ai đổi đề nghị thì cả hai mất khóa. Đang giao dịch thì túi đồ bị khóa.
  Tự hủy khi một bên đi xa quá 15 m, trọng thương hoặc thoát game.
- **PK**: Chính và Tà luôn đánh được nhau ngoài vùng an toàn. Trung lập bật PK thì đánh được mọi người và ai cũng đánh được lại;
  tên hiện màu đỏ có chữ ⚔ PK. Vừa giao tranh phải đợi 10 giây mới tắt được.

### Bang hội

- **Lập bang**: gặp trưởng lão **Vân Hạc** → **Lập bang hội**. Cần cấp 10 và 1.000 vàng; tên 2–12 ký tự (chữ, số, khoảng trắng), không trùng.
- **Chức vụ**: Bang chủ (một người), Phó bang (tối đa 4), Thành viên; tối đa 30 người.
  Bang chủ và phó bang mời người (cửa sổ bang, `/bang Tên`, hoặc nút **Mời vào bang** khi chọn người chơi), sửa thông báo bang.
  Phó bang mời ra được thành viên; bang chủ mời ra mọi người, phong/hạ phó bang (▲/▼), chuyển chức (♛), giải tán bang.
  Bang chủ muốn rời phải chuyển chức trước (bang chỉ còn mình thì rời = giải tán).
- Tên bang hiện trên bảng tên `«Tên bang»` và khung mục tiêu. **Cùng bang không đánh nhau** (kể cả Chính và Tà).
- Thông báo bang hiện mỗi khi đăng nhập. Danh sách thành viên có người ngoại tuyến (cấp lưu lần cuối gặp).

### Cường hóa và chế tạo

- **Hàn Thiết** (thợ rèn, đông quảng trường): nói chuyện → **Cường hóa** hoặc **Chế tạo**. **Thanh Y** (thảo dược sư, nam quảng trường): **Chế tạo** đan dược, bùa.
- **Cường hóa** +1 … +10: chọn trang bị trong danh sách (hoặc chuột phải trang bị trong túi / khung nhân vật khi cửa sổ đang mở),
  tốn Luyện Khí Thạch + vàng. Mỗi cấp tăng chỉ số (+6% … +90%, ít nhất +1 mỗi chỉ số mỗi cấp).
  Tỉ lệ thành công 100% tới +3, rồi giảm dần còn 18% ở +9 → +10. Từ +5 trở lên, thất bại tụt một cấp, trừ khi tích **Hộ Mạch Phù** (mất bùa thay vì mất cấp).
  Cấp cường hóa đi theo món đồ: mặc/tháo, đổi chỗ, giao dịch đều giữ nguyên. Tên hiện `+N` màu vàng.
- **Chế tạo**: Luyện Khí Thạch (từ da, lông, đá quái rơi; cũng rơi ít từ quái mạnh), nâng bậc trang bị (bậc 1 → 2 ở cấp 6, 2 → 3 ở cấp 12),
  Đại Hồi Xuân Đan / Đại Tụ Linh Đan, Hộ Mạch Phù. Nút **Tất cả** chế tối đa theo nguyên liệu đang có.
  Nguyên liệu là trang bị thì chỉ dùng món chưa cường hóa.

## Debug

- **F3**: FPS, ping, tick server, vị trí, số input chờ xác nhận, độ lệch dự đoán client/server, băng thông, draw calls.
  Khi server chạy `--dev` **và tài khoản là quản trị**, bảng này có ô nhập lệnh dev. Trên server dev, tài khoản đầu tiên được tạo tự động là quản trị;
  tài khoản khác cần `npm run admin -- grant <tên>`. Tài khoản thường gửi lệnh dev sẽ bị từ chối ("Lệnh dev chỉ dành cho tài khoản quản trị").

  | Lệnh | Việc |
  |---|---|
  | `level <n>` | Đổi cấp |
  | `tp <x> <z>` | Dịch chuyển |
  | `spawn <quái> [cấp]` | Sinh quái tạm trước mặt (`da_tru`, `thanh_lang`, `moc_linh`, `thach_khoi`, `hac_lang`, `hac_phong_vuong`) |
  | `heal` | Hồi đầy HP/MP |
  | `hp <n>` | Đặt HP |
  | `exp <n>` | Cộng kinh nghiệm (lên cấp thật) |
  | `item <id> [n]` | Thêm vật phẩm vào túi (id trong `shared/data/items.ts`, ví dụ `pot_hp_1`, `w_lang_tieu_2`, `body_3`) |
  | `gold <n>` | Đặt số vàng |
  | `quest <id\|all> <done\|reset>` | Đánh dấu xong / làm lại nhiệm vụ (`quest all reset` xóa cả nhật ký) |
  | `luck <0..1\|off>` | Ép kết quả cường hóa: `luck 0` luôn thành công, `luck 1` luôn thất bại, `luck off` ngẫu nhiên (áp dụng cho cả server) |
  | `enh <ô> <0..10>` | Đặt cấp cường hóa món đang mặc (`weapon`, `head`, `body`, `feet`, `ring`) |

- **Phòng trưng bày model** (chỉ bản dev): http://localhost:5173/showroom.html — không cần server. Xếp hàng 6 môn phái, 6 NPC và mọi loại quái
  cạnh một hình nộm; nút chuyển trạng thái (đứng, chạy, nhảy, ngự kiếm, vận công, ẩn thân, trọng thương), Tấn công, Trúng đòn,
  và nút phát toàn bộ hiệu ứng kỹ năng của từng môn phái. Console: `__showroom` (`chars`, `monsters`, `camera`, `fx`, `setMode('run')`).
- **Âm thanh** (chỉ bản dev): `__audio.settings`, `__audio.play('hit')`, `__audio.skill('zither')`, `__audio.setCombat(true)` (thêm lớp trống).
- **Log server**: in ra console và ghi vào `logs/server.log`.
- **Log client**: console trình duyệt. Thêm `?debug` vào URL để bật log chi tiết và mở sẵn bảng F3.
- **Console trình duyệt** (chỉ bản dev): `__game.debugState()` trả trạng thái nhân vật, HP/MP, hồi chiêu, trạng thái, mục tiêu,
  người chơi khác và quái đang thấy, túi đồ, trang bị, nhiệm vụ, cửa sổ đang mở.
- **Dữ liệu**: SQLite `server-data/game.db` (tài khoản, phiên đăng nhập, nhân vật, bang hội). Tắt server rồi xóa `game.db*` để làm lại từ đầu.
  Xem nhanh: `npm run admin -- list`. Mỗi lần nâng cấp lược đồ, file cũ được sao lưu thành `game.db.before-v<N>-<thời gian>`.
- **Log sảnh** (`[server:lobby]`): đăng nhập (kèm IP, quyền, bằng token hay mật khẩu), đăng nhập sai, tạo / xóa / nhận nhân vật.
  Log `Vào game` ghi id nhân vật bền vững (`charId`) và tài khoản.

## Cấu trúc

```
shared/            Code chạy ở cả client lẫn server (phải tất định)
  constants.ts     Hằng số: tốc độ tick, trọng lực, ngự kiếm, kích thước bản đồ
  terrain.ts       Địa hình sinh từ seed; server dùng tính va chạm, client dùng dựng mesh
  movement.ts      Mô phỏng di chuyển: chạy, nhảy, bơi, leo dốc, ngự kiếm
  progression.ts   Cảnh giới, cấp, kinh nghiệm, công thức chỉ số
  combat.ts        Công thức chiến đấu: trúng, né, giảm sát thương, bạo kích, PvP, vùng an toàn
  inventory.ts     Túi đồ (thêm, bỏ, gộp), điều kiện mặc, chỉ số = cấp + trang bị
  protocol.ts      Định nghĩa tin nhắn client ⇄ server
  data/sects.ts    Dữ liệu 6 môn phái (thêm phái = thêm dữ liệu)
  data/skills.ts   36 kỹ năng, ghép từ các khối hiệu ứng (sát thương, choáng, khiên, lướt...)
  data/monsters.ts Loại quái, chỉ số theo cấp, vùng sinh quái
  data/items.ts    Vật phẩm: trang bị sinh theo bảng bậc × ô × môn phái, đan dược, nguyên liệu, vật phẩm nhiệm vụ
  data/npcs.ts     NPC quanh quảng trường, cửa hàng
  data/quests.ts   Chuỗi nhiệm vụ chính (giết quái, thu thập, gặp NPC), điều kiện nhận
  data/loot.ts     Bảng rơi đồ theo loại quái
  data/recipes.ts  Công thức chế tạo theo NPC
  forge.ts         Luật cường hóa: chỉ số theo cấp, tỉ lệ, chi phí
  guild.ts         Luật bang hội: tên, chức vụ, quyền hạn
  social.ts        Luật chat, tổ đội, giao dịch dùng chung
server/            Server Node.js
  world.ts         Thế giới: nhận input, mô phỏng 30 tick/s, gửi snapshot 15 lần/s, kinh nghiệm, hồi sinh
  combat.ts        Dùng kỹ năng, vận công, hồi chiêu, đánh thường, trạng thái, hồi máu/linh lực
  monsters.ts      Quái: sinh theo vùng, AI (đứng/đi lang thang, đuổi, quay về), bảng thù hận
  player.ts / units.ts  Người chơi và giao diện chung cho mọi đơn vị đánh được
  items.ts         Mua, bán, mặc/tháo, dùng thuốc, sắp xếp túi, chia chiến lợi phẩm
  quests.ts        Nhận, theo dõi tiến độ, trả nhiệm vụ
  social.ts        Chat (kênh, chống spam), tổ đội (mời, rời, chia kinh nghiệm), giao dịch hai bước
  forge.ts         Cường hóa (tung xúc xắc ở server, ghi log), chế tạo
  guild.ts         Bang hội: lập, mời, chức vụ, thông báo, giải tán
  guildStore.ts    Bang hội trong SQLite (thành viên theo id nhân vật)
  server.ts        Khởi động WebSocket, vòng tick, lưu tự động
  db.ts            Mở SQLite (better-sqlite3, WAL), các bước nâng cấp lược đồ đánh số (PRAGMA user_version)
  accounts.ts      Tài khoản: băm mật khẩu scrypt, token phiên (lưu dạng SHA-256), giới hạn đăng nhập sai
  lobby.ts         Sảnh: đăng nhập / đăng ký, danh sách, tạo / xóa / nhận nhân vật, chọn nhân vật vào game
  importJson.ts    Chuyển characters.json / guilds.json cũ vào SQLite (một lần, giữ file gốc)
  adminCli.ts      Công cụ quản trị dòng lệnh (npm run admin)
  characterStore.ts Nhân vật trong SQLite (id bền vững, ghi trễ theo lô)
client/src/        Client Three.js
  game.ts          Vòng lặp game: dự đoán, đối chiếu với server, nội suy người chơi khác
  world/           Bầu trời, ánh sáng, địa hình, nước, cây, quảng trường
  entities/        Model nhân vật dựng bằng code có khớp xương (characterModel / characterParts / characterLooks / characterTextures),
                   quái (monsterModel), NPC (dấu ! / ?), animation theo trạng thái, bảng tên, thanh máu
  fx/              Hiệu ứng kỹ năng theo môn phái: hệ hạt dùng chung, pháp trận, kiếm khí, chuông, bùa, sét, sen, hồn ma, vết chém...
  audio/           Âm thanh tổng hợp Web Audio: hiệu ứng, âm sắc kỹ năng theo môn phái, nhạc nền ngũ cung + trống khi giao chiến
  showroom.ts      Trang debug xem model / animation / hiệu ứng (client/showroom.html)
  ui/              Sảnh (đăng nhập, chọn / tạo nhân vật — login.ts), HUD, thanh kỹ năng, khung mục tiêu, số sát thương, bảng debug,
                   cửa sổ túi đồ / nhân vật / cửa hàng (inventoryUi), hội thoại NPC / nhật ký / theo dõi nhiệm vụ (questUi),
                   lệnh chat, khung tổ đội, lời mời, cửa sổ giao dịch (socialUi), lò rèn (forgeUi), bang hội (guildUi),
                   cửa sổ Hệ thống + form đổi mật khẩu (settingsUi)
tests/             Kiểm thử Vitest
docs/              Tài liệu thiết kế và tiến độ
ASSETS.md          Danh sách hình, model cần làm và cách thêm vào game
```

## Phát hành client

`npm run release` chép file mới vào `dist/live` trước, đổi `index.html` sau cùng. Bị ngắt giữa chừng thì trang vẫn chạy bản cũ; chạy lại lệnh để làm tiếp.
Trỏ máy chủ web vào `dist/live` và đặt tiêu đề cache:

- File `.html`: `Cache-Control: no-cache`.
- `/assets`, `/models`, `/portraits` và ảnh ở thư mục gốc: `Cache-Control: public, max-age=31536000, immutable`. Tên các file này đổi theo nội dung.

Nếu phải chép sang máy khác, cũng chép file `.html` sau cùng và không xóa file cũ ngay.

## Kiến trúc mạng

- **Server nắm quyền**: client chỉ gửi phím bấm (input), không gửi vị trí. Server tự tính vị trí bằng `shared/movement.ts`.
- **Dự đoán phía client**: client chạy cùng hàm mô phỏng nên nhân vật phản hồi ngay, không phải chờ server.
  Khi snapshot về, client lấy vị trí server làm gốc rồi chạy lại các input server chưa xử lý (reconciliation).
- **Chống tăng tốc**: mỗi tick server chỉ xử lý 1 input mỗi người chơi (dự trữ tối đa 4), nên gửi dồn input không chạy nhanh hơn được.
- **Người chơi khác và quái**: hiển thị trễ khoảng 130 ms, nội suy giữa hai snapshot cho chuyển động mượt.
  Server chỉ gửi đơn vị trong bán kính 200 m và sự kiện chiến đấu trong 120 m.
- **Chiến đấu**: client chỉ gửi "dùng kỹ năng X lên mục tiêu Y". Server kiểm tra cấp, hồi chiêu, linh lực, tầm, phe,
  tự tung xúc xắc sát thương rồi gửi kết quả về dạng sự kiện để client vẽ hiệu ứng và số.
- **Vật phẩm, nhiệm vụ**: client gửi yêu cầu (mua, mặc, nhận nhiệm vụ...). Server kiểm tra khoảng cách tới NPC, vàng, chỗ trống,
  điều kiện rồi gửi lại toàn bộ túi đồ / nhật ký nhiệm vụ. Client dùng chung code `shared/` để hiển thị chỉ số và tiến độ.
- **Xã hội**: server lọc tin chat, giới hạn tốc độ, ghi log. Giao dịch được kiểm tra lại toàn bộ lúc thực hiện
  (đồ còn đúng chỗ, đủ số lượng, đủ vàng, túi hai bên đủ chỗ) rồi đổi một lần, nên không nhân bản được đồ.
  Snapshot gửi kèm HP/MP/vị trí đồng đội cho khung tổ đội.
- **Cường hóa, chế tạo**: client chỉ gửi "cường hóa món ở ô X" / "chế công thức Y ×n". Server kiểm tra khoảng cách NPC, nguyên liệu, vàng,
  chỗ trống (thử trên bản sao túi), tự tung xúc xắc rồi gửi lại túi đồ. Mỗi lần cường hóa được ghi log (xúc xắc, tỉ lệ, có dùng bùa).
- **Bang hội**: server giữ danh sách bang trong `GuildStore` (bảng `guilds`, `guild_members`; mỗi thay đổi ghi ngay).
  Mọi quyền hạn kiểm tra ở server. Tên bang đi kèm thông tin nhân vật (`pinfo`) để bảng tên và luật PvP của client dùng.
- **Đăng nhập**: kết nối mới ở **sảnh** cho tới khi chọn nhân vật: `auth` (mật khẩu / đăng ký / token) → `auth_ok` kèm danh sách nhân vật →
  `char_create` / `char_delete` (phải gõ lại tên) / `char_claim` → `play` → `welcome`. Lỗi ở sảnh (`lobby_error`) không ngắt kết nối.
  Mật khẩu băm scrypt (N=16384, muối 16 byte); sai 5 lần trong 1 phút (theo tài khoản hoặc IP) thì khóa tạm; tối đa 5 tài khoản mới mỗi IP trong 10 phút.
- **Lưu trữ**: SQLite. Nhân vật: cột id / tài khoản / tên + JSON trong cột `data` (cấp, vị trí, HP/MP, vàng, túi, trang bị kèm cường hóa, nhiệm vụ).
  Ghi trễ theo lô trong một giao dịch (tự động 30 s, khi thoát game, khi tắt server). Id dùng `AUTOINCREMENT` nên không bao giờ cấp lại id đã xóa.
  Dữ liệu nhân vật cũ được tự bổ sung trường mới khi nạp. Nâng cấp lược đồ chạy trong giao dịch, kiểm tra khóa ngoại, có sao lưu trước.

Tiến độ và những phần còn là placeholder: xem [docs/progress.md](docs/progress.md).
