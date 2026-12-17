# Thiết kế hệ Môn Phái — v0.1

> Phạm vi bản đầu: 6 môn phái, cấp 1–60, 4 cảnh giới. Thiết kế hướng dữ liệu để thêm phái mới chỉ cần thêm file cấu hình.

## 1. Quyết định chung (mặc định, có thể đổi)

| Hạng mục | Quyết định |
|---|---|
| Phe | Có 3 phe: **Chính**, **Tà**, **Trung lập**. Chính ⇄ Tà được PK tự do ở bản đồ dã ngoại; Trung lập chỉ PK khi bật chế độ chiến đấu. |
| Vào phái | Chọn ngay khi tạo nhân vật (đơn giản cho bản đầu). Cấp 1–10 là chuỗi nhiệm vụ nhập môn tại sơn môn của phái. |
| Rẽ nhánh | Đến **Kim Đan (cấp 31)** chọn 1 trong 3 **Đạo** (nhánh chuyên sâu). Có thể đổi Đạo bằng vật phẩm "Tẩy Tủy Đan". |
| Giới tính | Không giới hạn. Mỗi phái có trang phục riêng cho nam/nữ. |
| Vũ khí | Mỗi phái chỉ dùng loại vũ khí riêng của mình. |

## 2. Cảnh giới

| Cảnh giới | Cấp | Mở khóa |
|---|---|---|
| Luyện Khí | 1–15 | Kỹ năng cơ bản 1–3 |
| Trúc Cơ | 16–30 | Kỹ năng cơ bản 4–5, **ngự kiếm bay** (cấp 20) |
| Kim Đan | 31–45 | Chọn Đạo, kỹ năng Đạo 1–2 |
| Nguyên Anh | 46–60 | Kỹ năng Đạo 3 (tuyệt kỹ), pháp tướng |

Mỗi lần đột phá cảnh giới cần hoàn thành **nhiệm vụ đột phá** (đánh boss tâm ma một mình) + vật phẩm đột phá.

## 3. Chỉ số

**Thuộc tính gốc** (mỗi cấp nhận 5 điểm tự phân phối + điểm tự tăng theo phái):

| Thuộc tính | Ảnh hưởng |
|---|---|
| Thể | +12 Sinh lực, +1 Phòng vật lý, +1 Phòng pháp thuật |
| Lực | +2 Công vật lý, +0.1% Bạo kích |
| Linh | +2 Công pháp thuật, +8 Linh lực |
| Thân | +1 Chính xác, +1 Né tránh, +0.15% Bạo kích |

**Chỉ số chiến đấu:** Sinh lực (HP), Linh lực (MP), Công vật lý, Công pháp thuật, Phòng vật lý, Phòng pháp thuật, Chính xác, Né tránh, Bạo kích %, Sát thương bạo kích %, Tốc đánh, Tốc chạy.

### Tăng trưởng tự động mỗi cấp theo phái

| Môn phái | Thể | Lực | Linh | Thân | Loại sát thương |
|---|---|---|---|---|---|
| Lăng Tiêu Kiếm Tông | 2 | 3 | 1 | 2 | Vật lý |
| Huyền Nham Tự | 4 | 2 | 1 | 1 | Vật lý |
| Thiên Cơ Các | 2 | 0 | 4 | 2 | Pháp thuật |
| Bích Thủy Cung | 2 | 0 | 5 | 1 | Pháp thuật |
| U Minh Điện | 2 | 0 | 5 | 1 | Pháp thuật |
| Huyết Ảnh Môn | 1 | 3 | 0 | 4 | Vật lý |

### Hệ số chỉ số gốc theo phái

| Môn phái | HP gốc | MP gốc | Tầm đánh thường | Tốc chạy |
|---|---|---|---|---|
| Lăng Tiêu Kiếm Tông | 1.0 | 0.8 | 3 m | 6.0 |
| Huyền Nham Tự | 1.4 | 0.8 | 3 m | 5.6 |
| Thiên Cơ Các | 0.85 | 1.2 | 18 m | 6.0 |
| Bích Thủy Cung | 0.9 | 1.4 | 18 m | 6.0 |
| U Minh Điện | 0.85 | 1.3 | 20 m | 6.0 |
| Huyết Ảnh Môn | 0.9 | 0.7 | 2.5 m | 6.6 |

## 4. Môn phái & kỹ năng

Mỗi phái: **5 kỹ năng cơ bản** + **3 Đạo**, mỗi Đạo **3 kỹ năng** (2 thường + 1 tuyệt kỹ). Tổng 14 kỹ năng/phái; mỗi nhân vật dùng tối đa 8 (5 cơ bản + 3 của Đạo đã chọn).

### 4.1 Lăng Tiêu Kiếm Tông — Chính · Sát thương cận chiến · Kiếm

Kiếm tu, đánh nhanh, combo nối chiêu. Cơ chế riêng: **Kiếm Ý** (0–5 điểm, tích khi đánh trúng, tiêu để tăng uy lực chiêu kết thúc).

- **Cơ bản:** Lưu Vân Trảm (chém 3 nhát, +1 Kiếm Ý) · Phi Kiếm Thuật (ném kiếm 10 m, kéo bản thân lại gần) · Kiếm Khí Hoàn (đánh vòng quanh) · Lăng Không Bộ (lướt 8 m, miễn khống chế 0.5 s) · Vạn Kiếm Quy Tông (tiêu toàn bộ Kiếm Ý, sát thương theo số điểm)
- **Đạo Phá Quân** (sát thương đơn mục tiêu): Nhất Kiếm Đoạn Hồn, Phá Giáp Kiếm, *tuyệt kỹ* Thiên Ngoại Phi Tiên
- **Đạo Kiếm Trận** (sát thương diện rộng): Kiếm Vũ, Tứ Tượng Kiếm Trận, *tuyệt kỹ* Chu Thiên Kiếm Vực
- **Đạo Kiếm Tâm** (thủ phản đòn): Kiếm Thuẫn, Dĩ Kiếm Hóa Khí, *tuyệt kỹ* Bất Động Kiếm Tâm

### 4.2 Huyền Nham Tự — Chính · Tank · Trượng, chuông

Võ tăng, chịu đòn, giữ quái. Cơ chế riêng: **Kim Cang** — nhận sát thương tích điểm, quy đổi thành khiên.

- **Cơ bản:** Hàng Ma Trượng (đánh thường mạnh, tăng thù hận) · Hồng Chung Hống (khiêu khích diện rộng 8 m) · Kim Cang Thuẫn (khiên = 20% HP tối đa) · Thiết Bố Sam (giảm 30% sát thương nhận 6 s) · Định Thân Ấn (choáng 1.5 s)
- **Đạo Bất Động** (tank thuần): Như Sơn, Hộ Pháp (chịu thay 30% sát thương cho đồng đội), *tuyệt kỹ* Bất Diệt Kim Thân
- **Đạo Phục Ma** (tank đánh): Phục Ma Côn Pháp, Phản Chấn, *tuyệt kỹ* Thiên Long Thủ
- **Đạo Từ Bi** (tank hỗ trợ): Phật Quang Phổ Chiếu, Tịnh Tâm Chú (giải khống chế cho đội), *tuyệt kỹ* Vạn Phật Triều Tông

### 4.3 Thiên Cơ Các — Chính · Khống chế tầm xa · Phù chú, la bàn

Trận sư, đặt trận pháp xuống đất, kiểm soát chiến trường. Cơ chế riêng: tối đa **3 trận** tồn tại cùng lúc; trận chồng nhau tạo hiệu ứng kết hợp.

- **Cơ bản:** Hỏa Phù (bắn phù 18 m) · Khốn Trận (trói chân 2 s trong vùng 5 m) · Mê Trận (làm chậm 40% trong vùng) · Độn Phù (dịch chuyển tức thời 10 m) · Phá Trận Chỉ (kích nổ toàn bộ trận đang có)
- **Đạo Bát Quái** (khống chế): Càn Khôn Tỏa, Phong Ấn Phù (câm lặng 2 s), *tuyệt kỹ* Bát Môn Kim Tỏa Trận
- **Đạo Ngũ Hành** (sát thương): Lôi Phù, Ngũ Hành Liên Hoàn, *tuyệt kỹ* Thiên Lôi Đại Trận
- **Đạo Thiên Diễn** (hỗ trợ): Tụ Linh Trận (hồi MP đội), Hộ Thân Phù, *tuyệt kỹ* Chu Thiên Tinh Đấu Trận

### 4.4 Bích Thủy Cung — Trung lập · Hồi máu, hỗ trợ · Đàn, quạt

Nhạc tu, hồi máu bằng tiếng đàn. Cơ chế riêng: **Khúc điệu** — duy trì 1 khúc nhạc liên tục (hiệu ứng vùng quanh bản thân), đổi khúc tốn 1 s.

- **Cơ bản:** Thanh Âm Nhận (sóng âm 18 m) · Xuân Phong Khúc (hồi máu 1 mục tiêu) · Lưu Thủy Khúc (khúc điệu: hồi máu liên tục quanh mình) · Tịnh Thủy (giải 1 hiệu ứng xấu) · Thủy Kính (phản 1 kỹ năng khống chế)
- **Đạo Hồi Xuân** (hồi máu chính): Cam Lộ, Liên Hoa Khúc (hồi máu theo vùng), *tuyệt kỹ* Hồi Thiên Chi Âm (hồi sinh đồng đội trong 5 s)
- **Đạo Cổ Vũ** (tăng sức mạnh): Chiến Khúc (+15% sát thương đội), Tật Phong Khúc (+tốc chạy), *tuyệt kỹ* Cửu Thiên Huyền Âm
- **Đạo Loạn Âm** (gây nhiễu): Mê Hồn Khúc (hỗn loạn 2 s), Đoạn Huyền, *tuyệt kỹ* Thập Diện Mai Phục

### 4.5 U Minh Điện — Tà · Sát thương phép · Phiên, hồn châu

Quỷ tu, sát thương theo thời gian, triệu hồi. Cơ chế riêng: **Hồn lực** — mục tiêu chết khi đang dính hiệu ứng của mình sẽ rơi hồn, nhặt để hồi MP và tăng uy lực.

- **Cơ bản:** U Hồn Đạn (cầu hồn 20 m) · Thực Cốt Chú (sát thương theo thời gian 8 s) · Chiêu Hồn (triệu 1 âm hồn đánh hộ 20 s) · Hấp Huyết Phiên (hút máu vùng) · Quỷ Ảnh Bộ (lùi nhanh 8 m)
- **Đạo Vạn Độc** (sát thương theo thời gian): Hủ Thi Độc, Lan Độc, *tuyệt kỹ* Vạn Độc Phệ Tâm
- **Đạo Bách Quỷ** (triệu hồi): Âm Binh Quá Cảnh (triệu 3 âm binh), Hồn Khế, *tuyệt kỹ* Quỷ Vương Giáng Thế
- **Đạo Huyết Tế** (hút máu, liều): Huyết Tế (đổi HP lấy sát thương), Tàn Huyết Chú, *tuyệt kỹ* Huyết Hải Vô Biên

### 4.6 Huyết Ảnh Môn — Tà · Sát thủ · Song nhận

Thích khách, tàng hình, bạo kích. Cơ chế riêng: **Sát Ý** — đánh từ sau lưng hoặc thoát tàng hình được +50% bạo kích cho đòn đầu.

- **Cơ bản:** Song Nhận Phong (đánh 2 nhát nhanh) · Ẩn Thân (tàng hình 8 s, chậm 30%) · Bối Thứ (đâm sau lưng, choáng 1 s) · Huyết Ảnh Thiểm (dịch chuyển ra sau mục tiêu 10 m) · Phân Thân (để lại ảo ảnh thu hút quái)
- **Đạo Ám Sát** (dồn sát thương 1 lần): Đoạn Hầu, Tử Ấn (đánh dấu, đòn tiếp +40%), *tuyệt kỹ* Huyết Nguyệt Nhất Sát
- **Đạo Liên Hoàn** (sát thương liên tục): Loạn Nhận, Phong Hành, *tuyệt kỹ* Thiên Ảnh Loạn Vũ
- **Đạo Độc Nhận** (khống chế + độc): Độc Thích, Tỏa Cân (khóa kỹ năng di chuyển 3 s), *tuyệt kỹ* Thất Bộ Đoạn Trường

## 5. Công thức chiến đấu

```
Tỉ lệ trúng   = clamp(0.95 + (ChínhXác − NéTránh) / (ChínhXác + NéTránh + 200), 0.6, 1.0)
Giảm sát thương = Phòng / (Phòng + 50 × Cấp_kẻ_tấn_công + 300)        // tối đa 75%
Sát thương    = (Công × HệSốKỹNăng + SátThươngCộngThêm) × (1 − GiảmSátThương)
                × (bạo kích ? (1.5 + SátThươngBạoKích%) : 1)
                × ±5% ngẫu nhiên × hệ số PvP (0.6 khi đánh người chơi)
Hồi máu       = Công pháp thuật × HệSốKỹNăng × (bạo kích ? 1.5 : 1)
```

- Loại sát thương vật lý dùng Công/Phòng vật lý; pháp thuật dùng Công/Phòng pháp thuật.
- Hệ số PvP 0.6 giúp trận PK kéo dài hơn PvE, tránh chết trong 1 combo.

## 6. Mục tiêu cân bằng

So với Lăng Tiêu Kiếm Tông (chuẩn = 100%), cùng cấp và trang bị:

| Môn phái | Sát thương / giây (đơn mục tiêu) | Khả năng chịu đòn (HP × giảm sát thương) | Ghi chú |
|---|---|---|---|
| Lăng Tiêu Kiếm Tông | 100% | 100% | chuẩn |
| Huyền Nham Tự | 60% | 180% | |
| Thiên Cơ Các | 80% | 85% | bù bằng khống chế |
| Bích Thủy Cung | 50% | 90% | hồi máu ≈ 90% sát thương của phái chuẩn |
| U Minh Điện | 105% | 85% | mạnh khi đánh lâu |
| Huyết Ảnh Môn | 115% | 80% | mạnh nhất 5 s đầu |

Kiểm tra: một Huyết Ảnh Môn trang bị trung bình hạ một U Minh Điện cùng cấp trong ~8–12 s PvP; Huyền Nham Tự một mình đỡ được boss phó bản thường ≥ 60 s khi có Bích Thủy Cung hồi máu.

## 7. Định dạng dữ liệu

Mỗi phái là 1 file trong `data/sects/`, mỗi kỹ năng là 1 file trong `data/skills/`. Thêm phái mới = thêm file, không sửa code.

```json
// data/sects/lang_tieu.json
{
  "id": "lang_tieu",
  "name": "Lăng Tiêu Kiếm Tông",
  "faction": "chinh",
  "role": "melee_dps",
  "damageType": "physical",
  "weapons": ["sword"],
  "baseMultiplier": { "hp": 1.0, "mp": 0.8 },
  "growthPerLevel": { "the": 2, "luc": 3, "linh": 1, "than": 2 },
  "attackRange": 3,
  "moveSpeed": 6.0,
  "resource": { "id": "kiem_y", "max": 5 },
  "baseSkills": ["luu_van_tram", "phi_kiem_thuat", "kiem_khi_hoan", "lang_khong_bo", "van_kiem_quy_tong"],
  "paths": [
    { "id": "pha_quan",  "name": "Phá Quân",  "skills": ["nhat_kiem_doan_hon", "pha_giap_kiem", "thien_ngoai_phi_tien"] },
    { "id": "kiem_tran", "name": "Kiếm Trận", "skills": ["kiem_vu", "tu_tuong_kiem_tran", "chu_thien_kiem_vuc"] },
    { "id": "kiem_tam",  "name": "Kiếm Tâm",  "skills": ["kiem_thuan", "di_kiem_hoa_khi", "bat_dong_kiem_tam"] }
  ]
}
```

```json
// data/skills/luu_van_tram.json
{
  "id": "luu_van_tram",
  "name": "Lưu Vân Trảm",
  "unlockLevel": 1,
  "cooldown": 0,
  "mpCost": 0,
  "castTime": 0,
  "range": 3,
  "target": "enemy_single",
  "effects": [
    { "type": "damage", "coef": 0.45, "hits": 3, "interval": 0.15 },
    { "type": "gain_resource", "resource": "kiem_y", "amount": 1 }
  ],
  "levels": 10,
  "coefPerLevel": 0.03
}
```

**Các khối hiệu ứng dùng chung** (code 1 lần, mọi kỹ năng ghép từ đây): `damage`, `damage_over_time`, `heal`, `heal_over_time`, `shield`, `buff_stat`, `debuff_stat`, `stun`, `root`, `slow`, `silence`, `confuse`, `taunt`, `knockback`, `dash`, `teleport`, `stealth`, `summon`, `place_zone`, `cleanse`, `reflect`, `revive`, `gain_resource`, `spend_resource`, `lifesteal`.

## 8. Mở rộng sau này

Hướng phái thứ 7–8 để cân phe và lấp lối chơi còn thiếu:
- **Phe Tà – hỗ trợ/tank** (hiện Tà chưa có tank và hồi máu riêng)
- **Cung / ám khí tầm xa vật lý** (hiện chưa có sát thương vật lý tầm xa)
- **Ngự thú** (cưỡi/điều khiển linh thú)

## 9. Việc tiếp theo

1. Chốt tên/nhân vật trưởng môn và sơn môn cho từng phái (phần thế giới quan).
2. Điền số liệu chi tiết 84 kỹ năng (hệ số, hồi chiêu, MP) vào bảng tính để mô phỏng cân bằng.
3. Dựng hệ kỹ năng hướng dữ liệu trong Unity và làm thử Lăng Tiêu Kiếm Tông.
